/**
 * @jest-environment jsdom
 *
 * TSK-222 · R07-03 / R07-08 / R07-A2 / R07-A6 · 执行面板专注控件与跨窗口专测。
 * 只使用合成任务与内存插件宿主，不接触真实笔记。
 */
import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TFile } from 'obsidian';
import { PluginContext } from '../../pluginContext';
import { setLanguage } from '../../../i18n/i18n';
import { Pomodoro } from '../../../tasks/pomodoro';
import { parseSingleTaskLine } from '../../../tasks/taskParser/main';
import type { GCTask, IPluginContext } from '../../../types';
import { __resetDayExecutionSlots, listDayExecutionSlots, type DayExecutionContext } from '../dayExecutionSlots';
import { createDayExecutionFocusController } from '../DayExecutionFocus';
import {
	DAY_EXECUTION_FOCUS_SLOT_ID,
	DayExecutionFocusStatus,
	DayExecutionFocusTaskControls,
	registerDayExecutionFocusSlot,
} from '../DayExecutionFocusPanel';
import { buildDayTimelineModel } from '../week/timelineModel';

const TODAY = new Date(2026, 11, 25);
const LINE_A = '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';

function mkTask(id: string, start: string, end: string, extra: Partial<GCTask> = {}): GCTask {
	const [sh, sm] = start.split(':').map(Number);
	const [eh, em] = end.split(':').map(Number);
	return {
		filePath: `notes/${id}.md`,
		fileName: `${id}.md`,
		lineNumber: 1,
		content: `- [ ] ${id}`,
		description: id,
		completed: false,
		cancelled: false,
		priority: 'normal',
		status: 'todo',
		tags: [],
		startDate: new Date(2026, 11, 25, sh, sm),
		dueDate: new Date(2026, 11, 25, eh, em),
		datePrecision: { startDate: 'time', dueDate: 'time' },
		...extra,
	};
}

const A = mkTask('A', '09:00', '10:00');
const B = mkTask('B', '09:30', '11:00');

function makeContext(tasks: GCTask[], options: { mode?: DayExecutionContext['mode']; doc?: Document | null; day?: Date } = {}): DayExecutionContext {
	const day = options.day ?? TODAY;
	return {
		day,
		mode: options.mode ?? 'execution',
		tasks,
		model: buildDayTimelineModel(tasks, day, 'startDate', 'dueDate'),
		openItem: () => {},
		jumpTo: () => {},
		openJournal: () => {},
		openExecution: () => {},
		refresh: () => {},
		doc: options.doc === undefined ? document : options.doc,
	};
}

interface SyntheticVaultOptions {
	fail?: boolean;
}

function makePlugin(initialText: string, options: SyntheticVaultOptions = {}) {
	const files: Record<string, { text: string }> = { 'notes/A.md': { text: initialText } };
	const writes: string[] = [];
	const refreshed: string[] = [];
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => {
				const file = files[path];
				if (!file) return null;
				const tfile = new TFile();
				tfile.path = path;
				return tfile;
			},
			read: async (file: TFile) => files[file.path].text,
			modify: async (file: TFile, text: string) => {
				if (options.fail) throw new Error('disk full');
				files[file.path].text = text;
				writes.push(text);
			},
		},
		workspace: { on: () => ({ offref: () => {} }), offref: () => {} },
	};
	const plugin = {
		app,
		settings: {
			enableDailyNote: false,
			startOnMonday: false,
			taskStatuses: [],
			ganttStartField: 'startDate',
			ganttEndField: 'dueDate',
			enabledTaskFormats: ['tasks', 'dataview'],
		},
		dailyNoteIndex: {},
		saveSettings: async () => {},
		refreshCalendarViews: () => {},
		taskCache: {
			getAllTasks: () => [],
			refreshFile: async (path: string) => {
				refreshed.push(path);
			},
		},
	} as unknown as IPluginContext;
	return { plugin, files, writes, refreshed, options };
}

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers();
	jest.setSystemTime(new Date(2026, 11, 25, 9, 0));
	setLanguage('zh');
	__resetDayExecutionSlots();
	container = document.createElement('div');
	document.body.appendChild(container);
	root = createRoot(container);
});

afterEach(async () => {
	await act(async () => root.unmount());
	container.remove();
	__resetDayExecutionSlots();
	jest.useRealTimers();
});

const q = <T extends Element = HTMLElement>(selector: string): T | null => container.querySelector<T>(selector);
const click = async (selector: string): Promise<void> => {
	await act(async () => {
		q<HTMLButtonElement>(selector)!.click();
	});
};

function render(node: ReactNode, plugin?: IPluginContext): Promise<void> {
	return act(async () => {
		root.render(createElement(PluginContext.Provider, { value: plugin ?? makePlugin(LINE_A).plugin }, node));
	});
}

function controllerFixture() {
	const clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
	return { clock, controller: createDayExecutionFocusController({ clock }) };
}

describe('DayExecutionFocusPanel · 专注状态与控制', () => {
	test('运行/暂停/继续/结束同一会话，暂停后计时读法停在已累计实际时长', async () => {
		const { clock, controller } = controllerFixture();
		try {
			controller.start(A);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(11 * 60000);
			controller.pause();
			jest.advanceTimersByTime(2 * 60000);
			const ctx = makeContext([A, B]);
			await render(createElement(DayExecutionFocusStatus, { controller, context: ctx }));

			expect(q('[data-day-focus]')).not.toBeNull();
			expect(q('[data-day-focus-title]')!.textContent).toContain('今日专注');
			expect(q('[data-day-focus-pill]')!.textContent).toBe('已暂停');
			expect(q('[data-day-focus-label]')!.textContent).toBe('A');
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:11:00');
			expect(q('[data-day-focus-action="pause"]')).toBeNull();
			expect(q('[data-day-focus-action="resume"]')).not.toBeNull();
			expect(q('[data-day-focus-action="stop"]')).not.toBeNull();
			expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);

			await click('[data-day-focus-action="resume"]');
			expect(q('[data-day-focus-pill]')!.textContent).toBe('计时中');
			await act(async () => {
				jest.advanceTimersByTime(2 * 60000);
			});
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:13:00');

			await click('[data-day-focus-action="pause"]');
			expect(q('[data-day-focus-pill]')!.textContent).toBe('已暂停');
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:13:00');
			await act(async () => {
				jest.advanceTimersByTime(5 * 60000);
			});
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:13:00');

			await click('[data-day-focus-action="stop"]');
			expect(q('[data-day-focus]')).toBeNull();
			expect(clock.snapshot().active).toBeUndefined();
			expect(clock.snapshot().records).toHaveLength(1);
			expect(clock.snapshot().records[0].trace?.events.at(-1)?.elapsedMs).toBe(13 * 60000);
			expect(clock.snapshot().sessions).toHaveLength(0);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('过去与未来只显示已启动会话状态入口，不推导新的当前项', async () => {
		const { clock, controller } = controllerFixture();
		try {
			const review = makeContext([A], { mode: 'review', day: new Date(2026, 11, 24) });
			await render(createElement(DayExecutionFocusTaskControls, { controller, context: review, task: A }));
			// 无会话时过去日期不渲染任务开始入口（由面板根据 mode 决定；TaskControls 自身不按模式隐藏）
			await render(createElement(DayExecutionFocusStatus, { controller, context: review }));
			expect(q('[data-day-focus]')).toBeNull();

			controller.start(A);
			const sessionKey = clock.snapshot().active?.id;
			await render(createElement(DayExecutionFocusStatus, { controller, context: review }));
			expect(q('[data-day-focus]')).not.toBeNull();
			expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);
			expect(q('[data-day-focus-pill]')!.textContent).toBe('计时中');
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('DayExecutionFocusPanel · 当前事项专注与完成结算', () => {
	test('开始、暂停、继续、完成当前事项：写回成功后结束会话并保留实际 4 分钟', async () => {
		const { plugin, files, writes, refreshed } = makePlugin(LINE_A);
		const task = parseSingleTaskLine(LINE_A, 'notes/A.md', 'A.md', 1, ['tasks', 'dataview'])!;
		const { clock, controller } = controllerFixture();
		try {
			let refreshCount = 0;
			const ctx = { ...makeContext([task]), refresh: () => { refreshCount += 1; } };
			await render(createElement(DayExecutionFocusTaskControls, { controller, context: ctx, task }), plugin);
			expect(q('[data-day-focus-task]')).not.toBeNull();
			expect(q('[data-day-focus-task-elapsed]')!.textContent).toBe('00:00:00');
			expect(q('[data-day-focus-action="start"]')).not.toBeNull();
			expect(q('[data-day-focus-action="complete"]')).not.toBeNull();

			await click('[data-day-focus-action="start"]');
			const sessionKey = clock.snapshot().active?.id;
			expect(clock.snapshot().active?.label).toBe('A');
			expect(q('[data-day-focus-action="start"]')).toBeNull();
			await act(async () => {
				jest.advanceTimersByTime(3 * 60000);
			});
			expect(q('[data-day-focus-task-elapsed]')!.textContent).toBe('00:03:00');

			await click('[data-day-focus-action="pause"]');
			await act(async () => {
				jest.advanceTimersByTime(2 * 60000);
			});
			expect(q('[data-day-focus-task-elapsed]')!.textContent).toBe('00:03:00');
			await click('[data-day-focus-action="resume"]');
			await act(async () => {
				jest.advanceTimersByTime(60000);
			});
			expect(q('[data-day-focus-task-elapsed]')!.textContent).toBe('00:04:00');

			await click('[data-day-focus-action="complete"]');
			await act(async () => {
				await Promise.resolve();
				await Promise.resolve();
			});
			expect(files['notes/A.md'].text.split('\n')[0]).toMatch(/^- \[x\] A /);
			expect(writes).toHaveLength(1);
			expect(refreshed).toEqual(['notes/A.md']);
			expect(refreshCount).toBe(1);
			expect(clock.snapshot().active).toBeUndefined();
			expect(clock.snapshot().records).toHaveLength(1);
			expect(clock.snapshot().records[0].trace?.id).toBe(sessionKey);
			expect(clock.snapshot().records[0].trace?.events.at(-1)?.elapsedMs).toBe(4 * 60000);
			expect(clock.snapshot().sessions).toHaveLength(0);
			expect(q('[data-day-focus-notice]')!.textContent).toContain('00:04:00');
			expect(controller.actualFocusMsForTask(task)).toBe(4 * 60000);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('写回失败时保持会话和任务状态并给出可重试提示', async () => {
		const { plugin, files, writes } = makePlugin(LINE_A, { fail: true });
		const task = parseSingleTaskLine(LINE_A, 'notes/A.md', 'A.md', 1, ['tasks', 'dataview'])!;
		const { clock, controller } = controllerFixture();
		try {
			const ctx = makeContext([task]);
			await render(createElement(DayExecutionFocusTaskControls, { controller, context: ctx, task }), plugin);
			await click('[data-day-focus-action="start"]');
			const sessionKey = clock.snapshot().active?.id;
			await act(async () => {
				jest.advanceTimersByTime(2 * 60000);
			});
			await click('[data-day-focus-action="complete"]');
			await act(async () => {
				await Promise.resolve();
				await Promise.resolve();
			});
			expect(files['notes/A.md'].text).toBe(LINE_A);
			expect(writes).toHaveLength(0);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(q('[data-day-focus-action="stop"]')).not.toBeNull();
			expect(q('[data-day-focus-notice]')!.textContent).toContain('写回失败');
			expect(q('[data-day-focus-notice]')!.getAttribute('role')).toBe('alert');
			expect(q('[data-day-focus-task-elapsed]')!.textContent).toBe('00:02:00');
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('已有其他任务专注时只显示占用提示，不重复开始；完成当前事项不误结束它', async () => {
		const { plugin, files } = makePlugin(LINE_A);
		const taskA = parseSingleTaskLine(LINE_A, 'notes/A.md', 'A.md', 1, ['tasks', 'dataview'])!;
		const activeTask = mkTask('Active', '09:00', '10:00', { filePath: 'notes/active.md' });
		const { clock, controller } = controllerFixture();
		try {
			controller.start(activeTask);
			const sessionKey = clock.snapshot().active?.id;
			const ctx = makeContext([activeTask, taskA]);
			await render(createElement(DayExecutionFocusTaskControls, { controller, context: ctx, task: taskA }), plugin);
			expect(q('[data-day-focus-busy]')!.textContent).toContain('Active');
			expect(q('[data-day-focus-action="start"]')).toBeNull();
			expect(q('[data-day-focus-action="stop"]')).toBeNull();
			await click('[data-day-focus-action="complete"]');
			await act(async () => {
				await Promise.resolve();
				await Promise.resolve();
			});
			expect(files['notes/A.md'].text.split('\n')[0]).toMatch(/^- \[x\] /);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(clock.snapshot().records).toHaveLength(1);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('DayExecutionFocusPanel · 区块注册与当前任务', () => {
	test('注册为独立区块：今天显示开始入口，有会话后过去/未来也显示状态入口', async () => {
		const { plugin } = makePlugin(LINE_A);
		const { clock, controller } = controllerFixture();
		unregister = registerDayExecutionFocusSlot({ controller });
		try {
			jest.setSystemTime(new Date(2026, 11, 25, 9, 45));
			expect(listDayExecutionSlots().map((slot) => slot.id)).toContain(DAY_EXECUTION_FOCUS_SLOT_ID);
			const slot = listDayExecutionSlots().find((entry) => entry.id === DAY_EXECUTION_FOCUS_SLOT_ID)!;
			const today = makeContext([A, B]);
			const review = makeContext([A, B], { mode: 'review', day: new Date(2026, 11, 24) });
			expect(slot.when?.(review)).toBe(false);
			expect(slot.when?.(today)).toBe(true);
			await render(slot.render(today), plugin);
			// 09:45 自动当前项为最近开始的 B（仅作为区块默认解析；集成方可传入已固定的当前项）
			expect(q('[data-day-focus-task]')!.getAttribute('data-day-focus-task')).toBe('notes/B.md:1');
			await click('[data-day-focus-action="start"]');
			const sessionKey = clock.snapshot().active?.id;
			expect(slot.when?.(review)).toBe(true);
			await render(slot.render(review), plugin);
			expect(q('[data-day-focus]')).not.toBeNull();
			expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);
			expect(q('[data-day-focus-label]')!.textContent).toBe('B');
		} finally {
			unregister?.();
			unregister = null;
			controller.dispose();
			clock.dispose();
		}
	});

	test('执行模式下无当前项时独立区块不渲染', async () => {
		const { plugin } = makePlugin(LINE_A);
		const { clock, controller } = controllerFixture();
		unregister = registerDayExecutionFocusSlot({ controller });
		try {
			jest.setSystemTime(new Date(2026, 11, 25, 12, 0));
			const slot = listDayExecutionSlots().find((entry) => entry.id === DAY_EXECUTION_FOCUS_SLOT_ID)!;
			const ctx = makeContext([A, B]);
			await render(slot.render(ctx), plugin);
			expect(q('[data-day-focus]')).toBeNull();
		} finally {
			unregister?.();
			unregister = null;
			controller.dispose();
			clock.dispose();
		}
	});
});

// ===== 分离窗口（TSK-218 D2-R 接入契约；DayExecutionContext.doc 为 Document|null）=====
function popoutWindow() {
	const handlers = new Map<string, Set<EventListener>>();
	const live = new Map<number, ReturnType<typeof globalThis.setInterval>>();
	const cleared: number[] = [];
	let seq = 9000;
	const win = {
		addEventListener: (type: string, fn: EventListener) => {
			if (!handlers.has(type)) handlers.set(type, new Set());
			handlers.get(type)!.add(fn);
		},
		removeEventListener: (type: string, fn: EventListener) => {
			handlers.get(type)?.delete(fn);
		},
		setInterval: (fn: () => void, ms: number) => {
			const id = ++seq;
			live.set(id, globalThis.setInterval(fn, ms));
			return id;
		},
		clearInterval: (id: number) => {
			cleared.push(id);
			const handle = live.get(id);
			if (handle !== undefined) {
				globalThis.clearInterval(handle);
				live.delete(id);
			}
		},
	} as unknown as Window;
	const doc = document.implementation.createHTMLDocument('popout');
	const addListener = doc.addEventListener.bind(doc);
	const removeListener = doc.removeEventListener.bind(doc);
	doc.addEventListener = ((type: string, fn: EventListener, options?: boolean | AddEventListenerOptions) => {
		if (!handlers.has(type)) handlers.set(type, new Set());
		handlers.get(type)!.add(fn);
		addListener(type, fn, options);
	}) as typeof doc.addEventListener;
	doc.removeEventListener = ((type: string, fn: EventListener, options?: boolean | EventListenerOptions) => {
		handlers.get(type)?.delete(fn);
		removeListener(type, fn, options);
	}) as typeof doc.removeEventListener;
	Object.defineProperty(doc, 'defaultView', { configurable: true, get: () => win });
	Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });
	return { doc, win, live, cleared, handlers };
}

let unregister: (() => void) | null = null;

describe('DayExecutionFocusPanel · 分离窗口依赖 context.doc 重绑并保留状态', () => {
	test('doc 为 null 不启动计时器；迁移到新文档先清旧窗口再绑新窗口，会话与显示状态保留', async () => {
		const { clock, controller } = controllerFixture();
		const pop1 = popoutWindow();
		const pop2 = popoutWindow();
		try {
			controller.start(A);
			const sessionKey = clock.snapshot().active?.id;
			// doc 为 null：视图尚未挂载，不启动任何窗口计时器
			await render(createElement(DayExecutionFocusStatus, { controller, context: makeContext([A], { doc: null }) }));
			expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);
			expect(pop1.live.size).toBe(0);
			expect(pop2.live.size).toBe(0);

			// 文档就绪：在它所属窗口绑定唯一计时器与休眠监听
			await render(createElement(DayExecutionFocusStatus, { controller, context: makeContext([A], { doc: pop1.doc }) }));
			expect(pop1.live.size).toBe(1);
			expect(pop1.handlers.get('visibilitychange')?.size).toBe(1);
			await act(async () => {
				jest.advanceTimersByTime(2000);
			});
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:00:02');

			// leaf 被搬到新窗口：清掉旧窗口的计时器与监听，再在新窗口绑定；状态保留
			const nodeBefore = q('[data-day-focus]');
			await render(createElement(DayExecutionFocusStatus, { controller, context: makeContext([A], { doc: pop2.doc }) }));
			expect(q('[data-day-focus]')).toBe(nodeBefore);
			expect(pop1.live.size).toBe(0);
			expect(pop1.handlers.get('visibilitychange')?.size ?? 0).toBe(0);
			expect(pop2.live.size).toBe(1);
			expect(pop2.handlers.get('visibilitychange')?.size).toBe(1);
			expect(pop2.cleared).toHaveLength(0);
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:00:02');
			await act(async () => {
				jest.advanceTimersByTime(1000);
			});
			expect(q('[data-day-focus-elapsed]')!.textContent).toBe('00:00:03');
			expect(q('[data-day-focus]')!.getAttribute('data-day-focus-session')).toBe(sessionKey);

			// 暂停后不再保留窗口计时器；继续后在新窗口重新建立
			await click('[data-day-focus-action="pause"]');
			expect(pop2.live.size).toBe(0);
			await click('[data-day-focus-action="resume"]');
			expect(pop2.live.size).toBe(1);

			// 卸载后最后一个窗口的计时器与监听全部清理
			await act(async () => root.render(createElement('div')));
			expect(pop2.live.size).toBe(0);
			expect(pop2.handlers.get('visibilitychange')?.size ?? 0).toBe(0);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});
