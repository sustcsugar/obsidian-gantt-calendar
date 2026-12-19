import type { App } from 'obsidian';
import type { GanttCalendarSettings, SyncConfiguration } from '../../settings/types';
import type { FeishuProvider } from '../sources/api/providers/FeishuProvider';
import type { SyncProgressCallback } from './FeishuTaskSync';
import { FeishuSyncCoordinator } from '../sync/feishuSyncCoordinator';
import { SyncStateManager } from './syncState';
import { syncOptions } from './syncOptions';

/** Shared composition root for command, scheduled command and settings test synchronization. */
export function createFeishuSyncService(
    app: App,
    provider: FeishuProvider,
    settings: GanttCalendarSettings,
    config: SyncConfiguration,
    signal: AbortSignal,
    onProgress?: SyncProgressCallback,
): FeishuSyncCoordinator {
    return new FeishuSyncCoordinator(app, provider, new SyncStateManager(app), {
        ...syncOptions(settings, config, signal),
        onProgress,
    });
}
