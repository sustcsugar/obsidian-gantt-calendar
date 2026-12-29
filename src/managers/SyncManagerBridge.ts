import type GanttCalendarPlugin from '../../main';
import type { SyncConfiguration } from '../settings/types';
import { hasSyncService, taskSyncEnabled } from '../settings/taskSync';
import { syncFeishuTasks } from '../commands/feishuCommands';
import { Logger } from '../utils/logger';

export class SyncManagerBridge {
	private autoSyncTimer?: number;

	constructor(private readonly plugin: GanttCalendarPlugin) {}

	initialize(config?: SyncConfiguration): void {
		this.destroy();
		if (!config || !taskSyncEnabled(this.plugin.settings) || !hasSyncService(config)) return;
		const ms = config.syncInterval * 60000;
		if (!Number.isFinite(ms) || ms <= 0 || ms > 2147483647) return;
		this.autoSyncTimer = window.setInterval(() => {
			const settings = this.plugin.settings;
			if (!taskSyncEnabled(settings) || !hasSyncService(settings.syncConfiguration)) return;
			void syncFeishuTasks(this.plugin, { isAutoSync: true }).catch(() => {
				Logger.error('SyncManagerBridge', 'Auto sync failed');
			});
		}, ms);
	}

	async updateConfiguration(config?: SyncConfiguration): Promise<void> {
		this.initialize(config);
	}

	destroy(): void {
		if (this.autoSyncTimer !== undefined) window.clearInterval(this.autoSyncTimer);
		this.autoSyncTimer = undefined;
	}
}
