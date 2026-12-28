import type { GanttCalendarSettings } from './types';
import type { SyncConfiguration } from '../data-layer/sync/syncTypes';

export function hasSyncService(config?: SyncConfiguration): boolean {
	const api = config?.api;
	return !!(config?.enabledSources?.api || config?.enabledSources?.caldav ||
		(config?.enabledSources?.api !== false && (!api?.provider || api.provider === 'feishu') &&
			api?.accessToken && (api.clientId || api.appId)));
}

export function taskSyncEnabled(settings: Pick<GanttCalendarSettings, 'taskSyncEnabled' | 'syncConfiguration'>): boolean {
	return settings.taskSyncEnabled ?? hasSyncService(settings.syncConfiguration);
}
