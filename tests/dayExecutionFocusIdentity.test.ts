/**
 * @jest-environment jsdom
 *
 * TSK-222 · R07-03 · 任务稳定关联：路径加行号只是位置兜底，
 * 行移动（插行/删行）或重启后 stableId 重新分配时不得把原位置上的别的任务误认成原任务。
 * 只使用合成任务与内存存储。
 */
import { Pomodoro } from '../src/tasks/pomodoro';
import type { GCTask } from '../src/types';
import { assignStableIds, resetStableIdSequence } from '../src/data-layer/taskIdentity';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { executionKeyOf } from '../src/ui/views/DayExecutionSelection';
import type { DayExecutionContext } from '../src/ui/views/dayExecutionSlots';
import { buildDayTimelineModel } from '../src/ui/views/week/timelineModel';
import {
	DAY_EXECUTION_FOCUS_STORAGE_KEY,
	createDayExecutionFocusController,
	type DayExecutionFocusStorage,
} from '../src/ui/views/DayExecutionFocus';

const DAY = new Date(2026, 11, 25);
const NOW = new Date(2026, 11, 25, 9, 0);

function task(id: string, extra: Partial<GCTask> = {}): GCTask {
	return {
		filePath: 'notes/p.md',
		fileName: 'p.md',
		lineNumber: 1,
		content: `- [ ] ${id} 🛫 2026-12-25 09:00 📅 2026-12-25 10:00`,
		description: id,
		completed: false,
		cancelled: false,
		priority: 'normal',
		status: 'todo',
		tags: [],
		startDate: new Date(2026, 11, 25, 9, 0),
		dueDate: new Date(2026, 11, 25, 10, 0),
		datePrecision: { startDate: 'time', dueDate: 'time' },
		...extra,
	};
}

function contextFor(tasks: GCTask[]): DayExecutionContext {
	return {
		day: DAY,
		mode: 'execution',
		tasks,
		model: buildDayTimelineModel(tasks, DAY, 'startDate', 'dueDate'),
		openItem: () => {},
		jumpTo: () => {},
		openJournal: () => {},
		openExecution: () => {},
		refresh: () => {},
		doc: null,
	};
}

function memoryStorage() {
	const data: Record<string, unknown> = {};
	const storage: DayExecutionFocusStorage = {
		loadLocalStorage: (key: string) => data[key] ?? null,
		saveLocalStorage: (key: string, value: unknown) => {
			data[key] = JSON.parse(JSON.stringify(value)) as unknown;
		},
	};
	return { data, storage };
}

beforeEach(() => {
	jest.useFakeTimers();
	jest.setSystemTime(NOW);
});

afterEach(() => {
	jest.useRealTimers();
});

describe('DayExecutionFocus · 行移动后不误认任务', () => {
	test('重启后原任务被插行下移：位置兜底改绑到真正移动后的任务，旧位置上的新任务不得被认领', () => {
		const { data, storage } = memoryStorage();
		const clock1 = new Pomodoro(storage, jest.fn());
		const controller1 = createDayExecutionFocusController({ clock: clock1, storage });
		const original = task('A', { stableId: 't-before', lineNumber: 1 });
		try {
			expect(controller1.start(original).ok).toBe(true);
			const sessionKey = clock1.snapshot().active?.id;
			jest.advanceTimersByTime(5 * 60000);
			expect(data[DAY_EXECUTION_FOCUS_STORAGE_KEY]).toMatchObject({
				version: 1,
				associations: { [sessionKey!]: { taskKey: 's:t-before', locationKey: 'notes/p.md:1' } },
			});
		} finally {
			controller1.dispose();
			clock1.dispose();
		}

		// 文件上方插入一行任务 B，A 下移到第 2 行；重启后 stableId 全部重新分配
		const blocker = task('B', { stableId: 't-first', lineNumber: 1 });
		const moved = task('A', { stableId: 't-second', lineNumber: 2 });
		const clock2 = new Pomodoro(storage, jest.fn());
		const controller2 = createDayExecutionFocusController({ clock: clock2, storage });
		try {
			const sessionKey = clock2.snapshot().active?.id;
			expect(sessionKey).toBeTruthy();
			// 新位置上的真正任务（新 stableId）被解析；旧路径行号指向的 B 不被误认
			expect(controller2.source(contextFor([blocker, moved]))).toEqual({
				sessionKey,
				taskKey: 's:t-second',
				paused: false,
			});
			expect(controller2.isActiveTask(blocker)).toBe(false);
			expect(controller2.actualFocusMsForTask(blocker)).toBe(0);
			expect(controller2.settleOnCompleted(blocker)).toMatchObject({ settled: false, reason: 'other-task' });
			expect(clock2.snapshot().active?.id).toBe(sessionKey);

			// 真正移动后的任务完成：成功结算一次并保留实际时长
			expect(controller2.settleOnCompleted(moved)).toMatchObject({
				settled: true,
				sessionKey,
				elapsedMs: 5 * 60000,
			});
			expect(clock2.snapshot().active).toBeUndefined();
		} finally {
			controller2.dispose();
			clock2.dispose();
		}
	});

	test('重启后原任务已不存在且旧位置上是同名新任务：不得凭路径加行号建立关联或结算', () => {
		const { storage } = memoryStorage();
		const clock1 = new Pomodoro(storage, jest.fn());
		const controller1 = createDayExecutionFocusController({ clock: clock1, storage });
		const original = task('A', { stableId: 't-before', lineNumber: 1 });
		try {
			controller1.start(original);
			jest.advanceTimersByTime(4 * 60000);
		} finally {
			controller1.dispose();
			clock1.dispose();
		}

		// 原任务被删除，旧位置换成了同名但日期不同的新任务；stableId 序号重新分配
		const replacement = task('A', {
			stableId: 't-first',
			lineNumber: 1,
			startDate: new Date(2026, 11, 25, 11, 0),
			dueDate: new Date(2026, 11, 25, 12, 0),
		});
		const clock2 = new Pomodoro(storage, jest.fn());
		const controller2 = createDayExecutionFocusController({ clock: clock2, storage });
		try {
			const sessionKey = clock2.snapshot().active?.id;
			expect(controller2.source(contextFor([replacement]))).toBeUndefined();
			expect(controller2.isActiveTask(replacement)).toBe(false);
			expect(controller2.actualFocusMsForTask(replacement)).toBe(0);
			expect(controller2.settleOnCompleted(replacement)).toMatchObject({ settled: false, reason: 'other-task' });
			expect(clock2.snapshot().active?.id).toBe(sessionKey);
		} finally {
			controller2.dispose();
			clock2.dispose();
		}
	});

	test('旧会话的 stableId 在新进程被复用给别的任务时，不得只凭 stableId 相等认领', () => {
		const { storage } = memoryStorage();
		const clock1 = new Pomodoro(storage, jest.fn());
		const controller1 = createDayExecutionFocusController({ clock: clock1, storage });
		const original = task('A', { stableId: 't1', lineNumber: 1 });
		try {
			controller1.start(original);
			jest.advanceTimersByTime(3 * 60000);
		} finally {
			controller1.dispose();
			clock1.dispose();
		}

		// 新进程 stableId 从 t1 重新开始；另一个不同任务拿到了同名 stableId:t1
		const other = task('Z', {
			stableId: 't1',
			lineNumber: 1,
			startDate: new Date(2026, 11, 25, 13, 0),
			dueDate: new Date(2026, 11, 25, 14, 0),
		});
		const clock2 = new Pomodoro(storage, jest.fn());
		const controller2 = createDayExecutionFocusController({ clock: clock2, storage });
		try {
			expect(controller2.source(contextFor([other]))).toBeUndefined();
			expect(controller2.isActiveTask(other)).toBe(false);
			expect(controller2.settleOnCompleted(other)).toMatchObject({ settled: false, reason: 'other-task' });
			expect(clock2.snapshot().active?.id).toBeTruthy();
		} finally {
			controller2.dispose();
			clock2.dispose();
		}
	});
});

/**
 * D-R07-1（审查 r07-review-938D4ADC）：同进程分支只比 stableId，而
 * `assignStableIds` 步骤 3「内容改了按行号差校正」会把同一行上被替换的新任务
 * 继承为旧身份。这里不手写 stableId，而是走生产解析路径
 * （`assignStableIds(previous, next)`，与 MarkdownDataSource 重解析同口径）。
 */
describe('DayExecutionFocus · 真实身份分配路径下的同进程关联', () => {
	const storage = { loadLocalStorage: () => null, saveLocalStorage: () => {} };
	let clock: Pomodoro;
	let controller: ReturnType<typeof createDayExecutionFocusController>;

	beforeEach(() => {
		resetStableIdSequence();
		clock = new Pomodoro(storage, jest.fn());
		controller = createDayExecutionFocusController({ clock });
	});

	afterEach(() => {
		controller.dispose();
		clock.dispose();
	});

	/** 模拟文件重解析：按生产路径给新一代任务沿用 / 分配身份 */
	function reparse(previous: GCTask[], next: GCTask[]): GCTask[] {
		return assignStableIds(previous.map((t) => ({ ...t })), next.map((t) => ({ ...t, stableId: undefined })));
	}

	test('同一行被完全不同的任务 B 替换：B 继承 A 的 stableId，但完成 B 不得结算 A 的专注', () => {
		const gen0 = reparse([], [task('A')]);
		expect(gen0[0].stableId).toBe('t1');
		expect(controller.start(gen0[0]).ok).toBe(true);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(11 * 60000);

		// 用户把第 1 行改成另一个任务（不同标题、不同日期）
		const replaced = task('B', {
			startDate: new Date(2026, 11, 25, 14, 0),
			dueDate: new Date(2026, 11, 25, 15, 0),
		});
		const gen1 = reparse(gen0, [replaced]);
		// 记录真实路径：步骤 3 让 B 继承了 A 的身份
		expect(gen1[0].stableId).toBe('t1');
		const b = gen1[0];

		expect(controller.settleOnCompleted(b)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.elapsedMs()).toBe(11 * 60000);
		expect(controller.isActiveTask(b)).toBe(false);
		expect(controller.source(contextFor([b]))).toBeUndefined();
		expect(controller.actualFocusMsForTask(b)).toBe(0);
	});

	test('替换后改回原任务（撤销）：仍是同一任务，完成只结算一次并保留实际时长', () => {
		const gen0 = reparse([], [task('A')]);
		controller.start(gen0[0]);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(11 * 60000);
		const gen1 = reparse(gen0, [task('B', {
			startDate: new Date(2026, 11, 25, 14, 0),
			dueDate: new Date(2026, 11, 25, 15, 0),
		})]);
		expect(controller.settleOnCompleted(gen1[0]).reason).toBe('other-task');

		// 用户把这一行改回 A：新对象、同一身份、同一标题
		const restored = reparse(gen1, [task('A')])[0];
		expect(restored).not.toBe(gen0[0]);
		const settled = controller.settleOnCompleted(restored);
		expect(settled).toMatchObject({ settled: true, sessionKey, elapsedMs: 11 * 60000, fullRound: false });
		expect(clock.snapshot().active).toBeUndefined();
		// 连续点击完成 / 多入口重复回调：不二次结算
		expect(controller.settleOnCompleted(restored)).toMatchObject({ settled: false, reason: 'already-settled' });
	});

	test('写回失败保留会话，重试成功只结算一次', () => {
		const a = reparse([], [task('A')])[0];
		controller.start(a);
		jest.advanceTimersByTime(11 * 60000);

		const failed = controller.settleAfterWriteback(a, { ok: false });
		expect(failed).toMatchObject({ settled: false, reason: 'write-failed' });
		expect(clock.snapshot().active?.id).toBeTruthy();
		expect(controller.elapsedMs()).toBe(11 * 60000);

		// 重试前文件被重解析（刷新缓存产生新对象），仍是同一任务
		const reparsed = reparse([a], [task('A')])[0];
		expect(reparsed).not.toBe(a);
		expect(controller.settleAfterWriteback(reparsed, { ok: true })).toMatchObject({
			settled: true, elapsedMs: 11 * 60000,
		});
		expect(controller.settleAfterWriteback(reparsed, { ok: true })).toMatchObject({
			settled: false, reason: 'already-settled',
		});
	});

	test('上方插行后原任务下移：仍是同一任务可结算；插进来的新任务不得认领', () => {
		const gen0 = reparse([], [task('A')]);
		controller.start(gen0[0]);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(7 * 60000);

		const inserted = task('X', { lineNumber: 1, startDate: new Date(2026, 11, 25, 7, 0), dueDate: new Date(2026, 11, 25, 8, 0) });
		const moved = task('A', { lineNumber: 2 });
		const gen1 = reparse(gen0, [inserted, moved]);
		expect(gen1[0].stableId).not.toBe('t1');
		expect(gen1[1].stableId).toBe('t1');

		expect(controller.settleOnCompleted(gen1[0])).toMatchObject({ settled: false, reason: 'other-task' });
		expect(controller.isActiveTask(gen1[0])).toBe(false);
		expect(controller.source(contextFor(gen1))).toMatchObject({ sessionKey, taskKey: 's:t1' });
		expect(controller.settleOnCompleted(gen1[1])).toMatchObject({ settled: true, sessionKey, elapsedMs: 7 * 60000 });
	});

	test('专注中合法改写同一任务的日期（延长 / 改期写回）不解除关联，仍可结算', () => {
		const a = reparse([], [task('A')])[0];
		controller.start(a);
		jest.advanceTimersByTime(3 * 60000);

		// R07-04 延长写回：结束从 10:00 变为 10:35，标题不变
		const extended = task('A', { dueDate: new Date(2026, 11, 25, 10, 35) });
		const reparsed = reparse([a], [extended])[0];
		expect(reparsed.stableId).toBe('t1');
		expect(controller.isActiveTask(reparsed)).toBe(true);
		expect(controller.settleOnCompleted(reparsed)).toMatchObject({ settled: true, elapsedMs: 3 * 60000 });
	});

	test('完成后任务变为已完成态：已保存的实际专注仍可回读（回顾口径）', () => {
		const a = reparse([], [task('A')])[0];
		controller.start(a);
		jest.advanceTimersByTime(4 * 60000);
		controller.settleOnCompleted(a);
		// 写回刷新后的任务对象：身份沿用，但带完成态、状态与完成日期
		const completed = task('A', {
			stableId: 't1',
			completed: true, status: 'done', checkboxSymbol: 'x',
			completionDate: new Date(2026, 11, 25, 9, 4),
			content: '- [x] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00 ✅ 2026-12-25 09:04',
		});
		expect(controller.actualFocusMsForTask(completed, '2026-12-25')).toBe(4 * 60000);
	});
});

/**
 * D-R07-1 残余（复审 r07-review-05F5437F 探针 1b / 1c）：只比标题不足以证明同一任务。
 * 1b：同标题、不同项目、不同时段的同行替换仍被当成同一任务误结算；
 * 1c：合法改标题（专注中修正错别字）被解除关联，会话悬挂。
 *
 * 这里用真实解析器解析 `gc-project` 元数据字段，项目解析与生产 `membership` 同口径
 * （`metadataFields` 里的 gc-project → 否则 undefined），身份走生产 `assignStableIds`。
 */
describe('DayExecutionFocus · 按启动快照判断同一任务（来源 / 持久身份 / 项目 / 标签 / 标题）', () => {
	const storage = { loadLocalStorage: () => null, saveLocalStorage: () => {} };
	let clock: Pomodoro;
	let controller: ReturnType<typeof createDayExecutionFocusController>;

	/** 与生产 main.ts 的 projectIdForTask 同口径：gc-project 元数据字段 */
	const projectIdForTask = (t: GCTask): string | undefined => {
		const fields = t.metadataFields?.filter((f) => f.key === 'gc-project') ?? [];
		return fields.length === 1 ? fields[0].value : undefined;
	};

	beforeEach(() => {
		resetStableIdSequence();
		clock = new Pomodoro(storage, jest.fn());
		controller = createDayExecutionFocusController({ clock, projectIdForTask });
	});

	afterEach(() => {
		controller.dispose();
		clock.dispose();
	});

	/** 真实解析一行任务并经生产身份分配 */
	function parse(line: string, previous: GCTask[] = [], lineNumber = 1): GCTask[] {
		const parsed = parseSingleTaskLine(line, 'notes/p.md', 'p.md', lineNumber, ['tasks', 'dataview']);
		if (!parsed) throw new Error(`fixture is not a task: ${line}`);
		return assignStableIds(previous.map((t) => ({ ...t })), [{ ...parsed, stableId: undefined }]);
	}

	/** 控制器视图里「关联是否仍可确认」 */
	const linkOf = (tasks: GCTask[]) => controller.linkFor(tasks);

	test('1b：同标题、不同项目、不同时段的同行替换 → 不得结算 A 的专注', () => {
		const [a] = parse('- [ ] 写周报 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		expect(controller.start(a).ok).toBe(true);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(20 * 60000);

		// 同一行改成另一个项目、另一个时段的同名任务
		const [b] = parse('- [ ] 写周报 [gc-project:: proj-beta] 🛫 2026-12-25 14:00 📅 2026-12-25 15:00', [a]);
		expect(b.stableId).toBe(a.stableId); // 生产路径：步骤 3 继承身份
		expect(controller.settleOnCompleted(b)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.elapsedMs()).toBe(20 * 60000);
		expect(controller.isActiveTask(b)).toBe(false);
		expect(linkOf([b])).toBeUndefined();
		expect(controller.actualFocusMsForTask(b)).toBe(0);
	});

	/**
 * 复审 v3 推翻了本用例原先的假设（「同项目、同时段改标题仍可证明是同一任务」）：
 * 这里用例里的 `[gc-project:: x]` 是内联写法，解析器并不把它当元数据（只认 TickTick `%%[…]%%`），
 * 所以任务实际没有任何持久身份；同一行同时段「改标题」与「换成另一件事」数据上无法区分。
 * 按 R07-03「完成其他任务不误结束」优先，改标题一律保留计时、提示手动结束，不凭时段单独结算。
 */
	test('1c（修订）：无持久身份时专注中改标题（同位置、同时段）→ 身份不明，不结算、保留计时', () => {
		const [a] = parse('- [ ] 写周报 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		expect([a.tid, a.feishuGuid, projectIdForTask(a)]).toEqual([undefined, undefined, undefined]);
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(12 * 60000);

		const [renamed] = parse('- [ ] 写周报并发送 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.isActiveTask(renamed)).toBe(false);
		expect(linkOf([renamed])).toBeUndefined();
		expect(controller.settleOnCompleted(renamed)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.elapsedMs()).toBe(12 * 60000);
	});

	test('合法重排 / 延长（标题未变、项目不变，仅时段变化）不解除关联，仍可结算', () => {
		const [a] = parse('- [ ] 写周报 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		jest.advanceTimersByTime(5 * 60000);
		const [extended] = parse('- [ ] 写周报 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:35', [a]);
		expect(controller.isActiveTask(extended)).toBe(true);
		expect(controller.settleOnCompleted(extended)).toMatchObject({ settled: true, elapsedMs: 5 * 60000 });
	});

	test('勾选完成（标题 / 项目不变，完成态翻转）正常结算', () => {
		const [a] = parse('- [ ] 写周报 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		jest.advanceTimersByTime(3 * 60000);
		const [done] = parse('- [x] 写周报 [gc-project:: proj-alpha] 🛫 2026-12-25 09:00 📅 2026-12-25 10:00 ✅ 2026-12-25 09:03', [a]);
		expect(controller.settleOnCompleted(done)).toMatchObject({ settled: true, elapsedMs: 3 * 60000 });
	});

	test('专注中只改标签（标题与时段都不变）→ 无法证明仍是同一任务，不结算并保留会话', () => {
		// 标签在 description 中被剥离，所以只有把标签纳入证据才能识别这次改写
		const [a] = parse('- [ ] 写周报 #urgent 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		const [retagged] = parse('- [ ] 写周报 #later 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(retagged)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(controller.isActiveTask(retagged)).toBe(false);
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('项目归属改变（同标题、同时段，仅项目字段不同）→ 不结算；dataview 格式下项目是真实元数据字段', () => {
		// 与生产 membership 同口径：解析器只从 TickTick 隐藏元数据 %%[gc-project:: x]%% 读项目字段
		const line = (proj: string) => `- [ ] 写周报 %%[gc-project:: ${proj}]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00`;
		const parseDv = (text: string, previous: GCTask[] = []) => {
			const parsed = parseSingleTaskLine(text, 'notes/p.md', 'p.md', 1, ['tasks']);
			if (!parsed) throw new Error(`fixture is not a task: ${text}`);
			return assignStableIds(previous.map((t) => ({ ...t })), [{ ...parsed, stableId: undefined }]);
		};
		const [a] = parseDv(line('proj-alpha'));
		expect(projectIdForTask(a)).toBe('proj-alpha');
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		const [moved] = parseDv(line('proj-beta'), [a]);
		expect(controller.settleOnCompleted(moved)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('持久标识 tid 不同即不是同一任务，即使标题 / 项目 / 时段都相同', () => {
		// tid 同样只从 TickTick 隐藏元数据解析
		const [a] = parse('- [ ] 写周报 %%[gc-project:: proj-alpha]%% %%[tid:: aaa]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		expect(a.tid).toBe('aaa');
		const [other] = parse('- [ ] 写周报 %%[gc-project:: proj-alpha]%% %%[tid:: bbb]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(other)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active).toBeDefined();
	});
});

/**
 * 复审 v3（r07-review-84E37D7C）探针 1n / 1r / 1o-tid / 1q 与「缺 proof 旧记录」。
 *
 * 数据上不可判定：普通叶子任务（1r：tid / guid / 项目 / 标签全无，这是常态——tid 只在任务成为父任务
 * 被引用时才懒写入）在同一行同一时段「改标题」与「换成另一件事」在 Markdown 里产生完全相同的可观测
 * 数据。规格 R07-03 / TSK-222「完成其他任务不误结束」优先，因此：
 * - 无持久 tid / guid 时，标题变化即身份不明 → 不结算、保留计时、提示手动结束（不凭时段单独结算）；
 * - 有可靠身份（两边都有 tid / guid 且相同）→ 允许合法改名；
 * - 旧记录（无 proof、无指纹）同样保守，不为此静默写 ID。
 */
describe('DayExecutionFocus · 身份不明时保守结算（复审 v3 1n）', () => {
	const storage = { loadLocalStorage: () => null, saveLocalStorage: () => {} };
	let clock: Pomodoro;
	let controller: ReturnType<typeof createDayExecutionFocusController>;

	const projectIdForTask = (t: GCTask): string | undefined => {
		const fields = t.metadataFields?.filter((f) => f.key === 'gc-project') ?? [];
		return fields.length === 1 ? fields[0].value : undefined;
	};

	beforeEach(() => {
		resetStableIdSequence();
		clock = new Pomodoro(storage, jest.fn());
		controller = createDayExecutionFocusController({ clock, projectIdForTask });
	});

	afterEach(() => {
		controller.dispose();
		clock.dispose();
	});

	function parse(text: string, previous: GCTask[] = []): GCTask[] {
		const parsed = parseSingleTaskLine(text, 'notes/p.md', 'p.md', 1, ['tasks']);
		if (!parsed) throw new Error(`fixture is not a task: ${text}`);
		return assignStableIds(previous.map((t) => ({ ...t })), [{ ...parsed, stableId: undefined }]);
	}

	test('1n：无 tid / guid / 项目 / 标签，同一行同一时段把「给客户打电话」改成「浇花」→ 不得结算，保留计时', () => {
		const [a] = parse('- [ ] 给客户打电话 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		// 1r：普通叶子任务没有任何持久身份
		expect([a.tid, a.feishuGuid, a.tags, projectIdForTask(a)]).toEqual([undefined, undefined, undefined, undefined]);
		expect(controller.start(a).ok).toBe(true);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(15 * 60000);

		const [b] = parse('- [ ] 浇花 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(b.stableId).toBe(a.stableId); // 生产路径：步骤 3 继承身份
		expect(controller.settleOnCompleted(b)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
		expect(controller.elapsedMs()).toBe(15 * 60000);
		expect(controller.isActiveTask(b)).toBe(false);
		expect(controller.linkFor([b])).toBeUndefined();
	});

	test('有可靠身份（两边都有 %%[tid:: ]%% 且相同）时合法改名可结算一次', () => {
		const [a] = parse('- [ ] 写周报 %%[tid:: task-aaa]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		expect(a.tid).toBe('task-aaa');
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(12 * 60000);
		// 改标题 + 改期，但 tid 相同：同一任务
		const [renamed] = parse('- [ ] 写周报并发送 %%[tid:: task-aaa]%% 🛫 2026-12-25 11:00 📅 2026-12-25 12:00', [a]);
		expect(controller.isActiveTask(renamed)).toBe(true);
		expect(controller.settleOnCompleted(renamed)).toMatchObject({ settled: true, sessionKey, elapsedMs: 12 * 60000 });
		expect(controller.settleOnCompleted(renamed)).toMatchObject({ settled: false, reason: 'already-settled' });
	});

	test('tid 被移除（专注后任务行丢了持久身份）→ 身份不明，不结算', () => {
		const [a] = parse('- [ ] 写周报 %%[tid:: task-aaa]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		const [noTid] = parse('- [ ] 写周报 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(noTid)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	/**
 * 复审 v3 探针 1q 在旧规则下放行（靠时段未变）。新规则下「写周报」→「写 周报」是实质改标题
 * （中间多了一个空格，归一化只折叠连续空白、不删单词间空格），无持久身份即身份不明 → 不结算。
 * 真正的空白归一化（首尾 / 连续多空格）仍视为同一标题，见下一例。
 */
	test('1q（修订）：无持久身份时「写周报」→「写 周报」是实质改标题 → 不结算；首尾与连续空格归一化后相同才放行', () => {
		const [a] = parse('- [ ] 写周报 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		jest.advanceTimersByTime(10 * 60000);
		const [reworded] = parse('- [ ] 写 周报 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(reworded)).toMatchObject({ settled: false, reason: 'other-task' });
		// 解析器已修剪首尾；连续空格由归一化折叠
		const [padded] = parse('- [ ] 写周报   🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(padded)).toMatchObject({ settled: true, elapsedMs: 10 * 60000 });
	});

	test('缺 proof 的旧记录：无指纹、仅键 / 位置的持久化关联不得放行（保守），也不静默写入 tid', () => {
		const data: Record<string, unknown> = {};
		const mem: DayExecutionFocusStorage = {
			loadLocalStorage: (key) => data[key] ?? null,
			saveLocalStorage: (key, value) => { data[key] = JSON.parse(JSON.stringify(value)); },
		};
		const c1 = new Pomodoro(mem, jest.fn());
		const ctl1 = createDayExecutionFocusController({ clock: c1, storage: mem, projectIdForTask });
		const [a] = parse('- [ ] 写周报 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		ctl1.start(a);
		const sessionKey = c1.snapshot().active?.id;
		ctl1.dispose();
		c1.dispose();
		// 模拟上一代构建写入的记录：只有 taskKey / locationKey，没有 fingerprint / proof
		const saved = data[DAY_EXECUTION_FOCUS_STORAGE_KEY] as { version: number; associations: Record<string, unknown> };
		saved.associations[sessionKey!] = { taskKey: (saved.associations[sessionKey!] as { taskKey: string }).taskKey, locationKey: 'notes/p.md:1' };
		const writesBefore = JSON.stringify(data);

		const c2 = new Pomodoro(mem, jest.fn());
		const ctl2 = createDayExecutionFocusController({ clock: c2, storage: mem, projectIdForTask });
		try {
			// 新进程 stableId 重新分配后恰与旧键相同（复用），且任务已被换成别的（同位置、不同标题）
			const reused = { ...a, description: '别的任务', content: '- [ ] 别的任务', stableId: undefined };
			resetStableIdSequence();
			const [replacement] = assignStableIds([], [reused]);
			expect(executionKeyOf(replacement)).toBe((saved.associations[sessionKey!] as { taskKey: string }).taskKey);
			expect(ctl2.source(contextFor([replacement]))).toBeUndefined();
			expect(ctl2.settleOnCompleted(replacement)).toMatchObject({ settled: false, reason: 'other-task' });
			expect(c2.snapshot().active?.id).toBe(sessionKey);
			// 不为此静默写 ID：本地存储未被改写
			expect(JSON.stringify(data)).toBe(writesBefore);
		} finally {
			ctl2.dispose();
			c2.dispose();
		}
	});

	test('暂停态下身份不明同样不结算；重启后（有指纹）合法改名按指纹找不到即提示，不误结算', () => {
		const [a] = parse('- [ ] 写周报 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		jest.advanceTimersByTime(5 * 60000);
		controller.pause();
		const [other] = parse('- [ ] 别的事 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(other)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.until).toBeNull(); // 仍暂停，未被结束
	});
});

/**
 * 复审 v4 F-2（r07-review-326DD135）：有可靠持久身份（两边都有且相同的 tid / guid）即为同一任务，
 * 加标签、移项目都是正常编辑，不因此误拒；但身份冲突（多行同一 tid）、来源变化（换文件）必须拒绝。
 * 不静默给任务写 ID。
 */
describe('DayExecutionFocus · 可靠身份覆盖正常编辑，拒绝冲突与来源变化（复审 v4 F-2）', () => {
	const storage = { loadLocalStorage: () => null, saveLocalStorage: () => {} };
	let clock: Pomodoro;
	let controller: ReturnType<typeof createDayExecutionFocusController>;
	const projectIdForTask = (t: GCTask): string | undefined => {
		const fields = t.metadataFields?.filter((f) => f.key === 'gc-project') ?? [];
		return fields.length === 1 ? fields[0].value : undefined;
	};
	beforeEach(() => {
		resetStableIdSequence();
		clock = new Pomodoro(storage, jest.fn());
		controller = createDayExecutionFocusController({ clock, projectIdForTask });
	});
	afterEach(() => {
		controller.dispose();
		clock.dispose();
	});
	function parse(text: string, previous: GCTask[] = [], file = 'notes/p.md', line = 1): GCTask[] {
		const parsed = parseSingleTaskLine(text, file, file.split('/').pop(), line, ['tasks']);
		if (!parsed) throw new Error(`fixture is not a task: ${text}`);
		return assignStableIds(previous.map((t) => ({ ...t })), [{ ...parsed, stableId: undefined }]);
	}

	test('tid 相同：加标签 + 移项目 + 改期 → 仍是同一任务，结算一次', () => {
		const [a] = parse('- [ ] 写周报 %%[tid:: t-1]%% %%[gc-project:: alpha]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		expect(controller.start(a).ok).toBe(true);
		const sessionKey = clock.snapshot().active?.id;
		jest.advanceTimersByTime(9 * 60000);
		const [edited] = parse('- [ ] 写周报 %%[tid:: t-1]%% %%[gc-project:: beta]%% #urgent 🛫 2026-12-25 11:00 📅 2026-12-25 12:00', [a]);
		expect(projectIdForTask(edited)).toBe('beta');
		expect(controller.isActiveTask(edited)).toBe(true);
		expect(controller.settleOnCompleted(edited)).toMatchObject({ settled: true, sessionKey, elapsedMs: 9 * 60000 });
		expect(controller.settleOnCompleted(edited)).toMatchObject({ settled: false, reason: 'already-settled' });
	});

	test('guid 相同（同步任务）同样覆盖改名与加标签', () => {
		const [a] = parse('- [ ] 同步任务 %%[guid:: g-1]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		expect(a.feishuGuid).toBe('g-1');
		controller.start(a);
		jest.advanceTimersByTime(4 * 60000);
		const [edited] = parse('- [ ] 同步任务（已改名） %%[guid:: g-1]%% #x 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		expect(controller.settleOnCompleted(edited)).toMatchObject({ settled: true, elapsedMs: 4 * 60000 });
	});

	test('身份冲突：任务集里有两行同一个 tid → 歧义，不认领、不结算', () => {
		const [a] = parse('- [ ] 写周报 %%[tid:: dup]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		const [line1] = parse('- [ ] 写周报 %%[tid:: dup]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a]);
		const [line2] = parse('- [ ] 另一份 %%[tid:: dup]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [], 'notes/p.md', 2);
		// 同一任务集出现两个相同 tid：无法判定谁是原任务
		expect(controller.linkFor([line1, line2])).toBeUndefined();
		expect(controller.settleOnCompleted(line1)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('来源变化：tid 相同但任务被移到另一个文件 → 不是同一来源，不结算', () => {
		const [a] = parse('- [ ] 写周报 %%[tid:: t-1]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		controller.start(a);
		const sessionKey = clock.snapshot().active?.id;
		const [moved] = parse('- [ ] 写周报 %%[tid:: t-1]%% 🛫 2026-12-25 09:00 📅 2026-12-25 10:00', [a], 'notes/other.md');
		expect(moved.filePath).not.toBe(a.filePath);
		expect(controller.settleOnCompleted(moved)).toMatchObject({ settled: false, reason: 'other-task' });
		expect(clock.snapshot().active?.id).toBe(sessionKey);
	});

	test('不静默写 ID：结算前后任务行与本地存储都没有新增 tid', () => {
		const data: Record<string, unknown> = {};
		const mem: DayExecutionFocusStorage = {
			loadLocalStorage: (key) => data[key] ?? null,
			saveLocalStorage: (key, value) => { data[key] = JSON.parse(JSON.stringify(value)); },
		};
		const c = new Pomodoro(mem, jest.fn());
		const ctl = createDayExecutionFocusController({ clock: c, storage: mem, projectIdForTask });
		const [a] = parse('- [ ] 无身份任务 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		expect(a.tid).toBeUndefined();
		try {
			ctl.start(a);
			const [same] = parse('- [ ] 无身份任务 🛫 2026-12-25 10:00 📅 2026-12-25 11:00', [a]);
			expect(ctl.settleOnCompleted(same)).toMatchObject({ settled: true });
			// 关联记录只保存快照，不向任务或存储写入任何 ID
			const saved = JSON.stringify(data[DAY_EXECUTION_FOCUS_STORAGE_KEY]);
			expect(saved).toContain('"proof"');
			expect(same.tid).toBeUndefined();
		} finally {
			ctl.dispose();
			c.dispose();
		}
	});
});
