/**
 * @jest-environment jsdom
 *
 * TSK-222 · R07-03 / R07-A1 / R07-A2 / R07-A6 · 关联任务专注的核心行为专测。
 *
 * 公开接口：src/ui/views/DayExecutionFocus.ts 的 DayExecutionFocusController / createDayExecutionFocusController。
 * 只使用合成任务与内存存储，不读取或写入任何真实笔记。
 */
import { Pomodoro } from '../../../tasks/pomodoro';
import { readJournal, writeJournal } from '../../../tasks/focusJournal';
import type { GCTask } from '../../../types';
import type { DayExecutionContext } from '../dayExecutionSlots';
import { buildDayTimelineModel } from '../week/timelineModel';
import {
	executionKeyOf,
	minutesOfDay,
	projectExecutionItems,
	resolveCurrent,
	slotProgress,
} from '../DayExecutionSelection';
import {
	DAY_EXECUTION_FOCUS_STORAGE_KEY,
	createDayExecutionFocusController,
	currentTaskFromContext,
	formatFocusElapsed,
	type DayExecutionFocusStorage,
} from '../DayExecutionFocus';

const DAY = new Date(2026, 11, 25);
const TODAY_KEY = '2026-12-25';

function at(hour: number, minute: number): Date {
	return new Date(2026, 11, 25, hour, minute, 0, 0);
}

function task(id: string, start: string, end: string, extra: Partial<GCTask> = {}): GCTask {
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

function contextFor(tasks: GCTask[], day = DAY, mode: DayExecutionContext['mode'] = 'execution'): DayExecutionContext {
	return {
		day,
		mode,
		tasks,
		model: buildDayTimelineModel(tasks, day, 'startDate', 'dueDate'),
		openItem: () => {},
		jumpTo: () => {},
		openJournal: () => {},
		openExecution: () => {},
		refresh: () => {},
		doc: null,
	};
}

function memoryStorage(initial: Record<string, unknown> = {}): {
	data: Record<string, unknown>;
	storage: DayExecutionFocusStorage;
} {
	const data: Record<string, unknown> = { ...initial };
	const storage: DayExecutionFocusStorage = {
		loadLocalStorage: (key: string) => data[key] ?? null,
		saveLocalStorage: (key: string, value: unknown) => {
			data[key] = JSON.parse(JSON.stringify(value)) as unknown;
		},
	};
	return { data, storage };
}

function controllerFor(storage?: DayExecutionFocusStorage) {
	const clock = new Pomodoro(storage ?? { loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
	const controller = createDayExecutionFocusController({ clock, storage });
	return { clock, controller };
}

const A = task('A', '09:00', '10:00');
const B = task('B', '09:30', '11:00');

beforeEach(() => {
	jest.useFakeTimers();
	jest.setSystemTime(at(9, 0));
});

afterEach(() => {
	jest.useRealTimers();
});

describe('DayExecutionFocus · 单一会话与稳定关联', () => {
	test('启动专注关联任务稳定键（同名任务按路径区分），不会叠起第二个会话', () => {
		const { clock, controller } = controllerFor();
		try {
			const sameName = task('x', '09:00', '10:00', { description: '写周报', filePath: 'notes/other.md' });
			const target = task('A', '09:00', '10:00', { description: '写周报', stableId: 't-a' });
			const started = controller.start(target);
			expect(started.ok).toBe(true);
			const active = clock.snapshot().active;
			expect(active?.id).toBe(started.sessionKey);
			expect(active?.label).toBe('写周报');
			const link = controller.source(contextFor([target, sameName]));
			expect(link).toEqual({ sessionKey: started.sessionKey, taskKey: 's:t-a', paused: false });
			expect(executionKeyOf(sameName)).not.toBe('s:t-a');

			const second = controller.start(sameName);
			expect(second).toMatchObject({ ok: false, reason: 'busy', sessionKey: started.sessionKey });
			expect(clock.snapshot().active?.id).toBe(started.sessionKey);
			expect(clock.snapshot().records).toHaveLength(1);
			expect(controller.source(contextFor([target, sameName]))?.taskKey).toBe('s:t-a');
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('Home 已开启的手动计时不会被任务专注抢占或误关联', () => {
		const { clock, controller } = controllerFor();
		try {
			clock.start('Home 手动计时');
			const homeId = clock.snapshot().active?.id;
			expect(controller.start(A)).toMatchObject({ ok: false, reason: 'busy', sessionKey: homeId });
			expect(clock.snapshot().active?.id).toBe(homeId);
			// 未关联的会话不按标题匹配当前任务
			expect(controller.source(contextFor([A]))).toBeUndefined();
			// 完成同名任务也不会结束 Home 的手动计时
			const settled = controller.settleOnCompleted(A);
			expect(settled).toMatchObject({ settled: false, reason: 'unlinked' });
			expect(clock.snapshot().active?.id).toBe(homeId);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('DayExecutionFocus · R07-A1 专注优先于固定与自动', () => {
	test('暂停仍优先于固定；结束专注后回到有效的固定', () => {
		const { clock, controller } = controllerFor();
		try {
			const tasks = [A, B];
			const model = buildDayTimelineModel(tasks, DAY, 'startDate', 'dueDate');
			const items = projectExecutionItems(model, tasks, DAY);
			const now = at(9, 45);
			jest.setSystemTime(now);
			// 先前自动选中 A（09:00 只有 A 覆盖）；现在 A/B 重叠仍保留 A
			const before = resolveCurrent(items, { autoKey: executionKeyOf(A) }, minutesOfDay(now), TODAY_KEY);
			expect(before.kind).toBe('auto');
			expect(before.item?.task.description).toBe('A');

			expect(controller.start(A).ok).toBe(true);
			const focus = controller.source(contextFor(tasks));
			expect(focus).toBeDefined();
			// 固定 B 后，专注关联的 A 仍优先
			const pinnedB = { pin: { key: executionKeyOf(B), dayKey: TODAY_KEY }, autoKey: executionKeyOf(A), focus };
			const current = resolveCurrent(items, pinnedB, minutesOfDay(now), TODAY_KEY);
			expect(current.kind).toBe('focus');
			expect(current.item?.task.description).toBe('A');

			// 暂停后仍优先于固定 B
			expect(controller.pause().ok).toBe(true);
			const pausedLink = controller.source(contextFor(tasks));
			expect(pausedLink).toMatchObject({ paused: true, taskKey: executionKeyOf(A) });
			const pausedCurrent = resolveCurrent(items, { ...pinnedB, focus: pausedLink }, minutesOfDay(now), TODAY_KEY);
			expect(pausedCurrent.kind).toBe('focus');
			expect(pausedCurrent.item?.task.description).toBe('A');
			expect(pausedCurrent.sessionKey).toBe(pausedLink?.sessionKey);

			// 结束专注后回落到仍有效的固定 B
			expect(controller.end().ok).toBe(true);
			const after = resolveCurrent(items, { ...pinnedB, focus: controller.source(contextFor(tasks)) }, minutesOfDay(now), TODAY_KEY);
			expect(after.kind).toBe('pinned');
			expect(after.item?.task.description).toBe('B');
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('DayExecutionFocus · R07-A2 实际专注与结算口径', () => {
	test('11 分钟 + 暂停 2 分钟 + 2 分钟 = 实际 13 分钟；写回成功结束一次且不虚计完整番茄', () => {
		const { clock, controller } = controllerFor();
		try {
			expect(controller.start(A).ok).toBe(true);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(11 * 60000);
			expect(controller.pause().ok).toBe(true);
			jest.advanceTimersByTime(2 * 60000);
			expect(controller.elapsedMs()).toBe(11 * 60000);
			expect(controller.pause()).toMatchObject({ ok: false, reason: 'already-paused' });
			expect(controller.resume().ok).toBe(true);
			expect(controller.resume()).toMatchObject({ ok: false, reason: 'not-paused' });
			jest.advanceTimersByTime(2 * 60000);
			expect(controller.elapsedMs()).toBe(13 * 60000);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(controller.snapshot().status).toBe('running');

			// 计划时段进度是墙钟 15 分钟，与实际专注 13 分钟分开
			const model = buildDayTimelineModel([A], DAY, 'startDate', 'dueDate');
			const item = projectExecutionItems(model, [A], DAY)[0];
			const plan = slotProgress(item, minutesOfDay(new Date()));
			expect(plan.elapsedMin).toBe(15);
			expect(controller.elapsedMs()).toBe(13 * 60000);

			const settled = controller.settleOnCompleted(A);
			expect(settled).toMatchObject({
				settled: true,
				sessionKey,
				taskKey: executionKeyOf(A),
				elapsedMs: 13 * 60000,
				plannedMs: 25 * 60000,
				fullRound: false,
			});
			expect(clock.snapshot().active).toBeUndefined();
			expect(clock.snapshot().sessions).toHaveLength(0);
			expect(clock.snapshot().records).toHaveLength(1);
			const row = clock.snapshot().records[0];
			expect(row.trace?.id).toBe(sessionKey);
			expect(row.trace?.events.map((event) => event.action)).toEqual(['start', 'pause', 'resume', 'stop']);
			expect(row.trace?.events.at(-1)?.elapsedMs).toBe(13 * 60000);
			expect(controller.actualFocusMsForTask(A, row.day)).toBe(13 * 60000);
			expect(controller.source(contextFor([A]))).toBeUndefined();

			// 历史记录可回读：summary 保留实际 13 分钟，状态为 stopped（不计入完整番茄 sessions）
			const body = writeJournal('', clock.snapshot().records);
			const rows = readJournal(body);
			expect(rows).toHaveLength(1);
			expect(rows[0].trace?.id).toBe(sessionKey);
			expect(rows[0].trace?.events.at(-1)?.elapsedMs).toBe(13 * 60000);
			expect(body).toContain('"status": "stopped"');
			expect(body).toContain('"actualDurationMs": 780000');
			expect(rows[0].minutes).toBe(25);
			expect(writeJournal(body, rows)).toBe(body);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('提前结束不虚计完整番茄：5 分钟结束只留实际时长，后续完整一轮才计入 sessions', () => {
		const { clock, controller } = controllerFor();
		try {
			controller.start(A);
			jest.advanceTimersByTime(5 * 60000);
			const ended = controller.end();
			expect(ended).toMatchObject({ ok: true, elapsedMs: 5 * 60000 });
			expect(clock.snapshot().sessions).toHaveLength(0);
			expect(clock.snapshot().records).toHaveLength(1);
			expect(clock.snapshot().records[0].trace?.events.at(-1)?.action).toBe('stop');
			expect(controller.actualFocusMsForTask(A)).toBe(5 * 60000);
			expect(controller.end()).toMatchObject({ ok: false, reason: 'no-session' });

			// 另一任务走满 25 分钟：自动完成一次并计入 sessions
			controller.start(B);
			jest.advanceTimersByTime(25 * 60000);
			expect(clock.snapshot().active).toBeUndefined();
			expect(clock.snapshot().sessions).toHaveLength(1);
			expect(clock.snapshot().records).toHaveLength(2);
			expect(controller.actualFocusMsForTask(A)).toBe(5 * 60000);
			expect(controller.actualFocusMsForTask(B)).toBe(25 * 60000);
			// 完整一轮已自动结束，不应再被结算一次
			expect(controller.settleOnCompleted(B)).toMatchObject({ settled: false });
			expect(clock.snapshot().records.filter((row) => row.trace?.id === clock.snapshot().sessions[0].trace?.id)).toHaveLength(1);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('重复结算只生效一次；完成同名其他任务或其他任务不误结束', () => {
		const { clock, controller } = controllerFor();
		try {
			const sameName = task('A2', '09:30', '11:00', { description: 'A', filePath: 'notes/other.md' });
			const other = task('C', '11:00', '12:00');
			controller.start(A);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(4 * 60000);

			expect(controller.settleOnCompleted(sameName)).toMatchObject({ settled: false, reason: 'other-task', sessionKey });
			expect(controller.settleOnCompleted(other)).toMatchObject({ settled: false, reason: 'other-task', sessionKey });
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(controller.source(contextFor([A, sameName, other]))?.taskKey).toBe(executionKeyOf(A));

			// 写回失败信号：保持会话
			expect(controller.settleAfterWriteback(A, { ok: false })).toMatchObject({ settled: false, reason: 'write-failed' });
			expect(clock.snapshot().active?.id).toBe(sessionKey);

			const first = controller.settleOnCompleted(A);
			expect(first).toMatchObject({ settled: true, sessionKey, elapsedMs: 4 * 60000 });
			const second = controller.settleOnCompleted(A);
			expect(second).toMatchObject({ settled: false, reason: 'already-settled', sessionKey });
			expect(clock.snapshot().records).toHaveLength(1);
			expect(controller.actualFocusMsForTask(A)).toBe(4 * 60000);
			expect(controller.actualFocusMsForTask(sameName)).toBe(0);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('DayExecutionFocus · 重启、跨视图与 Home 同一会话', () => {
	test('重启后按持久化会话标识与位置兜底继续同一会话并保留实际时长', () => {
		const { data, storage } = memoryStorage();
		const clock1 = new Pomodoro(storage, jest.fn());
		const controller1 = createDayExecutionFocusController({ clock: clock1, storage });
		const persistedTask = task('A', '09:00', '10:00', { stableId: 't-before' });
		controller1.start(persistedTask);
		const sessionKey = clock1.snapshot().active?.id;
		jest.advanceTimersByTime(11 * 60000);
		controller1.pause();
		jest.advanceTimersByTime(2 * 60000);
		expect(data[DAY_EXECUTION_FOCUS_STORAGE_KEY]).toMatchObject({
			version: 1,
			associations: { [sessionKey!]: { taskKey: 's:t-before', locationKey: 'notes/A.md:1' } },
		});
		controller1.dispose();
		clock1.dispose();

		// 重启：重新加载同一份存储；任务对象重新解析后 stableId 已变化，靠位置兜底重绑
		const clock2 = new Pomodoro(storage, jest.fn());
		const controller2 = createDayExecutionFocusController({ clock: clock2, storage });
		try {
			const reloaded = task('A', '09:00', '10:00', { stableId: 't-after' });
			expect(clock2.snapshot().active?.id).toBe(sessionKey);
			expect(controller2.source(contextFor([reloaded]))).toEqual({
				sessionKey,
				taskKey: 's:t-after',
				paused: true,
			});
			expect(controller2.elapsedMs()).toBe(11 * 60000);
			expect(controller2.resume().ok).toBe(true);
			jest.advanceTimersByTime(2 * 60000);
			const settled = controller2.settleAfterWriteback(reloaded, { ok: true });
			expect(settled).toMatchObject({ settled: true, sessionKey, elapsedMs: 13 * 60000 });
			expect(clock2.snapshot().records).toHaveLength(1);
			expect(clock2.snapshot().sessions).toHaveLength(0);
		} finally {
			controller2.dispose();
			clock2.dispose();
		}
	});

	test('暂停/继续/切换日期/面板/Home 与日记状态都保持同一会话', () => {
		const { clock, controller } = controllerFor();
		try {
			controller.start(A);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(60000);
			// 切到过去/未来与不同模式，会话与关联仍在（选择器只在今天应用优先规则）
			expect(controller.source(contextFor([A], new Date(2026, 11, 24), 'review'))).toMatchObject({ sessionKey });
			expect(controller.source(contextFor([A], new Date(2026, 11, 26), 'preview'))).toMatchObject({ sessionKey });
			expect(controller.hasActiveSession()).toBe(true);

			// Home 直接暂停/继续同一个专注服务会话：关联不丢，实际时长继续累计
			clock.pause();
			expect(controller.source(contextFor([A]))).toMatchObject({ sessionKey, paused: true });
			jest.advanceTimersByTime(60000);
			expect(controller.elapsedMs()).toBe(60000);
			clock.resume();
			jest.advanceTimersByTime(60000);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(controller.elapsedMs()).toBe(120000);
			expect(controller.snapshot()).toMatchObject({ active: true, sessionKey, paused: false, taskKey: executionKeyOf(A) });
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});

describe('DayExecutionFocus · 显示辅助', () => {
	test('实际时长格式为 HH:MM:SS；当前任务在无固定时按自动规则解析', () => {
		expect(formatFocusElapsed(0)).toBe('00:00:00');
		expect(formatFocusElapsed(13 * 60000)).toBe('00:13:00');
		expect(formatFocusElapsed(25 * 60000 + 500)).toBe('00:25:00');
		expect(formatFocusElapsed(3600000 + 61000)).toBe('01:01:01');

		const { clock, controller } = controllerFor();
		try {
			jest.setSystemTime(at(9, 45));
			const ctx = contextFor([A, B]);
			expect(currentTaskFromContext(controller, ctx, at(9, 45))?.description).toBe('B');
			expect(currentTaskFromContext(controller, ctx, at(12, 0))).toBeUndefined();
			expect(currentTaskFromContext(controller, contextFor([A], new Date(2026, 11, 24), 'review'), at(9, 45))).toBeUndefined();
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});
