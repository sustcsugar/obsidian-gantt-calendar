import type { GanttCalendarSettings } from './types';
import type { SyncConfiguration } from '../data-layer/sync/syncTypes';

// Older Feishu settings wrote appId without a provider. Never infer Feishu from generic credentials.
export function allowsFeishu(config?: SyncConfiguration): boolean {
	const api = config?.api;
	if (config?.enabledSources?.api === false) return false;
	if (!api) return !config?.enabledSources?.caldav;
	if (api.provider !== undefined) return api.provider === 'feishu';
	return !!api.appId && !api.endpoint && !api.apiKey && !api.tenantId;
}

export function hasSyncService(config?: SyncConfiguration): boolean {
	const api = config?.api;
	return allowsFeishu(config) && !!(api?.accessToken && (api.clientId || api.appId));
}

export function taskSyncEnabled(settings: Pick<GanttCalendarSettings, 'taskSyncEnabled' | 'syncConfiguration'>): boolean {
	return settings.taskSyncEnabled ?? hasSyncService(settings.syncConfiguration);
}
