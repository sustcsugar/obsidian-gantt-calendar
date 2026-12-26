/**
 * @jest-environment jsdom
 *
 * TSK-222 · R07-A1 / R07-A6 · 日视图真实接线入口（wireDayExecutionSlots 的 focus 输入）
 * 与执行面板、日记切换下的同一专注会话专测。
 * 只使用合成任务与模拟宿主；不改共享接线、DayView 或语言包。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Platform } from 'obsidian';
import { DayView } from '../DayView';
import { __resetDayExecutionSlots } from '../dayExecutionSlots';
import { wireDayExecutionSlots } from '../dayExecutionWiring';
import { registerDayExecutionFocusSlot } from '../DayExecutionFocusPanel';
import { createDayExecutionFocusController } from '../DayExecutionFocus';
import { Pomodoro } from '../../../tasks/pomodoro';
import { PluginContext } from '../../pluginContext';
import { TooltipProvider } from '../../components/TooltipProvider';
import { useCalendarStore } from '../../store/calendarStore';
import { setLanguage } from '../../../i18n/i18n';
import type { GCTask, IPluginContext } from '../../../types';

const workspaceEvents = new Map<string, Set<() => void>>();
const workspaceStub = {
	rootSplit: {},
	on: (name: string, cb: () => void) => {
		if (!workspaceEvents.has(name)) workspaceEvents.set(name, new Set());
		workspaceEvents.get(name)!.add(cb);
		return { name, fn: cb };
	},
	offref: (ref: { name: string; fn: () => void }) => {
		workspaceEvents.get(ref.name)?.delete(ref.fn);
	},
};

const settings = {
	enableDailyNote: true,
	startOnMonday: false,
	taskStatuses: [],
	ganttStartField: 'startDate',
	ganttEndField: 'dueDate',
	enabledTaskFormats: ['tasks', 'dataview'],
};

const localStore = new Map<string, unknown>();

function makePlugin(): IPluginContext {
	return {
		app: {
			workspace: workspaceStub,
			vault: { getAbstractFileByPath: () => null },
			loadLocalStorage: (key: string) => localStore.get(key) ?? null,
			saveLocalStorage: (key: string, value: unknown) => { localStore.set(key, value); },
		},
		settings,
		dailyNoteIndex: {},
		saveSettings: async () => {},
		refreshCalendarViews: () => {},
		taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
	} as unknown as IPluginContext;
}

const plugin = makePlugin();

function mk(id: string, start: string, end: string): GCTask {
	const [sh, sm] = start.split(':').map(Number);
	const [eh, em] = end.split(':').map(Number);
	return {
		filePath: `vault/${id}.md`,
		fileName: `${id}.md`,
		lineNumber: 1,
		content: `- [ ] ${id}`,
		description: id,
		completed: false,
		priority: 'normal',
		status: 'todo',
		tags: [],
		startDate: new Date(2026, 11, 25, sh, sm),
		dueDate: new Date(2026, 11, 25, eh, em),
		datePrecision: { startDate: 'time', dueDate: 'time' },
	};
}

const A = mk('A', '09:00', '10:00');
const B = mk('B', '09:30', '11:00');
const TODAY = new Date(2026, 11, 25);

let root: Root;
let container: HTMLDivElement;
let clock: Pomodoro;
let controller: ReturnType<typeof createDayExecutionFocusController>;
let unwire: (() => void) | null = null;
let unregisterFocus: (() => void) | null = null;

/** 日记编辑器（EmbeddedNoteEditor）使用 Obsidian 注入的 DOM 扩展 */
function installObsidianElementExtensions(): void {
	const proto = HTMLElement.prototype as unknown as {
		empty: (this: HTMLElement) => void;
		createDiv: (this: HTMLElement, options?: { text?: string; cls?: string }) => HTMLDivElement;
	};
	proto.empty = function empty(this: HTMLElement) {
		this.replaceChildren();
	};
	proto.createDiv = function createDiv(this: HTMLElement, options?: { text?: string; cls?: string }) {
		const child = document.createElement('div');
		if (options?.cls) child.className = options.cls;
		if (options?.text) child.textContent = options.text;
		this.appendChild(child);
		return child;
	};
}

beforeAll(() => {
	installObsidianElementExtensions();
});

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
	jest.setSystemTime(new Date(2026, 11, 25, 9, 45));
	setLanguage('zh');
	Platform.isPhone = false;
	(window as unknown as { ResizeObserver?: unknown }).ResizeObserver = class {
		constructor(private cb: ResizeObserverCallback) {}
		observe(target: Element): void {
			Object.defineProperty(target, 'clientWidth', { value: 1280, configurable: true });
			this.cb([{ target, contentRect: { width: 1280 } as DOMRectReadOnly } as ResizeObserverEntry], this);
		}
		unobserve(): void {}
		disconnect(): void {}
	};
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: TODAY });
	__resetDayExecutionSlots();
	workspaceEvents.clear();
	clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
	controller = createDayExecutionFocusController({ clock });
	unwire = wireDayExecutionSlots({ settings, focus: controller.source });
	unregisterFocus = registerDayExecutionFocusSlot({ controller });
	container = document.createElement('div');
	document.body.appendChild(container);
	root = createRoot(container);
});

afterEach(async () => {
	unwire?.();
	unwire = null;
	unregisterFocus?.();
	unregisterFocus = null;
	await act(async () => root.unmount());
	container.remove();
	controller.dispose();
	clock.dispose();
	__resetDayExecutionSlots();
	jest.useRealTimers();
});

async function mount(tasks: GCTask[]): Promise<void> {
	useCalendarStore.setState({ tasks, currentDate: TODAY });
	await act(async () => {
		root.render(createElement(PluginContext.Provider, { value: plugin },
			createElement(TooltipProvider, null, createElement(DayView))));
	});
}

const q = <T extends Element = HTMLElement>(selector: string): T | null => container.querySelector<T>(selector);
const click = async (selector: string): Promise<void> => {
	await act(async () => {
		q<HTMLButtonElement>(selector)!.click();
	});
};

/**
 * 共享接线（DayExecutionSelectionSlot / dayExecutionWiring）需要订阅 focus 源并在其变化时
 * 触发视图重渲染；当前共享接线尚未接入该订阅（由共享接入代理完成，见接线说明）。
 * 这里在控制器动作后用同一任务集触发一次宿主重渲染，验证选择面板拿到最新 focus 关联后的行为。
 */
async function refreshView(tasks: GCTask[]): Promise<void> {
	useCalendarStore.setState({ tasks: [...tasks] });
	await act(async () => {});
}

describe('DayExecutionFocus · DayView 接线下的 R07-A1 与面板切换', () => {
	test('自动选 A → 重叠保留 A → 固定 B → 专注 A 优先 → 暂停仍优先 → 结束回到 B', async () => {
		// 先只有 A：自动当前项为 A
		await mount([A]);
		const selection = (): HTMLElement => q('[data-day-slot="day-execution-selection"]')!;
		expect(selection().querySelector('[data-des-current]')!.textContent).toBe('A');
		expect(selection().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');

		// 加入 B（09:45 两者重叠）：仍保留先前自动选中的 A，并提示重叠
		await mount([A, B]);
		expect(selection().querySelector('[data-des-current]')!.textContent).toBe('A');
		expect(selection().querySelector('[data-des-overlap]')!.textContent).toContain('B');

		// 固定 B
		await click('[data-des-row][data-des-role=overlap] [data-des-pin]');
		expect(selection().querySelector('[data-des-current]')!.textContent).toBe('B');
		expect(selection().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');

		// 为 A 启动专注：专注优先于固定 B
		expect(controller.start(A).ok).toBe(true);
		const sessionKey = clock.snapshot().active?.id;
		await refreshView([A, B]);
		expect(selection().querySelector('[data-des-current]')!.textContent).toBe('A');
		expect(selection().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('focus');
		expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);
		expect(q('[data-day-focus-label]')!.textContent).toBe('A');

		// 面板控件暂停：暂停仍优先于固定 B
		await click('[data-day-focus-action="pause"]');
		await refreshView([A, B]);
		expect(clock.snapshot().active?.until).toBeNull();
		expect(selection().querySelector('[data-des-current]')!.textContent).toBe('A');
		expect(selection().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('focus');
		expect(q('[data-day-focus-pill]')!.textContent).toBe('已暂停');
		expect(controller.source({
			day: TODAY, mode: 'execution', tasks: [A, B], model: { blocks: [], allday: [] },
			openItem: () => {}, jumpTo: () => {}, openJournal: () => {}, openExecution: () => {},
			refresh: () => {}, doc: null,
		})).toMatchObject({ sessionKey, taskKey: 'vault/A.md:1', paused: true });

		// 结束专注：回到仍然有效的固定 B
		await click('[data-day-focus-action="stop"]');
		await refreshView([A, B]);
		expect(selection().querySelector('[data-des-current]')!.textContent).toBe('B');
		expect(selection().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');
		expect(q('[data-day-focus-status]')).toBeNull();
	});

	test('切到日记再回到执行、Home 暂停/继续后仍是同一专注会话', async () => {
		await mount([A, B]);
		expect(controller.start(A).ok).toBe(true);
		const sessionKey = clock.snapshot().active?.id;
		await act(async () => {});
		expect(q('[data-day-focus-status]')).not.toBeNull();
		expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);

		// 切到日记：面板内容变为日记，专注服务会话不中断
		await click('[data-toggle-journal]');
		expect(q('[data-day-side]')!.getAttribute('data-panel-content')).toBe('journal');
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		await act(async () => { jest.advanceTimersByTime(5 * 60000); });
		expect(controller.elapsedMs()).toBe(5 * 60000);

		// 在日记期间由 Home（同一个专注服务）暂停：关联仍保留
		clock.pause();
		await act(async () => { jest.advanceTimersByTime(2 * 60000); });
		expect(controller.elapsedMs()).toBe(5 * 60000);

		// 回到执行：同一会话、暂停态与固定/选择状态仍可访问
		await click('[data-toggle-panel]');
		expect(q('[data-day-side]')!.getAttribute('data-panel-content')).toBe('execution');
		expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);
		expect(q('[data-day-focus-pill]')!.textContent).toBe('已暂停');
		expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:05:00');
		expect(q('[data-day-slot="day-execution-selection"] [data-des-current]')!.textContent).toBe('A');
		expect(q('[data-day-slot="day-execution-selection"] [data-des-kind]')!.getAttribute('data-des-kind')).toBe('focus');

		// 再切面板并继续：恢复计时，仍是同一会话
		await click('[data-toggle-journal]');
		await click('[data-toggle-panel]');
		await click('[data-day-focus-action="resume"]');
		await act(async () => { jest.advanceTimersByTime(2 * 60000); });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:07:00');
		expect(q('[data-day-focus-pill]')!.textContent).toBe('计时中');
		expect(controller.elapsedMs()).toBe(7 * 60000);
	});
});
