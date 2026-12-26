/**
 * @jest-environment jsdom
 *
 * R07 integration (TSK-220 / TSK-223) through the real wiring entry.
 *
 * Every case mounts the real DayView under TooltipProvider with only synthetic
 * tasks and an in-memory vault: no private notes, no host instance.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TFile, Platform } from 'obsidian';
import { DayView } from '../src/ui/views/DayView';
import { __resetDayExecutionSlots, listDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { getDayExecutionJournal, wireDayExecutionSlots } from '../src/ui/views/dayExecutionWiring';
import { PluginContext } from '../src/ui/pluginContext';
import { TooltipProvider } from '../src/ui/components/TooltipProvider';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { initializeI18n, setLanguage } from '../src/i18n/i18n';
import { installObsidianDom } from './harness/obsidianDom';
import type { IPluginContext, GCTask } from '../src/types';

const moment = jest.requireActual<typeof import('moment')>('moment');

const workspaceEvents = new Map<string, Set<() => void>>();
const emitLayoutChange = (): void => { for (const cb of workspaceEvents.get('layout-change') ?? []) cb(); };
const workspaceStub = {
	rootSplit: {},
	on: (name: string, cb: () => void) => {
		if (!workspaceEvents.has(name)) workspaceEvents.set(name, new Set());
		workspaceEvents.get(name)!.add(cb);
		return { name, fn: cb };
	},
	offref: (ref: { name: string; fn: () => void }) => { workspaceEvents.get(ref.name)?.delete(ref.fn); },
};

// ===== 合成库：只在内存里维护 Daily 日记与 memos 行，不接触真实笔记 =====
const sources = new Map<string, string>();
let files: TFile[] = [];
function dailyFile(path: string): TFile {
	const base = path.slice(path.lastIndexOf('/') + 1, -3);
	return Object.assign(new TFile(), {
		path, extension: 'md', basename: base, name: `${base}.md`,
		stat: { ctime: Date.now(), mtime: Date.now() },
	});
}
function resetVault(): void {
	sources.clear();
	files = [];
	sources.set('Daily/2026-12-24.md', '## memos\n- 18:10 昨日随想\n');
	sources.set('Daily/2026-12-25.md', '## memos\n');
	files = [...sources.keys()].map(dailyFile);
}
const vault = {
	getFiles: () => files,
	getMarkdownFiles: () => files,
	getFileByPath: (path: string) => files.find((f) => f.path === path) ?? null,
	getAbstractFileByPath: (path: string) => files.find((f) => f.path === path) ?? null,
	createFolder: jest.fn(async () => ({})),
	on: jest.fn(() => ({})),
	offref: jest.fn(),
	cachedRead: async (file: TFile) => sources.get(file.path) ?? '',
	read: async (file: TFile) => sources.get(file.path) ?? '',
	process: async (file: TFile, fn: (text: string) => string) => {
		sources.set(file.path, fn(sources.get(file.path) ?? ''));
	},
	create: jest.fn(async (path: string, text: string) => {
		sources.set(path, text);
		const file = dailyFile(path);
		files.push(file);
		return file;
	}),
};

const settings = {
	enableDailyNote: true,
	startOnMonday: false,
	taskStatuses: [],
	ganttStartField: 'startDate',
	ganttEndField: 'dueDate',
	dailyNotePath: 'Daily',
	dailyNoteNameFormat: 'yyyy-MM-dd',
	dailyNoteTemplatePath: '',
	globalTaskFilter: '',
	// 与 DayView 的 MemoStrip 门禁一致：日视图随想需显式开启
	memo: { showDayMemos: true, enabled: ['daily'], destination: 'daily' },
};
const plugin = {
	app: {
		workspace: workspaceStub,
		vault,
		loadLocalStorage: () => null,
		saveLocalStorage: () => {},
	},
	settings,
	dailyNoteIndex: {},
	saveSettings: async () => {},
	refreshCalendarViews: () => {},
	taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
} as unknown as IPluginContext;

/** 固定时钟：2026-12-25 10:30（今天） */
const NOW = new Date(2026, 11, 25, 10, 30);
function task(id: string, start: string, end: string): GCTask {
	return {
		description: id, filePath: `notes/${id}.md`, lineNumber: 1,
		startDate: new Date(`2026-12-25T${start}`), dueDate: new Date(`2026-12-25T${end}`),
		datePrecision: { startDate: 'time', dueDate: 'time' },
	} as unknown as GCTask;
}

function installLeafWidth(width: number): void {
	(window as unknown as { ResizeObserver?: unknown }).ResizeObserver = class {
		constructor(private cb: ResizeObserverCallback) {}
		observe(target: Element): void {
			Object.defineProperty(target, 'clientWidth', { value: width, configurable: true });
			this.cb([{ target, contentRect: { width } as DOMRectReadOnly } as ResizeObserverEntry], this);
		}
		unobserve(): void {}
		disconnect(): void {}
	};
}

let root: Root;
let container: HTMLDivElement;
let unwire: (() => void) | null = null;

beforeAll(async () => {
	installObsidianDom();
	Object.assign(window, { moment });
	await initializeI18n('zh');
});

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
	jest.setSystemTime(NOW);
	const today = new Date(2026, 11, 25);
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: today });
	__resetDayExecutionSlots();
	workspaceEvents.clear();
	resetVault();
	vault.createFolder.mockClear();
	vault.create.mockClear();
	setLanguage('zh');
	// 默认按宽 leaf 挂载；窄窗用例自行覆盖为 480
	installLeafWidth(1280);
	container = document.createElement('div');
	document.body.appendChild(container);
	root = createRoot(container);
});

afterEach(async () => {
	unwire?.();
	unwire = null;
	await act(async () => root.unmount());
	container.remove();
	jest.useRealTimers();
	Platform.isPhone = false;
	setLanguage('zh');
});

async function mount(tasks: GCTask[] = [], date: Date = new Date(2026, 11, 25)): Promise<void> {
	await act(async () => {
		useCalendarStore.setState({ tasks, currentDate: date });
		root.render(createElement(PluginContext.Provider, { value: plugin },
			createElement(TooltipProvider, null, createElement(DayView))));
	});
}

async function click(selector: string): Promise<void> {
	const el = container.querySelector<HTMLButtonElement>(selector);
	expect(el).toBeTruthy();
	await act(async () => { el!.click(); });
}

async function type(selector: string, value: string): Promise<HTMLTextAreaElement> {
	const area = container.querySelector<HTMLTextAreaElement>(selector);
	expect(area).toBeTruthy();
	await act(async () => {
		area!.focus();
		Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, value);
		area!.dispatchEvent(new Event('input', { bubbles: true }));
	});
	return area!;
}

describe('R07 integration: real entry wiring of current/next and quick memo/journal', () => {
	test('wiring registers the selection and journal slots once and removes both on cleanup', () => {
		expect(listDayExecutionSlots()).toHaveLength(0);
		unwire = wireDayExecutionSlots({ settings });
		// 不传 focusController 时只注册选择与随想（待处理区块始终注册，专注区块需控制器）
		expect(listDayExecutionSlots().map((s) => s.id))
			.toEqual(['day-execution-selection', 'day-execution-schedule', 'day-execution-journal']);
		// 重复接线不叠加：注册表按 id 替换
		wireDayExecutionSlots({ settings });
		expect(listDayExecutionSlots().map((s) => s.id))
			.toEqual(['day-execution-selection', 'day-execution-schedule', 'day-execution-journal']);
		unwire();
		unwire = null;
		expect(listDayExecutionSlots()).toHaveLength(0);
	});

	test('today mounts the selection and quick memo slot; saving records one memo through the memo service without touching tasks', async () => {
		unwire = wireDayExecutionSlots({ settings });
		const tasks = [task('A', '09:00', '11:00'), task('B', '10:00', '12:00')];
		await mount(tasks);
		// TSK-220 区块经同一接线入口渲染
		const selection = container.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]')!;
		expect(selection).toBeTruthy();
		expect(selection.querySelector('[data-des-current]')!.textContent).toBe('B');
		// TSK-223 快速随想区块挂载
		const slot = container.querySelector<HTMLElement>('[data-day-journal-slot]')!;
		expect(slot).toBeTruthy();
		expect(slot.dataset.dayJournalDay).toBe('2026-12-25');

		await type('[data-day-journal-draft]', '今天上午的进展 #day');
		await click('[data-day-journal-save]');

		// 走既有随想服务写入合成日记的当日 memos，不产生时间块、不改变任务
		expect(sources.get('Daily/2026-12-25.md')).toContain('## memos');
		expect(sources.get('Daily/2026-12-25.md')).toContain('今天上午的进展 #day');
		expect(sources.get('Daily/2026-12-25.md')).toContain('- 10:30');
		expect(useCalendarStore.getState().tasks).toBe(tasks);
		// 草稿清空并出现在当日随想列表
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('');
		expect(container.querySelector('[data-day-journal-slot-memos]')!.textContent).toContain('今天上午的进展 #day');
		expect(getDayExecutionJournal().memosOf('2026-12-25').map((m) => m.body)).toEqual(['今天上午的进展 #day']);
	});

	test('switching dates keeps drafts per day and never writes the other day', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([]);
		await type('[data-day-journal-draft]', '25 日的草稿');
		// 切到 26 日：同一组件实例重渲染，草稿区必须切到 26 日（空）
		await mount([], new Date(2026, 11, 26));
		expect(container.querySelector<HTMLElement>('[data-day-journal-slot]')!.dataset.dayJournalDay).toBe('2026-12-26');
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('');
		expect(getDayExecutionJournal().draftOf('2026-12-25')).toBe('25 日的草稿');

		await type('[data-day-journal-draft]', '26 日的随想');
		await click('[data-day-journal-save]');
		expect(sources.get('Daily/2026-12-26.md')).toContain('26 日的随想');
		expect(sources.get('Daily/2026-12-26.md') ?? '').not.toContain('25 日的草稿');
		expect(sources.get('Daily/2026-12-25.md')).not.toContain('26 日的随想');

		// 切回 25 日：未提交草稿仍在
		await mount([], new Date(2026, 11, 25));
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('25 日的草稿');
		expect(getDayExecutionJournal().draftOf('2026-12-26')).toBe('');
	});

	test('execution ↔ journal ↔ collapse keeps quick memo and review drafts and keeps the editor host mounted', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([]);
		const workspace = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		await type('[data-day-journal-draft]', '未提交的随想草稿');

		// 快速随想的「日记」入口切到日记内容（宽窗替换右面板）
		await click('[data-day-journal-open]');
		expect(workspace().dataset.panel).toBe('journal');
		expect(workspace().dataset.panelOpen).toBe('true');
		const side = container.querySelector<HTMLElement>('[data-day-side]')!;
		expect(side.querySelector('[data-day-journal-panel]')).toBeTruthy();
		// 编辑器容器与按日回顾/随想列表并列，且编辑器容器仍挂载
		const editorHost = container.querySelector<HTMLElement>('.gc-day-view__notes-content')!;
		expect(editorHost).toBeTruthy();
		expect(editorHost.hidden).toBe(false);
		expect(container.querySelector<HTMLElement>('[data-day-side-body]')!.hidden).toBe(true);

		// 在日记内容里填写按日回顾，再切回执行
		await type('[data-day-journal-review]', '今天完成了很多');
		expect(getDayExecutionJournal().reviewOf('2026-12-25')).toBe('今天完成了很多');
		await click('[data-day-journal-back]');
		expect(workspace().dataset.panel).toBe('execution');
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('未提交的随想草稿');
		expect(container.querySelector<HTMLElement>('.gc-day-view__notes-content')).toBe(editorHost);
		expect(editorHost.hidden).toBe(true);

		// 收起面板：快速随想卸载，但草稿在共享的按日状态里保留；重新展开后仍在
		await click('[data-toggle-panel]');
		expect(workspace().dataset.panelOpen).toBe('false');
		expect(container.querySelector('[data-day-journal-slot]')).toBeNull();
		await click('[data-toggle-panel]');
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('未提交的随想草稿');

		// 再开日记：按日回顾仍在；编辑器随面板重新挂载（收起时 aside 卸载）
		await click('[data-day-journal-open]');
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-review]')!.value).toBe('今天完成了很多');
		expect(container.querySelector('[data-day-journal-panel]')).toBeTruthy();
		expect(container.querySelector('.gc-day-view__notes-content')).toBeTruthy();
	});

	test('narrow leaf opens the journal as a drawer from the quick memo slot and Escape closes it returning focus', async () => {
		installLeafWidth(480);
		unwire = wireDayExecutionSlots({ settings });
		await mount([]);
		const workspace = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(workspace().dataset.drawer).toBe('true');
		expect(workspace().dataset.panelOpen).toBe('false');
		// 打开执行抽屉，输入草稿
		await click('[data-toggle-panel]');
		expect(workspace().dataset.panelOpen).toBe('true');
		await type('[data-day-journal-draft]', '窄窗草稿');
		// 快速随想的日记按钮把抽屉切到日记内容
		await click('[data-day-journal-open]');
		expect(workspace().dataset.panel).toBe('journal');
		expect(container.querySelector('[data-day-side][data-drawer=true] [data-day-journal-panel]')).toBeTruthy();
		// 抽屉内打开即把焦点移入，Esc 关闭并把焦点还给面板触发按钮
		expect(container.querySelector('[data-day-side]')!.contains(document.activeElement)).toBe(true);
		// 焦点从输入框移开（输入框内的 Esc 保留原生语义）
		container.querySelector<HTMLButtonElement>('[data-close-panel]')!.focus();
		await act(async () => {
			(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});
		expect(container.querySelector('[data-day-side]')).toBeNull();
		expect(document.activeElement).toBe(container.querySelector('[data-toggle-panel]'));
		// 重新打开：草稿保留
		await click('[data-toggle-panel]');
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('窄窗草稿');
	});

	test('moving the leaf to a popout keeps the quick memo node and draft and still saves to the submitted day', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([]);
		await type('[data-day-journal-draft]', '跨窗草稿');
		const slotBefore = container.querySelector<HTMLElement>('[data-day-journal-slot]')!;
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;

		const pop = document.implementation.createHTMLDocument('popout');
		const win = {
			ResizeObserver: (window as unknown as { ResizeObserver: unknown }).ResizeObserver,
			addEventListener: () => {}, removeEventListener: () => {},
			setInterval: window.setInterval.bind(window),
			clearInterval: window.clearInterval.bind(window),
		} as unknown as Window;
		Object.defineProperty(pop, 'defaultView', { configurable: true, get: () => win });
		Object.defineProperty(pop, 'hidden', { configurable: true, get: () => false });
		Object.defineProperty(view, 'ownerDocument', { value: pop, configurable: true });
		await act(async () => { emitLayoutChange(); });

		// 区块不重挂载，组件状态保留
		expect(container.querySelector('[data-day-journal-slot]')).toBe(slotBefore);
		expect(container.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('跨窗草稿');
		await click('[data-day-journal-save]');
		expect(sources.get('Daily/2026-12-25.md')).toContain('跨窗草稿');
		expect(getDayExecutionJournal().draftOf('2026-12-25')).toBe('');
	});

	test('opening the journal for a day without a daily note does not auto-create the file', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([], new Date(2026, 11, 26));
		await click('[data-toggle-journal]');
		expect(container.querySelector('[data-day-journal-panel]')).toBeTruthy();
		expect(sources.has('Daily/2026-12-26.md')).toBe(false);
		expect(vault.create).not.toHaveBeenCalled();
	});

	test('quick memo and journal entry labels follow the host language', async () => {
		unwire = wireDayExecutionSlots({ settings });
		setLanguage('en');
		await mount([]);
		expect(container.querySelector('[data-day-journal-slot-title]')!.textContent).toContain('Quick memo');
		expect(container.querySelector('[data-day-journal-open]')!.getAttribute('aria-label')).toBe('Journal');
		await click('[data-day-journal-open]');
		expect(container.querySelector('[data-day-journal-panel]')!.textContent).toContain('Day review');
		expect(container.querySelector('[data-day-journal-back]')!.textContent).toContain('Back to execution');

		setLanguage('zh');
		await mount([]);
		await click('[data-day-journal-back]');
		expect(container.querySelector('[data-day-journal-slot-title]')!.textContent).toContain('快速随想');
		expect(container.querySelector('[data-day-journal-open]')!.getAttribute('aria-label')).toBe('日记');
	});
});
