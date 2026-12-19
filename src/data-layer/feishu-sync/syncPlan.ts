import type { GCTask } from '../../types';
import type { FeishuTaskRaw } from '../sources/api/providers/feishu/FeishuTypes';
import type { FeishuSyncOptions } from './FeishuTaskSync';
import type { SyncRecord } from './syncState';
import { isSameFeishuTime, normalizeLocalDate, normalizePrecision } from './feishuTimeCodec';
import { passesPushFilter } from '../../utils/taskFilter';
import { toFeishuTaskPayload } from './taskMapper';

export interface TaskMatch {
    feishuTask?: FeishuTaskRaw;
    obsidianTask?: GCTask;
    matchType: 'guid' | 'title' | 'feishu-only' | 'obsidian-only' | 'orphaned';
}

export interface PendingChange {
    type: 'push-create' | 'push-update' | 'pull-create' | 'pull-update' | 'conflict';
    feishuTask?: FeishuTaskRaw;
    obsidianTask?: GCTask;
}

type PlanOptions = Pick<FeishuSyncOptions, 'syncDirection' | 'creatorOpenId' | 'creatorUserId' | 'pushFilter'>;

export function isSelfTask(feishu: FeishuTaskRaw, options: PlanOptions): boolean {
    const ids = [options.creatorOpenId, options.creatorUserId].filter(Boolean);
    return !ids.length || (!!feishu.assignee?.id && ids.includes(feishu.assignee.id));
}

function dateKey(date: Date | undefined, precision: 'day' | 'time' | undefined): string {
    return date ? String(normalizeLocalDate(date, normalizePrecision(precision)).getTime()) : '0';
}

export function hashTask(task: GCTask): string {
    const precision = [
        normalizePrecision(task.datePrecision?.startDate),
        normalizePrecision(task.datePrecision?.dueDate),
        normalizePrecision(task.datePrecision?.completionDate),
    ].join('/');
    return [
        'v2', task.description || '', task.completed ? '1' : '0', task.priority || 'normal',
        dateKey(task.startDate, task.datePrecision?.startDate),
        dateKey(task.dueDate, task.datePrecision?.dueDate),
        dateKey(task.completionDate, task.datePrecision?.completionDate),
        precision,
    ].join('|');
}

export function isFeishuCompleted(feishu: FeishuTaskRaw): boolean {
    return feishu.completed === true || (feishu.completed_at != null && feishu.completed_at !== '0');
}

function matchedChange(match: TaskMatch, direction: PlanOptions['syncDirection'], record?: SyncRecord): PendingChange | undefined {
    const feishu = match.feishuTask!;
    const task = match.obsidianTask!;
    if (!record) {
        if (direction === 'export-only' && match.matchType !== 'guid') {
            throw new Error('Unconfirmed export match: ' + feishu.summary);
        }
        return { type: direction === 'export-only' ? 'push-update' : 'pull-update', feishuTask: feishu, obsidianTask: task };
    }
    const localChanged = hashTask(task) !== record.lastSyncedContent;
    const timeMismatch = !isSameFeishuTime(task.startDate, task.datePrecision?.startDate, feishu.start)
        || !isSameFeishuTime(task.dueDate, task.datePrecision?.dueDate, feishu.due);
    const remoteChanged = feishu.updated_at !== record.feishuUpdatedAt
        || isFeishuCompleted(feishu) !== record.feishuCompleted
        || (timeMismatch && !localChanged);
    if (!localChanged && !remoteChanged) return undefined;
    let type: PendingChange['type'];
    if (localChanged && remoteChanged) {
        type = direction === 'import-only' ? 'pull-update' : direction === 'export-only' ? 'push-update' : 'conflict';
    } else {
        type = localChanged ? 'push-update' : 'pull-update';
    }
    return { type, feishuTask: feishu, obsidianTask: task };
}

/** Plan from matched snapshots without writing notes, remote data or synchronization state. */
export function planChanges(matches: readonly TaskMatch[], options: PlanOptions, records: ReadonlyMap<string, SyncRecord>): PendingChange[] {
    const changes: PendingChange[] = [];
    for (const match of matches) {
        let change: PendingChange | undefined;
        switch (match.matchType) {
            case 'guid':
            case 'title':
                change = matchedChange(match, options.syncDirection, records.get(match.feishuTask!.guid));
                break;
            case 'feishu-only':
                if (match.feishuTask && isSelfTask(match.feishuTask, options)) {
                    change = { type: 'pull-create', feishuTask: match.feishuTask };
                }
                break;
            case 'obsidian-only':
                if (match.obsidianTask) {
                    change = { type: 'push-create', obsidianTask: match.obsidianTask };
                }
                break;
            case 'orphaned':
                break;
        }
        if (!change) continue;
        if (options.syncDirection === 'import-only' && change.type.startsWith('push')) continue;
        if (options.syncDirection === 'export-only' && change.type.startsWith('pull')) continue;
        if (change.type === 'push-create' && options.pushFilter?.enabled && !passesPushFilter(change.obsidianTask!, options.pushFilter)) continue;
        changes.push(change);
    }
    return changes;
}

export function exportPath(record: SyncRecord): string {
    return record.obsidianTaskId.slice(0, record.obsidianTaskId.lastIndexOf(':'));
}

export function exportCandidates(record: SyncRecord, tasks: readonly GCTask[]): GCTask[] {
    const path = exportPath(record);
    return tasks.filter(task => task.filePath === path && task.description === record.exportedTitle);
}

export function matchTasks(feishuTasks: readonly FeishuTaskRaw[], obsidianTasks: readonly GCTask[], records: ReadonlyMap<string, SyncRecord>, unreadable: ReadonlySet<string>, options: PlanOptions): { matches: TaskMatch[]; errors: string[]; missingLocal: string[] } {
    const errors: string[] = [];
    const missingLocal: string[] = [];
    const matches: TaskMatch[] = [];
    const matchedObsidian = new Set<GCTask>();

    // 建立 feishuGuid → obsidianTask 索引
    const obsidianByGuid = new Map<string, GCTask>();
    for (const task of obsidianTasks) {
        if (task.feishuGuid) {
            if (obsidianByGuid.has(task.feishuGuid)) throw new Error('Duplicate Feishu GUID in local tasks');
            obsidianByGuid.set(task.feishuGuid, task);
        }
    }

    // 仅导出时不改笔记。按路径与标题找回移动的行，歧义时不能只凭行号认领。
    const exported = new Map<string, GCTask>();
    const byTitle = new Map<string, GCTask[]>();
    for (const task of obsidianTasks) {
        if (task.feishuGuid) continue;
        const candidates = byTitle.get(task.description) ?? [];
        candidates.push(task);
        byTitle.set(task.description, candidates);
    }
    for (const [guid, record] of records) {
        if (record.pending || record.exportedTitle === undefined || obsidianByGuid.has(guid)) continue;
        const candidates = exportCandidates(record, byTitle.get(record.exportedTitle) ?? []);
        if (candidates.length === 0) {
            if (!unreadable.has(exportPath(record))) missingLocal.push(guid);
            continue;
        }
        const [candidate] = candidates;
        if (candidates.length !== 1 || matchedObsidian.has(candidate) ||
            candidate.tid !== record.exportedTid || (record.missingLocal && !record.exportedTid)) {
            errors.push('Ambiguous export match: ' + record.exportedTitle);
            for (const item of candidates) matchedObsidian.add(item);
            for (const [id, item] of exported) {
                if (candidates.includes(item)) exported.delete(id);
            }
            continue;
        }
        exported.set(guid, candidates[0]);
        matchedObsidian.add(candidates[0]);
    }


    const remoteTitles = new Map<string, number>();
    for (const remote of feishuTasks) {
        if (records.get(remote.guid) || obsidianByGuid.has(remote.guid) || !isSelfTask(remote, options)) continue;
        remoteTitles.set(remote.summary, (remoteTitles.get(remote.summary) ?? 0) + 1);
    }
    for (const feishu of feishuTasks) {
        // 1. GUID 精确匹配
        const guidMatch = obsidianByGuid.get(feishu.guid);
        if (guidMatch) {
            matches.push({ feishuTask: feishu, obsidianTask: guidMatch, matchType: 'guid' });
            matchedObsidian.add(guidMatch);
            continue;
        }

        // 2. 无 GUID 时，仅匹配两端均唯一的完整标题。
        // 已有绑定而笔记端缺失时保留记录，不能借相似标题覆盖另一条任务。
        const record = records.get(feishu.guid);
        if (record) {
            const local = exported.get(feishu.guid);
            if (local) matches.push({ feishuTask: feishu, obsidianTask: local, matchType: 'guid' });
            continue;
        }
        if (!isSelfTask(feishu, options)) continue;
        const candidates = byTitle.get(feishu.summary)?.filter(t => !matchedObsidian.has(t)) ?? [];
        if (candidates.length) {
            if (candidates.length !== 1 || remoteTitles.get(feishu.summary) !== 1) {
                throw new Error('Ambiguous task title. Check duplicate tasks before syncing.');
            }
            const local = candidates[0];
            matches.push({ feishuTask: feishu, obsidianTask: local, matchType: 'title' });
            matchedObsidian.add(local);
            continue;
        }

        // 3. 仅在飞书存在的任务
        matches.push({ feishuTask: feishu, obsidianTask: undefined, matchType: 'feishu-only' });
    }

    // 4. 区分 orphaned（有 GUID 但飞书侧已删除）和 obsidian-only（纯本地任务）
    for (const task of obsidianTasks) {
        if (!matchedObsidian.has(task)) {
            if (task.feishuGuid) {
                // 有 GUID 但飞书侧无对应任务 → 飞书中已被删除
                matches.push({ obsidianTask: task, matchType: 'orphaned' });
            } else {
                matches.push({ obsidianTask: task, matchType: 'obsidian-only' });
            }
        }
    }

    if (options.syncDirection === 'export-only') {
        const seen = new Set<string>();
        for (const match of matches) {
            if (match.matchType !== 'obsidian-only') continue;
            const task = match.obsidianTask!;
            const key = JSON.stringify([task.filePath, task.description]);
            if (seen.has(key)) throw new Error('Ambiguous export match: ' + task.description);
            seen.add(key);
        }
    }
    return { matches, errors, missingLocal };
}


export type PendingRecovery =
    | { status: 'confirmed'; task: GCTask; target: FeishuTaskRaw }
    | { status: 'rejected'; related: GCTask[]; targets: FeishuTaskRaw[]; reason: string };

export function planPendingRecovery(
    record: SyncRecord, local: readonly GCTask[], remote: readonly FeishuTaskRaw[],
    records: ReadonlyMap<string, SyncRecord>, options: PlanOptions, test: boolean,
): PendingRecovery {
    const pending = record.pending!;
    const candidates = exportCandidates(record, local);
    const targets = remote.filter(task => task.summary === pending.summary && isSelfTask(task, options) && !records.has(task.guid));
    const [task] = candidates;
    const [target] = targets;
    const related = local.filter(item => candidates.includes(item) || (record.exportedTid && item.tid === record.exportedTid)
        || (!item.feishuGuid && toFeishuTaskPayload(item).summary === pending.summary)
        || targets.some(remoteTask => remoteTask.guid === item.feishuGuid));
    if (test || candidates.length !== 1 || related.length !== 1 || task.tid !== record.exportedTid ||
        targets.length !== 1 || !pending.existingGuids || pending.existingGuids.includes(target.guid) ||
        target.start?.is_all_day !== pending.startAllDay || target.due?.is_all_day !== pending.dueAllDay ||
        (task.feishuGuid && task.feishuGuid !== target.guid) ||
        target.start?.timestamp !== pending.start || target.due?.timestamp !== pending.due ||
        isFeishuCompleted(target) !== record.feishuCompleted) {
        return { status: 'rejected', related, targets, reason: 'Cannot confirm pending creation: ' + pending.summary };
    }
    return { status: 'confirmed', task, target };
}