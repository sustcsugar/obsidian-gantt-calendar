/**
 * @jest-environment jsdom
 *
 * R07 桌面日视图 · D5（真实宿主验收 r07-final-F6FFE8CA §1）：窄 leaf 抽屉打开时切换基础主题，
 * 视图子树被整体重挂载——草稿与会话因存于模块级状态而不丢，但抽屉打开态、列表 / 时间线模式、
 * 缩放、暂停跟随、焦点与正在输入的内容全部丢失。
 *
 * 触发链（源码）：ThemeManager 的 body.class 观察者 → main.ts `refreshAllViews()` → `refreshSettings()`
 * → `bumpSettings()` → App.tsx 视图容器 `key={`${viewType}-${settingsVersion}`}` 变化 → 重挂载。
 *
 * 这里通过**真实 App**（而不是直接挂 DayView）复现：把宿主主题切换的下游信号 `bumpSettings()` 直接触发，
 * 对视图根 / 随想槽位 / 草稿输入框三处节点打身份标记，核对是否重挂载，以及视图级状态与焦点是否保留。
 * 对照组：真正的设置变更（起止字段等）在不重挂载的前提下仍必须生效；其他视图容器的 key 行为不变。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Platform } from 'obsidian';
import { App } from '../src/ui/App';
import { PluginContext } from '../src/ui/pluginContext';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { initializeI18n, setLanguage } from '../src/i18n/i18n';
import { wireDayExecutionSlots } from '../src/ui/views/dayExecutionWiring';
import { __resetDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { installObsidianDom } from './harness/obsidianDom';
import type { GCTask, IPluginContext } from '../src/types';

/**
 * 与 calendarHierarchy.test 同一桩：motion 在 jsdom 里没有动画帧，AnimatePresence 的退场
 * 永不结束，换 key 后旧子树会一直挂着，掩盖真实的重挂载。按透传渲染后 key 变化即替换，与宿主一致。
 */
jest.mock('motion/react', () => ({
	useIsPresent: () => true,
	AnimatePresence: ({ children }: { children: unknown }) => children,
	motion: { div: ({ children, className, style }: { children?: unknown; className?: string; style?: unknown }) =>
		jest.requireActual<typeof import('react')>('react').createElement('div', { className, style }, children as never) },
}));

const moment = jest.requireActual<typeof import('moment')>('moment');

const workspaceStub = {
	rootSplit: {},
	on: () => ({}),
	offref: () => {},
};
const settings: Record<string, unknown> = {
	enableDailyNote: true,
	startOnMonday: false,
	taskStatuses: [],
	ganttStartField: 'startDate',
	ganttEndField: 'dueDate',
	dailyNotePath: 'Daily',
	dailyNoteNameFormat: 'yyyy-MM-dd',
	dailyNoteTemplatePath: '',
	globalTaskFilter: '',
	dayViewShowCheckbox: true,
	dayViewShowTags: true,
	dayViewShowPriority: true,
	dayViewShowTicktick: true,
	recurringTaskDisplayLimit: 5,
	memo: { showDayMemos: true, enabled: ['daily'], destination: 'daily' },
};
const plugin = {
	app: {
		workspace: workspaceStub,
		vault: {
			getFiles: () => [], getMarkdownFiles: () => [], getFileByPath: () => null, getAbstractFileByPath: () => null,
			createFolder: async () => ({}), on: () => ({}), offref: () => {},
			cachedRead: async () => '', read: async () => '', process: async () => {}, create: async () => ({}),
		},
		loadLocalStorage: () => null,
		saveLocalStorage: () => {},
	},
	settings,
	dailyNoteIndex: {},
	saveSettings: async () => {},
	refreshCalendarViews: () => {},
	taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
} as unknown as IPluginContext;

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
	if (!window.matchMedia) {
		window.matchMedia = (query: string) => ({
			matches: false, media: query, onchange: null,
			addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
			dispatchEvent: () => false,
		});
	}
	await initializeI18n('zh');
});

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
	jest.setSystemTime(NOW);
	Platform.isPhone = false;
	// 每个用例从干净副本开始，设置变更用例可就地改 settings
	Object.keys(settings).forEach((k) => delete settings[k]);
	Object.assign(settings, {
		enableDailyNote: true, startOnMonday: false, taskStatuses: [],
		ganttStartField: 'startDate', ganttEndField: 'dueDate',
		dailyNotePath: 'Daily', dailyNoteNameFormat: 'yyyy-MM-dd', dailyNoteTemplatePath: '', globalTaskFilter: '',
		dayViewShowCheckbox: true, dayViewShowTags: true, dayViewShowPriority: true, dayViewShowTicktick: true,
		recurringTaskDisplayLimit: 5,
		memo: { showDayMemos: true, enabled: ['daily'], destination: 'daily' },
	});
	plugin.settings = settings as unknown as IPluginContext['settings'];
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: new Date(2026, 11, 25) });
	__resetDayExecutionSlots();
	installLeafWidth(1280);
	unwire = wireDayExecutionSlots({ settings: settings });
	container = document.createElement('div');
	document.body.appendChild(container);
	root = createRoot(container);
});

afterEach(async () => {
	unwire?.();
	unwire = null;
	await act(async () => root.unmount());
	container.remove();
	__resetDayExecutionSlots();
	jest.useRealTimers();
	setLanguage('zh');
});

async function mountApp(tasks: GCTask[] = [], width = 1280): Promise<void> {
	installLeafWidth(width);
	await act(async () => {
		useCalendarStore.setState({ tasks, currentDate: new Date(2026, 11, 25) });
		root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(App)));
	});
}

const q = <T extends Element = HTMLElement>(selector: string): T | null => container.querySelector<T>(selector);
async function click(selector: string): Promise<void> {
	const el = q<HTMLButtonElement>(selector);
	expect(el).toBeTruthy();
	await act(async () => { el!.click(); });
}
async function typeInto(selector: string, value: string): Promise<HTMLElement> {
	const area = q<HTMLElement>(selector);
	expect(area).toBeTruthy();
	await act(async () => {
		area!.focus();
		const proto = area instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
		Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(area, value);
		area!.dispatchEvent(new Event('input', { bubbles: true }));
	});
	return area!;
}

/** 宿主切换明暗主题的下游信号：ThemeManager → refreshAllViews → refreshSettings → bumpSettings */
async function switchTheme(): Promise<void> {
	await act(async () => { useCalendarStore.getState().bumpSettings(); });
}

type Marks = { root?: string; slot?: string; draft?: string };
/** 给视图根 / 随想槽位 / 草稿输入框打身份标记；切主题后再读，标记丢失即节点被替换（重挂载） */
function mark(): Marks {
	const m: Marks = {};
	const rootEl = q('[data-day-planner]');
	const slot = q('[data-day-journal-slot]');
	const draft = q('[data-day-journal-draft]');
	if (rootEl) { m.root = 'r'; rootEl.setAttribute('data-d5-mark', 'r'); }
	if (slot) { m.slot = 's'; slot.setAttribute('data-d5-mark', 's'); }
	if (draft) { m.draft = 'd'; draft.setAttribute('data-d5-mark', 'd'); }
	return m;
}
function readMarks(): Marks {
	return {
		root: q('[data-day-planner]')?.getAttribute('data-d5-mark') ?? undefined,
		slot: q('[data-day-journal-slot]')?.getAttribute('data-d5-mark') ?? undefined,
		draft: q('[data-day-journal-draft]')?.getAttribute('data-d5-mark') ?? undefined,
	};
}

/** 窄 leaf（480）：抽屉模式。打开抽屉并输入随想草稿，焦点停在输入框 */
async function openDrawerWithDraft(tasks: GCTask[], draft: string): Promise<void> {
	await mountApp(tasks, 480);
	expect(q('[data-day-workspace]')!.getAttribute('data-drawer')).toBe('true');
	expect(q('[data-day-workspace]')!.getAttribute('data-panel-open')).toBe('false');
	await click('[data-toggle-panel]');
	expect(q('[data-day-workspace]')!.getAttribute('data-panel-open')).toBe('true');
	await typeInto('[data-day-journal-draft]', draft);
	expect(document.activeElement).toBe(q('[data-day-journal-draft]'));
}

describe('D5 · 窄 leaf 抽屉打开时切换基础主题', () => {
	test('抽屉保持打开、草稿与焦点保留、视图子树不重挂载', async () => {
		await openDrawerWithDraft([task('A', '09:00', '11:00')], 'D5 草稿-切主题前');
		const before = mark();
		expect(before).toEqual({ root: 'r', slot: 's', draft: 'd' });

		await switchTheme();

		// 不重挂载：三处节点身份标记都在
		expect(readMarks()).toEqual({ root: 'r', slot: 's', draft: 'd' });
		// 抽屉仍打开（宿主实测：重挂载后 open=false）
		expect(q('[data-day-workspace]')!.getAttribute('data-drawer')).toBe('true');
		expect(q('[data-day-workspace]')!.getAttribute('data-panel-open')).toBe('true');
		// 草稿与焦点保留（焦点仍在输入框，而不是落回 body）
		expect(q<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('D5 草稿-切主题前');
		expect(document.activeElement).toBe(q('[data-day-journal-draft]'));
	});

	test('列表模式、缩放与暂停跟随在切主题后保留', async () => {
		await mountApp([task('A', '09:00', '11:00')]);
		// 缩放两档到 128（步长 16）并暂停跟随（滚轮为主动输入），再切到列表模式
		await click('[data-zoom-in]');
		await click('[data-zoom-in]');
		expect(q('[data-hour-px-label]')!.textContent).toContain('128');
		const scroll = q<HTMLElement>('[data-day-scroll]')!;
		await act(async () => { scroll.dispatchEvent(new Event('wheel')); });
		expect(q('[data-follow-now]')!.getAttribute('aria-pressed')).toBe('false');
		await click('[data-agenda-mode]');
		expect(q('[data-day-agenda]')).toBeTruthy();

		await switchTheme();

		expect(q('[data-day-agenda]')).toBeTruthy();
		// 回到时间线：控制条第一颗即「时间线」切换（列表模式下缩放控件不渲染）
		await click('[data-plan-controls] > button:first-child');
		expect(q('[data-hour-px-label]')!.textContent).toContain('128');
		expect(q('[data-follow-now]')!.getAttribute('aria-pressed')).toBe('false');
	});

	test('专注会话在切主题后仍是同一会话并继续计时', async () => {
		const { Pomodoro } = await import('../src/tasks/pomodoro');
		const { createDayExecutionFocusController } = await import('../src/ui/views/DayExecutionFocus');
		const clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: () => {} }, jest.fn());
		const controller = createDayExecutionFocusController({ clock });
		unwire?.();
		unwire = wireDayExecutionSlots({ settings: settings, focus: controller.source, focusController: controller });
		try {
			const a = task('A', '09:00', '11:00');
			await mountApp([a], 480);
			await click('[data-toggle-panel]');
			act(() => { expect(controller.start(a).ok).toBe(true); });
			const sessionKey = clock.snapshot().active!.id;
			act(() => { jest.advanceTimersByTime(3 * 60000); });
			await switchTheme();
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(controller.elapsedMs()).toBeGreaterThanOrEqual(3 * 60000);
			// 状态卡仍在抽屉里显示运行态
			expect(q('[data-day-focus-status]')!.getAttribute('data-day-focus-status')).toBe('running');
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('D5 对照 · 真正的设置变更仍生效，其他视图 key 行为不变', () => {
	test('不重挂载的前提下，改卡片显示配置（复选框 / 标签）后 bumpSettings 仍生效', async () => {
		await mountApp([task('A', '09:00', '11:00')], 1280);
		expect(q('[data-day-planner]')!.getAttribute('data-d5-mark')).toBeNull();
		const rootEl = q('[data-day-planner]')!;
		rootEl.setAttribute('data-d5-mark', 'r');
		expect(container.textContent).toContain('A');
		expect(q('[data-day-scroll] input[type="checkbox"]')).toBeTruthy();

		// 真正的设置变更：卡片隐藏复选框、隐藏标签（timelineConfig 以 plugin.settings 为 memo 键，
		// 修复前只有重挂载才会重算）
		settings.dayViewShowCheckbox = false;
		settings.dayViewShowTags = false;
		await switchTheme(); // 同一信号；设置变更也走 bumpSettings

		// 不重挂载（节点身份保留），但设置已生效
		expect(q('[data-day-planner]')!.getAttribute('data-d5-mark')).toBe('r');
		expect(q('[data-day-scroll] input[type="checkbox"]')).toBeNull();
	});

	test('不重挂载的前提下，改起止字段后 bumpSettings 仍生效（时间块按新字段重新投影）', async () => {
		// 任务 A 只带 startDate/dueDate 09:00–11:00：默认字段下是 09:00–11:00 区间；
		// 起点字段改为 scheduledDate 后 A 没有起点字段 → 走锚定回退链按截止 11:00 的后向点任务，
		// 画布上变为 10:00–11:00。跨度标签随之改变，即起止字段已在不重挂载的前提下生效。
		await mountApp([task('A', '09:00', '11:00')], 1280);
		const rootEl = q('[data-day-planner]')!;
		rootEl.setAttribute('data-d5-mark', 'r');
		// 时间块容器（带 style.top 的祖先）持有跨度标签；卡片本身只含标题
		const blockText = (): string => {
			let cur: HTMLElement | null = q<HTMLElement>('[data-task-id="notes/A.md:1"]');
			while (cur && !cur.style.top) cur = cur.parentElement;
			return cur?.textContent ?? '';
		};
		expect(blockText()).toContain('09:00 – 11:00');

		// 真正的设置变更：起点字段改为 scheduledDate
		settings.ganttStartField = 'scheduledDate';
		await switchTheme();

		// 不重挂载（节点身份保留），但起止字段已生效：画布按新字段投影
		expect(q('[data-day-planner]')!.getAttribute('data-d5-mark')).toBe('r');
		expect(blockText()).toContain('10:00 – 11:00');
		expect(blockText()).not.toContain('09:00 – 11:00');
	});

	test('跨日周期的两段在真实画布同时渲染，修改上限后仅保留前次尾段', async () => {
		const source = task('夜班', '23:00', '01:00');
		source.startDate!.setDate(22);
		source.dueDate!.setDate(23);
		source.repeat = 'every day';
		await mountApp([source]);
		const spans = () => Array.from(container.querySelectorAll('[data-day-scroll] .gc-day-canvas__block-time'), el => el.textContent);
		expect(spans()).toEqual(['00:00 – 01:00', '23:00 – 24:00']);
		settings.recurringTaskDisplayLimit = 1;
		await switchTheme();
		expect(spans()).toEqual(['00:00 – 01:00']);
	});

	test('日视图周期预览遵循数量设置、标签和状态筛选', async () => {
		const source = task('站会', '14:00', '15:00');
		source.startDate!.setDate(24);
		source.dueDate!.setDate(24);
		source.repeat = 'every day';
		source.tags = ['team/dev'];
		await mountApp([source]);
		const preview = () => q('[data-day-scroll] .gc-day-canvas__block');
		const { setTagFilter, setStatusFilter, viewFilters } = useCalendarStore.getState();
		try {
			expect(preview()?.textContent).toContain('14:00 – 15:00');
			await act(async () => {
				const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 80 });
				preview()!.dispatchEvent(Object.assign(down, { pointerType: 'touch', pointerId: 7, isPrimary: true }));
				jest.advanceTimersByTime(800);
			});
			expect(document.querySelector('.gc-canvas-drag-chip')).toBeNull();
			await act(async () => setTagFilter('day', { selectedTags: ['other'], operator: 'OR' }));
			expect(preview()).toBeNull();
			await act(async () => setTagFilter('day', { selectedTags: ['team'], operator: 'OR' }));
			expect(preview()?.textContent).toContain('站会');
			await act(async () => setStatusFilter('day', { selectedStatuses: ['done'] }));
			expect(preview()).toBeNull();
			await act(async () => setStatusFilter('day', { selectedStatuses: ['todo'] }));
			expect(preview()?.textContent).toContain('站会');
			settings.recurringTaskDisplayLimit = 0;
			await switchTheme();
			expect(preview()).toBeNull();
			settings.recurringTaskDisplayLimit = 5;
			await switchTheme();
			expect(preview()?.textContent).toContain('站会');
			expect(preview()?.querySelector('[draggable="true"], .gc-day-canvas__handle')).toBeNull();
		} finally {
			await act(async () => useCalendarStore.setState({ viewFilters }));
		}
	});

	test('其他视图容器仍在 settingsVersion 变化时换 key（行为不变）', async () => {
		await mountApp([task('A', '09:00', '11:00')]);
		await act(async () => { useCalendarStore.setState({ viewType: 'week' }); });
		const contentBefore = container.querySelector('.calendar-content')!;
		contentBefore.setAttribute('data-d5-mark', 'w');
		await switchTheme();
		const contentAfter = container.querySelector('.calendar-content')!;
		// 周视图容器被替换（key 含 settingsVersion），与修复前一致
		expect(contentAfter).not.toBe(contentBefore);
		expect(contentAfter.getAttribute('data-d5-mark')).toBeNull();
	});
});

/**
 * D7（复审 v7，r07-review-AF15DD05 §4）：`TaskCard.description` 的 memo 依赖 `plugin.settings` 引用，
 * D5 取消日视图重挂载后，`globalTaskFilter` / `showGlobalFilterInTaskText` 变更不再生效（直到切视图）。
 * 就地修改 settings + bumpSettings（与设置页写入路径同口径），核对卡片描述即时更新且视图不重挂载。
 */
describe('D7 · 全局过滤器显示设置就地变更即时生效（真实 App）', () => {
	const cardText = (): string => q('[data-day-scroll]')?.textContent ?? '';

	test('globalTaskFilter 空 → 非空：卡片描述前缀立即出现，节点不重挂载', async () => {
		await mountApp([task('写周报', '09:00', '11:00')]);
		const rootEl = q('[data-day-planner]')!;
		rootEl.setAttribute('data-d5-mark', 'r');
		expect(cardText()).not.toContain('🎯');

		settings.globalTaskFilter = '🎯';
		settings.showGlobalFilterInTaskText = true;
		await switchTheme();

		expect(q('[data-day-planner]')!.getAttribute('data-d5-mark')).toBe('r');
		expect(cardText()).toContain('🎯');
		expect(cardText()).toContain('🎯 写周报');
	});

	test('替换过滤器文本：前缀随之替换', async () => {
		settings.globalTaskFilter = '🎯';
		settings.showGlobalFilterInTaskText = true;
		await mountApp([task('写周报', '09:00', '11:00')]);
		expect(cardText()).toContain('🎯 写周报');

		settings.globalTaskFilter = '📍';
		await switchTheme();

		expect(cardText()).toContain('📍 写周报');
		expect(cardText()).not.toContain('🎯 写周报');
	});

	test('清空过滤器：前缀消失', async () => {
		settings.globalTaskFilter = '🎯';
		settings.showGlobalFilterInTaskText = true;
		await mountApp([task('写周报', '09:00', '11:00')]);
		expect(cardText()).toContain('🎯 写周报');

		settings.globalTaskFilter = '';
		await switchTheme();

		expect(cardText()).not.toContain('🎯');
		expect(cardText()).toContain('写周报');
	});

	test('showGlobalFilterInTaskText 关闭再开启：前缀消失又出现（复审探针 C2）', async () => {
		settings.globalTaskFilter = '🎯';
		settings.showGlobalFilterInTaskText = true;
		await mountApp([task('写周报', '09:00', '11:00')]);
		const rootEl = q('[data-day-planner]')!;
		rootEl.setAttribute('data-d5-mark', 'r');
		expect(cardText()).toContain('🎯 写周报');

		settings.showGlobalFilterInTaskText = false;
		await switchTheme();
		expect(q('[data-day-planner]')!.getAttribute('data-d5-mark')).toBe('r');
		expect(cardText()).not.toContain('🎯');
		expect(cardText()).toContain('写周报');

		settings.showGlobalFilterInTaskText = true;
		await switchTheme();
		expect(q('[data-day-planner]')!.getAttribute('data-d5-mark')).toBe('r');
		expect(cardText()).toContain('🎯 写周报');
	});
});
