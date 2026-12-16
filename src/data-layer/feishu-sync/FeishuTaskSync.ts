/**
 * 飞书任务双向同步引擎
 *
 * 实现 Obsidian ↔ 飞书任务的自动匹配、变更检测和双向同步。
 *
 * 核心流程: fetch → match → detect → apply
 */

import { App, TFile } from 'obsidian';
import type { ListItemCache } from 'obsidian';
import type { GCTask } from '../../types';
import type { FeishuTaskRaw } from '../sources/api/providers/feishu/FeishuTypes';
import type { FeishuProvider } from '../sources/api/providers/FeishuProvider';
import { SyncStateManager, SyncRecord } from './syncState';
import {
    fromFeishuCompletedAt,
    hasMixedFeishuPrecision,
    isSameFeishuTime,
    normalizeLocalDate,
    normalizePrecision,
} from './feishuTimeCodec';
import {
    fromFeishuTask,
    GCTaskUpdates,
    toFeishuCompletionTime,
    toFeishuTaskPayload,
} from './taskMapper';
import { configuredStatuses } from '../../tasks/taskStatus';
import { taskBodyLines } from '../../tasks/taskParser/step1';
import { parseSingleTaskLine, parseTasksFromFile } from '../../tasks/taskParser/main';
import { serializeTask, TaskUpdates } from '../../tasks/taskSerializer';
import { updateTaskProperties } from '../../tasks/taskUpdater';
import { Logger } from '../../utils/logger';
import { PushFilterConfig, applyPushFilter, passesPushFilter } from '../../utils/taskFilter';
import type { Priority } from '../types';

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
    /** 错误信息（仅在失败时有值） */
    error?: string;
    /** 冲突解决方向（仅 type 为 conflict 时有值） */
    conflictResolution?: 'push' | 'pull';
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

/** 任务匹配对 */
interface TaskMatch {
    feishuTask?: FeishuTaskRaw;
    obsidianTask?: GCTask;
    /** 匹配类型 */
    matchType: 'guid' | 'title' | 'feishu-only' | 'obsidian-only' | 'orphaned';
}

/** 单条变更 */
interface PendingChange {
    type: 'push-create' | 'push-update' | 'pull-create' | 'pull-update' | 'conflict';
    feishuTask?: FeishuTaskRaw;
    obsidianTask?: GCTask;
}

// ==================== 同步引擎 ====================

export class FeishuTaskSync {
    private app: App;
    private provider: FeishuProvider;
    private state: SyncStateManager;
    private options: FeishuSyncOptions;
    private knownGuids = new Set<string>();

    private readonly unreadable = new Set<string>();

    private exportPath(record: SyncRecord): string {
        return record.obsidianTaskId.slice(0, record.obsidianTaskId.lastIndexOf(':'));
    }

    private exportCandidates(record: SyncRecord, tasks: GCTask[]): GCTask[] {
        const path = this.exportPath(record);
        return tasks.filter(t => t.filePath === path && t.description === record.exportedTitle);
    }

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
    private static readonly activeVaults = new WeakSet<App['vault']>();

    private async exclusive(run: () => Promise<SyncResult>): Promise<SyncResult> {
        const { vault } = this.app;
        if (FeishuTaskSync.activeVaults.has(vault)) {
            return { pushed: 0, pulled: 0, conflicted: 0, skipped: 1, errors: [], details: [] };
        }
        FeishuTaskSync.activeVaults.add(vault);
        try {
            return await run();
        } finally {
            FeishuTaskSync.activeVaults.delete(vault);
        }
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
            const changes = this.detectChanges(matches);

            Logger.info('FeishuTaskSync', `Detected ${changes.length} pending changes`);

            // 应用推送过滤（仅限制 push-create 和 push-update）
            if (this.options.pushFilter?.enabled) {
                const before = changes.length;
                this.filterPushChanges(changes);
                Logger.info('FeishuTaskSync', `Push filter: ${before} → ${changes.length} changes (filtered ${before - changes.length})`);
            }

            // 4. 应用变更
            const total = changes.length;
            for (let i = 0; i < changes.length; i++) {
                if (this.shouldStop(result)) break;
                const change = changes[i];
                onProgress?.(`🔄 飞书同步: ${this.changeLabel(change.type)} ${i + 1}/${total}`);
                try {
                    const direction = await this.applyChange(change, result);
                    const taskDesc = change.obsidianTask?.description || change.feishuTask?.summary || 'unknown';
                    const isConflict = change.type === 'conflict';
                    result.details.push({
                        type: change.type,
                        label: isConflict
                            ? (direction === 'pull' ? '拉取更新' : '推送更新')
                            : this.changeLabel(change.type),
                        taskDescription: taskDesc,
                        success: true,
                        conflictResolution: isConflict ? direction : undefined,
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
    private changeLabel(type: string): string {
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
                .filter(t => this.isSelfTask(t))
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
                    await this.pushCreate(task, result);
                    result.details.push({
                        type: 'push-create',
                        label: '推送新建',
                        taskDescription: task.description || 'unknown',
                        success: true,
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
    private shouldStop(result: SyncResult): boolean {
        if (this.options.abortSignal?.aborted) return true;
        if (result.errors.length >= 5) return true;
        return false;
    }

    /** 生成停止原因描述 */
    private stopReason(result: SyncResult): string | null {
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

    private async fetchFeishuTasks(): Promise<FeishuTaskRaw[]> {
        // 返回全部飞书任务（用于 GUID 匹配，防止重复创建）
        // pull 操作的过滤在 detectChanges 中按变更类型处理
        const allTasks = await this.provider.fetchAllFeishuTasks();
        Logger.info('FeishuTaskSync', `Fetched ${allTasks.length} Feishu tasks (all, for matching)`);
        return allTasks;
    }

    private async fetchObsidianTasks(result: SyncResult): Promise<GCTask[]> {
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

    /**
     * 匹配飞书任务与 Obsidian 任务
     *
     * 匹配优先级:
     * 1. GUID 精确匹配: feishuTask.guid === obsidianTask.feishuGuid
     * 2. 只导出关联，或两端均唯一的完整标题
     * 3. 未匹配的各自归类为单侧任务
     */
    private matchTasks(feishuTasks: FeishuTaskRaw[], obsidianTasks: GCTask[], result: SyncResult): TaskMatch[] {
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
        for (const guid of this.state.getAllGuids()) {
            const record = this.state.getRecord(guid)!;
            if (record.pending || record.exportedTitle === undefined || obsidianByGuid.has(guid)) continue;
            const candidates = this.exportCandidates(record, byTitle.get(record.exportedTitle) ?? []);
            if (candidates.length === 0) {
                if (!this.unreadable.has(this.exportPath(record))) record.missingLocal = true;
                continue;
            }
            const [candidate] = candidates;
            if (candidates.length !== 1 || matchedObsidian.has(candidate) ||
                candidate.tid !== record.exportedTid || (record.missingLocal && !record.exportedTid)) {
                result.errors.push('Ambiguous export match: ' + record.exportedTitle);
                for (const item of candidates) matchedObsidian.add(item);
                for (const [id, item] of exported) {
                    if (candidates.includes(item)) exported.delete(id);
                }
                continue;
            }
            exported.set(guid, candidates[0]);
            matchedObsidian.add(candidates[0]);
        }

        Logger.info('FeishuTaskSync', `Match: ${feishuTasks.length} feishu, ${obsidianTasks.length} obsidian, ${obsidianByGuid.size} with GUID`);

        const remoteTitles = new Map<string, number>();
        for (const remote of feishuTasks) {
            if (this.state.getRecord(remote.guid) || obsidianByGuid.has(remote.guid) || !this.isSelfTask(remote)) continue;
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
            const record = this.state.getRecord(feishu.guid);
            if (record) {
                const local = exported.get(feishu.guid);
                if (local) matches.push({ feishuTask: feishu, obsidianTask: local, matchType: 'guid' });
                continue;
            }
            if (!this.isSelfTask(feishu)) continue;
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

        if (this.options.syncDirection === 'export-only') {
            const seen = new Set<string>();
            for (const match of matches) {
                if (match.matchType !== 'obsidian-only') continue;
                const task = match.obsidianTask!;
                const key = JSON.stringify([task.filePath, task.description]);
                if (seen.has(key)) throw new Error('Ambiguous export match: ' + task.description);
                seen.add(key);
            }
        }
        return matches;
    }

    /**
     * 判断飞书任务是否属于当前用户（用于过滤 pull 操作）
     */
    private isSelfTask(feishu: FeishuTaskRaw): boolean {
        const selfIds = [this.options.creatorOpenId, this.options.creatorUserId].filter(Boolean);
        if (selfIds.length === 0) return true; // 未配置用户信息时不过滤
        const assigneeId = feishu.assignee?.id;
        return !!assigneeId && selfIds.includes(assigneeId);
    }


    // ==================== 变更检测 ====================

    /**
     * 检测每个匹配对需要的变更
     */
    private detectChanges(matches: TaskMatch[]): PendingChange[] {
        const changes: PendingChange[] = [];

        for (const match of matches) {
            let change: PendingChange | null = null;

            switch (match.matchType) {
                case 'guid':
                case 'title':
                    change = this.detectMatchedChange(match);
                    break;
                case 'feishu-only':
                    // 仅拉取当前用户的任务，跳过他人的任务
                    if (match.feishuTask && !this.isSelfTask(match.feishuTask)) {
                        break;
                    }
                    change = { type: 'pull-create', feishuTask: match.feishuTask };
                    break;
                case 'orphaned':
                    // 远端缺失也可能是列表权限变化。保留 GUID，避免下轮重新推送。
                    break;
                case 'obsidian-only':
                    if (match.obsidianTask) {
                        change = { type: 'push-create', obsidianTask: match.obsidianTask };
                    }
                    break;
            }

            if (change) {
                if (this.options.syncDirection === 'import-only' && change.type.startsWith('push')) continue;
                if (this.options.syncDirection === 'export-only' && change.type.startsWith('pull')) continue;
                changes.push(change);
            }
        }

        return changes;
    }

    /**
     * 检测已匹配任务的变更方向
     */
    private detectMatchedChange(match: TaskMatch): PendingChange | null {
        const feishu = match.feishuTask!;
        const obsidian = match.obsidianTask!;
        const guid = feishu.guid;

        const record = this.state.getRecord(guid);

        if (!record) {
            // 首次导出只有 GUID 一致才允许覆盖已有远端任务。
            if (this.options.syncDirection === 'export-only') {
                if (match.matchType !== 'guid') throw new Error('Unconfirmed export match: ' + feishu.summary);
                return { type: 'push-update', feishuTask: feishu, obsidianTask: obsidian };
            }
            return { type: 'pull-update', feishuTask: feishu, obsidianTask: obsidian };
        }

        const timeMismatch = this.hasTimePrecisionMismatch(feishu, obsidian);
        const obsidianChanged = this.hasObsidianChanged(obsidian, record);

        // timeMismatch 只在 OB 未变更时触发 pull（OB 变更时用户意图优先）
        const feishuChanged = feishu.updated_at !== record.feishuUpdatedAt
            || this.isFeishuCompleted(feishu) !== record.feishuCompleted
            || (timeMismatch && !obsidianChanged);

        Logger.debug('FeishuTaskSync', `detectMatchedChange [${feishu.summary || obsidian.description || '?'}]`, {
            feishu_due: feishu.due ? { ts: feishu.due.timestamp, allDay: feishu.due.is_all_day } : null,
            ob_dueDate: obsidian.dueDate?.toISOString(),
            ob_precision: obsidian.datePrecision,
            feishu_update_time: feishu.updated_at,
            stored_update_time: record.feishuUpdatedAt,
            update_time_match: feishu.updated_at === record.feishuUpdatedAt,
            completed_changed: this.isFeishuCompleted(feishu) !== record.feishuCompleted,
            timeMismatch,
            feishuChanged,
            obsidianChanged,
        });

        if (feishuChanged && obsidianChanged) {
            if (this.options.syncDirection === 'import-only') return { type: 'pull-update', feishuTask: feishu, obsidianTask: obsidian };
            if (this.options.syncDirection === 'export-only') return { type: 'push-update', feishuTask: feishu, obsidianTask: obsidian };
            return { type: 'conflict', feishuTask: feishu, obsidianTask: obsidian };
        } else if (feishuChanged) {
            return { type: 'pull-update', feishuTask: feishu, obsidianTask: obsidian };
        } else if (obsidianChanged) {
            return { type: 'push-update', feishuTask: feishu, obsidianTask: obsidian };
        }

        // 无变更，跳过
        return null;
    }

    /**
     * 判断 Obsidian 任务是否变更（比较内容哈希）
     */
    private hasObsidianChanged(task: GCTask, record: SyncRecord): boolean {
        const currentHash = this.hashTask(task);
        return currentHash !== record.lastSyncedContent;
    }

    /**
     * 计算任务关键字段的内容哈希。
     *
     * v2 哈希纳入开始/截止/完成时间与逐字段日期精度；定时任务按分钟归一化，
     * 全天任务按本地日历日午夜归一化，避免飞书秒级数据造成循环同步。
     */
    private hashTask(task: GCTask): string {
        const startDate = this.normalizedDateKey(task.startDate, task.datePrecision?.startDate);
        const dueDate = this.normalizedDateKey(task.dueDate, task.datePrecision?.dueDate);
        const completionDate = this.normalizedDateKey(task.completionDate, task.datePrecision?.completionDate);
        const precision = [
            normalizePrecision(task.datePrecision?.startDate),
            normalizePrecision(task.datePrecision?.dueDate),
            normalizePrecision(task.datePrecision?.completionDate),
        ].join('/');

        const parts = [
            'v2',
            task.description || '',
            task.completed ? '1' : '0',
            task.priority || 'normal',
            startDate,
            dueDate,
            completionDate,
            precision,
        ];
        return parts.join('|');
    }

    private normalizedDateKey(
        date: Date | undefined,
        precision: 'day' | 'time' | undefined
    ): string {
        if (!date) return '0';
        return String(normalizeLocalDate(date, normalizePrecision(precision)).getTime());
    }

    /**
     * 判断飞书任务是否实际完成
     *
     * feishu.completed 可能为 undefined（v2 API 不一定返回），
     * 因此同时检查 completed_at 字段：非零值表示已完成。
     */
    private isFeishuCompleted(feishu: FeishuTaskRaw): boolean {
        return feishu.completed === true
            || (feishu.completed_at != null && feishu.completed_at !== '0');
    }

    /**
     * 检测飞书与 OB 任务的日期值或时间精度是否不一致。
     *
     * 比较是双向的：本地 day ↔ 远端 timed、本地 timed ↔ 远端 all-day、
     * 以及同一精度下的时间值差异都会被发现。秒级差异按本地分钟精度忽略。
     */
    private hasTimePrecisionMismatch(feishu: FeishuTaskRaw, obsidian: GCTask): boolean {
        const dueMismatch = !isSameFeishuTime(obsidian.dueDate, obsidian.datePrecision?.dueDate, feishu.due);
        const startMismatch = !isSameFeishuTime(obsidian.startDate, obsidian.datePrecision?.startDate, feishu.start);

        Logger.debug('FeishuTaskSync', `hasTimePrecisionMismatch [${feishu.summary || obsidian.description || '?'}]`, {
            feishu_due: feishu.due,
            feishu_start: feishu.start,
            ob_dueDate: obsidian.dueDate,
            ob_startDate: obsidian.startDate,
            ob_datePrecision: obsidian.datePrecision,
            dueMismatch,
            startMismatch,
        });

        return dueMismatch || startMismatch;
    }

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
        const remoteCompleted = this.isFeishuCompleted(feishu);
        if (task.completed !== remoteCompleted) return false;
        if (!task.completed) return true;
        if (!task.completionDate) return true;

        const remoteCompletion = fromFeishuCompletedAt(feishu.completed_at);
        return !!remoteCompletion
            && normalizeLocalDate(task.completionDate, 'time').getTime()
                === remoteCompletion.getTime();
    }

    /**
     * 对 push-create / push-update 变更应用推送过滤
     * pull 方向变更始终保留，不受过滤影响
     */
    private filterPushChanges(changes: PendingChange[]): void {
        const filter = this.options.pushFilter;
        if (!filter?.enabled) return;

        // 仅过滤 push-create（入池），push-update（已在池中）不受过滤限制
        for (let i = changes.length - 1; i >= 0; i--) {
            const change = changes[i];
            if (change.type === 'push-create') {
                const task = change.obsidianTask!;
                if (!passesPushFilter(task, filter)) {
                    changes.splice(i, 1);
                }
            }
        }
    }

    // ==================== 变更应用 ====================

    private async applyChange(change: PendingChange, result: SyncResult): Promise<'push' | 'pull' | undefined> {
        switch (change.type) {
            case 'push-create':
                await this.pushCreate(change.obsidianTask!, result);
                return 'push';
            case 'push-update':
                await this.pushUpdate(change.feishuTask!, change.obsidianTask!, result);
                return 'push';
            case 'pull-create':
                await this.pullCreate(change.feishuTask!, result);
                return 'pull';
            case 'pull-update':
                await this.pullUpdate(change.feishuTask!, change.obsidianTask!, result);
                return 'pull';
            case 'conflict':
                return await this.resolveConflict(change, result);
            default:
                result.skipped++;
                return undefined;
        }
    }

    /** 用已确认的出站或入站内容建立基线，单独记录写回后的位置。 */
    private syncRecord(linked: GCTask, updatedAt: string | undefined, sent = linked): SyncRecord {
        return {
            exportedTitle: linked.feishuGuid ? undefined : linked.description,
            exportedTid: linked.feishuGuid ? undefined : linked.tid,
            lastSyncAt: new Date().toISOString(),
            obsidianTaskId: SyncStateManager.makeTaskId(linked.filePath, linked.lineNumber),
            feishuUpdatedAt: updatedAt || String(Date.now()),
            lastSyncedContent: this.hashTask(sent),
            feishuCompleted: sent.completed,
        };
    }

    private async reconcileTasks(remote: FeishuTaskRaw[], local: GCTask[], result: SyncResult, test = false): Promise<TaskMatch[]> {
        this.knownGuids = new Set(remote.map(task => task.guid));
        const blockedLocal = new Set<GCTask>();
        const blockedRemote = new Set<FeishuTaskRaw>();
        for (const key of this.state.getAllGuids()) {
            const record = this.state.getRecord(key)!;
            const pending = record.pending;
            if (!pending) continue;
            if (this.shouldStop(result)) return [];
            const candidates = this.exportCandidates(record, local);
            const targets = remote.filter(t => t.summary === pending.summary && this.isSelfTask(t)
                && !this.state.getRecord(t.guid));
            const [task] = candidates;
            const [target] = targets;
            const related = local.filter(t => candidates.includes(t) || (record.exportedTid && t.tid === record.exportedTid) || (!t.feishuGuid &&
                toFeishuTaskPayload(t).summary === pending.summary) || targets.some(item => item.guid === t.feishuGuid));
            if (test || candidates.length !== 1 || related.length !== 1 || task.tid !== record.exportedTid ||
                targets.length !== 1 || !pending.existingGuids || pending.existingGuids.includes(target.guid) ||
                target.start?.is_all_day !== pending.startAllDay || target.due?.is_all_day !== pending.dueAllDay ||
                (task.feishuGuid && task.feishuGuid !== target.guid) ||
                target.start?.timestamp !== pending.start || target.due?.timestamp !== pending.due ||
                this.isFeishuCompleted(target) !== record.feishuCompleted) {
                related.forEach(t => blockedLocal.add(t));
                targets.forEach(t => blockedRemote.add(t));
                result.errors.push('Cannot confirm pending creation: ' + pending.summary);
                continue;
            }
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
        const matches = this.matchTasks(remote.filter(t => !blockedRemote.has(t)), local.filter(t => !blockedLocal.has(t)), result);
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

    private async pushCreate(task: GCTask, result: SyncResult): Promise<void> {
        if (hasMixedFeishuPrecision(task)) {
            result.skipped++;
            Logger.warn(
                'FeishuTaskSync',
                `Skip push-create because start/due precisions differ: ${task.filePath}:${task.lineNumber}`
            );
            return;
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
        this.state.setRecord(remoteTask.guid, this.syncRecord(linked, remoteTask.updated_at, task));
        this.state.removeRecord(key);
        result.pushed++;
        Logger.info('FeishuTaskSync', `Push created: ${task.description} → ${remoteTask.guid}`);
    }

    /** Push: Obsidian → 飞书 (更新) */
    private async pushUpdate(
        feishu: FeishuTaskRaw,
        task: GCTask,
        result: SyncResult
    ): Promise<void> {
        if (hasMixedFeishuPrecision(task)) {
            result.skipped++;
            Logger.warn(
                'FeishuTaskSync',
                `Skip push-update because start/due precisions differ: ${task.filePath}:${task.lineNumber}`
            );
            return;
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
            return;
        }

        const remoteTask = await this.provider.updateFeishuTask(feishu.guid, payload);

        this.state.setRecord(feishu.guid, this.syncRecord(task, remoteTask.updated_at));

        result.pushed++;
        Logger.info('FeishuTaskSync', `Push updated: ${task.description}`);
    }

    /** Pull: 飞书 → Obsidian (新建) */
    private async pullCreate(feishu: FeishuTaskRaw, result: SyncResult): Promise<void> {
        const updates = fromFeishuTask({
            task_guid: feishu.guid,
            summary: feishu.summary,
            description: feishu.description,
            completed: this.isFeishuCompleted(feishu),
            completed_at: feishu.completed_at,
            due_time: feishu.due,
            start_time: feishu.start,
            priority: feishu.priority,
        });

        const line = this.buildTaskLine(updates);
        const file = await this.getOrCreateTargetFile();

        await this.app.vault.process(file, (content: string) => {
            const newline = content.includes('\r\n') ? '\r\n' : '\n';
            const next = content + (content && !content.endsWith('\n') ? newline : '') + line + newline;
            const lines = next.split('\n');
            const inserted = lines.length - 2;
            for (const index of taskBodyLines(lines)) {
                if (index === inserted) return next;
                if (lines[index].includes(feishu.guid) && parseSingleTaskLine(lines[index], file.path)?.feishuGuid === feishu.guid) {
                    throw new Error('Feishu GUID already present in target file: ' + feishu.guid);
                }
            }
            throw new Error('Cannot append a task inside a code fence');
        });

        // 基于写回后的真实任务行记录行号和内容哈希，避免序列化差异造成下一轮伪变更。
        const createdTask = await this.rereadTaskByGuid(file.path, feishu.guid);
        this.state.setRecord(feishu.guid, this.syncRecord(createdTask, feishu.updated_at));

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
            completed: this.isFeishuCompleted(feishu),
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
        this.state.setRecord(feishu.guid, this.syncRecord(updatedTask, feishu.updated_at));

        result.pulled++;
        Logger.info('FeishuTaskSync', `Pull updated: ${feishu.summary}`);
    }

    /** 处理冲突，返回解决方向 */
    private async resolveConflict(change: PendingChange, result: SyncResult): Promise<'push' | 'pull'> {
        const { feishuTask: feishu, obsidianTask: task } = change;
        if (!feishu || !task) return 'push';

        let resolution: 'push' | 'pull' = 'push';

        switch (this.options.conflictStrategy) {
            case 'local-win':
                await this.pushUpdate(feishu, task, result);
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
                    await this.pushUpdate(feishu, task, result);
                    resolution = 'push';
                }
                break;
            }
        }

        result.conflicted++;
        Logger.info('FeishuTaskSync', `Conflict resolved via ${this.options.conflictStrategy} (${resolution}): ${task.description}`);
        return resolution;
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
     * 更新后重读真实任务行，作为同步状态的内容基线。
     */
    private async updateObsidianTaskLine(
        task: GCTask,
        updates: GCTaskUpdates
    ): Promise<GCTask> {
        const taskUpdates = this.toTaskUpdates(task, updates);
        await updateTaskProperties(this.app, task, taskUpdates, this.options.enabledFormats);

        const expectedGuid = updates.feishuGuid === null
            ? undefined
            : (updates.feishuGuid ?? task.feishuGuid);
        return this.rereadTask(task, expectedGuid);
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

    private async rereadTaskByGuid(filePath: string, guid: string): Promise<GCTask> {
        const task = await this.findParsedTask(filePath, parsed => parsed.feishuGuid === guid);
        if (!task) {
            throw new Error(`Updated task with Feishu GUID ${guid} not found in ${filePath}`);
        }
        return task;
    }

    private async rereadTask(task: GCTask, expectedGuid?: string): Promise<GCTask> {
        if (expectedGuid) {
            const byGuid = await this.findParsedTask(
                task.filePath,
                parsed => parsed.feishuGuid === expectedGuid
            );
            if (byGuid) return byGuid;
        }

        const fallback = await this.findParsedTask(task.filePath, parsed => {
            const sameLine = parsed.lineNumber === task.lineNumber;
            const sameContent = parsed.content === task.content || parsed.description === task.description;
            return sameLine || sameContent;
        });
        if (!fallback) {
            throw new Error(`Updated task not found after write: ${task.filePath}:${task.lineNumber}`);
        }
        return fallback;
    }

    private async findParsedTask(
        filePath: string,
        predicate: (task: GCTask) => boolean
    ): Promise<GCTask | undefined> {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (!(file instanceof TFile)) {
            throw new Error(`File not found: ${filePath}`);
        }

        const content = await this.app.vault.read(file);
        const lines = content.split('\n');
        for (const index of taskBodyLines(lines)) {
            const parsed = parseSingleTaskLine(
                lines[index],
                file.path,
                file.basename,
                index + 1,
                this.options.enabledFormats,
                this.options.globalFilter,
                configuredStatuses(this.app)
            );
            if (parsed && predicate(parsed)) return parsed;
        }
        return undefined;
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
