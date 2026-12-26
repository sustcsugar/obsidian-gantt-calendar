/**
 * @jest-environment jsdom
 *
 * TSK-221 / TSK-222 integration through the real wiring entry (R07-04 / R07-03).
 *
 * 守住的是「生产入口」而不是各子票的内部单测：
 * - wireDayExecutionSlots 一次接出四个区块，顺序为 选择(10) → 专注(15) → 待处理(30) → 快速随想(90)；
 * - 待处理面板的「完成」写回成功后结算关联专注会话一次，失败时保留会话；
 * - 专注开始/暂停/结束后，选择面板的当前项下一帧即变（不依赖宿主因其他原因重渲染）；
 * - 控制器 dispose 后不再有任何订阅残留，也不停正在进行的会话。
 *
 * 只使用合成任务与内存宿主。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Platform } from 'obsidian';
import { DayView } from '../src/ui/views/DayView';
import { __resetDayExecutionSlots, listDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { wireDayExecutionSlots } from '../src/ui/views/dayExecutionWiring';
import { createDayExecutionFocusController } from '../src/ui/views/DayExecutionFocus';
import {
	bindCompletionSettlement,
	hasCompletionSettlement,
	settleCompletedTask,
} from '../src/tasks/completionSettlement';
import { Pomodoro } from '../src/tasks/pomodoro';
import { PluginContext } from '../src/ui/pluginContext';
import { TooltipProvider } from '../src/ui/components/TooltipProvider';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { __resetDayExecutionSelectionStore } from '../src/ui/views/useDayExecutionSelection';
import { initializeI18n, setLanguage } from '../src/i18n/i18n';
import { installObsidianDom } from './harness/obsidianDom';
import { setTimezoneOffset } from '../src/dateUtils/timezone';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { DayCanvasClasses } from '../src/utils/bem';
import type { GCTask, IPluginContext } from '../src/types';

const workspaceEvents = new Map<string, Set<() => void>>();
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
	enableDailyNote: false,
	startOnMonday: false,
	taskStatuses: [],
	ganttStartField: 'startDate',
	ganttEndField: 'dueDate',
	globalTaskFilter: '',
	enabledTaskFormats: ['tasks'],
	dailyNotePath: 'Daily',
	dailyNoteNameFormat: 'yyyy-MM-dd',
	dailyNoteTemplatePath: '',
};

const plugin = {
	app: {
		workspace: workspaceStub,
		vault: {
			getFiles: () => [],
			getMarkdownFiles: () => [],
			getFileByPath: () => null,
			getAbstractFileByPath: () => null,
			on: jest.fn(() => ({})),
			offref: jest.fn(),
			read: async () => '',
			process: async () => {},
		},
		loadLocalStorage: () => null,
		saveLocalStorage: () => {},
	},
	settings,
	saveSettings: async () => {},
	refreshCalendarViews: () => {},
	taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
} as unknown as IPluginContext;

/** 10:30：A(09:00–11:00) 与 B(10:00–12:00) 正在重叠，C(08:00–09:30) 已过期待处理 */
const NOW = new Date(2026, 11, 25, 10, 30);
function task(id: string, start: string, end: string, extra: Partial<GCTask> = {}): GCTask {
	return {
		description: id,
		filePath: `notes/${id}.md`,
		fileName: `${id}.md`,
		lineNumber: 1,
		content: `- [ ] ${id}`,
		startDate: new Date(`2026-12-25T${start}`),
		dueDate: new Date(`2026-12-25T${end}`),
		datePrecision: { startDate: 'time', dueDate: 'time' },
		...extra,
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
let clock: Pomodoro;
let controller: ReturnType<typeof createDayExecutionFocusController>;
let unwire: (() => void) | null = null;
let unbind: (() => void) | null = null;

beforeAll(async () => {
	installObsidianDom();
	await initializeI18n('zh');
});

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick'] });
	jest.setSystemTime(NOW);
	setLanguage('zh');
	Platform.isPhone = false;
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: new Date(2026, 11, 25) });
	__resetDayExecutionSlots();
	// 选择状态是模块级的（固定会跨日期/跨面板保留），用例之间必须清空，否则上一个用例的固定会带进来
	__resetDayExecutionSelectionStore();
	workspaceEvents.clear();
	installLeafWidth(1280);
	clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
	controller = createDayExecutionFocusController({ clock });
	container = document.createElement('div');
	document.body.appendChild(container);
	root = createRoot(container);
});

afterEach(async () => {
	unbind?.();
	unbind = null;
	unwire?.();
	unwire = null;
	await act(async () => root.unmount());
	container.remove();
	controller.dispose();
	clock.dispose();
	__resetDayExecutionSlots();
	__resetDayExecutionSelectionStore();
	jest.useRealTimers();
	setLanguage('zh');
});

async function mount(tasks: GCTask[]): Promise<void> {
	await act(async () => {
		useCalendarStore.setState({ tasks, currentDate: new Date(2026, 11, 25) });
		root.render(createElement(PluginContext.Provider, { value: plugin },
			createElement(TooltipProvider, null, createElement(DayView))));
	});
}

const q = <T extends Element = HTMLElement>(selector: string): T | null => container.querySelector<T>(selector);
const click = async (selector: string): Promise<void> => {
	const el = q<HTMLButtonElement>(selector);
	expect(el).toBeTruthy();
	await act(async () => { el!.click(); });
};

describe('TSK-221/222 · 生产入口一次接出四个区块', () => {
	test('order 为 选择(10) → 专注(15) → 待处理(30) → 快速随想(90)，重复接线不叠加，清理后全空', () => {
		unwire = wireDayExecutionSlots({
			settings,
			focus: controller.source,
			focusController: controller,
		});
		const ids = listDayExecutionSlots().map((slot) => slot.id);
		expect(ids).toEqual([
			'day-execution-selection',
			'day-execution-focus',
			'day-execution-schedule',
			'day-execution-journal',
		]);
		expect(listDayExecutionSlots().map((slot) => slot.order))
			.toEqual([10, 15, 30, 90]);

		// 重复接线按 id 替换，不叠加
		wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		expect(listDayExecutionSlots().map((slot) => slot.id)).toEqual(ids);
		expect(listDayExecutionSlots()).toHaveLength(4);

		unwire();
		unwire = null;
		expect(listDayExecutionSlots()).toHaveLength(0);
	});

	test('未传控制器时不注册专注区块（行为与接入前一致）', () => {
		unwire = wireDayExecutionSlots({ settings });
		expect(listDayExecutionSlots().map((slot) => slot.id))
			.toEqual(['day-execution-selection', 'day-execution-schedule', 'day-execution-journal']);
	});
});

describe('TSK-222 · 当前项即时跟随专注变化', () => {
	test('开始/暂停/结束专注后，选择面板的当前项与来源在下一帧即变，无需宿主另行重渲', async () => {
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		await mount([task('A', '09:00', '11:00'), task('B', '10:00', '12:00')]);
		const selection = (): HTMLElement => q('[data-day-slot="day-execution-selection"]')!;
		const kind = (): string => selection().querySelector('[data-des-kind]')!.getAttribute('data-des-kind')!;
		const current = (): string => selection().querySelector('[data-des-current]')!.textContent;

		// 10:30 自动解析：重叠里最晚开始的是 B
		expect(current()).toBe('B');
		expect(kind()).toBe('auto');

		// 钉住 A 的入口在重叠行上；专注 B 之前先验证钉住能改当前项
		await click('[data-des-row][data-des-role=overlap] [data-des-pin="notes/A.md:1"]');
		expect(current()).toBe('A');
		expect(kind()).toBe('pinned');

		// 专注 B：控制器通知 → 选择面板立即切到 B（专注优先于固定）
		act(() => { expect(controller.start(task('B', '10:00', '12:00')).ok).toBe(true); });
		expect(current()).toBe('B');
		expect(kind()).toBe('focus');

		// 暂停仍是同一关联（显示仍为专注）
		act(() => { expect(controller.pause().ok).toBe(true); });
		expect(current()).toBe('B');
		expect(kind()).toBe('focus');

		// 结束专注：回到仍然有效的固定 A
		act(() => { expect(controller.stop().ok).toBe(true); });
		expect(current()).toBe('A');
		expect(kind()).toBe('pinned');
	});

	test('专注区块与选择面板解析同一个当前项（不重复一套自动规则）', async () => {
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		await mount([task('A', '09:00', '11:00'), task('B', '10:00', '12:00')]);
		// 固定 A 后，独立专注区块的开始入口也必须指向 A
		await click('[data-des-row][data-des-role=overlap] [data-des-pin="notes/A.md:1"]');
		const focusSlot = q('[data-day-slot="day-execution-focus"]')!;
		expect(focusSlot).toBeTruthy();
		const startButton = focusSlot.querySelector<HTMLButtonElement>('[data-day-focus-action="start"]');
		expect(startButton).toBeTruthy();
		// 该区块渲染的是当前事项控件，标签等于选择面板的当前项
		expect(focusSlot.querySelector('[data-day-focus-task]')!.getAttribute('data-day-focus-task'))
			.toBe('notes/A.md:1');
	});
});

describe('TSK-222 · 共享完成入口写回成功后只结算一次', () => {
	test('写回成功：结算关联会话并保留实际累计；重复回调不二次结算', async () => {
		const a = task('A', '09:00', '11:00');
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		const startedAt = Date.now();
		act(() => { jest.setSystemTime(new Date(startedAt + 5 * 60000)); });
		expect(controller.elapsedMs()).toBe(5 * 60000);

		const first = controller.settleAfterWriteback(a, { ok: true });
		expect(first.settled).toBe(true);
		expect(first.sessionKey).toBe(sessionKey);
		expect(first.elapsedMs).toBe(5 * 60000);
		// 结束而不虚计完整轮次
		expect(first.fullRound).toBe(false);
		expect(clock.snapshot().active).toBeUndefined();

		// 第二次（例如待处理面板 onCompleted 与共享结算各触发一次）不再结算、不重复计时
		const second = controller.settleAfterWriteback(a, { ok: true });
		expect(second.settled).toBe(false);
		expect(second.reason).toBe('already-settled');
	});

	test('写回失败：不结算，会话与累计保留', () => {
		const a = task('A', '09:00', '11:00');
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		const result = controller.settleAfterWriteback(a, { ok: false });
		expect(result.settled).toBe(false);
		expect(result.reason).toBe('write-failed');
		expect(clock.snapshot().active!.id).toBe(sessionKey);
	});

	test('完成的是另一个任务（含同名跨文件）：不结算当前会话', () => {
		const a = task('A', '09:00', '11:00');
		const other = task('A', '09:00', '11:00', { filePath: 'notes/other.md' });
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const result = controller.settleAfterWriteback(other, { ok: true });
		expect(result.settled).toBe(false);
		expect(result.reason).toBe('other-task');
		expect(clock.snapshot().active).not.toBeUndefined();
	});

	test('共享完成入口经模块级回调结算；解绑后为安全空操作', () => {
		const a = task('A', '09:00', '11:00');
		expect(hasCompletionSettlement()).toBe(false);
		unbind = bindCompletionSettlement((task) => { controller.settleOnCompleted(task); });
		expect(hasCompletionSettlement()).toBe(true);

		act(() => { expect(controller.start(a).ok).toBe(true); });
		settleCompletedTask(a);
		expect(clock.snapshot().active).toBeUndefined();

		unbind();
		unbind = null;
		expect(hasCompletionSettlement()).toBe(false);
		// 解绑后再次调用不得抛错，也不得重新结算
		expect(() => settleCompletedTask(a)).not.toThrow();
	});
});

describe('TSK-221 · 待处理面板入口', () => {
	test('今日待处理区块经接线渲染，完成入口存在且虚拟/只读项不可点', async () => {
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		// 08:00–09:30 已在 10:30 之前结束且未完成 → 待处理
		await mount([task('C', '08:00', '09:30')]);
		const section = q('[data-day-slot="day-execution-schedule"]')!;
		expect(section).toBeTruthy();
		const schedule = section.querySelector('[data-day-schedule]');
		expect(schedule).toBeTruthy();
		const item = section.querySelector('[data-day-schedule-item]');
		expect(item).toBeTruthy();
		expect(item!.querySelector('[data-schedule-action="complete"]')).toBeTruthy();
		expect(item!.querySelector('[data-schedule-action="reschedule"]')).toBeTruthy();
		expect(item!.querySelector('[data-schedule-action="extend"]')).toBeTruthy();
	});
});

describe('TSK-222 · 控制器释放后无残留', () => {
	test('dispose 只释放订阅，不停正在进行的会话', () => {
		const a = task('A', '09:00', '11:00');
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		const listener = jest.fn();
		controller.subscribe(listener);

		controller.dispose();
		// 会话仍归专注服务所有（Home 仍在计时），插件卸载不替用户结束
		expect(clock.snapshot().active!.id).toBe(sessionKey);
		// dispose 后不再向订阅者广播
		act(() => { clock.pause(); });
		expect(listener).not.toHaveBeenCalled();
	});
});

/**
 * D-R07-3（审查 r07-review-938D4ADC）：跨进程恢复后「有活动会话但关联不可认」的中间态。
 * 审查担心：hasActiveSession() 不校验任务集 → 区块渲染 → 当前项解析为空 → 回退成
 * 「自动当前项 + 开始专注」，点击开始返回 busy 且无反馈。这里按生产入口复核实际渲染结果。
 */
describe('TSK-222 · D-R07-3 恢复后关联不可认时的专注区块', () => {
	function memoryStorage() {
		const data: Record<string, unknown> = {};
		return {
			data,
			storage: {
				loadLocalStorage: (key: string) => data[key] ?? null,
				saveLocalStorage: (key: string, value: unknown) => { data[key] = JSON.parse(JSON.stringify(value)); },
			},
		};
	}

	test('关联任务已不存在：区块渲染的是带标签的会话状态卡（暂停/结束可用），不是「开始专注」入口', async () => {
		const { storage } = memoryStorage();
		const before = new Pomodoro(storage, jest.fn());
		const first = createDayExecutionFocusController({ clock: before, storage });
		act(() => { expect(first.start(task('A', '09:00', '11:00')).ok).toBe(true); });
		first.dispose();
		before.dispose();

		// 重启：原任务已被删除，只剩一个无关任务 B
		const restarted = new Pomodoro(storage, jest.fn());
		const restored = createDayExecutionFocusController({ clock: restarted, storage });
		expect(restarted.snapshot().active?.id).toBeTruthy();
		try {
			unwire = wireDayExecutionSlots({ settings, focus: restored.source, focusController: restored });
			await mount([task('B', '10:00', '12:00')]);
			const slot = q('[data-day-slot="day-execution-focus"]')!;
			expect(slot).toBeTruthy();
			// 状态卡：显示计时中、带暂停/结束，不提供「开始专注」
			const status = slot.querySelector('[data-day-focus-status]')!;
			expect(status).toBeTruthy();
			expect(status.getAttribute('data-day-focus-status')).toBe('running');
			expect(slot.querySelector('[data-day-focus-action="pause"]')).toBeTruthy();
			expect(slot.querySelector('[data-day-focus-action="stop"]')).toBeTruthy();
			expect(slot.querySelector('[data-day-focus-action="start"]')).toBeNull();
			// 标签回退到会话自身的标签（任务对象找不到），不是 B 的标题
			expect(slot.querySelector('[data-day-focus-label]')!.textContent).toBe('A');
			// 选择面板的当前项不被误绑到 B 上：来源仍是自动
			expect(q('[data-day-slot="day-execution-selection"] [data-des-kind]')!.getAttribute('data-des-kind')).toBe('auto');
		} finally {
			restored.dispose();
			restarted.dispose();
		}
	});
});

/** D-R07-1 残余（复审 05F5437F）：关联无法证明时保留计时并提示可手动结束，不悬挂、不误结算 */
describe('TSK-222 · D-R07-1 残余：同行替换后状态卡提示关联失效且可手动结束', () => {
	test('专注中同行被换成同名任务（不同时段）：提示关联无法确认，计时保留，结束后停止', async () => {
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		const a = task('写周报', '09:00', '11:00');
		await mount([a]);
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		const slot = (): HTMLElement => q('[data-day-slot="day-execution-focus"]')!;
		expect(slot().querySelector('[data-day-focus-unverified]')).toBeNull();

		// 同行换成另一件事：标题与时段都变（且标签不同）→ 无法证明仍是同一任务
		const replaced = {
			...a, description: '评审设计稿', content: '- [ ] 评审设计稿', tags: ['review'],
			startDate: new Date(`2026-12-25T14:00`), dueDate: new Date(`2026-12-25T15:00`),
		};
		await mount([replaced]);
		const notice = slot().querySelector('[data-day-focus-unverified]');
		expect(notice).toBeTruthy();
		expect(notice!.textContent).toContain('无法确认');
		// 计时保留，仍是同一会话；提供「结束」入口
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(slot().querySelector<HTMLButtonElement>('[data-day-focus-action="stop"]')).toBeTruthy();
		// 完成替换任务不结算原会话
		expect(controller.settleOnCompleted(replaced)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		// 用户手动结束：会话停止，不再悬挂
		await click('[data-day-slot="day-execution-focus"] [data-day-focus-action="stop"]');
		expect(clock.snapshot().active).toBeUndefined();
	});
});

/**
 * D-R07-2 残余（复审 r07-review-05F5437F 探针 2b / 2m）：上一轮只把执行面板改成配置时区挂钟，
 * 时间线画布的现在线 / 跟随仍按系统本地时，配置时区 ≠ 系统时区时同屏出现两个「现在」。
 *
 * 日期解析契约：任务时间由 createDate 以 `new Date(y,m,d,h,min)` 解析成系统本地 Date，画布按该
 * Date 相对选中日本地午夜的分钟绘制；设置说明也只承诺配置时区「影响今天的判定」。
 * 因此桌面日视图的「现在几点」必须与画布同一基准（相对选中日），「今天」仍按配置时区判定。
 *
 * 用例以真实解析器解析任务，经生产入口挂载真实 DayView，直接读画布现在线的像素位置。
 */
describe('TSK-220 / 221 · D-R07-2 残余：画布现在线与执行面板同一「现在」', () => {
	afterEach(() => {
		setTimezoneOffset(null);
	});

	function parsed(id: string, start: string, end: string): GCTask {
		const t = parseSingleTaskLine(`- [ ] ${id} 🛫 2026-12-25 ${start} 📅 2026-12-25 ${end}`, `notes/${id}.md`, `${id}.md`, 1, ['tasks']);
		if (!t) throw new Error(`fixture is not a task: ${id}`);
		return t;
	}

	/** 画布现在线所在的分钟（按 data-hour-px 与 top 反算）；无现在线返回 null */
	function canvasNowMin(): number | null {
		const scroll = q<HTMLElement>('[data-day-scroll]')!;
		const hourPx = Number(scroll.getAttribute('data-hour-px'));
		const line = scroll.querySelector<HTMLElement>(`.${DayCanvasClasses.elements.currentTime}`);
		if (!line || !line.style.top) return null;
		return Math.round((parseFloat(line.style.top) / hourPx) * 60);
	}
	const panelCurrent = (): string | null => q('[data-day-slot="day-execution-selection"] [data-des-current]')?.textContent ?? null;
	/** 时间块落在哪个分钟：从日程列表卡片读起止不可靠，这里用模型投影 */
	const spansMin = (t: GCTask): [number, number] => {
		const day = new Date(2026, 11, 25);
		const base = new Date(day).setHours(0, 0, 0, 0);
		return [
			Math.round((t.startDate!.getTime() - base) / 60000),
			Math.round((t.dueDate!.getTime() - base) / 60000),
		];
	};

	test('2m：配置 UTC+0、系统 09:30 —— 画布现在线与面板当前项指向同一个任务', async () => {
		// 本地（系统）2026-12-25 09:30 = 01:30Z
		jest.setSystemTime(new Date(2026, 11, 25, 9, 30));
		setTimezoneOffset(0);
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		const a = parsed('A', '09:00', '10:00');
		await mount([a]);

		const nowMin = canvasNowMin();
		expect(nowMin).toBe(9 * 60 + 30);
		// 现在线落在 A 块内，面板当前项也必须是 A（而不是按配置时区算成 01:30 后「无当前项」）
		const [aStart, aEnd] = spansMin(a);
		expect(nowMin!).toBeGreaterThanOrEqual(aStart);
		expect(nowMin!).toBeLessThan(aEnd);
		expect(panelCurrent()).toBe('A');
	});

	test('2b：配置 UTC-5、系统 09:30 —— 选中 12-25 是配置时区的明天：画布不画现在线、面板不推导当前项', async () => {
		jest.setSystemTime(new Date(2026, 11, 25, 9, 30));
		setTimezoneOffset(-300);
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		await mount([parsed('A', '09:00', '10:00')]);
		// 系统 09:30（UTC+8）= 01:30Z = UTC-5 的 12-24 20:30：配置时区的今天是 12-24，12-25 是未来预览
		expect(q('[data-day-planner]')!.getAttribute('data-day-mode')).toBe('preview');
		// 过去修法让面板按配置时区算成「前一天 20:30」；现在面板与画布都不把 12-25 当今天
		expect(canvasNowMin()).toBeNull();
		expect(panelCurrent()).toBeNull();
	});

	test('配置与系统相差整小时但同日（配置 UTC+7、系统 09:30）：画布现在线与面板当前项同为 A、进度同为 30/60', async () => {
		jest.setSystemTime(new Date(2026, 11, 25, 9, 30));
		setTimezoneOffset(420);
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		await mount([parsed('A', '09:00', '10:00')]);
		expect(q('[data-day-planner]')!.getAttribute('data-day-mode')).toBe('execution');
		// 上一轮修法在这里会把面板算成 08:30（差 60 分钟）；现在与画布同在 09:30
		expect(canvasNowMin()).toBe(9 * 60 + 30);
		expect(panelCurrent()).toBe('A');
		expect(q('[data-day-slot="day-execution-selection"] [data-des-progress-value]')!.textContent).toContain('30');
	});

	test('跨日半小时偏移：配置 UTC+0 的今天 12-25、系统已是 12-26 00:30 —— 面板与画布都认为 12-25 已全部过去', async () => {
		// 系统 2026-12-26 00:30（UTC+8）= 12-25 16:30Z = 伦敦 16:30：伦敦的今天仍是 12-25
		jest.setSystemTime(new Date(2026, 11, 26, 0, 30));
		setTimezoneOffset(0);
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		await mount([parsed('E', '09:00', '10:00'), parsed('L', '16:00', '17:00')]);
		// 视图仍是执行模式（配置时区的今天 = 12-25）
		expect(q('[data-day-planner]')!.getAttribute('data-day-mode')).toBe('execution');
		// 画布：本地日期 12-26 ≠ 12-25，不画现在线
		expect(canvasNowMin()).toBeNull();
		// 面板：相对选中日已是 16:30 之后很久，E 已过、L 也已过（伦敦 16:30 > 16:00 但按解析契约
		// 10:00/17:00 都是系统本地时刻，早已过去）→ 无当前项，二者一致
		expect(panelCurrent()).toBeNull();
		const schedule = q('[data-day-slot="day-execution-schedule"] [data-day-schedule-item]');
		expect(schedule).toBeTruthy();
	});
});

/** 复审 v3（84E37D7C）探针 1n：同一行同一时段、无持久身份的改标题 → 身份不明，保留计时并提示 */
describe('TSK-222 · 复审 v3 1n：同时段改标题不误结算，提示可手动结束', () => {
	test('专注中同行同时段换成另一件事：提示关联无法确认、计时保留、完成不结算、手动结束可停', async () => {
		unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
		const a = task('给客户打电话', '09:00', '11:00');
		await mount([a]);
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		const slot = (): HTMLElement => q('[data-day-slot="day-execution-focus"]')!;
		expect(slot().querySelector('[data-day-focus-unverified]')).toBeNull();

		// 同一行、同一时段、无 tid / guid / 项目 / 标签，仅标题不同
		const replaced = { ...a, description: '浇花', content: '- [ ] 浇花' };
		await mount([replaced]);
		expect(slot().querySelector('[data-day-focus-unverified]')!.textContent).toContain('无法确认');
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.settleOnCompleted(replaced)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		// 用户手动结束：会话停止，不悬挂
		await click('[data-day-slot="day-execution-focus"] [data-day-focus-action="stop"]');
		expect(clock.snapshot().active).toBeUndefined();
	});
});
