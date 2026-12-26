/**
 * @jest-environment jsdom
 *
 * TSK-220 集成测试：当前与下一项区块经「真实接线入口」挂进 DayView。
 *
 * 接线入口是 wireDayExecutionSlots（main.ts onload 调用的同一函数），而不是测试里手动
 * registerDayExecutionSlot——这样守住的是插件真实加载路径：注册、字段来源、222 专注输入预留、
 * 清理，以及区块在日期模式 / 筛选 / 跨窗口 / 午夜下的行为。
 *
 * 不改动 DayExecutionSelection* 模块本身（TSK-220 作者负责）。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DayView } from '../src/ui/views/DayView';
import { __resetDayExecutionSlots, listDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { PluginContext } from '../src/ui/pluginContext';
import { TooltipProvider } from '../src/ui/components/TooltipProvider';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { Platform } from 'obsidian';
import type { IPluginContext, GCTask } from '../src/types';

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

const settings = {
	enableDailyNote: true,
	startOnMonday: false,
	taskStatuses: [],
	ganttStartField: 'startDate',
	ganttEndField: 'dueDate',
	dailyNotePath: 'Daily',
	globalTaskFilter: '',
	dailyNoteNameFormat: 'yyyy-MM-dd',
};
const plugin = {
	app: {
		workspace: workspaceStub,
		vault: {
			getAbstractFileByPath: () => null,
			getFileByPath: () => null,
			getMarkdownFiles: () => [],
			getFiles: () => [],
			on: () => ({}),
			offref: () => {},
			createFolder: async () => ({}),
			cachedRead: async () => '',
			read: async () => '',
			process: async () => {},
			create: async () => ({}),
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

/** 固定时钟：2026-12-25 10:30（今天） */
const NOW = new Date(2026, 11, 25, 10, 30);
function task(id: string, start: string, end: string, extra: Partial<GCTask> = {}): GCTask {
	return {
		description: id, filePath: `notes/${id}.md`, lineNumber: 1,
		startDate: new Date(`2026-12-25T${start}`), dueDate: new Date(`2026-12-25T${end}`),
		datePrecision: { startDate: 'time', dueDate: 'time' },
		...extra,
	} as unknown as GCTask;
}

let root: Root;
let container: HTMLDivElement;
let unwire: (() => void) | null = null;

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
	jest.setSystemTime(NOW);
	const today = new Date(2026, 11, 25);
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: today });
	__resetDayExecutionSlots();
	workspaceEvents.clear();
	(window as unknown as { ResizeObserver?: unknown }).ResizeObserver = class {
		constructor(private cb: ResizeObserverCallback) {}
		observe(target: Element): void {
			Object.defineProperty(target, 'clientWidth', { value: 1280, configurable: true });
			// 与共享挂载测试一致：同步派发首帧宽度。jsdom 无布局，clientWidth 初始为 0，
			// 若延迟到微任务才报告宽度，视图会先按「窄叶」把面板收起一次（产品行为正确，但面板就不渲染了）
			this.cb([{ target, contentRect: { width: 1280 } } as ResizeObserverEntry], this);
		}
		unobserve(): void {}
		disconnect(): void {}
	};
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
});

async function mount(tasks: GCTask[] = [], date: Date = new Date(2026, 11, 25)): Promise<void> {
	useCalendarStore.setState({ tasks, currentDate: date });
	await act(async () => {
		// 与 App.tsx 一致：DayView 在真实入口里位于 TooltipProvider 内（面板区块的按钮带 tooltip）
		root.render(createElement(PluginContext.Provider, { value: plugin },
			createElement(TooltipProvider, null, createElement(DayView))));
	});
}

// 延迟导入：接线模块在测试内按需加载，避免在「未接线」时影响其他用例的注册表
// （但模块本身是纯函数，导入无副作用，这里仍按常规导入）
import { wireDayExecutionSlots } from '../src/ui/views/dayExecutionWiring';

describe('TSK-220 integration: current & next slot through the real wiring entry', () => {
	test('wiring registers the selection slot once; unwiring removes it and is idempotent', () => {
		expect(listDayExecutionSlots().map((s) => s.id)).not.toContain('day-execution-selection');
		unwire = wireDayExecutionSlots({ settings });
		expect(listDayExecutionSlots().map((s) => s.id)).toContain('day-execution-selection');
		// 重复接线不叠加（注册表按 id 幂等替换）
		wireDayExecutionSlots({ settings });
		expect(listDayExecutionSlots().filter((s) => s.id === 'day-execution-selection')).toHaveLength(1);
		unwire();
		unwire = null;
		expect(listDayExecutionSlots().map((s) => s.id)).not.toContain('day-execution-selection');
	});

	test('today renders the current item chosen by schedule and the next item, with overlap flagged', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([
			task('A', '09:00', '11:00'),
			task('B', '10:00', '12:00'),
			task('C', '13:00', '14:00'),
		]);
		const section = container.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]');
		expect(section).toBeTruthy();
		// 当前项（R07-02）：覆盖 10:30 的 A（09:00）与 B（10:00）重叠，未固定且无既有自动项时
		// 选「最近开始」的一项 = B（10:00 开始，最晚）；A 作为重叠项列出并提供固定入口
		const current = section!.querySelector<HTMLElement>('[data-des-current]')!;
		expect(current.textContent).toBe('B');
		expect(section!.querySelectorAll('[data-des-overlap]').length).toBeGreaterThan(0);
		expect(section!.querySelector<HTMLElement>('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');
		// 下一项：尚未开始的最早时段 C
		expect(section!.querySelector<HTMLElement>('[data-des-next] [data-des-name]')!.textContent).toBe('C');
		// 时间线按起止字段定位入口存在
		expect(section!.querySelector('[data-des-next-jump]')).toBeTruthy();
	});

	test('pinning the overlapping item makes it current; unpinning returns to the automatic pick', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([task('A', '09:00', '11:00'), task('B', '10:00', '12:00')]);
		const section = (): HTMLElement => container.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]')!;
		// 自动选择：最近开始者 B
		expect(section().querySelector('[data-des-current]')!.textContent).toBe('B');
		expect(section().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');

		// 重叠行（A）提供固定入口：固定 A 使其越过「最近开始」规则成为当前项。
		// 注意当前项 B 自己也有固定按钮（防止自动项被切走），选择器须限定在重叠行内
		const pinA = section().querySelector<HTMLButtonElement>('[data-des-row][data-des-role=overlap] [data-des-pin]');
		expect(pinA).toBeTruthy();
		expect(pinA!.getAttribute('data-des-pin')).toContain('A.md');
		await act(async () => { pinA!.click(); });
		expect(section().querySelector('[data-des-current]')!.textContent).toBe('A');
		expect(section().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');

		// 解除固定：回到自动选择（最近开始者 B）
		await act(async () => { section().querySelector<HTMLButtonElement>('[data-des-unpin]')!.click(); });
		expect(section().querySelector('[data-des-current]')!.textContent).toBe('B');
		expect(section().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');
	});

	test('past and future days do not render the selection slot (R07-08)', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([task('A', '09:00', '11:00')], new Date(2026, 11, 24));
		expect(container.querySelector('[data-day-slot="day-execution-selection"]')).toBeNull();
		await mount([task('A', '09:00', '11:00')], new Date(2026, 11, 26));
		expect(container.querySelector('[data-day-slot="day-execution-selection"]')).toBeNull();
	});

	test('switching past → today → past mounts and unmounts the slot with the date mode', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([task('A', '09:00', '11:00')], new Date(2026, 11, 24));
		expect(container.querySelector('[data-day-slot="day-execution-selection"]')).toBeNull();
		await mount([task('A', '09:00', '11:00')], new Date(2026, 11, 25));
		expect(container.querySelector('[data-day-slot="day-execution-selection"]')).toBeTruthy();
		await mount([task('A', '09:00', '11:00')], new Date(2026, 11, 24));
		expect(container.querySelector('[data-day-slot="day-execution-selection"]')).toBeNull();
	});

	test('crossing midnight: the slot stops rendering once the canvas day is no longer today', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([task('A', '09:00', '11:00')]);
		expect(container.querySelector('[data-day-slot="day-execution-selection"]')).toBeTruthy();
		// 时钟越过午夜 + 区块的 30s 刻度推进触发重渲染；视图仍显示 12-25，但它已不是今天
		await act(async () => {
			jest.setSystemTime(new Date(2026, 11, 26, 0, 0, 1));
			jest.advanceTimersByTime(60_000);
		});
		// 区块按「画布日是否仍为今天」自行卸载内容（模块契约），不凭过期时段继续显示当前项
		const section = container.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]');
		const active = section?.querySelector('[data-des-active]');
		expect(active).toBeNull();
	});

	test('selection projects from the full task set rather than only the visible model (R07-02 / A7)', async () => {
		unwire = wireDayExecutionSlots({ settings });
		// Done 已完成、Open 未完成，两者都覆盖 10:30
		const done = task('Done', '09:00', '11:00', { checked: true } as Partial<GCTask>);
		const open = task('Open', '10:00', '12:00');
		await mount([done, open]);
		const section = container.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]')!;
		// 已完成的时段不是有效时段（isLiveItem），当前项只能是未完成的 Open
		expect(section.querySelector('[data-des-current]')!.textContent).toBe('Open');
	});

	test('moving the leaf into a popout keeps the slot mounted and its pinned state; the selection follows context.doc', async () => {
		unwire = wireDayExecutionSlots({ settings });
		await mount([task('A', '09:00', '11:00'), task('B', '10:00', '12:00')]);
		const section = (): HTMLElement => container.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]')!;
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		expect(section().querySelector('[data-des-current]')!.textContent).toBe('B');
		// 固定重叠项 A，使其成为当前项（越过最近开始规则）
		await act(async () => { section().querySelector<HTMLButtonElement>('[data-des-row][data-des-role=overlap] [data-des-pin]')!.click(); });
		expect(section().querySelector('[data-des-current]')!.textContent).toBe('A');
		const nodeBefore = section().querySelector('[data-des-root]');

		const pop = document.implementation.createHTMLDocument('popout');
		Object.defineProperty(pop, 'defaultView', { configurable: true, get: () => window });
		Object.defineProperty(pop, 'hidden', { configurable: true, get: () => false });
		Object.defineProperty(view, 'ownerDocument', { value: pop, configurable: true });
		await act(async () => { emitLayoutChange(); });

		// 同一节点、固定状态保留（不重挂载）；内容仍可见
		expect(section().querySelector('[data-des-root]')).toBe(nodeBefore);
		expect(section().querySelector('[data-des-current]')!.textContent).toBe('A');
		expect(section().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');
	});
});
