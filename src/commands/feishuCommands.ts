import { createFeishuRequest } from '../network/outbound';
import { allowsFeishu, taskSyncEnabled } from '../settings/taskSync';
/**
 * 飞书相关命令
 */

import type GanttCalendarPlugin from '../../main';
import { FeishuProvider } from '../data-layer/sources/api/providers/FeishuProvider';
import { createFeishuSyncService } from '../data-layer/feishu-sync/syncService';
import { DEFAULT_PUSH_FILTER } from '../utils/taskFilter';
import { showSyncProgress } from '../ui/mobile/syncProgress';
import { presentFeedback, notifyTask } from '../ui/mobile/feedback';

import { showSyncResultModal, syncSkipReasonLabel } from '../ui/modals/SyncResultDialog';
import { i18n } from '../i18n/i18n';

/**
 * 注册飞书相关命令
 */
export function registerFeishuCommands(plugin: GanttCalendarPlugin): void {
    plugin.addCommand({
        id: 'feishu-sync-tasks',
        name: i18n.t('commands.feishuSync'),
        callback: async () => {
            await syncFeishuTasks(plugin);
        }
    });
}

/**
 * 执行飞书任务双向同步
 *
 * 与设置面板"立即同步"按钮共用此函数，确保行为一致。
 */
export async function syncFeishuTasks(plugin: GanttCalendarPlugin, options?: { isAutoSync?: boolean }): Promise<void> {
	const lifetime = plugin.taskSyncSignal;
	if (!taskSyncEnabled(plugin.settings) || lifetime?.aborted || !allowsFeishu(plugin.settings.syncConfiguration)) return;
	const isAutoSync = options?.isAutoSync ?? false;
	try {
		// 读取同步配置（与 SyncSettingsBuilder.getSyncConfiguration 逻辑一致）
		let syncConfig = plugin.settings.syncConfiguration;
		if (!syncConfig) {
			syncConfig = {
				enabledSources: {},
				syncDirection: 'bidirectional',
				syncInterval: 30,
				conflictResolution: 'local-win',
				feishuSyncTargetFile: 'gantt-calendar-feishu-sync.md',
			};
			plugin.settings.syncConfiguration = syncConfig;
		}
		if (!syncConfig.pushFilter) {
			syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
		}
		const apiConfig = syncConfig.api;

		if (!apiConfig?.accessToken) {
			notifyTask(i18n.t('commands.sync.authRequired'));
			return;
		}

		const clientId = apiConfig.clientId || apiConfig.appId;
		const clientSecret = apiConfig.clientSecret || apiConfig.appSecret;

		if (!clientId || !clientSecret) {
			notifyTask(i18n.t('commands.sync.configRequired'));
			return;
		}

		// 第一步：验证授权有效性（token 过期时尝试刷新，刷新失败则立即提示，不创建任何 UI）
		const controller = new AbortController();
		const provider = new FeishuProvider({
			enabled: true,
			syncDirection: syncConfig.syncDirection,
			autoSync: false,
			syncInterval: 0,
			conflictResolution: syncConfig.conflictResolution,
			api: {
				provider: 'feishu',
				accessToken: apiConfig.accessToken,
				refreshToken: apiConfig.refreshToken,
				tokenExpireAt: apiConfig.tokenExpireAt,
				clientId,
				clientSecret,
				redirectUri: apiConfig.redirectUri,
			},
		}, createFeishuRequest(plugin, controller.signal));

		// token 刷新后持久化回 settings
		const currentSyncConfig = syncConfig;
		provider.setConfigUpdateCallback((data) => {
			void (async () => {
				const api = currentSyncConfig.api;
				if (api) {
					if (data.accessToken) api.accessToken = data.accessToken;
					if (data.refreshToken) api.refreshToken = data.refreshToken;
					if (data.tokenExpireAt) api.tokenExpireAt = data.tokenExpireAt;
				}
				await plugin.saveSettings();
			})();
		});

		try {
			await provider.validateAuth();
			if (lifetime?.aborted) return;
		} catch {
			if (lifetime?.aborted) return;
			notifyTask(i18n.t('commands.sync.authExpired'), 8000);
			return;
		}

		// 授权有效，开始同步流程
		plugin.setSyncStatus(i18n.t('commands.sync.syncing'));
		const progress = showSyncProgress(controller);
		const cancel = () => controller.abort();
		lifetime?.addEventListener('abort', cancel, { once: true });
		const run = async () => {
			try {
				const engine = createFeishuSyncService(plugin.app, provider, plugin.settings, syncConfig, controller.signal, message => progress.update(message));
				return await engine.sync();
			} finally {
				lifetime?.removeEventListener('abort', cancel);
				progress.hide();
			}
		};
		const result = await run();
		if (lifetime?.aborted) return;

		// 状态栏显示同步结果，10 秒后恢复就绪
		if (result.errors.length > 0) {
			plugin.setSyncStatus(i18n.t('commands.sync.syncFailed'));
		} else {
			const parts_status: string[] = [];
			if (result.pushed > 0) parts_status.push(result.pushed + ' ' + i18n.t('commands.sync.pushed'));
			if (result.pulled > 0) parts_status.push(result.pulled + ' ' + i18n.t('commands.sync.pulled'));
			if (result.skipped > 0) parts_status.push(result.skipped + ' ' + i18n.t('commands.sync.skipped'));
			plugin.setSyncStatus(i18n.t('commands.sync.syncSuccess') + (parts_status.length > 0 ? ' ' + parts_status.join(' ') : ''));
		}
		window.setTimeout(() => { if (!lifetime?.aborted) plugin.clearSyncStatus(); }, 10000);

		const parts: string[] = [];
		if (result.pushed > 0) parts.push(i18n.t('commands.sync.pushed') + ' ' + result.pushed);
		if (result.pulled > 0) parts.push(i18n.t('commands.sync.pulled') + ' ' + result.pulled);
		if (result.conflicted > 0) parts.push(i18n.t('commands.sync.conflicted') + ' ' + result.conflicted);
		if (result.skipped > 0) parts.push(i18n.t('commands.sync.skipped') + ' ' + result.skipped);
		const summary = parts.length > 0 ? parts.join(', ') : i18n.t('commands.sync.noChange');

		// 有详细变更记录时展示结果
		if (result.details.length > 0) {
			if (isAutoSync) {
				const message = i18n.t('commands.sync.autoSyncComplete', { summary });
				const details = result.details.map((detail, idx) => {
					const icon = detail.skippedReason ? '⏭' : detail.success ? '✅' : '❌';
					let msg = `${idx + 1}/${result.details.length} ${icon} ${detail.label} - ${detail.taskDescription}`;
					if (detail.skippedReason) msg += ' (' + syncSkipReasonLabel(detail.skippedReason) + ')';
					if (detail.error) msg += ` (${detail.error})`;
					return msg;
				});
				if (!presentFeedback('message', {message: [message, ...details].join('\n'), timeout: 8000})) {
					notifyTask(message, 8000);
					for (const detail of details) notifyTask(detail, 6000);
				}
			} else {
				showSyncResultModal(plugin.app, i18n.t('commands.sync.feishuSyncComplete', { summary }), result);
			}
		} else if (result.errors.length > 0) {
			notifyTask(i18n.t('commands.sync.syncComplete', { summary }) + "\n" + result.errors.join("\n"), 10000);
		} else {
			notifyTask(i18n.t('commands.sync.syncComplete', { summary }));
		}
	} catch (error) {
		if (lifetime?.aborted) return;
		const errorMsg = error instanceof Error ? error.message : String(error);
		notifyTask(i18n.t('commands.sync.syncError', { error: errorMsg }));
		plugin.setSyncStatus(i18n.t('commands.sync.syncFailed'));
		window.setTimeout(() => { if (!lifetime?.aborted) plugin.clearSyncStatus(); }, 10000);
	}
}
