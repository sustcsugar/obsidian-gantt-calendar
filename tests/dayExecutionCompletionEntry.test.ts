/**
 * @jest-environment jsdom
 *
 * TSK-222 · R07-03 · 复审 v4 F-1（r07-review-326DD135）：完成入口必须用**写回返回的任务**结算，
 * 不能回退到渲染时捕获的旧闭包对象。
 *
 * 写回契约（`taskUpdater.updateTaskProperties`）：在文件锁内用 `latestTaskInFile` 读文件最新一行写回，
 * 并返回写回后的那一行（`{ ...updated, stableId }`）。5 个入口原先都把渲染时的 `task` prop 传给
 * `settleCompletedTask`——若文件已被改成另一件事而卡片尚未重渲染（Obsidian 文件监听 → 缓存 → store 有
 * 50–75ms 防抖，分离窗口更长），写回的是 B，结算却拿 A 的快照去比 A 的 proof，必然匹配：
 * A 的专注被 B 的完成误结束（R07-03「完成其他任务不动正在计时的会话」被破坏）。
 *
 * 这里用真实挂载 + 真实文件写回复现：挂载真实 DayView（时间块渲染 TaskCard）→ 直接改内存文件
 * （A→B，不触发重渲染）→ 点击旧卡片的复选框 → 核对会话是否被误结束。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Platform, TFile } from 'obsidian';
import { DayView } from '../src/ui/views/DayView';
import { wireDayExecutionSlots } from '../src/ui/views/dayExecutionWiring';
import { __resetDayExecutionSlots } from '../src/ui/views/dayExecutionSlots';
import { __resetDayExecutionSelectionStore } from '../src/ui/views/useDayExecutionSelection';
import { createDayExecutionFocusController } from '../src/ui/views/DayExecutionFocus';
import { bindCompletionSettlement } from '../src/tasks/completionSettlement';
import { Pomodoro } from '../src/tasks/pomodoro';
import { assignStableIds, resetStableIdSequence } from '../src/data-layer/taskIdentity';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { PluginContext } from '../src/ui/pluginContext';
import { TooltipProvider } from '../src/ui/components/TooltipProvider';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { initializeI18n, setLanguage } from '../src/i18n/i18n';
import { installObsidianDom } from './harness/obsidianDom';
import { TaskFormModal } from '../src/ui/modals/TaskFormModal';
import { setTaskStatus } from '../src/contextMenu/commands/setTaskStatus';
import { membership, projectIndex } from '../src/projects/model';
import type { App } from 'obsidian';
import type { GCTask, IPluginContext } from '../src/types';

const FILE = 'notes/p.md';
const NOW = new Date(2026, 11, 25, 9, 30);
const LINE_A = '- [ ] 给客户打电话 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';

/** 真实内容的内存 vault：read / process / modify 都落到 notes */
function memoryApp(initial: string) {
	const notes: Record<string, string> = { [FILE]: initial };
	const file = Object.assign(new TFile(), { path: FILE, extension: 'md', name: 'p.md', basename: 'p', stat: { mtime: 1, ctime: 1, size: initial.length } });
	const vault = {
		getFiles: () => [file],
		getMarkdownFiles: () => [file],
		getFileByPath: (p: string) => (p === FILE ? file : null),
		getAbstractFileByPath: (p: string) => (p === FILE ? file : null),
		read: async () => notes[FILE],
		modify: async (_f: TFile, content: string) => { notes[FILE] = content; file.stat.mtime++; },
		process: async (_f: TFile, change: (content: string) => string) => { notes[FILE] = change(notes[FILE]); return notes[FILE]; },
		on: () => ({}),
		offref: () => {},
	};
	const app = {
		vault,
		workspace: { on: () => ({}), offref: () => {} },
		metadataCache: { getFileCache: () => ({ listItems: [] }), on: () => ({}), offref: () => {} },
		loadLocalStorage: () => null,
		saveLocalStorage: () => {},
		plugins: { getPlugin: () => null },
	} as unknown as App;
	return { app, vault, notes };
}

let root: Root;
let container: HTMLDivElement;
let clock: Pomodoro;
let controller: ReturnType<typeof createDayExecutionFocusController>;
let unwire: (() => void) | null = null;
let unbind: (() => void) | null = null;
let host: ReturnType<typeof memoryApp>;
let plugin: IPluginContext;
/**
 * 与生产 main.ts 同口径的项目解析：`membership(task, index)` 读 `gc-project` 元数据（或文件夹继承），
 * `none` / `:missing` / `:conflict` 一律视为无项目。复审 v6（r07-review-F6FFE8CA §4）指出 harness 缺此注入
 * 会让「同标题换项目」场景在测试里放行（M2），生产口径下则正确拒绝（M2-prod）。
 */
const projects = projectIndex([
	{ id: 'proj-alpha', path: 'projects/alpha.md', status: 'active' },
	{ id: 'proj-beta', path: 'projects/beta.md', status: 'active' },
]);
const projectIdForTask = (task: GCTask): string | undefined => {
	const id = membership(task, projects);
	return id === 'none' || id === ':missing' || id === ':conflict' ? undefined : id;
};

const settings = {
	enableDailyNote: false, startOnMonday: false, taskStatuses: [],
	ganttStartField: 'startDate', ganttEndField: 'dueDate', globalTaskFilter: '', enabledTaskFormats: ['tasks'],
	dailyNotePath: 'Daily', dailyNoteNameFormat: 'yyyy-MM-dd', dailyNoteTemplatePath: '',
};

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

/** 经生产身份分配路径解析文件当前内容（与缓存同口径给 stableId） */
function parsed(): GCTask[] {
	// 每次从头分配身份，使同一文件内容解析出相同的 stableId（与缓存刷新后重新分配同口径）
	resetStableIdSequence();
	const tasks = host.notes[FILE].split('\n')
		.map((line, i) => parseSingleTaskLine(line, FILE, 'p.md', i + 1, ['tasks']))
		.filter((t): t is GCTask => !!t);
	return assignStableIds([], tasks.map((t) => ({ ...t, stableId: undefined })));
}

/** 重建内存库后让插件上下文指向新的 vault（否则写回落到旧库） */
function useHost(next: ReturnType<typeof memoryApp>): void {
	host = next;
	plugin = { ...plugin, app: next.app };
	Object.assign(next.app, { plugins: { getPlugin: () => plugin } });
}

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
	resetStableIdSequence();
	host = memoryApp(LINE_A);
	plugin = {
		app: host.app,
		settings,
		saveSettings: async () => {},
		refreshCalendarViews: () => {},
		taskCache: { getAllTasks: () => [], refreshFile: async () => {} },
	} as unknown as IPluginContext;
	Object.assign(host.app, { plugins: { getPlugin: () => plugin } });
	useCalendarStore.setState({ viewType: 'day', tasks: [], tasksReady: true, currentDate: new Date(2026, 11, 25) });
	__resetDayExecutionSlots();
	__resetDayExecutionSelectionStore();
	installLeafWidth(1280);
	clock = new Pomodoro(host.app, jest.fn());
	controller = createDayExecutionFocusController({ clock, storage: host.app, projectIdForTask });
	unbind = bindCompletionSettlement((task) => { controller.settleOnCompleted(task); });
	unwire = wireDayExecutionSlots({ settings, focus: controller.source, focusController: controller });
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

async function mount(tasks: GCTask[], date: Date = new Date(2026, 11, 25)): Promise<void> {
	await act(async () => {
		useCalendarStore.setState({ tasks, currentDate: date });
		root.render(createElement(PluginContext.Provider, { value: plugin },
			createElement(TooltipProvider, null, createElement(DayView))));
	});
}

const anyBlockCheckbox = (): HTMLInputElement | null => container.querySelector<HTMLInputElement>('[data-day-scroll] input[type="checkbox"]');

async function click(el: HTMLElement): Promise<void> {
	expect(el).toBeTruthy();
	// 写回是异步的（文件锁 + vault.process）：点击后把微任务与定时器都排空
	await act(async () => {
		el.click();
		await jest.advanceTimersByTimeAsync(200);
		for (let i = 0; i < 5; i++) await Promise.resolve();
	});
}

describe('F-1 · 完成入口用写回返回的任务结算（真实 DayView 时间块）', () => {
	test('文件已把 A 改成 B 而卡片未重渲染：点击旧卡片的复选框，写回落的是 B，但不得结束 A 的专注', async () => {
		const [a] = parsed();
		await mount([a]);
		const sessionKey = (act(() => { expect(controller.start(a).ok).toBe(true); }), clock.snapshot().active!.id);
		act(() => { jest.advanceTimersByTime(15 * 60000); });
		expect(controller.elapsedMs()).toBe(15 * 60000);
		// 旧卡片仍在渲染 A
		expect(anyBlockCheckbox()).toBeTruthy();
		expect(container.textContent).toContain('给客户打电话');

		/*
		 * 文件被改成「同标题、换了归属」的另一件事（复审 v2 的 1b 场景：同名不同项目 / 标签）。
		 * 写回按标题定位该行（无 tid 时 locateTaskLine 比 description），所以写回**能成功**并返回 B；
		 * 结算若拿旧闭包 A 去比 A 的 proof 必然放行。这是 F-1 真实可达的路径——
		 * （标题完全不同的替换会被 locateTaskLine 直接拒绝写回，到不了结算。）
		 */
		host.notes[FILE] = LINE_A.replace('给客户打电话', '给客户打电话 #review %%[gc-project:: proj-beta]%%');
		expect(container.textContent).toContain('给客户打电话');

		await click(anyBlockCheckbox()!);
		// 写回确实落在文件里当前的那一行（B 被完成；序列化器会把标签 / 元数据排到标题前）
		expect(host.notes[FILE]).toMatch(/^- \[x\] .*proj-beta/);
		// A 的专注不得被结算：会话保留、计时继续（点击辅助推进了 200ms 计时器）
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.elapsedMs()).toBeGreaterThanOrEqual(15 * 60000);
	});

	test('对照：文件未改动时正常完成只结算一次', async () => {
		const [a] = parsed();
		await mount([a]);
		const cb = anyBlockCheckbox()!;
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(11 * 60000); });
		await click(cb);
		expect(host.notes[FILE]).toMatch(/^- \[x\] 给客户打电话/);
		expect(clock.snapshot().active).toBeUndefined();
		// 重复回调不二次结算
		expect(controller.settleOnCompleted(parsed()[0])).toMatchObject({ settled: false, reason: 'already-settled' });
	});

	test('写回失败：会话保留，不结算', async () => {
		const [a] = parsed();
		await mount([a]);
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		host.vault.process = async () => { throw new Error('disk full'); };
		host.vault.modify = async () => { throw new Error('disk full'); };
		await click(anyBlockCheckbox()!);
		expect(host.notes[FILE]).toBe(LINE_A);
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('取消完成（已完成后取消勾选）不结算', async () => {
		/*
		 * 入口契约：所有完成入口都只在「完成方向」调用 settleCompletedTask（TaskCard: `if (checked && saved && !virtual)`；
		 * 甘特: `if (completed)`；随想 / 移动端: `if (completing)` / `if (target)`）。默认状态筛选只显示待办，
		 * 已完成任务不出现在时间线上，无法用真实点击取消；这里直接核对写回契约：取消方向的写回返回已取消
		 * 的任务，入口不会把它交给结算，正在计时的其他会话不受影响。
		 */
		useHost(memoryApp([
			LINE_A.replace('- [ ]', '- [x]'),
			'- [ ] 另一件事 🛫 2026-12-25 11:00 📅 2026-12-25 12:00',
		].join('\n')));
		const [doneA, running] = parsed();
		expect(doneA.completed).toBe(true);
		act(() => { expect(controller.start(running).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		// 取消完成走的是同一个写回（completed=false），返回取消后的任务；入口按契约不结算
		const { updateTaskCompletion } = await import('../src/tasks/taskUpdater');
		const reverted = await updateTaskCompletion(host.app, doneA, false, ['tasks']);
		expect(reverted.completed).toBe(false);
		expect(host.notes[FILE]).toMatch(/^- \[ \] 给客户打电话/);
		// 即使有人误把取消后的任务交给结算，也不是正在计时的任务 → other-task，会话不动
		expect(controller.settleOnCompleted(reverted)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('虚拟周期实例：点复选框不写回、不结算（既有只读限制）', async () => {
		/*
		 * 入口契约：TaskCard 对虚拟实例的复选框只打开来源行、不写回（`if (virtual) { …; return; }`），
		 * 结算条件也带 `!virtual`；预览模式下时间线不渲染可写卡片，故这里核对契约本身与写回保护：
		 * 虚拟实例不可写（updateTaskProperties 对虚拟任务拒绝），也不会被结算。
		 */
		const { generateVirtualInstances, isVirtualTask } = await import('../src/tasks/virtualTaskGenerator');
		useHost(memoryApp('- [ ] 每日站会 🔁 every day 🛫 2026-12-25 09:00 📅 2026-12-25 10:00'));
		const [source] = parsed();
		const [virtual] = generateVirtualInstances([source], new Date(2026, 11, 26), new Date(2026, 11, 26));
		expect(isVirtualTask(virtual)).toBe(true);
		act(() => { expect(controller.start(source).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		const { updateTaskCompletion } = await import('../src/tasks/taskUpdater');
		await expect(updateTaskCompletion(host.app, virtual, true, ['tasks'])).rejects.toBeDefined();
		expect(host.notes[FILE]).toContain('- [ ] 每日站会');
		// 周期任务的下一实例（tid 被移除）也不认领原会话
		expect(controller.settleOnCompleted(virtual)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});
});

/**
 * 复审 v5 G-1（r07-review-B3EB5BC8）：TaskFormModal 的三条「未完成 → 已完成」保存路径自接线初始即未接入结算。
 * 真实挂载编辑弹窗：把状态改为已完成并保存 → 写回成功 → 应以**写回返回的已完成原任务**结算一次。
 */
describe('G-1 · 编辑弹窗保存为已完成时结算（真实 TaskFormModal）', () => {
	// jsdom 的 HTMLDialogElement 没有 showModal / close；与 mobileWorkspace 测试同一桩
	const dialogProto = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
	const originalShowModal = dialogProto.showModal;
	const originalClose = dialogProto.close;
	beforeAll(() => {
		dialogProto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
		dialogProto.close = function (this: HTMLDialogElement) { this.removeAttribute('open'); };
	});
	afterAll(() => {
		dialogProto.showModal = originalShowModal;
		dialogProto.close = originalClose;
	});

	function modalPlugin(hierarchy = false): IPluginContext {
		return {
			...plugin,
			// 父任务候选来自插件任务缓存（getAllTasks）；空数组会让候选为空
			taskCache: { getAllTasks: () => parsed(), refreshFile: async () => {} },
			// 空数组会让状态下拉没有选项；缺省用内置状态集（含 done）
			settings: { ...settings, taskStatuses: undefined, enableTaskHierarchy: hierarchy },
		} as unknown as IPluginContext;
	}

	async function mountModal(task: GCTask, overrides: Partial<React.ComponentProps<typeof TaskFormModal>> = {}, hierarchy = false): Promise<void> {
		useCalendarStore.setState({ tasks: parsed(), currentDate: new Date(2026, 11, 25) });
		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: modalPlugin(hierarchy) },
				createElement(TaskFormModal, {
					app: host.app, plugin: modalPlugin(hierarchy), mode: 'edit', task, allowEditContent: true,
					enabledFormats: ['tasks'], onSuccess: jest.fn(), onClose: jest.fn(), ...overrides,
				})));
		});
	}

	async function chooseStatus(key: string): Promise<void> {
		const trigger = document.querySelector<HTMLButtonElement>('[data-choice="status"]');
		expect(trigger).toBeTruthy();
		await act(async () => { trigger!.click(); });
		const option = document.querySelector<HTMLButtonElement>(`[data-choice-menu="status"] [data-value="${key}"]`);
		expect(option).toBeTruthy();
		await act(async () => { option!.click(); });
	}

	async function save(): Promise<void> {
		const button = document.querySelector<HTMLButtonElement>('[data-action="save"]');
		expect(button).toBeTruthy();
		await act(async () => {
			button!.click();
			await jest.advanceTimersByTimeAsync(200);
			for (let i = 0; i < 10; i++) await Promise.resolve();
		});
	}

	test('普通任务：弹窗里改为已完成并保存 → 写回成功，用写回返回的任务结算一次', async () => {
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(13 * 60000); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a);
		await chooseStatus('done');
		await save();
		expect(host.notes[FILE]).toMatch(/^- \[x\] 给客户打电话/);
		// 写回成功后结算一次
		expect(clock.snapshot().active).toBeUndefined();
		const settled = controller.settleOnCompleted(parsed()[0]);
		expect(settled).toMatchObject({ settled: false, reason: 'already-settled', sessionKey });
	});

	test('仅改属性（改标题、状态不变）保存 → 不结算，会话继续', async () => {
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a);
		const title = document.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-field="content"], textarea, input[type="text"]');
		expect(title).toBeTruthy();
		await act(async () => {
			// 直接改描述字段：React 受控输入需要原生 setter + input 事件（与既有测试同一写法）
			const proto = title instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
			Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(title, '给客户打电话（改了标题）');
			title!.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await save();
		expect(host.notes[FILE]).toContain('改了标题');
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('周期任务：弹窗里改为已完成并保存 → 结算已完成的原行，插入的下一实例不被认领', async () => {
		useHost(memoryApp('- [ ] 每日站会 🔁 every day 🛫 2026-12-25 09:00 📅 2026-12-25 10:00'));
		const [source] = parsed();
		act(() => { expect(controller.start(source).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(7 * 60000); });
		await mountModal(source);
		await chooseStatus('done');
		await save();
		const lines = host.notes[FILE].split('\n');
		expect(lines).toHaveLength(2);
		expect(lines[0]).toMatch(/^- \[x\] 每日站会/);
		expect(lines[1]).toMatch(/^- \[ \] 每日站会/);
		// 原行完成结算了原会话
		expect(clock.snapshot().active).toBeUndefined();
	});

	test('已是完成的任务再次保存 → 不结算（仅未完成 → 已完成才结算）', async () => {
		useHost(memoryApp(LINE_A.replace('- [ ]', '- [x]')));
		const [done] = parsed();
		expect(done.completed).toBe(true);
		// 让另一个会话在跑，确认重复保存不会误动它
		const running = { ...done, completed: false, description: '别的事', lineNumber: 2, content: '- [ ] 别的事' };
		act(() => { expect(controller.start(running).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(done);
		await chooseStatus('done'); // 已是 done，下拉里仍可选；statusChanged 为 false
		await save();
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('写回失败：不结算，弹窗报错、会话保留', async () => {
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a);
		await chooseStatus('done');
		host.vault.process = async () => { throw new Error('disk full'); };
		host.vault.modify = async () => { throw new Error('disk full'); };
		await save();
		expect(host.notes[FILE]).toBe(LINE_A);
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('改为已取消（canceled）保存 → 不结算', async () => {
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a);
		await chooseStatus('canceled');
		await save();
		expect(host.notes[FILE]).toMatch(/^- \[-\] 给客户打电话/);
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('同时改父任务并完成（assignParent 分支）：关系写回返回的原行用于结算一次', async () => {
		// 父任务 P（带 tid）与子任务 A 同文件；A 当前无父任务
		useHost(memoryApp([
			'- [ ] 上级任务 %%[tid:: parent-1]%% 🛫 2026-12-25 08:00 📅 2026-12-25 18:00',
			LINE_A,
		].join('\n')));
		const [, a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(6 * 60000); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a, { focusParent: true }, true);
		// 打开的父任务面板里选择 P
		const option = document.querySelector<HTMLButtonElement>('[role="option"]');
		expect(option).toBeTruthy();
		await act(async () => { option!.click(); });
		await chooseStatus('done');
		await save();
		// 写回：A 已完成且带 parent 元数据
		const lineA = host.notes[FILE].split('\n')[1];
		expect(lineA).toMatch(/^- \[x\] 给客户打电话/);
		expect(lineA).toContain('%%[parent:: parent-1]%%');
		// 结算一次：会话结束，再次结算为 already-settled
		expect(clock.snapshot().active).toBeUndefined();
		expect(controller.settleOnCompleted(parsed()[1])).toMatchObject({ settled: false, reason: 'already-settled', sessionKey });
	});

	test('同时清除父任务并完成（clearParent 分支）：同样结算一次', async () => {
		useHost(memoryApp([
			'- [ ] 上级任务 %%[tid:: parent-1]%% 🛫 2026-12-25 08:00 📅 2026-12-25 18:00',
			LINE_A + ' %%[parent:: parent-1]%%',
		].join('\n')));
		const [, a] = parsed();
		expect(a.parentTid).toBe('parent-1');
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(5 * 60000); });
		await mountModal(a, { focusParent: true }, true);
		// 再次点击已选中的 P 即清除父任务（onSelect(selected ? null : task)）
		const option = document.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]');
		expect(option).toBeTruthy();
		await act(async () => { option!.click(); });
		await chooseStatus('done');
		await save();
		const lineA = host.notes[FILE].split('\n')[1];
		expect(lineA).toMatch(/^- \[x\] 给客户打电话/);
		expect(lineA).not.toContain('parent:: parent-1');
		expect(clock.snapshot().active).toBeUndefined();
	});

	/**
	 * 复审 v6 M2-prod（r07-review-F6FFE8CA §4）：弹窗打开后文件被外部改成「同标题、换项目」的另一件事，再保存为已完成。
 * harness 已对齐生产 main.ts 的 projectIdForTask（membership 解析 gc-project）：
 * - 换项目：写回落在新项目的那一行，saved 的归属 ≠ 启动快照 → 不误停；
 * - 仅改期（合法改写）：归属与标题不变 → 正常结算一次；
 * - 对照：缺生产注入时同一场景会放行——这正是复审指出的 harness 缺口，不是生产行为。
 * 任务行里的 gc-project 必须用 TickTick 隐藏元数据 %%[…]%%，解析器才会读成元数据字段。
 */
describe('M2-prod · 弹窗打开后外部改文件：同标题换项目不误停，仅改期正常结算（生产 projectIdForTask）', () => {
	const LINE_IN_ALPHA = '- [ ] 给客户打电话 %%[gc-project:: proj-alpha]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';

	/** 从文件重新解析出的那一行（与写回返回的 saved 同口径）实际归属 */
	const savedMembership = (): string | undefined => projectIdForTask(parsed()[0]);

	test('同标题换项目：写回落在新项目行，saved 归属 proj-beta ≠ 快照 proj-alpha → 不结算、计时保留', async () => {
		useHost(memoryApp(LINE_IN_ALPHA));
		const [a] = parsed();
		expect(projectIdForTask(a)).toBe('proj-alpha');
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(14 * 60000); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a);
		// 弹窗打开后，文件被外部改成同标题、同标签、仅项目不同的另一件事（卡片 / 弹窗尚未重渲染）
		host.notes[FILE] = LINE_IN_ALPHA.replace('proj-alpha', 'proj-beta');
		await chooseStatus('done');
		await save();
		// 写回确实落在文件里当前的那一行（项目 beta），且 saved 的实际归属是 beta
		expect(host.notes[FILE]).toMatch(/^- \[x\] .*proj-beta/);
		expect(savedMembership()).toBe('proj-beta');
		// 启动快照记的是 alpha → 不是同一任务：不误停
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.elapsedMs()).toBeGreaterThanOrEqual(14 * 60000);
		expect(controller.linkFor(parsed())).toBeUndefined();
	});

	test('仅改期（合法改写）：归属与标题不变 → 正常结算一次', async () => {
		useHost(memoryApp(LINE_IN_ALPHA));
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(6 * 60000); });
		const sessionKey = clock.snapshot().active!.id;
		await mountModal(a);
		// 弹窗打开后，外部把结束从 10:00 延长到 11:00（R07-04 合法改期）
		host.notes[FILE] = LINE_IN_ALPHA.replace('📅 2026-12-25 10:00', '📅 2026-12-25 11:00');
		await chooseStatus('done');
		await save();
		expect(host.notes[FILE]).toMatch(/^- \[x\] .*proj-alpha.*11:00/);
		expect(savedMembership()).toBe('proj-alpha');
		expect(clock.snapshot().active).toBeUndefined();
		expect(controller.settleOnCompleted(parsed()[0])).toMatchObject({ settled: false, reason: 'already-settled', sessionKey });
	});

	test('对照：缺生产 projectIdForTask 注入时同一换项目场景会放行——即复审指出的 harness 缺口，非生产行为', async () => {
		useHost(memoryApp(LINE_IN_ALPHA));
		// 主控制器让位：本例要观察的是未注入解析器的控制器
		act(() => { controller.stop(); });
		unbind?.();
		unbind = null;
		const [task] = parsed();
		// 未注入生产解析器的控制器（与修复前的 harness 相同）
		const naiveClock = new Pomodoro(host.app, jest.fn());
		const naive = createDayExecutionFocusController({ clock: naiveClock, storage: host.app });
		let unbindNaive: (() => void) | null = null;
		try {
			act(() => { expect(naive.start(task).ok).toBe(true); });
			unbindNaive = bindCompletionSettlement((t) => { naive.settleOnCompleted(t); });
			host.notes[FILE] = LINE_IN_ALPHA.replace('proj-alpha', 'proj-beta');
			await mountModal(task);
			await chooseStatus('done');
			await save();
			// 缺注入：快照与 saved 的项目都是 undefined，判定只看标题 / 标签 → 放行
			expect(host.notes[FILE]).toMatch(/^- \[x\] .*proj-beta/);
			expect(naiveClock.snapshot().active).toBeUndefined();
		} finally {
			unbindNaive?.();
			naive.dispose();
			naiveClock.dispose();
		}
	});
});
});

/** 复审 v5 入口核对：右键菜单「设置状态 → 已完成」也是生产完成写回入口，原先未接结算 */
describe('入口核对 · 右键菜单 setTaskStatus 设为已完成时结算', () => {
	test('未完成 → 已完成：写回成功后结算一次；再次结算 already-settled', async () => {
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		act(() => { jest.advanceTimersByTime(8 * 60000); });
		const sessionKey = clock.snapshot().active!.id;
		await act(async () => { await setTaskStatus(host.app, a, 'done', ['tasks'], () => {}); });
		expect(host.notes[FILE]).toMatch(/^- \[x\] 给客户打电话/);
		expect(clock.snapshot().active).toBeUndefined();
		expect(controller.settleOnCompleted(parsed()[0])).toMatchObject({ settled: false, reason: 'already-settled', sessionKey });
	});

	test('设为已取消：不结算，会话保留；已完成的任务再设为已完成也不结算', async () => {
		const [a] = parsed();
		act(() => { expect(controller.start(a).ok).toBe(true); });
		const sessionKey = clock.snapshot().active!.id;
		await act(async () => { await setTaskStatus(host.app, a, 'canceled', ['tasks'], () => {}); });
		expect(host.notes[FILE]).toMatch(/^- \[-\] 给客户打电话/);
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		// 已完成（[x]）的任务再设为已完成：不是「未完成 → 已完成」，不结算
		useHost(memoryApp(LINE_A.replace('- [ ]', '- [x]')));
		const [done] = parsed();
		expect(done.completed).toBe(true);
		act(() => { controller.stop(); });
		act(() => { expect(controller.start({ ...done, completed: false, lineNumber: 2 }).ok).toBe(true); });
		const runningKey = clock.snapshot().active!.id;
		await act(async () => { await setTaskStatus(host.app, done, 'done', ['tasks'], () => {}); });
		expect(host.notes[FILE]).toMatch(/^- \[x\] 给客户打电话/);
		expect(clock.snapshot().active?.id).toBe(runningKey);
	});
});
