import type { GanttCalendarSettings, SyncConfiguration } from '../../settings/types';
import type { FeishuSyncOptions } from './FeishuTaskSync';
import { i18n } from '../../i18n/i18n';

export const TEST_SYNC_LIMIT = 5;

export function syncConfirmation(direction: SyncConfiguration['syncDirection'], test: boolean): string {
	const label = direction === 'import-only' ? i18n.t('settings.sync.direction.options.importOnly')
		: direction === 'export-only' ? i18n.t('settings.sync.direction.options.exportOnly')
			: i18n.t('settings.sync.direction.options.bidirectional');
	if (!test) return i18n.t('settings.sync.syncNow.confirmMessage', { direction: label });
	return i18n.t('settings.sync.testSync.confirmMessage', {
		direction: label,
		limit: TEST_SYNC_LIMIT,
		total: direction === 'import-only' || direction === 'export-only' ? TEST_SYNC_LIMIT : TEST_SYNC_LIMIT * 2,
	});
}

export function syncOptions(settings: GanttCalendarSettings, config: SyncConfiguration, abortSignal: AbortSignal): FeishuSyncOptions {
	const strategy = config.conflictResolution;
	return {
		syncDirection: config.syncDirection,
		conflictStrategy: strategy === 'local-win' || strategy === 'remote-win' ? strategy : 'newest-win',
		targetFile: config.feishuSyncTargetFile || 'gantt-calendar-feishu-sync.md',
		enabledFormats: (settings.enabledTaskFormats as FeishuSyncOptions['enabledFormats']) || ['tasks', 'dataview'],
		globalFilter: settings.globalTaskFilter,
		pushFilter: config.pushFilter,
		tasklistGuid: config.api?.tasklistGuid,
		creatorOpenId: config.api?.userOpenId,
		creatorUserId: config.api?.userId,
		abortSignal,
	};
}
