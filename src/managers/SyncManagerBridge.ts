import { hasSyncService, taskSyncEnabled } from '../settings/taskSync';
/**
 * 同步管理器桥接层
 *
 * 负责桥接 SyncManager 和插件，处理命令注册和自动同步
 */

import type GanttCalendarPlugin from '../../main';
import type { SyncConfiguration } from '../data-layer/sync/syncTypes';
import { SyncManager } from '../data-layer/sync/syncManager';
import { createSyncManager } from '../data-layer/sync/syncFactory';
import { syncFeishuTasks } from '../commands/feishuCommands';
import { Logger } from '../utils/logger';

/**
 * 同步管理器桥接层
 */
export class SyncManagerBridge {
	private plugin: GanttCalendarPlugin;
	private syncManager?: SyncManager | null;
	private autoSyncTimer?: number;

	constructor(plugin: GanttCalendarPlugin) {
		this.plugin = plugin;
	}

	/**
	 * 初始化同步管理器
	 */
	initialize(config?: SyncConfiguration): void {
		this.destroy();
		if (!config || !taskSyncEnabled(this.plugin.settings) || !hasSyncService(config)) return;

		try {
			this.syncManager = createSyncManager(config, this.plugin.app, this.plugin.taskCache.getMarkdownDataSource());

			if (this.syncManager) {
				Logger.info('SyncManagerBridge', 'Sync manager initialized');
			}
		} catch (error) {
			Logger.error('SyncManagerBridge', 'Failed to initialize sync manager', error);
		}

		if (config.syncInterval > 0) {
			this.startAutoSync(config.syncInterval);
		}
	}

	/**
	 * 更新配置（当设置变化时调用）
	 */
	async updateConfiguration(config?: SyncConfiguration): Promise<void> {
		this.initialize(config);
	}

	private startAutoSync(intervalMinutes: number): void {
		this.stopAutoSync();

		const intervalMs = intervalMinutes * 60 * 1000;

		this.autoSyncTimer = window.setInterval(() => {
			Logger.info('SyncManagerBridge', 'Running auto sync...');
			void (async () => {
				try {
					const config = this.plugin.settings.syncConfiguration;
					if (!taskSyncEnabled(this.plugin.settings)) return;
					if (config?.api?.provider === 'feishu' && config.enabledSources?.api !== false) {
						await syncFeishuTasks(this.plugin, { isAutoSync: true });
					} else if (this.syncManager) {
						await this.syncManager.sync();
					}
				} catch (error) {
					Logger.error('SyncManagerBridge', 'Auto sync failed', error);
				}
			})();
		}, intervalMs);

		Logger.info('SyncManagerBridge', `Auto sync started (interval: ${intervalMinutes} minutes)`);
	}

	/**
	 * 停止自动同步
	 */
	private stopAutoSync(): void {
		if (this.autoSyncTimer) {
			window.clearInterval(this.autoSyncTimer);
			this.autoSyncTimer = undefined;
			Logger.info('SyncManagerBridge', 'Auto sync stopped');
		}
	}

	/**
	 * 销毁同步管理器（不含定时器）
	 */
	private destroySyncManager(): void {
		if (this.syncManager) {
			this.syncManager.destroy();
			this.syncManager = null;
		}
	}

	/**
	 * 销毁同步管理器
	 */
	destroy(): void {
		this.stopAutoSync();
		this.destroySyncManager();
	}
}
