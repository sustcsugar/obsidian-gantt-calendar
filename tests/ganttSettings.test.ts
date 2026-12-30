/** @jest-environment jsdom */
import { Notice, TFile } from 'obsidian';
import GanttCalendarPlugin from '../main';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { i18n } from '../src/i18n/i18n';
import { SettingsManager } from '../src/managers/SettingsManager';
import { DEFAULT_SETTINGS } from '../src/settings/constants';

// 只挂载插件、偏好存储与真实首扫，跳过宿主界面、同步与日记服务。
jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'), Platform: { isMobile: true }, Notice: jest.fn(),
}));
jest.mock('../src/settings', () => ({ GanttCalendarSettingTab: class {} }));
jest.mock('../src/commands/commandsIndex', () => ({ registerAllCommands: jest.fn() }));
jest.mock('../src/ui/modals/modalHost', () => ({ initModalHost: jest.fn(), destroyModalHost: jest.fn() }));
jest.mock('../src/ui/reactBridge', () => ({ mountReact: jest.fn() }));
jest.mock('../src/utils/dailyNoteSettingsBridge', () => ({
	DailyNoteIndex: class { initialize = jest.fn(); destroy = jest.fn(); },
}));
jest.mock('../src/managers/ThemeManager', () => ({
	ThemeManager: class { initialize = jest.fn(); destroy = jest.fn(); },
}));
jest.mock('../src/managers/SyncManagerBridge', () => ({
	SyncManagerBridge: class { initialize = jest.fn(); destroy = jest.fn(); },
}));

it('G15 · 首扫挂起时保留偏好，扫描完成才清理失效项，拒写后重试保存当前折叠', async () => {
	jest.useFakeTimers();
	Object.assign(window, { activeDocument: document });
	const disk = { ...DEFAULT_SETTINGS, globalTaskFilter: '', enableTaskHierarchy: true, ganttCollapsedTids: ['A', '失效'] };
	const file = Object.assign(new TFile(), { path: 'tasks.md', basename: 'tasks', extension: 'md', stat: { mtime: 1 } });
	let finishScan!: (content: string) => void;
	const pending = new Promise<string>(resolve => { finishScan = resolve; });
	const host = {
		workspace: { on: jest.fn(), onLayoutReady: jest.fn(), getLeavesOfType: () => [] },
		metadataCache: { getFileCache: () => ({
			listItems: [0, 1, 2].map(line => ({ position: { start: { line } } })),
		}) },
		vault: {
			getMarkdownFiles: () => [file], getAbstractFileByPath: () => file,
			read: () => pending, on: jest.fn(), offref: jest.fn(),
		},
	};
	const plugin = new GanttCalendarPlugin(host as never, {} as never);
	const save = jest.fn(async (data: typeof disk) => { disk.ganttCollapsedTids = [...data.ganttCollapsedTids]; disk.ganttColumnWidth = data.ganttColumnWidth; });
	Object.assign(plugin, {
		loadData: async () => disk, saveData: save, registerEvent: jest.fn(), registerView: jest.fn(), addCommand: jest.fn(), addSettingTab: jest.fn(),
		addRibbonIcon: () => ({ addClass: jest.fn() }),
	});
	const state = useCalendarStore.getState;
	try {
		await plugin.onload();
		const cache = plugin.taskCache;
		cache.onUpdate(() => state().notifyTasksUpdated(cache.getAllTasks()));
		const scan = cache.initialize(plugin.settings.globalTaskFilter, plugin.settings.enabledTaskFormats);
		state().setTasks([]);
		expect(state().ganttCollapsedTids).toEqual(['A', '失效']);
		save.mockRejectedValueOnce(new Error('read only'));
		finishScan('- [ ] 发布 %%[tid:: A]%%\n- [ ] 编写 %%[tid:: B]%% %%[parent:: A]%%\n- [ ] 复核 %%[parent:: B]%%');
		await scan;
		expect(state().ganttCollapsedTids).toEqual(['A']);
		state().toggleGanttCollapsed('B');
		state().setGanttColumnWidth(356);
		await jest.advanceTimersByTimeAsync(1000);
		expect(Notice).toHaveBeenCalledWith(i18n.t('gantt.preferenceSaveFailed'));
		expect(state().ganttCollapsedTids).toEqual(['A', 'B']);
		expect(disk.ganttCollapsedTids).toEqual(['A', '失效']);
		// 不再操作折叠，卸载时应自动重试尚未保存的偏好。
	} finally {
		plugin.onunload();
		jest.useRealTimers();
	}
	expect((await new SettingsManager(plugin).loadSettings()).ganttColumnWidth).toBe(356);
	expect((await new SettingsManager(plugin).loadSettings()).ganttCollapsedTids).toEqual(['A', 'B']);
});

it('储存速度不同的前后两次保存仍保留最后一次折叠偏好', async () => {
	Object.assign(window, { activeDocument: document });
	let data = { ...DEFAULT_SETTINGS, ganttCollapsedTids: [] as string[] };
	let release!: () => void;
	const wait = new Promise<void>((resolve) => { release = resolve; });
	const manager = new SettingsManager({
		loadData: () => Promise.resolve(data),
		saveData: async (settings: typeof data) => {
			const copy = { ...settings };
			if (copy.ganttCollapsedTids.length === 1) await wait;
			data = copy;
		},
	} as unknown as GanttCalendarPlugin);
	const settings = await manager.loadSettings();
	settings.ganttCollapsedTids = ['B'];
	const first = manager.saveSettings(settings);
	settings.ganttCollapsedTids = ['B', 'A'];
	const second = manager.saveSettings(settings);
	release();
	await Promise.all([first, second]);
	expect((await manager.loadSettings()).ganttCollapsedTids).toEqual(['B', 'A']);
});

it('TSK-151 persists a pause across reload without changing service settings', async () => {
	Object.assign(window, { activeDocument: document });
	const config = { enabledSources: { caldav: true }, syncInterval: 15, api: { provider: 'feishu', appId: 'fixture', accessToken: 'fixture' } };
	let data: unknown = { ...DEFAULT_SETTINGS, syncConfiguration: config };
	const manager = new SettingsManager({
		loadData: async () => data,
		saveData: async (settings: unknown) => { data = JSON.parse(JSON.stringify(settings)); },
	} as unknown as GanttCalendarPlugin);
	const settings = await manager.loadSettings();
	expect(settings.taskSyncEnabled).toBe(true);
	settings.taskSyncEnabled = false;
	await manager.saveSettings(settings);
	expect(await manager.loadSettings()).toMatchObject({ taskSyncEnabled: false, syncConfiguration: config });
});
