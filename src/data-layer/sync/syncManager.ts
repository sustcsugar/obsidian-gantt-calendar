/**
 * 同步管理器
 *
 * 负责协调多数据源之间的任务同步。
 * 核心职责：
 * - 拉取所有数据源的任务
 * - 匹配和检测冲突
 * - 执行同步操作
 * - 推送变更到远程
 */

import { EventBus } from '../EventBus';
import { IDataSource } from '../IDataSource';
import type { GCTask } from '../../types';
import type { SyncConfiguration, SyncResult } from './syncTypes';
import type { DataSourceChanges } from '../types';
import { ConflictResolver } from './conflictResolver';
import { VersionTracker, type VersionStorage, type SyncAssociation } from './versionTracker';
import { Logger } from '../../utils/logger';

/**
 * 同步管理器
 */
export class SyncManager {
    private static readonly activeStorage = new WeakSet<object>();

    /** Protocol adapters share the same vault-level lock across entry points. */
    static async withProtocolLock<T>(key: object, operation: () => Promise<T>, busy: () => T): Promise<T> {
        if (this.activeStorage.has(key)) return busy();
        this.activeStorage.add(key);
        try { return await operation(); } finally { this.activeStorage.delete(key); }
    }

    /** Common lifecycle; adapters own their protocol-specific planning, writes and checkpoints. */
    static async executeProtocol<P>(workflow: {
        load: () => Promise<void>;
        plan: () => Promise<P>;
        apply: (plan: P) => Promise<void>;
        commit: () => Promise<void>;
    }): Promise<void> {
        await workflow.load();
        const plan = await workflow.plan();
        await workflow.apply(plan);
        await workflow.commit();
    }
    private eventBus: EventBus;
    private configuration: SyncConfiguration;
    private dataSources: Map<string, IDataSource>;
    private resolver: ConflictResolver;
    private versionTracker: VersionTracker;
    private isSyncing: boolean = false;
    private syncTimer?: number;
    private destroyed = false;

    // 自动同步定时器（由外部管理）
    autoSyncTimer?: number;

    constructor(eventBus: EventBus, config: SyncConfiguration, private readonly versionStorage?: VersionStorage) {
        this.eventBus = eventBus;
        this.configuration = config;
        this.dataSources = new Map();
        this.resolver = new ConflictResolver(
            config.conflictResolution,
            config.fieldMergeRules
        );
        this.versionTracker = new VersionTracker();
    }

    /**
     * 注册数据源
     */
    registerDataSource(source: IDataSource): void {
        this.dataSources.set(source.sourceId, source);

        // Markdown is shared with TaskRepository; its single handler remains owned by the repository.
        if (source.sourceId === 'markdown') return;
        source.onChange(async (changes) => {
            if (!this.destroyed && this.dataSources.get(source.sourceId) === source) await this.handleSourceChanges(source.sourceId, changes);
        });
    }

    /**
     * 注销数据源
     */
    unregisterDataSource(sourceId: string): void {
        this.dataSources.delete(sourceId);
    }

    /**
     * 更新配置
     */
    updateConfiguration(config: Partial<SyncConfiguration>): void {
        this.configuration = { ...this.configuration, ...config };

        // 更新冲突解决策略
        if (config.conflictResolution) {
            this.resolver.setStrategy(config.conflictResolution);
        }
        if (config.fieldMergeRules) {
            this.resolver.setFieldMergeRules(config.fieldMergeRules);
        }

        // 自动同步由 SyncManagerBridge 管理，此处仅停止 SyncManager 自身的废弃定时器
        this.stopAutoSync();
    }

    /**
     * 执行同步
     */
    async sync(): Promise<SyncResult> {
        const lock = this.versionStorage?.lockKey ?? this.versionStorage;
        if (this.destroyed || this.isSyncing || (lock && SyncManager.activeStorage.has(lock))) {
            Logger.warn('SyncManager', 'Sync already in progress, skipping');
            return {
                success: false,
                startTime: new Date(),
                endTime: new Date(),
                stats: {
                    fetched: 0,
                    created: 0,
                    updated: 0,
                    deleted: 0,
                    skipped: 0,
                    conflicts: 0,
                },
                errors: [{ error: 'Sync already in progress' }],
            };
        }

        this.isSyncing = true;
        if (lock) SyncManager.activeStorage.add(lock);
        const startTime = new Date();

        Logger.info('SyncManager', 'Starting sync...');

        // 发布同步开始事件
        this.eventBus.emit('sync:started', {
            timestamp: startTime,
        });

        const result: SyncResult = {
            success: false,
            startTime,
            endTime: new Date(),
            stats: {
                fetched: 0,
                created: 0,
                updated: 0,
                deleted: 0,
                skipped: 0,
                conflicts: 0,
            },
            errors: [],
        };

        try {
            await SyncManager.executeProtocol({
                load: () => this.versionTracker.load(this.versionStorage),
                plan: async () => undefined,
                apply: () => this.synchronizeSources(result),
                commit: async () => undefined,
            });
            result.success = result.errors.length === 0;
            Logger.info('SyncManager', 'Sync completed', result.stats);

        } catch (error) {
            Logger.error('SyncManager', 'Sync failed', error);
            result.errors.push({
                error: error instanceof Error ? error.message : String(error),
            });
        }

        result.endTime = new Date();
        this.isSyncing = false;
        if (lock) SyncManager.activeStorage.delete(lock);
        if (this.destroyed) this.releaseSources();

        // 发布同步完成事件
        this.eventBus.emit('sync:completed', {
            timestamp: result.endTime,
            result,
        });

        return result;
    }

    private identity(task: GCTask): string {
        return task.sourceId || (task.tid ? task.filePath + ':tid:' + task.tid : task.filePath + ':' + task.lineNumber);
    }

    private fingerprint(task: GCTask): string {
        return JSON.stringify([task.description, task.completed, task.status, task.priority,
            task.startDate, task.dueDate, task.completionDate, task.datePrecision, task.tags]);
    }

    private changes(before: GCTask, after: GCTask): import('../types').TaskChanges {
        const changes: import('../types').TaskChanges = {};
        const fields = ['description', 'completed', 'status', 'priority', 'startDate', 'dueDate',
            'completionDate', 'datePrecision', 'tags'] as const;
        for (const field of fields) {
            if (after[field] === undefined && field !== 'startDate' && field !== 'dueDate' && field !== 'completionDate') continue;
            if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
                Object.assign(changes, { [field]: after[field] });
            }
        }
        return changes;
    }

    private async synchronizeSources(result: SyncResult): Promise<void> {
        const localSource = this.dataSources.get('markdown');
        if (!localSource) throw new Error('Markdown source is required for synchronization');
        for (const [sourceId, remoteSource] of this.dataSources) {
            if (sourceId === 'markdown') continue;
            const local = await localSource.getTasks();
            const remote = await remoteSource.getTasks();
            result.stats.fetched += local.length + remote.length;
            const associations = this.versionTracker.getAssociations().filter(item => item.sourceId === sourceId);
            const localUsed = new Set(associations.map(item => item.localId));
            const missingLocalIdentity = associations.some(item => !item.pending && !local.some(task => this.identity(task) === item.localId));
            const remoteUsed = new Set(associations.map(item => item.remoteId));
            for (const association of associations) {
                if (association.pending) {
                    await this.recoverCreation(association, local, remote, localUsed, remoteUsed, result);
                    continue;
                }
                const left = local.find(task => this.identity(task) === association.localId);
                const right = remote.find(task => this.identity(task) === association.remoteId);
                // A missing task is not proof of deletion. Keep the binding and avoid recreating it.
                if (!left || !right) { result.stats.skipped++; continue; }
                if (!left.sourceId && !left.tid && this.fingerprint(left) !== association.localFingerprint) {
                    result.errors.push({ error: 'Cannot verify moved or edited Markdown task without persistent identity: ' + left.description });
                    continue;
                }
                await this.applyPair(localSource, remoteSource, left, right, association, result);
            }
            const unmatchedLocal = local.filter(task => !localUsed.has(this.identity(task)));
            const unmatchedRemote = remote.filter(task => !remoteUsed.has(this.identity(task)));
            for (const right of unmatchedRemote) {
                const candidates = unmatchedLocal.filter(task => task.description === right.description);
                const sameRemote = unmatchedRemote.filter(task => task.description === right.description);
                if (candidates.length > 1 || sameRemote.length > 1) {
                    result.errors.push({ error: 'Ambiguous synchronization identity: ' + right.description });
                    continue;
                }
                if (candidates.length === 1) {
                    const left = candidates[0];
                    localUsed.add(this.identity(left));
                    await this.applyPair(localSource, remoteSource, left, right, {
                        sourceId, localId: this.identity(left), remoteId: this.identity(right),
                        localFingerprint: '', remoteFingerprint: '',
                    }, result);
                } else if (this.configuration.syncDirection !== 'export-only' && !localSource.isReadOnly) {
                    await this.versionTracker.remember({ sourceId, localId: 'pending:' + this.identity(right), remoteId: this.identity(right),
                        localFingerprint: '', remoteFingerprint: this.fingerprint(right), pending: 'local', existingIds: local.map(task => this.identity(task)) }, this.versionStorage);
                    const localId = await localSource.createTask(right);
                    result.stats.created++;
                    const created = (await localSource.getTasks()).find(task => this.identity(task) === localId);
                    if (!created) throw new Error('Created Markdown task cannot be identified');
                    await this.versionTracker.remember({ sourceId, localId, remoteId: this.identity(right),
                        localFingerprint: this.fingerprint(created), remoteFingerprint: this.fingerprint(right) }, this.versionStorage);
                } else result.stats.skipped++;
            }
            for (const left of unmatchedLocal) {
                if (localUsed.has(this.identity(left))) continue;
                if (missingLocalIdentity) {
                    result.errors.push({ error: 'Unresolved Markdown association; new export deferred: ' + left.description });
                    continue;
                }
                if (unmatchedRemote.some(task => task.description === left.description)) continue;
                if (unmatchedLocal.filter(task => task.description === left.description).length > 1) {
                    result.errors.push({ error: 'Ambiguous local synchronization identity: ' + left.description });
                    continue;
                }
                if (this.configuration.syncDirection === 'import-only' || remoteSource.isReadOnly) {
                    result.stats.skipped++;
                    continue;
                }
                await this.versionTracker.remember({ sourceId, localId: this.identity(left), remoteId: 'pending:' + this.identity(left),
                    localFingerprint: this.fingerprint(left), remoteFingerprint: '', pending: 'remote', existingIds: remote.map(task => this.identity(task)) }, this.versionStorage);
                const remoteId = await remoteSource.createTask(left);
                result.stats.created++;
                const created = (await remoteSource.getTasks()).find(task => this.identity(task) === remoteId);
                if (!created) throw new Error('Created remote task cannot be identified');
                await this.versionTracker.remember({ sourceId, localId: this.identity(left), remoteId,
                    localFingerprint: this.fingerprint(left), remoteFingerprint: this.fingerprint(created) }, this.versionStorage);
            }
        }
    }

    private async recoverCreation(association: SyncAssociation, local: GCTask[], remote: GCTask[],
        localUsed: Set<string>, remoteUsed: Set<string>, result: SyncResult): Promise<void> {
        const pendingLocal = association.pending === 'local';
        const origin = (pendingLocal ? remote : local).find(task =>
            this.identity(task) === (pendingLocal ? association.remoteId : association.localId));
        const target = pendingLocal ? local : remote;
        const used = pendingLocal ? localUsed : remoteUsed;
        const newTargets = target.filter(task => !association.existingIds?.includes(this.identity(task)) && !used.has(this.identity(task)));
        const candidates = newTargets.filter(task => !origin || task.description === origin.description);
        for (const candidate of newTargets) used.add(this.identity(candidate));
        // Only a unique candidate with equivalent synchronized content can be claimed.
        const expected = pendingLocal ? association.remoteFingerprint : association.localFingerprint;
        if (!origin || this.fingerprint(origin) !== expected || candidates.length !== 1
            || this.fingerprint(candidates[0]) !== expected) {
            result.errors.push({ error: 'Unconfirmed synchronization creation: ' + (origin?.description ?? association.localId) });
            return;
        }
        const candidateId = this.identity(candidates[0]);
        await this.versionTracker.remember({
            sourceId: association.sourceId,
            localId: pendingLocal ? candidateId : association.localId,
            remoteId: pendingLocal ? association.remoteId : candidateId,
            localFingerprint: expected, remoteFingerprint: expected,
        }, this.versionStorage);
        result.stats.skipped++;
    }
    private async applyPair(local: IDataSource, remote: IDataSource, left: GCTask, right: GCTask,
        association: SyncAssociation, result: SyncResult): Promise<void> {
        const leftChanged = this.fingerprint(left) !== association.localFingerprint;
        const rightChanged = this.fingerprint(right) !== association.remoteFingerprint;
        const direction = this.configuration.syncDirection;
        if (!leftChanged && !rightChanged) { result.stats.skipped++; return; }
        let desired: GCTask;
        if (direction === 'import-only') desired = right;
        else if (direction === 'export-only') desired = left;
        else if (!leftChanged) desired = right;
        else if (!rightChanged) desired = left;
        else {
            if (this.fingerprint(left) === this.fingerprint(right)) desired = left;
            else {
                result.stats.conflicts++;
                const conflict = { syncId: association.localId, localTask: left, remoteTask: right, conflictFields: [] };
                if (this.configuration.conflictResolution === 'manual') {
                    (result.conflicts ??= []).push(conflict);
                    result.stats.skipped++;
                    return;
                }
                desired = this.configuration.fieldMergeRules?.length ? this.resolver.mergeFields(left, right) : this.resolver.resolveConflict(conflict);
            }
        }
        let confirmedLocal = left;
        let confirmedRemote = right;
        if (direction !== 'export-only' && !local.isReadOnly) {
            const updates = this.changes(left, desired);
            if (Object.keys(updates).length) {
                await local.updateTask(association.localId, updates, left);
                result.stats.updated++;
                const written = (await local.getTasks()).find(task => this.identity(task) === association.localId);
                if (!written) throw new Error('Updated Markdown task cannot be identified');
                confirmedLocal = written;
            }
        }
        if (direction !== 'import-only' && !remote.isReadOnly) {
            const updates = this.changes(right, desired);
            if (Object.keys(updates).length) {
                const latest = (await remote.getTasks()).find(task => this.identity(task) === association.remoteId);
                if (!latest || this.fingerprint(latest) !== this.fingerprint(right)) throw new Error('Remote task changed during synchronization');
                await remote.updateTask(association.remoteId, updates, right);
                result.stats.updated++;
                const written = (await remote.getTasks()).find(task => this.identity(task) === association.remoteId);
                if (!written) throw new Error('Updated remote task cannot be identified');
                confirmedRemote = written;
            }
        }
        await this.versionTracker.remember({ ...association, localFingerprint: this.fingerprint(confirmedLocal),
            remoteFingerprint: this.fingerprint(confirmedRemote) }, this.versionStorage);
    }
    /**
     * 处理数据源变化
     */
    private async handleSourceChanges(sourceId: string, _changes: DataSourceChanges): Promise<void> {
        Logger.debug('SyncManager', `Handling changes from ${sourceId}`);

        // 触发增量同步
        if (this.configuration.syncInterval > 0) {
            // 防抖处理
            if (this.syncTimer) {
                window.clearTimeout(this.syncTimer);
            }
            this.syncTimer = window.setTimeout(() => {
                void this.sync();
            }, 5000); // 5秒后同步
        }
    }

    /**
     * 启动自动同步
     */
    startAutoSync(): void {
        if (this.destroyed) return;
        if (this.configuration.syncInterval > 0) {
            const intervalMs = this.configuration.syncInterval * 60 * 1000;

            this.syncTimer = window.setTimeout(() => {
                this.sync().then(() => {
                    this.startAutoSync(); // 递归调用实现周期同步
                }).catch(error => {
                    Logger.error('SyncManager', 'Auto-sync error:', error);
                    this.startAutoSync(); // 即使出错也继续同步
                });
            }, intervalMs);

            Logger.info('SyncManager', `Auto-sync started (interval: ${this.configuration.syncInterval} minutes)`);
        }
    }

    /**
     * 停止自动同步
     */
    stopAutoSync(): void {
        if (this.syncTimer) {
            window.clearTimeout(this.syncTimer);
            this.syncTimer = undefined;
        }
        Logger.info('SyncManager', 'Auto-sync stopped');
    }

    /**
     * 获取同步状态
     */
    getStatus(): {
        isSyncing: boolean;
        lastSyncAt?: Date;
        stats: ReturnType<VersionTracker['getStats']>;
    } {
        return {
            isSyncing: this.isSyncing,
            stats: this.versionTracker.getStats(),
        };
    }

    /**
     * 销毁
     */
    destroy(): void {
        this.destroyed = true;
        this.stopAutoSync();
        // Keep the current transaction's version state intact until its writes settle.
        if (!this.isSyncing) this.releaseSources();
    }

    private releaseSources(): void {
        for (const [sourceId, source] of this.dataSources) {
            if (sourceId !== 'markdown') source.destroy();
        }
        this.dataSources.clear();
        this.versionTracker.clearAll();
    }
}
