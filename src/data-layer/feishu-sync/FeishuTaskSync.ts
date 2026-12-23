/**
 * 飞书任务双向同步引擎
 *
 * 实现 Obsidian ↔ 飞书任务的自动匹配、变更检测和双向同步。
 *
 * 核心流程: fetch → match → detect → apply
 */

import { pendingMove } from '../../projects/journal';
import { label as projectLabel } from '../../projects/model';
import { App, TFile } from 'obsidian';
import type { ListItemCache } from 'obsidian';
import type { GCTask } from '../../types';
import type { FeishuTaskRaw } from '../sources/api/providers/feishu/FeishuTypes';
import type { FeishuProvider } from '../sources/api/providers/FeishuProvider';
import { SyncStateManager, SyncRecord } from './syncState';
import {
    fromFeishuCompletedAt,
    hasMixedFeishuPrecision,
    normalizeLocalDate,
} from './feishuTimeCodec';
import {
    fromFeishuTask,
    GCTaskUpdates,
    mapObsidianToFeishuPriority,
    mapFeishuToObsidianPriority,
    type FeishuTaskPayload,
    toFeishuCompletionTime,
    toFeishuTaskPayload,
} from './taskMapper';
import { configuredStatuses } from '../../tasks/taskStatus';
import { taskBodyLines } from '../../tasks/taskParser/step1';
import { parseSingleTaskLine, parseTasksFromFile } from '../../tasks/taskParser/main';
import { serializeTask, TaskUpdates } from '../../tasks/taskSerializer';
import { updateTaskProperties } from '../../tasks/taskUpdater';
import { SyncManager } from '../sync/syncManager';
import { Logger } from '../../utils/logger';
import { PushFilterConfig, applyPushFilter, passesPushFilter } from '../../utils/taskFilter';
import type { Priority } from '../types';
import { changedFields, localFields, remoteFields, type FieldSnapshot } from './fieldBaseline';
import { planChanges, matchTasks, planPendingRecovery, hashTask, isFeishuCompleted, isSelfTask, type TaskMatch, type PendingChange } from './syncPlan';

/** 冲突解决策略 */
export type ConflictStrategy = 'newest-win' | 'local-win' | 'remote-win';

/** 同步进度回调 */
export type SyncProgressCallback = (stage: string) => void;

/** 同步选项 */
export interface FeishuSyncOptions {
    syncDirection?: 'bidirectional' | 'import-only' | 'export-only';
    /** 冲突解决策略 */
    conflictStrategy: ConflictStrategy;
    /** 新任务写入的目标文件路径（默认 'Tasks.md'） */
    targetFile: string;
    /** 启用的任务格式 */
    enabledFormats: ('tasks' | 'dataview')[];
    /** 全局任务过滤器 */
    globalFilter?: string;
    /** 任务清单 GUID（可选，用于限定同步到特定任务清单） */
    tasklistGuid?: string;
    /** 同步进度回调（可选，用于 UI 进度展示） */
    onProgress?: SyncProgressCallback;
    /** 授权用户的 open_id，用于设置任务负责人 */
    creatorOpenId?: string;
    /** 授权用户的 user_id，用于匹配 GUI 创建的任务负责人 */
    creatorUserId?: string;
    /** 推送过滤配置（仅限制 Obsidian → 飞书方向的推送） */
    pushFilter?: PushFilterConfig;
    /** 中断信号，用于手动停止同步 */
    abortSignal?: AbortSignal;
}

/** 单条变更的详细记录 */
export interface SyncResultDetail {
    /** 变更类型 */
    type: 'push-create' | 'push-update' | 'pull-create' | 'pull-update' | 'conflict';
    /** 变更类型标签 */
    label: string;
    /** 任务描述（用于展示） */
    taskDescription: string;
    /** 是否成功 */
    success: boolean;
    /** 跳过原因，与执行失败区分 */
    skippedReason?: 'mixed-date-precision' | 'no-fields' | 'unsupported-action' | 'push-filter';
    /** 错误信息（仅在失败时有值） */
    error?: string;
    /** 冲突解决方向（仅 type 为 conflict 时有值） */
    conflictResolution?: 'push' | 'pull' | 'merge';
}

/** 同步结果 */
export interface SyncResult {
    pushed: number;
    pulled: number;
    conflicted: number;
    skipped: number;
    errors: string[];
    /** 每个变更任务的详细记录 */
    details: SyncResultDetail[];
}

// ==================== 同步引擎 ====================

export class FeishuTaskSync {
    private app: App;
    private provider: FeishuProvider;
    protected state: SyncStateManager;
    protected options: FeishuSyncOptions;
    private knownGuids = new Set<string>();

    private readonly unreadable = new Set<string>();

    constructor(
        app: App,
        provider: FeishuProvider,
        state: SyncStateManager,
        options: FeishuSyncOptions
    ) {
        this.app = app;
        this.provider = provider;
        this.state = state;
        this.options = options;
    }

    // ==================== 主入口 ====================

    /**
     * 执行双向同步
     */
    async sync(): Promise<SyncResult> {
        return this.exclusive(() => this.runSync());
    }

    // 命令、自动同步和设置测试可各自创建引擎，必须按库互斥。
    protected async exclusive(run: () => Promise<SyncResult>): Promise<SyncResult> {
        if(pendingMove(this.app))return {pushed:0,pulled:0,conflicted:0,skipped:1,errors:[projectLabel('recoverTitle')],details:[]};
        return SyncManager.withProtocolLock(this.app.vault, run, () => ({
            pushed: 0, pulled: 0, conflicted: 0, skipped: 1, errors: [], details: [],
        }));
    }
    private async runSync(): Promise<SyncResult> {
        const result: SyncResult = { pushed: 0, pulled: 0, conflicted: 0, skipped: 0, errors: [], details: [] };
        const onProgress = this.options.onProgress;

        try {
            await this.state.load();

            Logger.info('FeishuTaskSync', 'Starting sync (v2 API)', {
                targetFile: this.options.targetFile,
                conflictStrategy: this.options.conflictStrategy,
                tasklistGuid: this.options.tasklistGuid || 'none',
            });

            // 1. 获取双方任务
            onProgress?.('🔄 飞书同步: 获取飞书任务...');
            const feishuTasks = await this.fetchFeishuTasks();

            onProgress?.('🔄 飞书同步: 获取本地任务...');
            const obsidianTasks = await this.fetchObsidianTasks(result);

            Logger.info('FeishuTaskSync', `Fetched: ${feishuTasks.length} Feishu tasks, ${obsidianTasks.length} Obsidian tasks`);

            // 2. 匹配
            onProgress?.('🔄 飞书同步: 匹配任务...');
            const matches = await this.reconcileTasks(feishuTasks, obsidianTasks, result);

            // 3. 检测变更
            const records = new Map(this.state.getAllGuids().map(guid => [guid, this.state.getRecord(guid)!]));
            const changes = planChanges(matches, this.options, records);
            this.initializeFieldBaselines(matches, records);

            // 4. 应用变更
            const total = changes.length;
            for (let i = 0; i < changes.length; i++) {
                if (this.shouldStop(result)) break;
                const change = changes[i];
                onProgress?.(`🔄 飞书同步: ${this.changeLabel(change.type)} ${i + 1}/${total}`);
                try {
                    const outcome = await this.applyChange(change, result);
                    const direction = outcome.direction;
                    const taskDesc = change.obsidianTask?.description || change.feishuTask?.summary || 'unknown';
                    const isConflict = change.type === 'conflict';
                    result.details.push({
                        type: change.type,
                        label: isConflict
                            ? (direction === 'merge' ? '合并更新' : direction === 'pull' ? '拉取更新' : '推送更新')
                            : this.changeLabel(change.type),
                        taskDescription: taskDesc,
                        success: !outcome.skippedReason,
                        skippedReason: outcome.skippedReason,
                        conflictResolution: isConflict && !outcome.skippedReason ? direction : undefined,
                    });
                } catch (error) {
                    const taskDesc = change.obsidianTask?.description || change.feishuTask?.summary || 'unknown';
                    const msg = `[${change.type}] "${taskDesc}": ${error instanceof Error ? error.message : String(error)}`;
                    result.errors.push(msg);
                    result.details.push({
                        type: change.type,
                        label: this.changeLabel(change.type),
                        taskDescription: taskDesc,
                        success: false,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    Logger.error('FeishuTaskSync', `Apply change failed: ${msg}`, error);
                }
            }

            // 6. 保存状态
            onProgress?.('🔄 飞书同步: 保存状态...');
            await this.state.save();

            // 附加停止原因
            const reason = this.stopReason(result);
            if (reason) result.errors.push(reason);

            const parts: string[] = [];
            if (result.pushed > 0) parts.push(`推送${result.pushed}`);
            if (result.pulled > 0) parts.push(`拉取${result.pulled}`);
            if (result.conflicted > 0) parts.push(`冲突${result.conflicted}`);
            if (result.skipped > 0) parts.push('跳过' + result.skipped);
            const summary = parts.length > 0 ? parts.join('/') : '无变更';
            onProgress?.(`✅ 飞书同步完成: ${summary}`);

            Logger.info('FeishuTaskSync', `Sync complete: pushed=${result.pushed}, pulled=${result.pulled}, conflicted=${result.conflicted}, skipped=${result.skipped}, errors=${result.errors.length}`);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            result.errors.push(msg);
            Logger.error('FeishuTaskSync', 'Sync failed', error);
            onProgress?.('❌ 飞书同步失败');
        }

        return result;
    }

    /**
     * 获取变更类型的中文标签
     */
    protected changeLabel(type: string): string {
        const labels: Record<string, string> = {
            'push-create': '推送新建',
            'push-update': '推送更新',
            'pull-create': '拉取新建',
            'pull-update': '拉取更新',
            'conflict': '解决冲突',
        };
        return labels[type] || type;
    }

    /**
     * 测试同步：仅同步截止时间最新的 N 条任务（默认 5 条）
     *
     * 仅处理按方向筛选且尚未匹配的任务，不执行冲突更新。
     * - 将 OB 中截止时间最新、且未同步过的任务推送到飞书
     * - 将飞书中截止时间最新、且未同步过的任务拉取到 OB
     */
    async testSync(limit: number = 5): Promise<SyncResult> {
        return this.exclusive(() => this.runTestSync(limit));
    }

    private async runTestSync(limit: number): Promise<SyncResult> {
        const result: SyncResult = { pushed: 0, pulled: 0, conflicted: 0, skipped: 0, errors: [], details: [] };
        const onProgress = this.options.onProgress;

        try {
            await this.state.load();

            // 1. 获取双方任务
            onProgress?.('🧪 测试同步: 获取飞书任务...');
            const feishuTasks = await this.fetchFeishuTasks();

            onProgress?.('🧪 测试同步: 获取本地任务...');
            const obsidianTasks = await this.fetchObsidianTasks(result);

            // 2. OB → 飞书：取截止时间最新、且未同步的任务（应用推送过滤）
            const matches = await this.reconcileTasks(feishuTasks, obsidianTasks, result, true);
            let obTasksCandidates = matches
                .filter(m => m.matchType === 'obsidian-only' && this.options.syncDirection !== 'import-only')
                .map(m => m.obsidianTask!)
                .filter(t => !t.feishuGuid && t.dueDate)
                .sort((a, b) => b.dueDate!.getTime() - a.dueDate!.getTime());
            if (this.options.pushFilter?.enabled) {
                obTasksCandidates = applyPushFilter(obTasksCandidates, this.options.pushFilter);
            }
            const obTasksToPush = obTasksCandidates.slice(0, limit);

            // 3. 飞书 → OB：取截止时间最新、且未同步的任务
            const feishuTasksToPull = matches
                .filter(m => m.matchType === 'feishu-only' && this.options.syncDirection !== 'export-only')
                .map(m => m.feishuTask!)
                .filter(t => isSelfTask(t, this.options))
                .filter(t => t.due?.timestamp && !this.state.getRecord(t.guid))
                .sort((a, b) => {
                    const timeA = parseInt(a.due?.timestamp || '0', 10);
                    const timeB = parseInt(b.due?.timestamp || '0', 10);
                    return timeB - timeA;
                })
                .slice(0, limit);

            Logger.info('FeishuTaskSync', `Test sync: push ${obTasksToPush.length}/${limit} OB tasks, pull ${feishuTasksToPull.length}/${limit} Feishu tasks`);

            // 4. 推送 OB → 飞书
            for (let i = 0; i < obTasksToPush.length; i++) {
                if (this.shouldStop(result)) break;
                const task = obTasksToPush[i];
                onProgress?.(`🧪 测试同步: 推送 OB→飞书 ${i + 1}/${obTasksToPush.length}`);
                try {
                    const skippedReason = await this.pushCreate(task, result);
                    result.details.push({
                        type: 'push-create',
                        label: '推送新建',
                        taskDescription: task.description || 'unknown',
                        success: !skippedReason,
                        skippedReason,
                    });
                } catch (error) {
                    const msg = `[push-create] "${task.description}": ${error instanceof Error ? error.message : String(error)}`;
                    result.errors.push(msg);
                    result.details.push({
                        type: 'push-create',
                        label: '推送新建',
                        taskDescription: task.description || 'unknown',
                        success: false,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    Logger.error('FeishuTaskSync', `Test sync push failed: ${msg}`, error);
                }
            }

            // 5. 拉取 飞书 → OB
            for (let i = 0; i < feishuTasksToPull.length; i++) {
                if (this.shouldStop(result)) break;
                const task = feishuTasksToPull[i];
                onProgress?.(`🧪 测试同步: 拉取 飞书→OB ${i + 1}/${feishuTasksToPull.length}`);
                try {
                    await this.pullCreate(task, result);
                    result.details.push({
                        type: 'pull-create',
                        label: '拉取新建',
                        taskDescription: task.summary || 'unknown',
                        success: true,
                    });
                } catch (error) {
                    const msg = `[pull-create] "${task.summary}": ${error instanceof Error ? error.message : String(error)}`;
                    result.errors.push(msg);
                    result.details.push({
                        type: 'pull-create',
                        label: '拉取新建',
                        taskDescription: task.summary || 'unknown',
                        success: false,
                        error: error instanceof Error ? error.message : String(error),
                    });
                    Logger.error('FeishuTaskSync', `Test sync pull failed: ${msg}`, error);
                }
            }

            // 7. 保存状态
            onProgress?.('🧪 测试同步: 保存状态...');
            await this.state.save();

            const reason = this.stopReason(result);
            if (reason) result.errors.push(reason);

            const parts: string[] = [];
            if (result.pushed > 0) parts.push(`推送${result.pushed}`);
            if (result.pulled > 0) parts.push(`拉取${result.pulled}`);
            if (result.skipped > 0) parts.push('跳过' + result.skipped);
            const summary = parts.length > 0 ? parts.join('/') : '无变更';
            onProgress?.(`✅ 测试同步完成: ${summary}`);

            Logger.info('FeishuTaskSync', `Test sync complete: pushed=${result.pushed}, pulled=${result.pulled}, errors=${result.errors.length}`);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            result.errors.push(msg);
            Logger.error('FeishuTaskSync', 'Test sync failed', error);
            onProgress?.('❌ 测试同步失败');
        }

        return result;
    }

    /** 检查是否应停止同步（手动中止或错误超限） */
    protected shouldStop(result: SyncResult): boolean {
        if (this.options.abortSignal?.aborted) return true;
        if (result.errors.length >= 5) return true;
        return false;
    }

    /** 生成停止原因描述 */
    protected stopReason(result: SyncResult): string | null {
        if (this.options.abortSignal?.aborted) return '同步已被用户手动停止';
        if (result.errors.length >= 5) return '错误次数超过 5 次，同步已自动停止';
        return null;
    }

    // ==================== 数据获取 ====================

    /**
     * 获取默认任务格式，取用户启用的第一个格式
     */
    private getDefaultFormat(): 'tasks' | 'dataview' {
        return this.options.enabledFormats?.[0] || 'tasks';
    }

    protected async fetchFeishuTasks(): Promise<FeishuTaskRaw[]> {
        // 返回全部飞书任务（用于 GUID 匹配，防止重复创建）
        // pull 操作的过滤在 planChanges 中按变更类型处理
        const allTasks = await this.provider.fetchAllFeishuTasks();
        Logger.info('FeishuTaskSync', `Fetched ${allTasks.length} Feishu tasks (all, for matching)`);
        return allTasks;
    }

    protected async fetchObsidianTasks(result: SyncResult): Promise<GCTask[]> {
        this.unreadable.clear();
        const tasks: GCTask[] = [];
        const files = this.app.vault.getMarkdownFiles();

        for (const file of files) {
            const fileCache = this.app.metadataCache.getFileCache(file);
            const listItems = fileCache?.listItems || [];
            if (listItems.length === 0) {
                this.unreadable.add(file.path);
                continue;
            }

            try {
                const fileTasks = await this.parseObsidianFile(file, listItems);
                tasks.push(...fileTasks);
            } catch (error) {
                this.unreadable.add(file.path);
                result.errors.push('Cannot read ' + file.path + ': ' + String(error));
            }
        }

        return tasks;
    }

    /**
     * 从单个文件解析任务
     */
    private async parseObsidianFile(file: TFile, listItems: ListItemCache[]): Promise<GCTask[]> {
        const content = await this.app.vault.read(file);
        const tasks = parseTasksFromFile(file, content, listItems, {
            enabledFormats: this.options.enabledFormats,
            globalTaskFilter: this.options.globalFilter,
            statuses: configuredStatuses(this.app),
        });
        const modified = file.stat?.mtime;
        if (modified) {
            for (const task of tasks) task.lastModified = new Date(modified);
        }
        return tasks;
    }

    // ==================== 任务匹配 ====================

    /** 本地完成时间出站值；历史已完成任务缺少 ✅ 时间时才使用当前时间。 */
    private toLocalCompletionTimestamp(task: GCTask): string {
        if (!task.completed) return '0';
        return toFeishuCompletionTime(task) ?? String(Date.now());
    }

    /**
     * 比较本地与远端完成状态及完成时间。
     *
     * 本地历史完成任务可能没有 completionDate；为避免用“现在”覆盖远端既有
     * 完成时间，这种情况在双方均完成时视为等价，后续远端变更会回填本地。
     */
    private isSameCompletion(task: GCTask, feishu: FeishuTaskRaw): boolean {
        const remoteCompleted = isFeishuCompleted(feishu);
        if (task.completed !== remoteCompleted) return false;
        if (!task.completed) return true;
        if (!task.completionDate) return true;

        const remoteCompletion = fromFeishuCompletedAt(feishu.completed_at);
        return !!remoteCompletion
            && normalizeLocalDate(task.completionDate, 'time').getTime()
                === remoteCompletion.getTime();
    }

    // ==================== 变更应用 ====================

    protected async applyChange(change: PendingChange, result: SyncResult): Promise<{ direction?: 'push' | 'pull' | 'merge'; skippedReason?: 'mixed-date-precision' | 'no-fields' | 'unsupported-action' | 'push-filter' }> {
        if ((change.type === 'push-update' || change.type === 'pull-update') && this.options.syncDirection !== 'import-only' && this.options.syncDirection !== 'export-only') {
            const remote = change.feishuTask!;
            const record = this.state.getRecord(remote.guid);
            if (record?.fields) return this.mergeConflictFields(remote, change.obsidianTask!, record, result, false);
        }
        switch (change.type) {
            case 'push-create':
                return { direction: 'push', skippedReason: await this.pushCreate(change.obsidianTask!, result) };
            case 'push-update':
                return { direction: 'push', skippedReason: await this.pushUpdate(change.feishuTask!, change.obsidianTask!, result) };
            case 'pull-create':
                await this.pullCreate(change.feishuTask!, result);
                return { direction: 'pull' };
            case 'pull-update':
                await this.pullUpdate(change.feishuTask!, change.obsidianTask!, result);
                return { direction: 'pull' };
            case 'conflict':
                return await this.resolveConflict(change, result);
            default:
                result.skipped++;
                return { skippedReason: 'unsupported-action' };
        }
    }

    /** 用已确认的出站或入站内容建立基线，单独记录写回后的位置。 */
    private syncRecord(linked: GCTask, updatedAt: string | undefined, sent = linked, remote?: FeishuTaskRaw): SyncRecord {
        return {
            fields: remote ? { version: 1, local: localFields(sent), remote: remoteFields(remote) } : undefined,
            exportedTitle: linked.feishuGuid ? undefined : linked.description,
            exportedTid: linked.feishuGuid ? undefined : linked.tid,
            lastSyncAt: new Date().toISOString(),
            obsidianTaskId: SyncStateManager.makeTaskId(linked.filePath, linked.lineNumber),
            feishuUpdatedAt: updatedAt || String(Date.now()),
            lastSyncedContent: hashTask(sent),
            feishuCompleted: sent.completed,
        };
    }

    protected initializeFieldBaselines(matches: readonly TaskMatch[], records: ReadonlyMap<string, SyncRecord>): void {
        for (const match of matches) {
            const local = match.obsidianTask;
            const remote = match.feishuTask;
            if (!local || !remote || match.matchType !== 'guid') continue;
            const record = records.get(remote.guid);
            if (!record || record.fields || record.pending || record.lastSyncedContent !== hashTask(local)
                || record.feishuUpdatedAt !== remote.updated_at || record.feishuCompleted !== isFeishuCompleted(remote)) continue;
            const localSnapshot = localFields(local);
            const remoteSnapshot = remoteFields(remote);
            if (toFeishuTaskPayload(local).summary !== remoteSnapshot.title
                || localSnapshot.start !== remoteSnapshot.start || localSnapshot.due !== remoteSnapshot.due
                || localSnapshot.completion !== remoteSnapshot.completion
                || mapObsidianToFeishuPriority(localSnapshot.priority) !== remoteSnapshot.priority) continue;
            this.state.setRecord(remote.guid, { ...record, fields: { version: 1, local: localSnapshot, remote: remoteSnapshot } });
        }
    }
    protected async reconcileTasks(remote: FeishuTaskRaw[], local: GCTask[], result: SyncResult, test = false): Promise<TaskMatch[]> {
        this.knownGuids = new Set(remote.map(task => task.guid));
        const blockedLocal = new Set<GCTask>();
        const blockedRemote = new Set<FeishuTaskRaw>();
        for (const key of this.state.getAllGuids()) {
            const record = this.state.getRecord(key)!;
            const pending = record.pending;
            if (!pending) continue;
            if (this.shouldStop(result)) return [];
            const records = new Map(this.state.getAllGuids().map(guid => [guid, this.state.getRecord(guid)!]));
            const recovery = planPendingRecovery(record, local, remote, records, this.options, test);
            if (recovery.status === 'rejected') {
                recovery.related.forEach(task => blockedLocal.add(task));
                recovery.targets.forEach(task => blockedRemote.add(task));
                result.errors.push(recovery.reason);
                continue;
            }
            const { task, target } = recovery;
            if (!task.feishuGuid && this.options.syncDirection !== 'export-only') {
                Object.assign(task, await this.writeGuidToObsidian(task, target.guid));
                result.pulled++;
                result.details.push({ type: 'pull-update', label: this.changeLabel('pull-update'),
                    taskDescription: task.description, success: true });
            }
            const recovered = this.syncRecord(task, target.updated_at);
            recovered.lastSyncedContent = record.lastSyncedContent;
            recovered.feishuCompleted = record.feishuCompleted;
            this.state.setRecord(target.guid, recovered);
            this.state.removeRecord(key);
        }
        const records = new Map(this.state.getAllGuids().map(guid => [guid, this.state.getRecord(guid)!]));
        const { matches, errors, missingLocal } = matchTasks(remote.filter(t => !blockedRemote.has(t)), local.filter(t => !blockedLocal.has(t)), records, this.unreadable, this.options);
        result.errors.push(...errors);
        for (const guid of missingLocal) this.state.setRecord(guid, { ...records.get(guid)!, missingLocal: true });
        if (this.options.syncDirection === 'import-only') return matches;

        const titles = new Set(remote.map(t => t.summary));
        const outbound = new Map<TaskMatch, string>();
        const collisions = new Set<string>();
        for (const match of matches) {
            if (match.matchType !== 'obsidian-only') continue;
            const title = toFeishuTaskPayload(match.obsidianTask!).summary ?? '';
            outbound.set(match, title);
            if (titles.has(title)) collisions.add(title);
            titles.add(title);
        }
        for (const title of collisions) result.errors.push('Ambiguous outbound title: ' + title);
        return matches.filter(match => {
            if (match.matchType === 'obsidian-only') return !collisions.has(outbound.get(match)!);
            return match.matchType !== 'feishu-only' || !collisions.has(match.feishuTask!.summary);
        });
    }

    private async verifyRemoteVersion(expected: FeishuTaskRaw): Promise<void> {
        const current = await this.provider.fetchFeishuTask(expected.guid);
        if (current.guid !== expected.guid || current.updated_at !== expected.updated_at
            || changedFields(remoteFields(expected), remoteFields(current)).length > 0) {
            throw new Error('Remote task changed during Feishu synchronization');
        }
        if (this.options.abortSignal?.aborted) throw new Error('Synchronization canceled before remote update');
    }
    private async pushCreate(task: GCTask, result: SyncResult): Promise<SyncResultDetail['skippedReason']> {
        if (hasMixedFeishuPrecision(task)) {
            result.skipped++;
            Logger.warn(
                'FeishuTaskSync',
                `Skip push-create because start/due precisions differ: ${task.filePath}:${task.lineNumber}`
            );
            return 'mixed-date-precision';
        }

        const payload = toFeishuTaskPayload(task);
        payload.completed_at = this.toLocalCompletionTimestamp(task);

        // 设置负责人为授权用户
        if (this.options.creatorOpenId) {
            payload.assignee = { id: this.options.creatorOpenId, type: 'open_id' };
        }

        Logger.info('FeishuTaskSync', `Push creating: "${task.description?.substring(0, 30)}" → tasklist=${this.options.tasklistGuid || 'default'}`);

        // 先持久化创建意图。响应或最后一次状态保存丢失时，可按实际出站信息核对。
        const key = 'pending:' + JSON.stringify([task.filePath, task.description]);
        const intent = this.syncRecord(task, '');
        intent.pending = {
            summary: payload.summary ?? '', start: payload.start?.timestamp, due: payload.due?.timestamp,
            startAllDay: payload.start?.is_all_day, dueAllDay: payload.due?.is_all_day,
            existingGuids: [...this.knownGuids],
        };
        this.state.setRecord(key, intent);
        try {
            await this.state.save();
        } catch (error) {
            this.state.removeRecord(key);
            throw error;
        }
        const remoteTask = await this.provider.createFeishuTask(payload, this.options.tasklistGuid).catch((error: unknown) => {
            if (error instanceof Error && 'creationRejected' in error && error.creationRejected === true) {
                this.state.removeRecord(key);
            }
            throw error;
        });
        this.knownGuids.add(remoteTask.guid);
        const linked = this.options.syncDirection === 'export-only'
            ? task : await this.writeGuidToObsidian(task, remoteTask.guid);
        this.state.setRecord(remoteTask.guid, this.syncRecord(linked, remoteTask.updated_at, task, remoteTask));
        this.state.removeRecord(key);
        result.pushed++;
        Logger.info('FeishuTaskSync', `Push created: ${task.description} → ${remoteTask.guid}`);
    }

    /** Push: Obsidian → 飞书 (更新) */
    private async pushUpdate(
        feishu: FeishuTaskRaw,
        task: GCTask,
        result: SyncResult
    ): Promise<SyncResultDetail['skippedReason']> {
        if (this.options.pushFilter?.enabled && !passesPushFilter(task, this.options.pushFilter)) {
            result.skipped++;
            return 'push-filter';
        }
        if (hasMixedFeishuPrecision(task)) {
            result.skipped++;
            Logger.warn(
                'FeishuTaskSync',
                `Skip push-update because start/due precisions differ: ${task.filePath}:${task.lineNumber}`
            );
            return 'mixed-date-precision';
        }

        // 更新时显式携带 null，才能清除远端开始/截止日期。
        const payload = toFeishuTaskPayload(task, { includeClearedDates: true });

        Logger.debug('FeishuTaskSync', `pushUpdate [${task.description || '?'}]`, {
            ob_dueDate: task.dueDate,
            ob_startDate: task.startDate,
            ob_completed: task.completed,
            payload_due: payload.due,
            payload_start: payload.start,
        });

        if (!this.isSameCompletion(task, feishu)) {
            payload.completed_at = this.toLocalCompletionTimestamp(task);
        }

        if (Object.keys(payload).length === 0) {
            this.state.setRecord(feishu.guid, this.syncRecord(task, feishu.updated_at));
            result.skipped++;
            return 'no-fields';
        }

        await this.verifyRemoteVersion(feishu);
        const remoteTask = await this.provider.updateFeishuTask(feishu.guid, payload);

        this.state.setRecord(feishu.guid, this.syncRecord(task, remoteTask.updated_at, task, remoteTask));

        result.pushed++;
        Logger.info('FeishuTaskSync', `Push updated: ${task.description}`);
    }

    /** Pull: 飞书 → Obsidian (新建) */
    private async pullCreate(feishu: FeishuTaskRaw, result: SyncResult): Promise<void> {
        const updates = fromFeishuTask({
            task_guid: feishu.guid,
            summary: feishu.summary,
            description: feishu.description,
            completed: isFeishuCompleted(feishu),
            completed_at: feishu.completed_at,
            due_time: feishu.due,
            start_time: feishu.start,
            priority: feishu.priority,
        });

        const line = this.buildTaskLine(updates);
        const file = await this.getOrCreateTargetFile();

        let createdTask: GCTask | undefined;
        await this.app.vault.process(file, (content: string) => {
            const newline = content.includes('\r\n') ? '\r\n' : '\n';
            const next = content + (content && !content.endsWith('\n') ? newline : '') + line + newline;
            const lines = next.split('\n');
            const inserted = lines.length - 2;
            for (const index of taskBodyLines(lines)) {
                if (index === inserted) {
                    createdTask = parseSingleTaskLine(lines[index], file.path, file.basename, index + 1,
                        this.options.enabledFormats, this.options.globalFilter, configuredStatuses(this.app)) ?? undefined;
                    if (createdTask?.feishuGuid !== feishu.guid) throw new Error('Invalid imported task');
                    return next;
                }
                if (lines[index].includes(feishu.guid) && parseSingleTaskLine(lines[index], file.path)?.feishuGuid === feishu.guid) {
                    throw new Error('Feishu GUID already present in target file: ' + feishu.guid);
                }
            }
            throw new Error('Cannot append a task inside a code fence');
        });

        // 基于写回后的真实任务行记录行号和内容哈希，避免序列化差异造成下一轮伪变更。
        if (!createdTask) throw new Error('Missing imported task receipt');
        this.state.setRecord(feishu.guid, this.syncRecord(createdTask, feishu.updated_at, createdTask, feishu));

        result.pulled++;
        Logger.info('FeishuTaskSync', `Pull created: ${feishu.summary}`);
    }

    /** Pull: 飞书 → Obsidian (更新) */
    private async pullUpdate(
        feishu: FeishuTaskRaw,
        task: GCTask,
        result: SyncResult
    ): Promise<void> {
        const updates = fromFeishuTask({
            task_guid: feishu.guid,
            summary: feishu.summary,
            description: feishu.description,
            completed: isFeishuCompleted(feishu),
            completed_at: feishu.completed_at,
            due_time: feishu.due,
            start_time: feishu.start,
            priority: feishu.priority,
        });

        Logger.debug('FeishuTaskSync', 'pullUpdate', {
            task: feishu.summary,
            feishu_due: feishu.due,
            updates_dueDate: updates.dueDate?.toISOString(),
            updates_precision: updates.datePrecision,
            ob_dueDate_before: task.dueDate?.toISOString(),
            ob_precision_before: task.datePrecision,
        });

        const updatedTask = await this.updateObsidianTaskLine(task, updates);
        this.state.setRecord(feishu.guid, this.syncRecord(updatedTask, feishu.updated_at, updatedTask, feishu));

        result.pulled++;
        Logger.info('FeishuTaskSync', `Pull updated: ${feishu.summary}`);
    }

    /** 处理冲突，返回解决方向 */
    private async resolveConflict(change: PendingChange, result: SyncResult): Promise<{ direction: 'push' | 'pull' | 'merge'; skippedReason?: 'mixed-date-precision' | 'no-fields' | 'unsupported-action' | 'push-filter' }> {
        const { feishuTask: feishu, obsidianTask: task } = change;
        if (!feishu || !task) throw new Error('Incomplete conflict');

        const record = this.state.getRecord(feishu.guid);
        if (record?.fields) return this.mergeConflictFields(feishu, task, record, result);
        let resolution: 'push' | 'pull' = 'push';
        let skippedReason: SyncResultDetail['skippedReason'];

        switch (this.options.conflictStrategy) {
            case 'local-win':
                skippedReason = await this.pushUpdate(feishu, task, result);
                resolution = 'push';
                break;
            case 'remote-win':
                await this.pullUpdate(feishu, task, result);
                resolution = 'pull';
                break;
            case 'newest-win':
            default: {
                const feishuTime = Number(feishu.updated_at);
                const localTime = task.lastModified?.getTime() ?? 0;
                const lastSync = Date.parse(this.state.getRecord(feishu.guid)?.lastSyncAt ?? '');
                if (!Number.isFinite(feishuTime) || !Number.isFinite(localTime) ||
                    !(lastSync > 0 && feishuTime > lastSync && localTime > lastSync) || feishuTime === localTime) {
                    throw new Error('Cannot determine the newer task. Check timestamps or choose a conflict strategy.');
                }
                if (feishuTime > localTime) {
                    await this.pullUpdate(feishu, task, result);
                    resolution = 'pull';
                } else {
                    skippedReason = await this.pushUpdate(feishu, task, result);
                    resolution = 'push';
                }
                break;
            }
        }

        if (skippedReason) return { direction: resolution, skippedReason };
        result.conflicted++;
        Logger.info('FeishuTaskSync', `Conflict resolved via ${this.options.conflictStrategy} (${resolution}): ${task.description}`);
        return { direction: resolution };
    }

    private conflictDirection(feishu: FeishuTaskRaw, task: GCTask, record: SyncRecord): 'push' | 'pull' {
        if (this.options.conflictStrategy === 'local-win') return 'push';
        if (this.options.conflictStrategy === 'remote-win') return 'pull';
        const remote = Number(feishu.updated_at);
        const local = task.lastModified?.getTime() ?? 0;
        const last = Date.parse(record.lastSyncAt);
        if (!Number.isFinite(remote) || !Number.isFinite(local) || !(last > 0 && remote > last && local > last) || remote === local) {
            throw new Error('Cannot determine the newer task. Check timestamps or choose a conflict strategy.');
        }
        return remote > local ? 'pull' : 'push';
    }

    /** Merge independent changes against each side's last confirmed field snapshot. */
    private async mergeConflictFields(
        feishu: FeishuTaskRaw, task: GCTask, record: SyncRecord, result: SyncResult, countConflict = true,
    ): Promise<{ direction: 'push' | 'pull' | 'merge'; skippedReason?: SyncResultDetail['skippedReason'] }> {
        const baseline = record.fields!;
        const local = localFields(task);
        const remote = remoteFields(feishu);
        const outbound = toFeishuTaskPayload(task, { includeClearedDates: true });
        const localChanges = changedFields(baseline.local, local);
        const remoteChanges = changedFields(baseline.remote, remote);
        const push: (keyof FieldSnapshot)[] = [];
        const pull: (keyof FieldSnapshot)[] = [];
        const fields = new Set([...localChanges, ...remoteChanges]);
        for (const field of fields) {
            const both = localChanges.includes(field) && remoteChanges.includes(field);
            if (both) {
                const equivalent = field === 'title' ? outbound.summary === remote.title
                    : field === 'priority' ? mapObsidianToFeishuPriority(local.priority) === remote.priority
                    : local[field] === remote[field];
                if (equivalent) continue;
                (this.conflictDirection(feishu, task, record) === 'push' ? push : pull).push(field);
            } else {
                (localChanges.includes(field) ? push : pull).push(field);
            }
        }
        const direction = push.length && pull.length ? 'merge' : pull.length ? 'pull' : 'push';
        if (push.length && this.options.pushFilter?.enabled && !passesPushFilter(task, this.options.pushFilter)) {
            result.skipped++;
            return { direction, skippedReason: 'push-filter' };
        }
        const payload: FeishuTaskPayload = {};
        const patch: GCTaskUpdates = {};
        const incoming = fromFeishuTask({
            task_guid: feishu.guid, summary: feishu.summary, completed: isFeishuCompleted(feishu),
            completed_at: feishu.completed_at, due_time: feishu.due, start_time: feishu.start, priority: feishu.priority,
        });
        for (const field of push) {
            switch (field) {
                case 'title': payload.summary = outbound.summary; break;
                case 'start': payload.start = outbound.start; break;
                case 'due': payload.due = outbound.due; break;
                case 'completion': payload.completed_at = this.toLocalCompletionTimestamp(task); break;
                case 'priority': payload.priority = mapObsidianToFeishuPriority(local.priority); break;
            }
        }
        for (const field of pull) {
            switch (field) {
                case 'title': patch.description = incoming.description; break;
                case 'start':
                    patch.startDate = incoming.startDate;
                    patch.datePrecision = { ...patch.datePrecision, startDate: incoming.datePrecision?.startDate };
                    break;
                case 'due':
                    patch.dueDate = incoming.dueDate;
                    patch.datePrecision = { ...patch.datePrecision, dueDate: incoming.datePrecision?.dueDate };
                    break;
                case 'completion':
                    patch.completed = incoming.completed;
                    patch.completionDate = incoming.completionDate;
                    patch.datePrecision = { ...patch.datePrecision, completionDate: incoming.datePrecision?.completionDate };
                    break;
                case 'priority': patch.priority = mapFeishuToObsidianPriority(remote.priority); break;
            }
        }
        const start = push.includes('start') ? outbound.start : feishu.start;
        const due = push.includes('due') ? outbound.due : feishu.due;
        if (start && due && start.is_all_day !== due.is_all_day) {
            result.skipped++;
            return { direction, skippedReason: 'mixed-date-precision' };
        }
        let confirmedRemote = feishu;
        let confirmedLocal = task;
        // After the first side succeeds, checkpoint only the confirmed groups. A restart
        // can still detect the other side using the pre-merge version and field baseline.
        if (push.length) {
            await this.verifyRemoteVersion(feishu);
            confirmedRemote = await this.provider.updateFeishuTask(feishu.guid, payload);
            result.pushed++;
            const nextRemote = remoteFields(confirmedRemote);
            const partial = { ...record, fields: { version: 1 as const, local: { ...baseline.local }, remote: { ...baseline.remote } } };
            for (const field of push) {
                Object.assign(partial.fields.local, { [field]: local[field] });
                Object.assign(partial.fields.remote, { [field]: nextRemote[field] });
            }
            this.state.setRecord(feishu.guid, partial);
            await this.state.save();
        }
        if (pull.length) {
            if (this.options.abortSignal?.aborted) throw new Error('Synchronization canceled before remaining merge write');
            confirmedLocal = await this.updateObsidianTaskLine(task, patch);
            result.pulled++;
        }
        this.state.setRecord(feishu.guid, this.syncRecord(confirmedLocal, confirmedRemote.updated_at, confirmedLocal, confirmedRemote));
        if (!push.length && !pull.length) {
            result.skipped++;
            return { direction, skippedReason: 'no-fields' };
        }
        if (countConflict) result.conflicted++;
        return { direction };
    }
    // ==================== Obsidian 文件操作 ====================

    /**
     * 生成任务行文本（含列表标记）
     *
     * serializeTask 只返回 "[ ] 内容" 部分，需补上 "- " 列表前缀。
     */
    private buildTaskLine(updates: GCTaskUpdates): string {
        const mockTask: GCTask = {
            filePath: '',
            fileName: '',
            lineNumber: 0,
            content: updates.description || '',
            description: updates.description || '',
            completed: updates.completed || false,
            priority: updates.priority || 'normal',
            dueDate: updates.dueDate ?? undefined,
            startDate: updates.startDate ?? undefined,
            completionDate: updates.completionDate ?? undefined,
            feishuGuid: updates.feishuGuid ?? undefined,
            datePrecision: updates.datePrecision,
        };

        const taskUpdates: TaskUpdates = {
            completed: updates.completed,
            content: updates.description,
            feishuGuid: updates.feishuGuid,
            dueDate: updates.dueDate,
            startDate: updates.startDate,
            completionDate: updates.completionDate,
            priority: updates.priority as Priority,
            datePrecision: updates.datePrecision,
        };

        // serializeTask 返回 "[ ] 内容"，需要补上 "- " 列表标记
        const taskContent = serializeTask(this.app, mockTask, taskUpdates, this.getDefaultFormat());
        return `- ${taskContent}`;
    }

    /**
     * 更新 Obsidian 文件中的单行任务。
     *
     * 统一走 updateTaskProperties，复用行漂移校验、文件写锁和未知字段保留；
     * 以原子写回返回的真实任务作为同步状态的内容基线。
     */
    private async updateObsidianTaskLine(
        task: GCTask,
        updates: GCTaskUpdates
    ): Promise<GCTask> {
        const taskUpdates = this.toTaskUpdates(task, updates);
        return updateTaskProperties(this.app, task, taskUpdates, this.options.enabledFormats, latest => {
            if (latest.feishuGuid !== task.feishuGuid || latest.tid !== task.tid || hashTask(latest) !== hashTask(task)) {
                throw new Error('Task changed during Feishu synchronization');
            }
            return { updates: this.toTaskUpdates(latest, updates) };
        });
    }

    private toTaskUpdates(task: GCTask, updates: GCTaskUpdates): TaskUpdates {
        const taskUpdates: TaskUpdates = {
            completed: updates.completed,
            content: updates.description,
            feishuGuid: updates.feishuGuid,
            dueDate: updates.dueDate,
            startDate: updates.startDate,
            completionDate: updates.completionDate,
            priority: updates.priority as Priority,
            datePrecision: this.mergeDatePrecision(task, updates),
        };

        if (updates.completed !== undefined) {
            taskUpdates.status = updates.completed ? 'done' : 'todo';
        }

        return taskUpdates;
    }

    /**
     * 逐字段合并日期精度；日期被清除时同步移除对应精度，避免半更新覆盖整个 map。
     */
    private mergeDatePrecision(
        task: GCTask,
        updates: GCTaskUpdates
    ): TaskUpdates['datePrecision'] {
        const merged: NonNullable<TaskUpdates['datePrecision']> = {
            ...task.datePrecision,
        };

        if (updates.startDate !== undefined) {
            if (updates.startDate) {
                merged.startDate = updates.datePrecision?.startDate || 'day';
            } else {
                delete merged.startDate;
            }
        }

        if (updates.dueDate !== undefined) {
            if (updates.dueDate) {
                merged.dueDate = updates.datePrecision?.dueDate || 'day';
            } else {
                delete merged.dueDate;
            }
        }

        if (updates.completionDate !== undefined) {
            if (updates.completionDate) {
                merged.completionDate = updates.datePrecision?.completionDate || 'time';
            } else {
                delete merged.completionDate;
            }
        }

        return Object.keys(merged).length > 0 ? merged : undefined;
    }

    /**
     * 将飞书 GUID 写回 Obsidian 任务行
     *
     * 在 push-create 后调用，将飞书返回的 GUID 写入对应任务行。
     */
    private async writeGuidToObsidian(task: GCTask, guid: string): Promise<GCTask> {
        Logger.info('FeishuTaskSync', `Writing GUID ${guid} to ${task.filePath}:${task.lineNumber} "${task.description?.substring(0, 30)}"`);
        const updatedTask = await updateTaskProperties(this.app, task, {}, this.options.enabledFormats, latest => {
            if (latest.tid !== task.tid || (latest.feishuGuid && latest.feishuGuid !== guid)) {
                throw new Error('Task identity changed during export');
            }
            return { updates: { feishuGuid: guid } };
        });
        Logger.info('FeishuTaskSync', `GUID written successfully: ${guid}`);
        return updatedTask;
    }

    /**
     * 获取新任务的目标文件
     */
    private async getOrCreateTargetFile(): Promise<TFile> {
        const path = this.options.targetFile || 'gantt-calendar-feishu-sync.md';
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFile) return file;

        // 确保父文件夹存在（支持子目录路径如 Projects/feishu-tasks.md）
        const parentPath = path.includes('/') ? path.substring(0, path.lastIndexOf('/')) : '';
        if (parentPath && !this.app.vault.getAbstractFileByPath(parentPath)) {
            await this.app.vault.createFolder(parentPath);
        }

        // 自动创建目标文件
        await this.app.vault.create(path, '');
        const created = this.app.vault.getAbstractFileByPath(path);
        if (created instanceof TFile) return created;

        throw new Error(`Failed to create target file: ${path}`);
    }

    private getTargetFile(): TFile {
        const path = this.options.targetFile || 'gantt-calendar-feishu-sync.md';
        const file = this.app.vault.getAbstractFileByPath(path);
        if (file instanceof TFile) return file;

        throw new Error(`Target file not found: ${path}. Please create it first.`);
    }
}
