import { FeishuTaskSync, type SyncResult } from '../feishu-sync/FeishuTaskSync';
import { isSelfTask, planChanges, type PendingChange, type TaskMatch } from '../feishu-sync/syncPlan';
import { applyPushFilter } from '../../utils/taskFilter';
import { Logger } from '../../utils/logger';
import { SyncManager } from './syncManager';

/** The unified orchestration entry, using the existing Feishu protocol adapter and state format. */
export class FeishuSyncCoordinator extends FeishuTaskSync {
    override sync(): Promise<SyncResult> {
        return this.exclusive(() => this.runProtocol());
    }

    override testSync(limit = 5): Promise<SyncResult> {
        return this.exclusive(() => this.runProtocol(limit));
    }

    private planTest(matches: TaskMatch[], limit: number): PendingChange[] {
        let local = matches
            .filter(match => match.matchType === 'obsidian-only' && this.options.syncDirection !== 'import-only')
            .map(match => match.obsidianTask!)
            .filter(task => !task.feishuGuid && task.dueDate)
            .sort((a, b) => b.dueDate!.getTime() - a.dueDate!.getTime());
        if (this.options.pushFilter?.enabled) local = applyPushFilter(local, this.options.pushFilter);
        const remote = matches
            .filter(match => match.matchType === 'feishu-only' && this.options.syncDirection !== 'export-only')
            .map(match => match.feishuTask!)
            .filter(task => isSelfTask(task, this.options) && task.due?.timestamp && !this.state.getRecord(task.guid))
            .sort((a, b) => Number(b.due?.timestamp) - Number(a.due?.timestamp));
        return [
            ...local.slice(0, limit).map(obsidianTask => ({ type: 'push-create' as const, obsidianTask })),
            ...remote.slice(0, limit).map(feishuTask => ({ type: 'pull-create' as const, feishuTask })),
        ];
    }

    private async runProtocol(limit?: number): Promise<SyncResult> {
        const result: SyncResult = { pushed: 0, pulled: 0, conflicted: 0, skipped: 0, errors: [], details: [] };
        const test = limit !== undefined;
        const prefix = test ? '🧪 测试同步' : '🔄 飞书同步';
        const progress = this.options.onProgress;
        try {
            await SyncManager.executeProtocol({
                load: () => this.state.load(),
                plan: async () => {
                    progress?.(prefix + ': 获取飞书任务...');
                    const remote = await this.fetchFeishuTasks();
                    progress?.(prefix + ': 获取本地任务...');
                    const local = await this.fetchObsidianTasks(result);
                    if (!test) progress?.(prefix + ': 匹配任务...');
                    const matches = await this.reconcileTasks(remote, local, result, test);
                    if (limit !== undefined) return this.planTest(matches, limit);
                    const records = new Map(this.state.getAllGuids().map(guid => [guid, this.state.getRecord(guid)!]));
                    const changes = planChanges(matches, this.options, records);
                    this.initializeFieldBaselines(matches, records);
                    return changes;
                },
                apply: async changes => {
                    const totals = {
                        'push-create': changes.filter(change => change.type === 'push-create').length,
                        'pull-create': changes.filter(change => change.type === 'pull-create').length,
                    };
                    let pushIndex = 0;
                    let pullIndex = 0;
                    for (const [index, change] of changes.entries()) {
                        if (this.shouldStop(result)) break;
                        if (test) {
                            if (change.type === 'push-create') {
                                progress?.(prefix + ': 推送 OB→飞书 ' + (++pushIndex) + '/' + totals['push-create']);
                            } else {
                                progress?.(prefix + ': 拉取 飞书→OB ' + (++pullIndex) + '/' + totals['pull-create']);
                            }
                        } else {
                            progress?.(prefix + ': ' + this.changeLabel(change.type) + ' ' + (index + 1) + '/' + changes.length);
                        }
                        const title = change.obsidianTask?.description || change.feishuTask?.summary || 'unknown';
                        try {
                            const outcome = await this.applyChange(change, result);
                            const conflict = change.type === 'conflict';
                            const direction = outcome.direction;
                            result.details.push({
                                type: change.type,
                                label: conflict ? (direction === 'merge' ? '合并更新' : direction === 'pull' ? '拉取更新' : '推送更新') : this.changeLabel(change.type),
                                taskDescription: title,
                                success: !outcome.skippedReason,
                                ...(outcome.skippedReason ? { skippedReason: outcome.skippedReason } : {}),
                                ...(conflict && !outcome.skippedReason ? { conflictResolution: direction } : {}),
                            });
                        } catch (error) {
                            const message = error instanceof Error ? error.message : String(error);
                            const diagnostic = '[' + change.type + '] "' + title + '": ' + message;
                            result.errors.push(diagnostic);
                            result.details.push({ type: change.type, label: this.changeLabel(change.type), taskDescription: title, success: false, error: message });
                            Logger.error('FeishuTaskSync', 'Apply change failed: ' + diagnostic, error);
                        }
                    }
                },
                commit: async () => {
                    progress?.(prefix + ': 保存状态...');
                    await this.state.save();
                },
            });
            const reason = this.stopReason(result);
            if (reason) result.errors.push(reason);
            const summary = [
                result.pushed ? '推送' + result.pushed : '',
                result.pulled ? '拉取' + result.pulled : '',
                !test && result.conflicted ? '冲突' + result.conflicted : '',
                result.skipped ? '跳过' + result.skipped : '',
            ].filter(Boolean).join('/') || '无变更';
            progress?.('✅ ' + (test ? '测试同步' : '飞书同步') + '完成: ' + summary);
        } catch (error) {
            result.errors.push(error instanceof Error ? error.message : String(error));
            Logger.error('FeishuTaskSync', 'Sync failed', error);
            progress?.('❌ ' + (test ? '测试同步' : '飞书同步') + '失败');
        }
        return result;
    }
}
