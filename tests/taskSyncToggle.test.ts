/** @jest-environment jsdom */
import { taskSyncEnabled } from '../src/settings/taskSync';
import { SyncManagerBridge } from '../src/managers/SyncManagerBridge';
import { syncFeishuTasks } from '../src/commands/feishuCommands';

jest.mock('../src/commands/feishuCommands', () => ({ syncFeishuTasks: jest.fn() }));
jest.mock('../src/data-layer/sync/syncFactory', () => ({ createSyncManager: () => null }));

const config = {
	feishuSyncTargetFile: 'test.md', enabledSources: {}, syncInterval: 1, syncDirection: 'bidirectional', conflictResolution: 'local-win',
	api: { provider: 'feishu', accessToken: 'fixture', appId: 'fixture' },
} as const;

it('migrates active services only and respects a saved override after reload', () => {
	expect(taskSyncEnabled({})).toBe(false);
	expect(taskSyncEnabled({ syncConfiguration: { ...config, api: undefined } })).toBe(false);
	expect(taskSyncEnabled({ syncConfiguration: config })).toBe(true);
	for (const enabledSources of [{ api: true }, { caldav: true }]) {
		expect(taskSyncEnabled({ syncConfiguration: { ...config, api: undefined, enabledSources } })).toBe(true);
	}
	expect(taskSyncEnabled({ syncConfiguration: { ...config, enabledSources: { api: false } } })).toBe(false);
	expect(taskSyncEnabled({ taskSyncEnabled: false, syncConfiguration: config })).toBe(false);
});

it('stops timers while paused and restores exactly one timer on repeated changes', async () => {
	jest.useFakeTimers();
	const settings = { taskSyncEnabled: false, syncConfiguration: config };
	const bridge = new SyncManagerBridge({ settings, taskCache: { getMarkdownDataSource: jest.fn() } } as never);
	try {
		bridge.initialize(config);
		expect(jest.getTimerCount()).toBe(0);
		settings.taskSyncEnabled = true;
		await bridge.updateConfiguration({ ...config, api: undefined });
		expect(jest.getTimerCount()).toBe(0);
		for (const enabled of [true, false, true, true]) {
			settings.taskSyncEnabled = enabled;
			await bridge.updateConfiguration(config);
			expect(jest.getTimerCount()).toBe(Number(enabled));
		}
		jest.advanceTimersByTime(60000);
		expect(syncFeishuTasks).toHaveBeenCalledTimes(1);
	} finally {
		bridge.destroy();
		jest.useRealTimers();
	}
});
