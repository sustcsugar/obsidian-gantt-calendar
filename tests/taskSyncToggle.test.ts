/** @jest-environment jsdom */
import { taskSyncEnabled } from '../src/settings/taskSync';
import { SyncManagerBridge } from '../src/managers/SyncManagerBridge';
import { syncFeishuTasks } from '../src/commands/feishuCommands';

jest.mock('../src/commands/feishuCommands', () => ({ syncFeishuTasks: jest.fn().mockResolvedValue(undefined) }));

const config = {
	feishuSyncTargetFile: 'test.md', enabledSources: {}, syncInterval: 1, syncDirection: 'bidirectional', conflictResolution: 'local-win',
	api: { provider: 'feishu', accessToken: 'fixture', appId: 'fixture' },
} as const;

it('migrates active services only and respects a saved override after reload', () => {
	expect(taskSyncEnabled({})).toBe(false);
	expect(taskSyncEnabled({ syncConfiguration: { ...config, api: undefined } })).toBe(false);
	expect(taskSyncEnabled({ syncConfiguration: config })).toBe(true);
	for (const enabledSources of [{ api: true }, { caldav: true }]) {
		expect(taskSyncEnabled({ syncConfiguration: { ...config, api: undefined, enabledSources } })).toBe(false);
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
		expect(syncFeishuTasks).not.toHaveBeenCalled();
		jest.advanceTimersByTime(60000);
		expect(syncFeishuTasks).toHaveBeenCalledTimes(1);
	} finally {
		bridge.destroy();
		jest.useRealTimers();
	}
});

it.each(['microsoft-todo', 'custom'] as const)('never schedules legacy %s even with master on', provider => {
	jest.useFakeTimers();
	const legacy = { ...config, api: { ...config.api, provider }, enabledSources: { api: true, caldav: true } };
	const settings = { taskSyncEnabled: true, syncConfiguration: legacy };
	const bridge = new SyncManagerBridge({ settings } as never);
	try {
		bridge.initialize(legacy);
		expect(jest.getTimerCount()).toBe(0);
	} finally { bridge.destroy(); jest.useRealTimers(); }
});

it('migrates the old Feishu appId but never guesses the service from generic OAuth fields', () => {
	const legacy = (api: object) => taskSyncEnabled({ syncConfiguration: { ...config, api } as typeof config });
	expect(legacy({ appId: 'fixture', accessToken: 'fixture' })).toBe(true);
	expect(legacy({ clientId: 'fixture', accessToken: 'fixture' })).toBe(false);
	expect(legacy({ appId: 'fixture', accessToken: 'fixture', endpoint: 'https://example.invalid' })).toBe(false);
});
