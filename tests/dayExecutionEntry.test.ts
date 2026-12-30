/**
 * @jest-environment jsdom
 *
 * R07 entry regression: the plugin's real onload() must register the day execution
 * panel slots (current/next and quick memo/journal) and onunload() must remove them.
 *
 * This guards the wiring call inside main.ts, which unit tests that only call
 * wireDayExecutionSlots() directly cannot see.
 */
import { Notice, TFile } from 'obsidian';
import GanttCalendarPlugin from '../main';
import { listDayExecutionSlots, __resetDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { DEFAULT_SETTINGS } from '../src/settings/constants';

jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'), Platform: { isMobile: true }, Notice: jest.fn(),
}));
jest.mock('../src/settings', () => ({ GanttCalendarSettingTab: class {} }));
jest.mock('../src/commands/commandsIndex', () => ({ registerAllCommands: jest.fn() }));
jest.mock('../src/ui/modals/modalHost', () => ({ initModalHost: jest.fn(), destroyModalHost: jest.fn() }));
jest.mock('../src/utils/dailyNoteSettingsBridge', () => ({
	DailyNoteIndex: class { initialize = jest.fn(); destroy = jest.fn(); },
}));
jest.mock('../src/managers/ThemeManager', () => ({
	ThemeManager: class { initialize = jest.fn(); destroy = jest.fn(); },
}));
jest.mock('../src/managers/SyncManagerBridge', () => ({
	SyncManagerBridge: class { initialize = jest.fn(); destroy = jest.fn(); },
}));

it('plugin onload registers both day execution slots and onunload removes them', async () => {
	jest.useFakeTimers();
	Object.assign(window, { activeDocument: document });
	__resetDayExecutionSlots();
	const disk = { ...DEFAULT_SETTINGS, globalTaskFilter: '', enableDailyNote: true };
	const file = Object.assign(new TFile(), { path: 'tasks.md', basename: 'tasks', extension: 'md', stat: { mtime: 1 } });
	const host = {
		workspace: { on: jest.fn(), onLayoutReady: jest.fn(), getLeavesOfType: () => [] },
		metadataCache: { getFileCache: () => ({ listItems: [] }) },
		vault: {
			getMarkdownFiles: () => [file], getAbstractFileByPath: () => file,
			read: async () => '', on: jest.fn(), offref: jest.fn(),
		},
	};
	const plugin = new GanttCalendarPlugin(host as never, {} as never);
	Object.assign(plugin, {
		loadData: async () => disk, saveData: async () => {}, registerEvent: jest.fn(), registerView: jest.fn(), addCommand: jest.fn(), addSettingTab: jest.fn(),
		addRibbonIcon: () => ({ addClass: jest.fn() }),
	});
	try {
			await plugin.onload();
			// 生产入口按 order 注册：选当前项(10) → 专注(15) → 待处理(30) → 快速随想(90)
			expect(listDayExecutionSlots().map((slot) => slot.id))
				.toEqual([
					'day-execution-selection',
					'day-execution-focus',
					'day-execution-schedule',
					'day-execution-journal',
				]);
		} finally {
		plugin.onunload();
		jest.useRealTimers();
	}
	expect(listDayExecutionSlots()).toHaveLength(0);
	expect(Notice).toBeDefined();
});
