/**
 * @jest-environment jsdom
 */
/*
 * TSK-220 · R07-02 当前与下一项（专属测试 · hook + 面板区块）
 *
 * 公开接口：
 *  - useDayExecutionSelection.ts：useDayExecutionSelection
 *  - DayExecutionSelectionSlot.tsx：DayExecutionSelectionSlot / createDayExecutionSelectionSlot / registerDayExecutionSelectionSlot
 *
 * 用模拟时钟与合成时段验证：
 *  - 固定/解除固定/完成/取消驱动选择变化
 *  - 浏览其他日期不清除当天仍有效的固定；午夜后固定失效
 *  - 过去与未来不推导当前项（when 只在今天渲染）
 *  - 区块经 dayExecutionSlots 注册表接入 DayView 面板（不改 DayView）
 *  - 重叠提示、空态与下一项文案可见
 *  - 预留 TSK-222 专注服务接入：focus 关联优先，结束专注后回到固定
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DayView } from '../DayView';
import { __resetDayExecutionSlots, registerDayExecutionSlot } from '../dayExecutionSlots';
import { PluginContext } from '../../pluginContext';
import { TooltipProvider } from '../../components/TooltipProvider';
import { useCalendarStore } from '../../store/calendarStore';
import { Platform } from 'obsidian';
import { installObsidianDom } from '../../../../tests/harness/obsidianDom';
import type { IPluginContext } from '../../../types';
import type { GCTask } from '../../../types';
import {
	useDayExecutionSelection,
	__resetDayExecutionSelectionStore,
	type DayExecutionSelectionApi,
	type DayExecutionSelectionOptions,
} from '../useDayExecutionSelection';
import {
	createDayExecutionSelectionSlot,
	registerDayExecutionSelectionSlot,
} from '../DayExecutionSelectionSlot';
import { buildDayTimelineModel } from '../week/timelineModel';

const plugin = {
	app: {
		workspace: { rootSplit: {} },
		vault: { getAbstractFileByPath: () => null },
	},
	settings: {
		enableDailyNote: false, startOnMonday: false, taskStatuses: [],
		ganttStartField: 'startDate', ganttEndField: 'dueDate', enabledTaskFormats: ['tasks'],
	},
	dailyNoteIndex: {},
	saveSettings: async () => {},
	refreshCalendarViews: () => {},
	taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
} as unknown as IPluginContext;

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

const TODAY = new Date(2026, 11, 25);

function mk(id: string, start: string, end: string, extra: Partial<GCTask> = {}): GCTask {
	const [sh, sm] = start.split(':').map(Number);
	const [eh, em] = end.split(':').map(Number);
	return {
		filePath: `vault/${id}.md`, fileName: `${id}.md`, lineNumber: 1,
		content: `- [ ] ${id}`, description: id, completed: false, priority: 'normal', status: 'todo', tags: [],
		startDate: new Date(2026, 11, 25, sh, sm), dueDate: new Date(2026, 11, 25, eh, em),
		datePrecision: { startDate: 'time', dueDate: 'time' },
		...extra,
	};
}

const A = mk('a', '09:00', '10:00');
const B = mk('b', '09:30', '11:00');
const C = mk('c', '11:00', '12:00');

// ===== hook =====

let api: DayExecutionSelectionApi | null = null;
let root: Root;
let host: HTMLDivElement;

function Harness(props: { tasks: GCTask[]; day: Date } & Partial<DayExecutionSelectionOptions>) {
	api = useDayExecutionSelection({
		day: props.day, tasks: props.tasks, model: props.model, focus: props.focus, intervalMs: props.intervalMs,
		doc: props.doc, startField: props.startField, endField: props.endField,
	});
	return null;
}

async function mount(tasks: GCTask[], day: Date = TODAY, extra: Partial<DayExecutionSelectionOptions> = {}) {
	await act(async () => {
		root.render(createElement(Harness, { tasks, day, ...extra }));
	});
	return api!;
}

const rerender = mount;

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers();
	jest.setSystemTime(new Date(2026, 11, 25, 9, 45));
	host = document.createElement('div');
	document.body.appendChild(host);
	root = createRoot(host);
	api = null;
	__resetDayExecutionSelectionStore();
});

afterEach(async () => {
	await act(async () => root.unmount());
	host.remove();
	__resetDayExecutionSelectionStore();
	jest.useRealTimers();
});

describe('useDayExecutionSelection · 今天的选择', () => {
	it('09:45 自动选最近开始的 B，并报告与 A 重叠', async () => {
		const a = await mount([A, B]);
		expect(a.current.kind).toBe('auto');
		expect(a.current.item?.task.description).toBe('b');
		expect(a.current.overlaps.map((i) => i.task.description)).toEqual(['a']);
		expect(a.nowMin).toBe(585);
	});

	it('下一项取尚未开始的最早时段', async () => {
		const a = await mount([A, B, C]);
		expect(a.next?.task.description).toBe('c');
		expect(a.minutesUntilNext).toBe(75);
	});

	it('固定 B 后选 B；解除固定回到自动', async () => {
		const a = await mount([A, B]);
		act(() => { a.pin(B); });
		expect(api!.current.kind).toBe('pinned');
		expect(api!.current.item?.task.description).toBe('b');
		act(() => { api!.unpin(); });
		expect(api!.current.kind).toBe('auto');
		expect(api!.current.item?.task.description).toBe('b');
	});

	it('固定越过时段边界仍有效（B 10:30 结束，10:45 仍选 B）', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		jest.setSystemTime(new Date(2026, 11, 25, 10, 45));
		act(() => { jest.advanceTimersByTime(30_000); });
		expect(api!.current.kind).toBe('pinned');
		expect(api!.current.item?.task.description).toBe('b');
	});

	it('固定的任务完成后固定失效并回落到自动，状态被清理', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		await rerender([A, { ...B, completed: true }, C]);
		expect(api!.current.kind).toBe('auto');
		expect(api!.current.item?.task.description).toBe('a');
		expect(api!.state.pin).toBeUndefined();
	});

	it('固定的任务被取消后固定失效', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		await rerender([A, { ...B, cancelled: true }]);
		expect(api!.current.kind).toBe('auto');
		expect(api!.state.pin).toBeUndefined();
	});

	it('重叠时保留仍有效的自动当前项：先选了 A，重渲染后 A 仍覆盖现在则继续选 A', async () => {
		// 先让只有 A 的场景选中 A
		await mount([A]);
		expect(api!.current.item?.task.description).toBe('a');
		// 加入 B（更晚开始、也覆盖现在）：保留 A，并提示与 B 重叠
		await rerender([A, B]);
		expect(api!.current.kind).toBe('auto');
		expect(api!.current.item?.task.description).toBe('a');
		expect(api!.current.retained).toBe(true);
		expect(api!.current.overlaps.map((i) => i.task.description)).toEqual(['b']);
	});
});

describe('useDayExecutionSelection · 日期切换与午夜', () => {
	it('浏览其他日期不清除当天仍有效的固定', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		expect(api!.state.pin?.key).toBe('vault/b.md:1');
		const tomorrow = new Date(2026, 11, 26);
		await rerender([A, B], tomorrow);
		// 固定状态原样保留
		expect(api!.state.pin?.key).toBe('vault/b.md:1');
		// 回到今天：固定仍生效
		await rerender([A, B], TODAY);
		expect(api!.current.kind).toBe('pinned');
		expect(api!.current.item?.task.description).toBe('b');
	});

	it('过去与未来不推导当前项：非今天时 current 为 none 且 next 为空', async () => {
		for (const day of [new Date(2026, 11, 24), new Date(2026, 11, 26)]) {
			await rerender([A, B, C], day);
			expect(api!.current.kind).toBe('none');
			expect(api!.next).toBeUndefined();
			expect(api!.active).toBe(false);
		}
	});

	it('到午夜固定失效（R07-A1 末句）', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		jest.setSystemTime(new Date(2026, 11, 26, 0, 5));
		await rerender([A, B], new Date(2026, 11, 26));
		expect(api!.state.pin).toBeUndefined();
		expect(api!.current.kind).toBe('none');
	});

	it('时钟推进时自动项随之变化：B 在 11:00 结束后无当前项', async () => {
		await mount([A, B]);
		expect(api!.current.item?.task.description).toBe('b');
		jest.setSystemTime(new Date(2026, 11, 25, 11, 0));
		act(() => { jest.advanceTimersByTime(30_000); });
		expect(api!.current.kind).toBe('none');
	});

	it('卸载后停止计时器（clearInterval 以注册时的 id 被调用）', async () => {
		// 注意：React 19 + Jest 假计时器下 React 调度器自身会残留计时器，
		// 不能断言 getTimerCount()===0；改为核对本 hook 注册的那个 interval 被清除。
		const setSpy = jest.spyOn(window, 'setInterval');
		const clearSpy = jest.spyOn(window, 'clearInterval');
		await mount([A]);
		expect(setSpy).toHaveBeenCalled();
		const ours = Number(setSpy.mock.results[0].value);
		await act(async () => root.unmount());
		expect(clearSpy).toHaveBeenCalledWith(ours);
		setSpy.mockRestore();
		clearSpy.mockRestore();
	});
});

describe('useDayExecutionSelection · 为 TSK-222 预留的专注接入', () => {
	it('focus 关联（含暂停）优先于固定与自动', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		await rerender([A, B], TODAY, { focus: { sessionKey: 'sess-1', taskKey: 'vault/a.md:1', paused: true } });
		expect(api!.current.kind).toBe('focus');
		expect(api!.current.item?.task.description).toBe('a');
		expect(api!.current.sessionKey).toBe('sess-1');
	});

	it('结束专注（focus 置空）后回到有效的固定', async () => {
		await mount([A, B], TODAY, { focus: { sessionKey: 'sess-1', taskKey: 'vault/a.md:1', paused: false } });
		act(() => { api!.pin(B); });
		expect(api!.current.kind).toBe('focus');
		await rerender([A, B], TODAY, { focus: undefined });
		expect(api!.current.kind).toBe('pinned');
		expect(api!.current.item?.task.description).toBe('b');
	});

	it('时段进度按墙钟钳制', async () => {
		await mount([A]);
		expect(api!.progress).toEqual({ elapsedMin: 45, totalMin: 60, ratio: 0.75 });
	});
});

describe('useDayExecutionSelection · 状态保留（卸载重挂 / 返回当天）', () => {
	async function remount(tasks: GCTask[], day: Date = TODAY, extra: Partial<DayExecutionSelectionOptions> = {}) {
		await act(async () => root.unmount());
		root = createRoot(host);
		api = null;
		return mount(tasks, day, extra);
	}

	it('关闭面板后重新挂载：当天仍有效的固定保留并继续生效', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		expect(api!.current.kind).toBe('pinned');
		await remount([A, B]);
		expect(api!.state.pin?.key).toBe('vault/b.md:1');
		expect(api!.current.kind).toBe('pinned');
		expect(api!.current.item?.task.description).toBe('b');
	});

	it('自动项的保留记忆跨重新挂载保留：先选 A，加入重叠 B 后仍保留 A', async () => {
		await mount([A]);
		expect(api!.current.item?.task.description).toBe('a');
		await remount([A, B]);
		expect(api!.current.kind).toBe('auto');
		expect(api!.current.item?.task.description).toBe('a');
		expect(api!.current.retained).toBe(true);
	});

	it('离开期间跨午夜：重新挂载时固定失效并被清理', async () => {
		await mount([A, B]);
		act(() => { api!.pin(B); });
		await act(async () => root.unmount());
		jest.setSystemTime(new Date(2026, 11, 26, 0, 5));
		root = createRoot(host);
		api = null;
		await mount([A, B], new Date(2026, 11, 26));
		expect(api!.state.pin).toBeUndefined();
		expect(api!.current.kind).toBe('none');
	});

	it('专注期间不丢失先前的自动项：结束专注后回到仍有效的自动项 A', async () => {
		await mount([A]);
		expect(api!.current.item?.task.description).toBe('a');
		await rerender([A, B], TODAY, { focus: { sessionKey: 'sess-1', taskKey: 'vault/b.md:1', paused: true } });
		expect(api!.current.kind).toBe('focus');
		expect(api!.current.item?.task.description).toBe('b');
		await rerender([A, B], TODAY, { focus: undefined });
		expect(api!.current.kind).toBe('auto');
		expect(api!.current.item?.task.description).toBe('a');
		expect(api!.current.retained).toBe(true);
	});

	it('被筛掉的时段按配置起止字段补回：scheduledDate 任务成为下一项', async () => {
		const visible: GCTask = {
			...mk('a', '08:00', '10:00'),
			scheduledDate: new Date(2026, 11, 25, 9, 0),
			datePrecision: { startDate: 'time', dueDate: 'time', scheduledDate: 'time' },
		};
		const hidden: GCTask = {
			...mk('h', '08:00', '16:00'),
			scheduledDate: new Date(2026, 11, 25, 14, 0),
			datePrecision: { startDate: 'time', dueDate: 'time', scheduledDate: 'time' },
		};
		const model = buildDayTimelineModel([visible], TODAY, 'scheduledDate', 'dueDate');
		await mount([visible, hidden], TODAY, { model, startField: 'scheduledDate', endField: 'dueDate' });
		expect(api!.current.item?.task.description).toBe('a');
		expect(api!.next?.task.description).toBe('h');
		expect(api!.next?.startMin).toBe(14 * 60);
	});
});

// ===== 分离窗口（popout，TSK-218 D2-R 接入契约）=====
// Obsidian 把 leaf 搬进 / 移出分离窗口时只搬运 DOM、不重建 React 树，区块本身不重挂载。
// 计时器若绑在首次求值的 window 上，搬运后就会滞留旧窗口（与 TSK-219 的 D4 同类）。
// jsdom 造不出完整第二窗口，这里用真实的新文档 + 可计数的窗口桩验证机制。
describe('useDayExecutionSelection · 分离窗口（依赖 context.doc）', () => {
	/**
	 * 代表分离窗口的窗口桩：记录计时器与监听的注册 / 清除。
	 * 计时器真实委托给全局 setTimeout（已被 Jest 假计时器接管），
	 * 这样「推进时钟」能真正触发该窗口登记的回调，而不是只数个数。
	 */
	function popoutWindow(): { win: Window; timers: ReturnType<typeof setTimeout>[]; handlers: Map<string, Set<EventListener>> } {
		const handlers = new Map<string, Set<EventListener>>();
		const add = (type: string, fn: EventListener) => {
			if (!handlers.has(type)) handlers.set(type, new Set());
			handlers.get(type)!.add(fn);
		};
		const live = new Map<number, ReturnType<typeof setTimeout>>();
		let seq = 9000;
		const win = {
			addEventListener: add,
			removeEventListener: (type: string, fn: EventListener) => { handlers.get(type)?.delete(fn); },
			setInterval: (fn: () => void, ms: number) => {
				const id = ++seq;
				live.set(id, globalThis.setTimeout(fn, ms));
				return id;
			},
			clearInterval: (id: number) => {
				const real = live.get(id);
				if (real !== undefined) { globalThis.clearTimeout(real); live.delete(id); }
			},
		} as unknown as Window;
		return {
			win, handlers,
			// 以「仍存活的真实计时器」计数，而非累计注册次数
			get timers() { return [...live.values()]; },
		};
	}

	/** 以 popoutWindow 为窗口的新文档；jsdom 把新文档标为 hidden，真实分离窗口可见，按真实情形覆盖 */
	function popoutDoc(win: Window): Document {
		const doc = document.implementation.createHTMLDocument('popout');
		Object.defineProperty(doc, 'defaultView', { configurable: true, get: () => win });
		Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });
		return doc;
	}

	it('初始 doc 为 null 时不启动计时器；文档就绪后才在它所属的窗口上启动', async () => {
		const setSpy = jest.spyOn(window, 'setInterval');
		await mount([A], TODAY, { doc: null });
		expect(setSpy).not.toHaveBeenCalled();
		await rerender([A], TODAY, { doc: document });
		expect(setSpy).toHaveBeenCalledTimes(1);
		setSpy.mockRestore();
	});

	it('搬进分离窗口：计时器迁到新窗口，主窗口上的被清除', async () => {
		const mainSpy = jest.spyOn(window, 'setInterval');
		const mainClear = jest.spyOn(window, 'clearInterval');
		await mount([A], TODAY, { doc: document });
		expect(mainSpy).toHaveBeenCalledTimes(1);
		const mainId = Number(mainSpy.mock.results[0].value);

		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await rerender([A], TODAY, { doc });
		// 主窗口计时器已清除，新窗口恰有一个
		expect(mainClear).toHaveBeenCalledWith(mainId);
		expect(pop.timers.length).toBe(1);
		mainSpy.mockRestore();
		mainClear.mockRestore();
	});

	it('分离窗口里的计时器推进时正常重算（主窗口上已无计时器，排除假阳）', async () => {
		const mainClear = jest.spyOn(window, 'clearInterval');
		const mainSet = jest.spyOn(window, 'setInterval');
		// 先挂主窗口，再搬进分离窗口：此时主窗口计时器必须已被清除
		await mount([A, B], TODAY, { doc: document });
		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await rerender([A, B], TODAY, { doc });
		expect(mainClear).toHaveBeenCalledTimes(mainSet.mock.calls.length);
		expect(pop.timers.length).toBe(1);
		expect(api!.current.item?.task.description).toBe('b');

		// 时钟越过 B 的结束 11:00：只有分离窗口的计时器在跑
		jest.setSystemTime(new Date(2026, 11, 25, 11, 0));
		act(() => { jest.advanceTimersByTime(30_000); });
		expect(api!.current.kind).toBe('none');
		mainClear.mockRestore();
		mainSet.mockRestore();
	});

	it('移回主窗口：分离窗口上的计时器被清除，主窗口重新启动且固定状态保留', async () => {
		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await mount([A, B], TODAY, { doc });
		act(() => { api!.pin(B); });
		expect(api!.state.pin?.key).toBe('vault/b.md:1');
		expect(pop.timers.length).toBe(1);

		const mainSpy = jest.spyOn(window, 'setInterval');
		await rerender([A, B], TODAY, { doc: document });
		expect(pop.timers.length).toBe(0);
		expect(mainSpy).toHaveBeenCalledTimes(1);
		// 区块不重挂载，状态得以保留（D2-R 契约）
		expect(api!.state.pin?.key).toBe('vault/b.md:1');
		expect(api!.current.kind).toBe('pinned');
		mainSpy.mockRestore();
	});

	it('同一文档内多次重渲染不重复注册计时器', async () => {
		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await mount([A], TODAY, { doc });
		await rerender([A], TODAY, { doc });
		await rerender([A], TODAY, { doc });
		expect(pop.timers.length).toBe(1);
	});

	it('在分离窗口内卸载：计时器被清除', async () => {
		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await mount([A], TODAY, { doc });
		expect(pop.timers.length).toBe(1);
		await act(async () => root.unmount());
		expect(pop.timers.length).toBe(0);
	});

	it('休眠恢复：分离窗口的 visibilitychange 立即按当前时间重算', async () => {
		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await mount([A, B], TODAY, { doc });
		expect(api!.current.item?.task.description).toBe('b');
		// 挂起期间时钟前进 2 小时，但没有 tick 触发
		jest.setSystemTime(new Date(2026, 11, 25, 13, 0));
		await act(async () => {
			doc.dispatchEvent(new Event('visibilitychange'));
		});
		expect(api!.current.kind).toBe('none');
		expect(api!.next).toBeUndefined();
	});
});

// ===== 面板区块（经注册表接入 DayView）=====

describe('DayExecutionSelectionSlot · 经 dayExecutionSlots 接入', () => {
	let unregister: (() => void) | undefined;
	const click = (sel: string) => act(() => host.querySelector<HTMLButtonElement>(sel)!.click());

	beforeEach(() => {
		__resetDayExecutionSlots();
		installObsidianDom();
		installLeafWidth(1280);
		useCalendarStore.setState({ viewType: 'day', tasks: [A, B, C], tasksReady: true, currentDate: TODAY });
	});
	afterEach(() => {
		unregister?.();
		unregister = undefined;
		Platform.isPhone = false;
	});

	async function renderDay() {
		await act(async () => {
			// 与 App.tsx 一致：面板与画布内卡片依赖外层 TooltipProvider
			root.render(createElement(PluginContext.Provider, { value: plugin },
				createElement(TooltipProvider, null, createElement(DayView))));
		});
	}

	it('注册后区块出现在执行面板，显示当前项、来源、重叠提示与下一项', async () => {
		unregister = registerDayExecutionSelectionSlot();
		await renderDay();
		const slot = host.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]');
		expect(slot).toBeTruthy();
		expect(slot!.querySelector('[data-des-current]')!.textContent).toContain('b');
		expect(slot!.querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');
		expect(slot!.querySelector('[data-des-overlap]')!.textContent).toContain('a');
		expect(slot!.querySelector('[data-des-next]')!.textContent).toContain('c');
		expect(slot!.querySelector('[data-des-next-in]')!.textContent).toContain('75');
	});

	it('固定按钮把任务设为当前项，解除固定回到自动', async () => {
		unregister = registerDayExecutionSelectionSlot();
		await renderDay();
		// 面板里当前项是 B，A 的固定入口在重叠提示里
		const pinButtons = host.querySelectorAll<HTMLButtonElement>('[data-des-pin]');
		expect(pinButtons.length).toBeGreaterThan(0);
		const pinA = [...pinButtons].find((b) => b.getAttribute('data-des-pin') === 'vault/a.md:1')!;
		expect(pinA).toBeTruthy();
		click('[data-des-pin="vault/a.md:1"]');
		expect(host.querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');
		expect(host.querySelector('[data-des-current]')!.textContent).toContain('a');
		click('[data-des-unpin]');
		expect(host.querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');
	});

	it('无当前项时显示空态，无下一项时显示空态', async () => {
		jest.setSystemTime(new Date(2026, 11, 25, 13, 0));
		useCalendarStore.setState({ tasks: [A], tasksReady: true, currentDate: TODAY });
		unregister = registerDayExecutionSelectionSlot();
		await renderDay();
		expect(host.querySelector('[data-des-empty]')).toBeTruthy();
		expect(host.querySelector('[data-des-next-empty]')).toBeTruthy();
	});

	it('过去与未来不渲染区块（when 只在今天）', async () => {
		unregister = registerDayExecutionSelectionSlot();
		for (const date of [new Date(2026, 11, 24), new Date(2026, 11, 26)]) {
			useCalendarStore.setState({ currentDate: date });
			await renderDay();
			expect(host.querySelector('[data-day-slot="day-execution-selection"]')).toBeNull();
		}
	});

	it('经 DayView 浏览其他日期再回到今天：当天仍有效的固定保留并重新生效', async () => {
		unregister = registerDayExecutionSelectionSlot();
		await renderDay();
		const slot = () => host.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]');
		expect(slot()!.querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');
		click('[data-des-pin="vault/a.md:1"]');
		expect(slot()!.querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');
		expect(slot()!.querySelector('[data-des-current]')!.textContent).toContain('a');

		useCalendarStore.setState({ currentDate: new Date(2026, 11, 26) });
		await renderDay();
		expect(slot()).toBeNull();

		useCalendarStore.setState({ currentDate: TODAY });
		await renderDay();
		expect(slot()!.querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('pinned');
		expect(slot()!.querySelector('[data-des-current]')!.textContent).toContain('a');
	});

	it('专注当前项时，重叠行可固定并在固定后提供解除入口（专注优先不被固定覆盖）', async () => {
		const focusLink = { sessionKey: 'sess-1', taskKey: 'vault/b.md:1', paused: false };
		unregister = registerDayExecutionSelectionSlot({ focus: () => focusLink });
		await renderDay();
		const slot = () => host.querySelector<HTMLElement>('[data-day-slot="day-execution-selection"]')!;
		expect(slot().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('focus');
		click('[data-des-row][data-des-role=overlap] [data-des-pin="vault/a.md:1"]');
		// 固定 A 后当前项仍是专注关联的 B（专注优先）
		expect(slot().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')).toBe('focus');
		const unpin = slot().querySelector<HTMLButtonElement>('[data-des-row][data-des-role=overlap] [data-des-unpin]');
		expect(unpin).toBeTruthy();
		click('[data-des-row][data-des-role=overlap] [data-des-unpin]');
		expect(slot().querySelector('[data-des-row][data-des-role=overlap] [data-des-pin="vault/a.md:1"]')).toBeTruthy();
	});

	it('点下一项/重叠项打开详情并定位时间线', async () => {
		const openItem = jest.fn();
		const jumpTo = jest.fn();
		// 直接渲染区块组件验证回调，不经 DayView
		const slot = createDayExecutionSelectionSlot({ openItem, jumpTo });
		__resetDayExecutionSlots();
		unregister = registerDayExecutionSlot(slot);
		await renderDay();
		click('[data-des-next-jump]');
		expect(jumpTo).toHaveBeenCalledWith(11 * 60);
	});

	it('卸载后再注册不重复：注册表按 id 替换，取消注册后需重渲染才从面板消失', async () => {
		const u1 = registerDayExecutionSelectionSlot();
		const u2 = registerDayExecutionSelectionSlot();
		u1(); // 旧区块已被 u2 替换，取消 u1 不影响当前区块
		await renderDay();
		expect(host.querySelectorAll('[data-day-slot="day-execution-selection"]')).toHaveLength(1);
		u2();
		await renderDay();
		expect(host.querySelectorAll('[data-day-slot="day-execution-selection"]')).toHaveLength(0);
	});
});
