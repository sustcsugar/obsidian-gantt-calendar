/**
 * @jest-environment jsdom
 *
 * TSK-218 · D1/D2 回归（真实宿主首次暴露）：
 *
 * D1：窄窗判定原用 window.matchMedia('(max-width: 520px)')，而 CSS 用容器查询 720px 切单列。
 *     窗口 >520 且 leaf ≤720 时两套判定源不一致，面板堆在时间线下方。
 *     修复：日视图按自身容器宽度判定，与 CSS 断点共用同一来源。
 * D2：Obsidian 把 leaf 移入分离窗口时不重建 React 树，闭包里的 window/document 仍是主窗口。
 *     修复：测量与监听都从视图自身节点的 ownerDocument/defaultView 取得。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DayView } from '../src/ui/views/DayView';
import { PluginContext } from '../src/ui/pluginContext';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { __resetDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { LEAF_DRAWER_BREAKPOINT_PX } from '../src/ui/views/useLeafNarrow';
import { installObsidianDom } from './harness/obsidianDom';
import { Platform } from 'obsidian';
import type { IPluginContext } from '../src/types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Obsidian workspace 事件桩：可从测试侧触发 'layout-change'。
 * 真实宿主在 leaf 被搬进 / 移出分离窗口时派发该事件而不重建 React 树——
 * 这是「所属文档已变化」的可靠宿主信号（D2-R）。
 */
const workspaceEvents = new Map<string, Set<() => void>>();
const emitLayoutChange = (): void => {
	for (const cb of workspaceEvents.get('layout-change') ?? []) cb();
};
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
const listenerCount = (name: string): number => workspaceEvents.get(name)?.size ?? 0;

const plugin = {
	app: { workspace: workspaceStub, vault: { getAbstractFileByPath: () => null } },
	settings: { enableDailyNote: true, startOnMonday: false, taskStatuses: [] },
	dailyNoteIndex: {},
	saveSettings: async () => {},
	refreshCalendarViews: () => {},
	taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
} as unknown as IPluginContext;

/** 模拟 Obsidian leaf：一个确定宽度、可被 ResizeObserver 报告的容器 */
function leafOf(width: number): { container: HTMLDivElement; setWidth: (w: number) => void } {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const observers: ResizeObserverCallback[] = [];
	class FakeResizeObserver implements ResizeObserver {
		constructor(private cb: ResizeObserverCallback) { observers.push(cb); }
		observe(target: Element): void {
			// jsdom 无布局：把宽度塞进 contentRect 交给回调
			Object.defineProperty(target, 'clientWidth', { value: width, configurable: true });
			queueMicrotask(() => this.cb([{ target, contentRect: { width } } as ResizeObserverEntry], this));
		}
		unobserve(): void {}
		disconnect(): void {}
	}
	(window as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeResizeObserver;
	const setWidth = (w: number) => {
		// 被观察的是视图根（container 的子元素），而不是挂载容器本身
		const view = container.firstElementChild ?? container;
		Object.defineProperty(view, 'clientWidth', { value: w, configurable: true });
		for (const cb of observers) cb([{ target: view, contentRect: { width: w } } as ResizeObserverEntry], {} as ResizeObserver);
	};
	return { container, setWidth };
}

let root: Root | null = null;
/** 重渲染同一棵树（模拟 Obsidian 搬运 leaf 后视图重渲染） */
const rerender = () => act(async () => {
	(root as Root).render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
});
const render = async (width: number) => {
	const { container, setWidth } = leafOf(width);
	root = createRoot(container);
	await rerender();
	return { container, setWidth };
};

beforeAll(() => installObsidianDom());

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	const today = new Date();
	today.setHours(0, 0, 0, 0);
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: today });
	__resetDayExecutionSlots();
	// 窗口级媒体查询在所有用例里都报告「宽」，以证明日视图不再依赖它
	window.matchMedia = (query: string) => ({
		matches: false, media: query, onchange: null,
		addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
	});
	Platform.isPhone = false;
	workspaceEvents.clear();
});

afterEach(async () => {
	// 纯文件断言的用例不会挂载组件
	const mountedRoot = root;
	if (mountedRoot) await act(async () => mountedRoot.unmount());
	root = null;
	document.body.replaceChildren();
});

describe('day view decides drawer mode from its own leaf width', () => {
	// D1 的根因是 JS 与 CSS 两套判定源不一致：这里把两者钉在同一个数值上。
	test('the JS breakpoint and the workspace container query share one value', () => {
		const css = readFileSync(join(__dirname, '..', 'src', 'styles', 'day-projects.css'), 'utf8');
		// 工作区单列切换的容器查询：@container 规则内的选择器作用于 [data-day-workspace]
		const match = css.match(/@container\s*\(max-width:\s*(\d+)px\)\s*\{\s*\[data-day-workspace\]\s*\{/);
		expect(match).not.toBeNull();
		expect(Number(match![1])).toBe(LEAF_DRAWER_BREAKPOINT_PX);
	});

	test.each([[1280, false], [900, false], [721, false]] as const)('leaf %ipx is a docked side panel', async (width, drawer) => {
		const { container } = await render(width);
		expect(container.querySelector<HTMLElement>('[data-day-workspace]')!.dataset.drawer).toBe(String(drawer));
	});

	// D1：窗口 >520 但 leaf ≤720 —— 旧实现判为「停靠」，CSS 已单列，面板堆在时间线下方
	test.each([[720, true], [600, true], [516, true], [380, true], [480, true]] as const)('leaf %ipx is a drawer even though the window is wide', async (width, drawer) => {
		const { container } = await render(width);
		expect(container.querySelector<HTMLElement>('[data-day-workspace]')!.dataset.drawer).toBe(String(drawer));
	});

	test('the drawer decision follows the leaf when it is resized across the breakpoint', async () => {
		const { container, setWidth } = await render(900);
		const ws = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(ws().dataset.drawer).toBe('false');
		await act(async () => setWidth(600));
		expect(ws().dataset.drawer).toBe('true');
		await act(async () => setWidth(1000));
		expect(ws().dataset.drawer).toBe('false');
	});

	// D2：Obsidian 把 leaf 移入分离窗口时只搬运 DOM、不重建 React 树，闭包里的
	// window 仍是主窗口。判定必须在迁移后用「新文档的」观察者重新测量。
	// jsdom 造不出完整的第二文档，所以这里直接验证机制本身：节点的 ownerDocument
	// 变化后，观察者必须来自新文档的窗口并报告新的宽度。
	test('after the leaf changes ownerDocument the observer is rebound to the new window (popout)', async () => {
		const { container, setWidth } = await render(900);
		const ws = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(ws().dataset.drawer).toBe('false');

	// 一个代表分离窗口的新窗口：有自己的 ResizeObserver，观察到节点即报告 480
	let popoutObserved = 0;
	const popoutWin = {
		ResizeObserver: class {
			constructor(private cb: ResizeObserverCallback) {}
			observe(target: Element): void {
				popoutObserved++;
				this.cb([{ target, contentRect: { width: 480 } as DOMRectReadOnly } as ResizeObserverEntry], this as unknown as ResizeObserver);
			}
			disconnect(): void {}
		},
		// 窗口级监听与计时器（useDayFollowZoom 等随 ownerDocument 重绑的 hook 需要）：
		// 委托给 jsdom 的 window，使定时器真实登记、可在卸载时清理
		addEventListener: window.addEventListener.bind(window),
		removeEventListener: window.removeEventListener.bind(window),
		setInterval: window.setInterval.bind(window),
		clearInterval: window.clearInterval.bind(window),
	};
	const popoutDoc = {
		defaultView: popoutWin,
		// 文档级监听（visibilitychange）同样委托给 jsdom，契约与真实 Document 一致
		addEventListener: document.addEventListener.bind(document),
		removeEventListener: document.removeEventListener.bind(document),
		hidden: false,
	} as unknown as Document;
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		const realDoc = view.ownerDocument;

		// 模拟搬运：视图根的 ownerDocument 指向新文档（React 树保留），且节点在新窗口里确实变窄
		Object.defineProperty(view, 'ownerDocument', { value: popoutDoc, configurable: true });
		Object.defineProperty(view, 'clientWidth', { value: 480, configurable: true });
		expect(popoutObserved).toBe(0);

		// 搬运后视图会重渲染：渲染期读到新的 ownerDocument → 重新绑定
		await rerender();
		expect(popoutObserved).toBeGreaterThan(0);
		expect(ws().dataset.drawer).toBe('true');

		// 回到主文档后同样跟随
		Object.defineProperty(view, 'ownerDocument', { value: realDoc, configurable: true });
		Object.defineProperty(view, 'clientWidth', { value: 900, configurable: true });
		await rerender();
		await act(async () => setWidth(900));
		expect(ws().dataset.drawer).toBe('false');
	});
});

describe('day view follows its leaf across windows without a re-render (D2-R)', () => {
	// 真实宿主缺陷 D2-R（run3 复验首次暴露）：leaf 移入分离窗口后直接把 popout 拖窄跨过 720px，
	// data-drawer 始终不更新，直到用户做任意触发重渲染的操作（切日期、开关面板）。
	// 根因有两环：(1) viewDoc 只在渲染时读 ownerDocument，而搬运本身不触发任何 state 变化，
	// 所以没有渲染发生；(2) 旧 ResizeObserver 是用主窗口构造函数创建的，对已搬到 popout 的节点不再回调。
	// 宿主在搬运时会派发 workspace 'layout-change'，这是可靠的「所属文档已变化」信号。
	// 以下用例全部不手动 rerender、不切日期、不开关面板——只发宿主信号。

	// 跟随计时器随所属窗口迁移；假计时器让它登记在可控集合里，每个用例结束全部清掉。
	// 不接管 queueMicrotask：夹具的 ResizeObserver 用微任务派发首帧宽度，那不是计时器语义
	beforeEach(() => { jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] }); });
	afterEach(() => { jest.useRealTimers(); });

	/** 建一个有自己 ResizeObserver 的分离窗口；观察到节点即报告 popoutWidth */
	function popoutOf(popoutWidth: number): { win: Window; doc: Document; observed: () => number; resize: (w: number) => void; timers: () => number; listeners: (type: string) => number } {
		let observed = 0;
		let width = popoutWidth;
		let lastCb: ResizeObserverCallback | null = null;
		let lastTarget: Element | null = null;
		const timerSet = new Set<ReturnType<typeof setInterval>>();
		const winHandlers = new Map<string, Set<EventListener>>();
		class PopoutResizeObserver implements ResizeObserver {
			constructor(private cb: ResizeObserverCallback) { lastCb = cb; }
			observe(target: Element): void {
				observed++;
				lastTarget = target;
				Object.defineProperty(target, 'clientWidth', { value: width, configurable: true });
				queueMicrotask(() => this.cb([{ target, contentRect: { width } } as ResizeObserverEntry], this));
			}
			unobserve(): void {}
			disconnect(): void {}
		}
		const win = {
			ResizeObserver: PopoutResizeObserver,
			addEventListener: (type: string, fn: EventListener) => {
				if (!winHandlers.has(type)) winHandlers.set(type, new Set());
				winHandlers.get(type)!.add(fn);
			},
			removeEventListener: (type: string, fn: EventListener) => { winHandlers.get(type)?.delete(fn); },
			// 计时器登记在分离窗口上，由 jest 假计时器驱动；卸载 / 搬走时必须被清掉
			setInterval: (fn: () => void, ms: number) => {
				const id = setInterval(() => { timerSet.delete(id); fn(); }, ms);
				timerSet.add(id);
				return id;
			},
			clearInterval: (id: ReturnType<typeof setInterval>) => { timerSet.delete(id); clearInterval(id); },
		} as unknown as Window;
		const doc = document.implementation.createHTMLDocument('popout');
		Object.defineProperty(doc, 'defaultView', { configurable: true, get: () => win });
		Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });
		const resize = (w: number) => {
			width = w;
			if (lastCb && lastTarget) {
				Object.defineProperty(lastTarget, 'clientWidth', { value: w, configurable: true });
				lastCb([{ target: lastTarget, contentRect: { width: w } } as ResizeObserverEntry], {} as ResizeObserver);
			}
		};
		return {
			win, doc, resize,
			observed: () => observed,
			timers: () => timerSet.size,
			listeners: (type: string) => winHandlers.get(type)?.size ?? 0,
		};
	}

	/** 模拟 Obsidian 搬运 leaf：视图根改属新文档。不触发 React 重渲染。 */
	const adopt = (view: HTMLElement, doc: Document): void => {
		Object.defineProperty(view, 'ownerDocument', { value: doc, configurable: true });
	};

	test('after moving into a popout, narrowing it across 720px flips to a drawer on the host layout signal alone', async () => {
		const { container } = await render(1400);
		const ws = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		expect(ws().dataset.drawer).toBe('false');
		expect(listenerCount('layout-change')).toBe(1);

		const pop = popoutOf(1400);
		adopt(view, pop.doc);
		// 宿主派发 layout-change；此处刻意不调用 rerender()
		await act(async () => { emitLayoutChange(); });
		// 新文档窗口的观察者已接管（主窗口的旧观察者对搬运后的节点不再回调）
		expect(pop.observed()).toBeGreaterThan(0);
		expect(ws().dataset.drawer).toBe('false');

		// 用户把 popout 拖窄跨过断点：观察者报告新宽度，无需任何其他交互
		await act(async () => { pop.resize(480); });
		expect(ws().dataset.drawer).toBe('true');
		// 抽屉模式下的面板几何由 CSS 负责；JS 侧标记已切换
		await act(async () => { pop.resize(900); });
		expect(ws().dataset.drawer).toBe('false');
	});

	test('widening back across the breakpoint and moving out again keeps following in both directions', async () => {
		const { container } = await render(600);
		const ws = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		expect(ws().dataset.drawer).toBe('true');

		const pop = popoutOf(480);
		adopt(view, pop.doc);
		await act(async () => { emitLayoutChange(); });
		expect(ws().dataset.drawer).toBe('true');
		await act(async () => { pop.resize(1300); });
		expect(ws().dataset.drawer).toBe('false');
		await act(async () => { pop.resize(520); });
		expect(ws().dataset.drawer).toBe('true');
	});

	test('a layout-change that does not move the leaf re-binds nothing and keeps one observer', async () => {
		const { container } = await render(900);
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		const realDoc = view.ownerDocument;
		const pop = popoutOf(900);
		adopt(view, pop.doc);
		await act(async () => { emitLayoutChange(); });
		const observedAfterMove = pop.observed();

		// 同一文档内再来几次 layout-change（宿主频繁派发，如侧栏开合）
		await act(async () => { emitLayoutChange(); });
		await act(async () => { emitLayoutChange(); });
		expect(pop.observed()).toBe(observedAfterMove);
		expect(listenerCount('layout-change')).toBe(1);

		// 移回主文档：观察者交回主窗口，分离窗口的不再被使用
		adopt(view, realDoc);
		await act(async () => { emitLayoutChange(); });
		expect(pop.observed()).toBe(observedAfterMove);
	});

	test('unmount unsubscribes from the workspace layout-change signal', async () => {
		await render(900);
		expect(listenerCount('layout-change')).toBe(1);
		await act(async () => (root as Root).unmount());
		root = null;
		expect(listenerCount('layout-change')).toBe(0);
	});

	test('drawer focus and Escape follow the leaf into the popout on the host signal alone', async () => {
		const { container } = await render(1400);
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		const ws = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;

		const pop = popoutOf(1400);
		adopt(view, pop.doc);
		await act(async () => { emitLayoutChange(); });
		await act(async () => { pop.resize(480); });
		expect(ws().dataset.drawer).toBe('true');

		// 在分离窗口里打开抽屉：焦点移入（绑定在新文档上）
		await act(async () => {
			container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!.click();
		});
		const side = container.querySelector<HTMLElement>('[data-day-side][data-drawer=true]')!;
		expect(side).toBeTruthy();

		// Esc 事件派发在分离窗口的文档上：关闭抽屉
		await act(async () => { pop.doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
		expect(container.querySelector('[data-day-side]')).toBeNull();
		expect(ws().dataset.panelOpen).toBe('false');
	});

	test('the follow timer moves to the popout window and back without leaking or stealing a paused position', async () => {
		// 假计时器已在本 describe 的 beforeEach 启用：跟随计时器从挂载起就登记在可控集合里
		const { container } = await render(1400);
		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		const scroller = container.querySelector<HTMLElement>('[data-day-scroll]')!;
		const pop = popoutOf(1400);
		adopt(view, pop.doc);
		await act(async () => { emitLayoutChange(); });
		// 跟随计时器已迁到分离窗口（resize / focus 监听同样）
		expect(pop.timers()).toBeGreaterThan(0);
		expect(pop.listeners('resize')).toBe(1);
		expect(pop.listeners('focus')).toBe(1);

		// 用户在 popout 里主动滚动暂停跟随，记下浏览位置
		await act(async () => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 })); });
		scroller.scrollTop = 300;
		await act(async () => { scroller.dispatchEvent(new Event('scroll')); });
		const paused = scroller.scrollTop;

		// 时钟推进：暂停中不抢位置
		await act(async () => { jest.advanceTimersByTime(60_000); });
		expect(scroller.scrollTop).toBe(paused);

		// 移回主窗口：分离窗口的计时器与监听全部清掉，位置仍不变（暂停中搬运不抢位置）
		Object.defineProperty(view, 'ownerDocument', { value: document, configurable: true });
		await act(async () => { emitLayoutChange(); });
		expect(pop.timers()).toBe(0);
		expect(pop.listeners('resize')).toBe(0);
		expect(pop.listeners('focus')).toBe(0);
		expect(scroller.scrollTop).toBe(paused);
	});
});

describe('day view drawer dismissal follows the leaf into a popout (D2)', () => {
	// 真实宿主缺陷 D2 的另一半：leaf 搬进分离窗口后，打开抽屉焦点不进去、Esc 不关。
	// 根因是 useDayDrawerDismiss 的 doc 只在首次挂载时求值一次，焦点与 keydown 监听都留在主窗口。
	// 修复后 doc 随视图根的 ownerDocument 变化，监听与焦点都跟随新文档。
	// jsdom 无法把节点物理搬到另一文档，故这里验证机制本身：新文档上派发的 Esc 能关闭抽屉，
	// 且主文档上的监听已被撤掉（不会再由旧窗口响应）。
	test('Escape dispatched on the popout document closes the drawer after the leaf moves', async () => {
		const popoutDoc = document.implementation.createHTMLDocument('popout');
		const popoutKeys: string[] = [];
		popoutDoc.addEventListener('keydown', (e) => popoutKeys.push(e.key));
		const mainKeys: string[] = [];
		document.addEventListener('keydown', (e) => mainKeys.push(e.key));

		// 主窗口里就是窄叶，抽屉已打开：此刻 Esc 监听与焦点都绑在主文档上
		const { container } = await render(480);
		const ws = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(ws().dataset.drawer).toBe('true');
		await act(async () => {
			container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!.click();
		});
		expect(container.querySelector('[data-day-side][data-drawer=true]')).toBeTruthy();
		await act(async () => {
			document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		});
		expect(mainKeys).toEqual(['Escape']);
		expect(container.querySelector('[data-day-side]')).toBeNull();
		// 重新打开，为搬运做准备
		await act(async () => {
			container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!.click();
		});
		mainKeys.length = 0;
		expect(container.querySelector('[data-day-side][data-drawer=true]')).toBeTruthy();

		const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
		const realDoc = view.ownerDocument;
		// 搬运：视图根归属新文档（抽屉仍打开，React 树保留）
		Object.defineProperty(view, 'ownerDocument', { value: popoutDoc, configurable: true });
		await rerender();
		expect(ws().dataset.drawer).toBe('true');
		expect(container.querySelector('[data-day-side][data-drawer=true]')).toBeTruthy();
		expect(mainKeys).toEqual([]);
		expect(popoutKeys).toEqual([]);

		// 用户在分离窗口里按 Esc：事件派发在「分离窗口的文档」上
		const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
		await act(async () => {
			popoutDoc.dispatchEvent(escape);
		});
		// 新文档的监听确实收到了这次 Esc（证明监听已绑到分离窗口，而不是留在主窗口）
		expect(popoutKeys).toEqual(['Escape']);
		expect(mainKeys).toEqual([]);
		expect(container.querySelector('[data-day-side]')).toBeNull();
		expect(ws().dataset.panelOpen).toBe('false');

		// 监听随 doc 重新绑定后，主文档上的旧监听已被撤掉
		Object.defineProperty(view, 'ownerDocument', { value: realDoc, configurable: true });
		await rerender();
		await act(async () => {
			container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!.click();
		});
		expect(container.querySelector('[data-day-side][data-drawer=true]')).toBeTruthy();
		popoutKeys.length = 0;
		await act(async () => {
			popoutDoc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		});
		expect(popoutKeys).toEqual(['Escape']);
		expect(container.querySelector('[data-day-side]')).toBeTruthy();
	});
});
