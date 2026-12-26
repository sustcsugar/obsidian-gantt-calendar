/**
 * @jest-environment jsdom
 */
import { act, createElement, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DayView } from '../src/ui/views/DayView';
import { resolveDayMode } from '../src/ui/views/dayMode';
import { __resetDayExecutionSlots, registerDayExecutionEffect, registerDayExecutionSlot, type DayExecutionContext } from '../src/ui/views/dayExecutionSlots';
import { PluginContext } from '../src/ui/pluginContext';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { DayViewClasses } from '../src/utils/bem';
import { Platform } from 'obsidian';
import type { IPluginContext } from '../src/types';

/**
 * Obsidian workspace 事件桩：可从测试侧触发 'layout-change'。
 * 真实宿主在 leaf 被搬进 / 移出分离窗口时派发该事件而不重建 React 树。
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

const plugin = {
	app: {
		workspace: workspaceStub,
		vault: {
			getAbstractFileByPath: () => null,
		},
	},
	settings: {
		enableDailyNote: true,
		startOnMonday: false,
		taskStatuses: [],
	},
	dailyNoteIndex: {},
	saveSettings: async () => {},
	refreshCalendarViews: () => {},
	taskCache: {
		getAllTasks: () => [],
		refreshFile: async () => {},
	},
} as unknown as IPluginContext;

/**
 * 设定 leaf 的可用宽度。日视图按自身容器宽度判定抽屉/停靠（不再读 window.matchMedia），
 * 所以夹具直接给视图根一个 clientWidth，并用 ResizeObserver 桩在观察时报告它。
 */
function installLeafWidth(width: number): void {
	(window as unknown as { ResizeObserver?: unknown }).ResizeObserver = class {
		constructor(private cb: ResizeObserverCallback) {}
		observe(target: Element): void {
			Object.defineProperty(target, 'clientWidth', { value: width, configurable: true });
			// jsdom 无布局：观察时同步报告一次宽度，相当于真实环境的首帧回调
			this.cb([{ target, contentRect: { width } as DOMRectReadOnly } as ResizeObserverEntry], this);
		}
		unobserve(): void {}
		disconnect(): void {}
	};
}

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
describe('DayView narrow layout', () => {
	let container: HTMLDivElement;
	let root: Root;

	beforeAll(() => {
	installObsidianElementExtensions();
	});

	beforeEach(() => {
		(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: today });
		__resetDayExecutionSlots();
		workspaceEvents.clear();
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await act(async () => {
			root.unmount();
		});
		container.remove();
		Platform.isPhone = false;
	});

	test('narrow desktop windows stack the day view instead of shrinking side-by-side panes', async () => {
		installLeafWidth(480);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});

		// 旧的左右/上下分屏已被 R07-01 的工作区取代：窄 leaf 的右侧面板是抽屉，主区独占一列
		const workspace = container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(workspace.dataset.drawer).toBe('true');
		expect(workspace.dataset.panelOpen).toBe('false');
		expect(container.querySelector('[data-day-side]')).toBeNull();
		expect(container.getElementsByClassName(DayViewClasses.modifiers.tasksOnly).length).toBe(1);
	});

	test('day overview switches to agenda, jumps to the timeline and toggles the journal', async () => {
		installLeafWidth(1280);
		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		const click = (selector: string) => act(() => container.querySelector<HTMLButtonElement>(selector)!.click());
		expect(container.querySelectorAll('[data-plan-hour]')).toHaveLength(24);
		click('[data-agenda-mode]');
		expect(container.querySelector('[data-day-agenda]')).toBeTruthy();
		click('[data-plan-hour="14"]');
		expect(container.querySelector('[data-day-agenda]')).toBeNull();
		expect(container.querySelector('[data-day-scroll]')!.scrollTop).toBeGreaterThan(0);
		// 日记按需打开：切到日记内容并展开面板
		click('[data-toggle-journal]');
		const side = container.querySelector<HTMLElement>('[data-day-side]')!;
		expect(side.dataset.panelContent).toBe('journal');
		expect(container.querySelector('[data-day-workspace]')!.getAttribute('data-panel')).toBe('journal');
		// 再次点击收起
		click('[data-toggle-journal]');
		expect(container.querySelector('[data-day-side]')).toBeNull();
	});

	test('wide desktop windows preserve the configured horizontal layout', async () => {
		installLeafWidth(1280);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});

		// 宽 leaf：主区与右侧面板并排，面板默认展开
		const workspace = container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(workspace.dataset.drawer).toBe('false');
		expect(workspace.dataset.panelOpen).toBe('true');
		expect(container.querySelector('[data-day-side]')).toBeTruthy();
	});

	test('execution panel is open by default on wide windows and expands the schedule when collapsed', async () => {
		installLeafWidth(1280);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});

		const workspace = container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(workspace).toBeTruthy();
		expect(workspace.dataset.panel).toBe('execution');
		expect(workspace.dataset.panelOpen).toBe('true');
		const side = container.querySelector<HTMLElement>('[data-day-side]')!;
		expect(side).toBeTruthy();
		expect(side.dataset.panelContent).toBe('execution');

		const click = (selector: string) => act(() => container.querySelector<HTMLButtonElement>(selector)!.click());
		click('[data-toggle-panel]');
		expect(workspace.dataset.panelOpen).toBe('false');
		expect(container.querySelector('[data-day-side]')).toBeNull();
		click('[data-toggle-panel]');
		expect(workspace.dataset.panelOpen).toBe('true');
		expect(container.querySelector('[data-day-side]')).toBeTruthy();
	});

	test('narrow leaves start with the execution panel closed and expose an actionable entry', async () => {
		installLeafWidth(480);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});

		const workspace = container.querySelector<HTMLElement>('[data-day-workspace]')!;
		expect(workspace.dataset.panelOpen).toBe('false');
		expect(container.querySelector('[data-day-side]')).toBeNull();
		const toggle = container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!;
		expect(toggle).toBeTruthy();
		expect(toggle.getAttribute('aria-expanded')).toBe('false');

		await act(async () => {
			toggle.click();
		});
		const side = container.querySelector<HTMLElement>('[data-day-side]')!;
		expect(side).toBeTruthy();
		expect(side.dataset.drawer).toBe('true');
		expect(container.querySelector('[data-day-drawer-backdrop]')).toBeTruthy();
	});

	test('opening the drawer moves focus into it so keyboard users land inside', async () => {
		installLeafWidth(480);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		await act(async () => {
			container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!.click();
		});

		expect(container.querySelector('[data-day-side]')!.contains(document.activeElement)).toBe(true);
	});

	// 回归来源：浏览器实测发现，焦点在抽屉之外（aside 之外）时，绑在 aside 上的
	// keydown 收不到事件，Esc 无效。监听必须在文档级，不能依赖焦点落在抽屉内。
	test('drawer closes on Escape even when focus is outside the drawer, and returns focus to the trigger', async () => {
		installLeafWidth(480);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});

		const toggle = container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!;
		await act(async () => {
			toggle.click();
		});
		expect(container.querySelector('[data-day-side][data-drawer=true]')).toBeTruthy();

		// 用户把焦点移回抽屉之外（例如点了工具栏），此刻按 Esc 仍须关闭
		toggle.focus();
		expect(container.querySelector('[data-day-side]')!.contains(document.activeElement)).toBe(false);

		await act(async () => {
			document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});

		expect(container.querySelector('[data-day-side]')).toBeNull();
		expect(document.activeElement).toBe(toggle);
	});

	test('Escape during IME composition keeps the drawer open', async () => {
		installLeafWidth(480);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		await act(async () => {
			container.querySelector<HTMLButtonElement>('[data-toggle-panel]')!.click();
		});

		// 中文等输入法用 Esc 取消候选，不能顺带关掉抽屉
		await act(async () => {
			document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, isComposing: true }));
		});

		expect(container.querySelector('[data-day-side]')).toBeTruthy();
	});

	test('Escape inside the journal editor keeps the drawer open so the editor keeps its own Escape handling', async () => {
		installLeafWidth(480);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		const click = (selector: string) => act(() => container.querySelector<HTMLButtonElement>(selector)!.click());
		click('[data-toggle-journal]');
		const side = container.querySelector<HTMLElement>('[data-day-side]')!;
		expect(side.dataset.panelContent).toBe('journal');
		const editor = document.createElement('div');
		editor.className = 'cm-editor';
		editor.tabIndex = 0;
		side.appendChild(editor);
		editor.focus();

		await act(async () => {
			editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});

		expect(container.querySelector('[data-day-side]')).toBeTruthy();
		editor.remove();
	});

	test('Escape does not close a docked side panel on wide windows', async () => {
		installLeafWidth(1280);

		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		expect(container.querySelector('[data-day-side][data-drawer=false]')).toBeTruthy();

		await act(async () => {
			document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
			document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});

		// 停靠面板不是抽屉，Esc 语义只属于抽屉
		expect(container.querySelector('[data-day-side][data-drawer=false]')).toBeTruthy();
	});

	// 真实宿主缺陷 D3：日记显示时点「执行面板」只会收起，需再点一次才回到执行。
	// R07-07 要求执行 / 日记 / 收起三态可直达切换。
	test('with the journal showing, the execution-panel button switches straight back to execution', async () => {
		installLeafWidth(1280);
		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		const click = (selector: string) => {
			act(() => container.querySelector<HTMLButtonElement>(selector)!.click());
		};
		const workspace = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;

		click('[data-toggle-journal]');
		expect(workspace().dataset.panel).toBe('journal');
		expect(workspace().dataset.panelOpen).toBe('true');

		click('[data-toggle-panel]');
		// 一次点击即切回执行：面板保持展开，内容变为执行
		expect(workspace().dataset.panel).toBe('execution');
		expect(workspace().dataset.panelOpen).toBe('true');
		expect(container.querySelector('[data-day-side][data-panel-content=execution]')).toBeTruthy();

		// 执行态下再点才是收起（原行为保留）
		click('[data-toggle-panel]');
		expect(workspace().dataset.panelOpen).toBe('false');
	});

	test('switching between execution and the journal keeps the same editor host so drafts survive', async () => {
		installLeafWidth(1280);
		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
		});
		const click = (selector: string) => {
			act(() => container.querySelector<HTMLButtonElement>(selector)!.click());
		};
		const host = () => container.querySelector<HTMLElement>('.gc-day-view__notes-content');

		click('[data-toggle-journal]');
		const first = host();
		expect(first).toBeTruthy();
		expect(first!.hidden).toBe(false);

		// 切到执行：容器仍在 DOM 中（同一节点），只是隐藏；编辑器实例与草稿不丢
		click('[data-toggle-panel]');
		expect(host()).toBe(first);
		expect(first!.hidden).toBe(true);
		expect(container.querySelector<HTMLElement>('[data-day-side-body]')!.hidden).toBe(false);

		// 切回日记：仍是同一节点
		click('[data-toggle-journal]');
		expect(host()).toBe(first);
		expect(first!.hidden).toBe(false);
	});

	test('date mode reports review, execution and preview and the history note only for past days', async () => {
		installLeafWidth(1280);
		const today = new Date();
		today.setHours(0, 0, 0, 0);
		const shift = (days: number) => {
			const d = new Date(today);
			d.setDate(d.getDate() + days);
			return d;
		};
		const render = async (date: Date) => {
			useCalendarStore.setState({ currentDate: date });
			await act(async () => {
				root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
			});
		};

		expect(resolveDayMode(shift(-1), today)).toBe('review');
		expect(resolveDayMode(today, today)).toBe('execution');
		expect(resolveDayMode(shift(1), today)).toBe('preview');

		await render(shift(-1));
		expect(container.querySelector('[data-day-planner]')!.getAttribute('data-day-mode')).toBe('review');
		expect(container.querySelector('[data-day-history-note]')).toBeTruthy();

		await render(today);
		expect(container.querySelector('[data-day-planner]')!.getAttribute('data-day-mode')).toBe('execution');
		expect(container.querySelector('[data-day-history-note]')).toBeNull();

		await render(shift(1));
		expect(container.querySelector('[data-day-planner]')!.getAttribute('data-day-mode')).toBe('preview');
		expect(container.querySelector('[data-day-history-note]')).toBeNull();
	});

	test('execution slots let child tickets mount content into the side panel', async () => {
		installLeafWidth(1280);
		const marker = createElement('p', { 'data-slot-marker': 'focus' }, 'focus entry');
		const cleanup = jest.fn();
		const unregister = registerDayExecutionSlot({
			id: 'test-focus',
			title: 'Focus',
			render: () => marker,
		});
		const disposeEffect = registerDayExecutionEffect((context) => {
			expect(context.mode).toBe('execution');
			return cleanup;
		});

		try {
			await act(async () => {
				root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
			});

			const side = container.querySelector<HTMLElement>('[data-day-side]')!;
			expect(side.querySelector('[data-slot-marker="focus"]')).toBeTruthy();
		} finally {
			unregister();
			disposeEffect();
		}
	});

	// TSK-223 契约：子票区块里的入口（如「快速随想」的日记按钮）要能驱动右侧面板
	// 在「执行」与「日记」之间切换，而不必修改 DayView。
	test('slots can switch the side panel to the journal and back', async () => {
		installLeafWidth(1280);
		let latest: Parameters<Parameters<typeof registerDayExecutionSlot>[0]['render']>[0] | undefined;
		const unregister = registerDayExecutionSlot({
			id: 'test-journal-entry',
			title: 'Quick memo',
			render: (context) => {
				latest = context;
				return createElement('button', { 'data-slot-journal': '', onClick: () => context.openJournal() }, 'journal');
			},
		});

		try {
			await act(async () => {
				root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
			});
			const workspace = () => container.querySelector<HTMLElement>('[data-day-workspace]')!;
			expect(workspace().dataset.panel).toBe('execution');

			await act(async () => {
				container.querySelector<HTMLButtonElement>('[data-slot-journal]')!.click();
			});
			expect(workspace().dataset.panel).toBe('journal');
			expect(workspace().dataset.panelOpen).toBe('true');
			expect(container.querySelector('[data-day-side][data-panel-content=journal]')).toBeTruthy();

			// 子票也能切回执行内容
			await act(async () => {
				latest!.openExecution();
			});
			expect(workspace().dataset.panel).toBe('execution');
			expect(container.querySelector('[data-day-slot="test-journal-entry"]')).toBeTruthy();
		} finally {
			unregister();
		}
	});

	// ===== 子票区块跨窗口搬运（TSK-220/221/222/223 接入契约）=====
	// 子票区块（如随想编辑器、专注入口）会自己挂窗口级监听。Obsidian 把 leaf 搬进 / 移出分离窗口时
	// 不重建 React 树，区块若用首次求值的 ownerDocument 绑定，监听就会滞留旧窗口（218 D2 / 219 D4 的同一模式）。
	// 契约：DayExecutionContext 提供「当前所属文档」，由 useViewDocument 的结果驱动，区块以它为依赖重绑；
	// 区块本身不重挂载（key 稳定、位置不变），组件状态得以保留。
	describe('execution slots across windows', () => {
		/** 有窗口监听、且持有自身状态的区块：从 context.doc 取窗口挂 resize，记录每次绑定的文档 */
		function ListeningSlot({ context }: { context: DayExecutionContext }): React.JSX.Element {
			const [ticks, setTicks] = useState(0);
			const doc = context.doc;
			useEffect(() => {
				const win = doc?.defaultView;
				if (!win) return;
				// 打上标记：分离窗口上还有跟随 hook（useDayFollowZoom）自己的 resize 监听，
				// 计数时只认区块自己的，避免把宿主内部的监听误算进来
				const onResize = Object.assign((): void => { setTicks((n) => n + 1); }, { slotListener: true });
				win.addEventListener('resize', onResize);
				return () => win.removeEventListener('resize', onResize);
			}, [doc]);
			return createElement('div', { 'data-listening-slot': '', 'data-doc-bound': doc ? 'yes' : 'no', 'data-ticks': ticks });
		}

		/** 有自己窗口的分离文档：记录 resize 监听注册数 */
		function popoutOf(): { doc: Document; resizeCount: () => number; fireResize: () => void } {
			const handlers = new Set<EventListener>();
			const slotHandlers = new Set<EventListener>();
			const win = {
				ResizeObserver: (window as unknown as { ResizeObserver: unknown }).ResizeObserver,
				addEventListener: (type: string, fn: EventListener) => {
					if (type !== 'resize') return;
					handlers.add(fn);
					if ((fn as unknown as { slotListener?: boolean }).slotListener) slotHandlers.add(fn);
				},
				removeEventListener: (type: string, fn: EventListener) => {
					if (type !== 'resize') return;
					handlers.delete(fn);
					slotHandlers.delete(fn);
				},
				setInterval: window.setInterval.bind(window),
				clearInterval: window.clearInterval.bind(window),
			} as unknown as Window;
			const doc = document.implementation.createHTMLDocument('popout');
			Object.defineProperty(doc, 'defaultView', { configurable: true, get: () => win });
			Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });
			return {
				doc,
				// 只数区块自己的监听；宿主内部（跟随 hook）的监听不计
				resizeCount: () => slotHandlers.size,
				fireResize: () => { for (const fn of handlers) fn(new Event('resize')); },
			};
		}

		const adopt = (view: HTMLElement, doc: Document): void => {
			Object.defineProperty(view, 'ownerDocument', { value: doc, configurable: true });
		};

		test('a slot with a window listener follows the leaf into a popout and back on the host signal alone, rebinding without remounting', async () => {
			installLeafWidth(1280);
			const unregister = registerDayExecutionSlot({
				id: 'test-listening',
				title: 'Listening',
				render: (context) => createElement(ListeningSlot, { context }),
			});
			try {
				await act(async () => {
					root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
				});
				const slot = (): HTMLElement => container.querySelector<HTMLElement>('[data-listening-slot]')!;
				const view = container.querySelector<HTMLElement>('[data-day-planner]')!;
				expect(slot().dataset.docBound).toBe('yes');
				expect(slot().dataset.ticks).toBe('0');
				// 接线不新增宿主订阅：区块跟随 leaf 靠的是 DayView 已有的唯一 layout-change 订阅
				expect(workspaceEvents.get('layout-change')?.size).toBe(1);

				// 区块在主窗口时收到 resize 会计数；记下初始节点身份，用于验证「不重挂载」
				const initialNode = slot();
				await act(async () => { window.dispatchEvent(new Event('resize')); });
				expect(slot().dataset.ticks).toBe('1');

				// 搬入分离窗口：只发宿主信号，不 rerender / 不切日期 / 不开关面板
				const pop = popoutOf();
				adopt(view, pop.doc);
				await act(async () => { emitLayoutChange(); });
				// 区块已用新文档重绑：新窗口上有且只有 1 个监听
				expect(pop.resizeCount()).toBe(1);
				// 同一 DOM 节点：未重挂载；状态保留
				expect(slot()).toBe(initialNode);
				expect(slot().dataset.ticks).toBe('1');

				// 旧窗口（主窗口）的监听已解绑：再派发主窗口 resize 不再影响区块
				await act(async () => { window.dispatchEvent(new Event('resize')); });
				expect(slot().dataset.ticks).toBe('1');
				// 新窗口的 resize 生效
				await act(async () => { pop.fireResize(); });
				expect(slot().dataset.ticks).toBe('2');

				// 移回主窗口：仍只发宿主信号；分离窗口的监听清零，主窗口重新生效，状态继续累计
				adopt(view, document);
				await act(async () => { emitLayoutChange(); });
				expect(pop.resizeCount()).toBe(0);
				expect(slot()).toBe(initialNode);
				expect(slot().dataset.ticks).toBe('2');
				await act(async () => { window.dispatchEvent(new Event('resize')); });
				expect(slot().dataset.ticks).toBe('3');
				// 分离窗口已不再响应
				await act(async () => { pop.fireResize(); });
				expect(slot().dataset.ticks).toBe('3');
			} finally {
				unregister();
			}
		});
	});

	// ===== TSK-219 接入：跟随现在与缩放（R07-06 / R07-A5）=====
	describe('follow and zoom', () => {
		const CANVAS = '[data-day-scroll] [data-day-idx="0"]';
		const mountToday = async () => {
			installLeafWidth(1280);
			jest.useFakeTimers();
			jest.setSystemTime(new Date(2026, 11, 25, 10, 30));
			const today = new Date(2026, 11, 25);
			useCalendarStore.setState({ currentDate: today });
			await act(async () => {
				root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
			});
		};
		afterEach(() => {
			jest.useRealTimers();
		});

		test('the timeline exposes zoom and follow controls and renders at 96 px/hour by default', async () => {
			await mountToday();
			expect(container.querySelector('[data-zoom-in]')).toBeTruthy();
			expect(container.querySelector('[data-zoom-out]')).toBeTruthy();
			expect(container.querySelector('[data-follow-now]')).toBeTruthy();
			expect(container.querySelector<HTMLElement>(CANVAS)!.style.height).toBe(`${24 * 96}px`);
			expect(container.querySelector<HTMLElement>('[data-day-scroll]')!.dataset.hourPx).toBe('96');
		});

		test('zooming keeps the canvas geometry and the reported hour scale in sync', async () => {
			await mountToday();
			const click = (selector: string) => {
				act(() => container.querySelector<HTMLButtonElement>(selector)!.click());
			};

			click('[data-zoom-in]');
			expect(container.querySelector<HTMLElement>('[data-day-scroll]')!.dataset.hourPx).toBe('112');
			expect(container.querySelector<HTMLElement>(CANVAS)!.style.height).toBe(`${24 * 112}px`);

			click('[data-zoom-out]');
			click('[data-zoom-out]');
			expect(container.querySelector<HTMLElement>('[data-day-scroll]')!.dataset.hourPx).toBe('80');
			expect(container.querySelector<HTMLElement>(CANVAS)!.style.height).toBe(`${24 * 80}px`);
		});

		test('jumping from the overview pauses follow and moving the clock keeps the browsing position', async () => {
			await mountToday();
			const scroll = container.querySelector<HTMLElement>('[data-day-scroll]')!;
			Object.defineProperty(scroll, 'clientHeight', { value: 400, configurable: true });
			await act(async () => {
				container.querySelector<HTMLButtonElement>('[data-plan-hour="14"]')!.click();
			});
			// 跳转到 14:00：以 96px/h 计，35% 定位 → 14×96 − 0.35×400
			expect(scroll.scrollTop).toBe(Math.round(14 * 96 - 0.35 * 400));
			expect(container.querySelector('[data-follow-now]')!.getAttribute('aria-pressed')).toBe('false');

			// 时钟推进：跟随已暂停，浏览位置不得被抢
			const before = scroll.scrollTop;
			await act(async () => {
				jest.setSystemTime(new Date(2026, 11, 25, 10, 31));
				jest.advanceTimersByTime(30_000);
			});
			expect(scroll.scrollTop).toBe(before);
		});

		test('resuming follow returns the timeline to now', async () => {
			await mountToday();
			const scroll = container.querySelector<HTMLElement>('[data-day-scroll]')!;
			Object.defineProperty(scroll, 'clientHeight', { value: 400, configurable: true });
			await act(async () => {
				container.querySelector<HTMLButtonElement>('[data-plan-hour="20"]')!.click();
			});
			expect(scroll.scrollTop).toBe(Math.round(20 * 96 - 0.35 * 400));

			await act(async () => {
				container.querySelector<HTMLButtonElement>('[data-follow-now]')!.click();
			});
			// 现在 10:30 → 630 分钟
			expect(scroll.scrollTop).toBe(Math.round(630 / 60 * 96 - 0.35 * 400));
			expect(container.querySelector('[data-follow-now]')!.getAttribute('aria-pressed')).toBe('true');
		});

		test('past and future days never follow and do not scroll to now', async () => {
			installLeafWidth(1280);
			jest.useFakeTimers();
			jest.setSystemTime(new Date(2026, 11, 25, 10, 30));
			for (const date of [new Date(2026, 11, 24), new Date(2026, 11, 26)]) {
				useCalendarStore.setState({ currentDate: date });
				await act(async () => {
					root.render(createElement(PluginContext.Provider, { value: plugin }, createElement(DayView)));
				});
				const scroll = container.querySelector<HTMLElement>('[data-day-scroll]')!;
				Object.defineProperty(scroll, 'clientHeight', { value: 400, configurable: true });
				const positioned = scroll.scrollTop;
				await act(async () => {
					jest.advanceTimersByTime(60_000);
				});
				// 不跟随：时钟推进不改变位置，且不会停在「现在」的 35% 处
				expect(scroll.scrollTop).toBe(positioned);
				expect(scroll.scrollTop).not.toBe(Math.round(630 / 60 * 96 - 0.35 * 400));
				expect(container.querySelector('[data-follow-now]')!.getAttribute('aria-pressed')).toBe('false');
			}
		});
	});
});
