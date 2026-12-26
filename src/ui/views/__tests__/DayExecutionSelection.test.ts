/**
 * TSK-220 · R07-02 当前与下一项（专属测试 · 纯函数核心）
 *
 * 公开接口：DayExecutionSelection.ts
 * 用模拟时钟与合成时段验证选择契约：
 *  - 今天按「当前关联的专注会话（含暂停）→ 有效手动固定 → 自动」选择
 *  - 自动从覆盖现在、未完成、未取消的时段选取，边界为开始含、结束不含
 *  - 重叠时保留仍有效的自动当前项，否则选最近开始的一项
 *  - 手动固定可越过时段边界，至完成、取消、解除或本地当日结束失效
 *  - 下一项取尚未开始的最早有效时段，略过当前专注或固定事项
 *  - 时段进度限制在 0 至区间长度；取消任务不当活动项
 */
import type { GCTask } from '../../../types';
import type { DayTimelineModel } from '../week/timelineModel';
import { buildDayTimelineModel } from '../week/timelineModel';
import { setTimezoneOffset } from '../../../dateUtils/timezone';
import {
	DAY_EXECUTION_SELECTION_SLOT_ID,
	dayKeyOf,
	isPinValid,
	minutesOfDay,
	projectExecutionItems,
	resolveCurrent,
	resolveNext,
	slotProgress,
	todayOf,
	type DayExecutionItem,
	type DayExecutionSelectionState,
} from '../DayExecutionSelection';

const TODAY = new Date(2026, 11, 25);

function task(id: string, start: string | null, end: string | null, extra: Partial<GCTask> = {}): GCTask {
	const base: GCTask = {
		filePath: `vault/${id}.md`,
		fileName: `${id}.md`,
		lineNumber: 1,
		content: `- [ ] ${id}`,
		description: id,
		completed: false,
		priority: 'normal',
		datePrecision: {},
		...extra,
	};
	const [sh, sm] = (start ?? '00:00').split(':').map(Number);
	const [eh, em] = (end ?? '00:00').split(':').map(Number);
	if (start) {
		base.startDate = new Date(2026, 11, 25, sh, sm);
		base.datePrecision = { ...base.datePrecision, startDate: 'time' };
	}
	if (end) {
		base.dueDate = new Date(2026, 11, 25, eh, em);
		base.datePrecision = { ...base.datePrecision, dueDate: 'time' };
	}
	return Object.assign(base, extra);
}

function modelOf(tasks: GCTask[]): DayTimelineModel {
	return buildDayTimelineModel(tasks, TODAY, 'startDate', 'dueDate');
}

/** 投影包装：模型与全集相同（未被筛掉）；选中日固定为 TODAY */
function project(tasks: GCTask[], allTasks: GCTask[] = tasks): DayExecutionItem[] {
	return projectExecutionItems(modelOf(tasks), allTasks, TODAY);
}

/** 09:45 → 585 */
const at = (h: number, m: number) => h * 60 + m;

describe('DayExecutionSelection · projectExecutionItems', () => {
	it('把时间块投影为可执行时段，带任务身份键、起止分钟与当日分段', () => {
		const a = task('a', '09:00', '10:00');
		const items = project([a], [a]);
		expect(items).toHaveLength(1);
		expect(items[0].task).toBe(a);
		expect(items[0].startMin).toBe(at(9, 0));
		expect(items[0].endMin).toBe(at(10, 0));
		expect(items[0].key).toBe('vault/a.md:1');
		expect(items[0].continuesBefore).toBe(false);
		expect(items[0].continuesAfter).toBe(false);
	});

	it('稳定身份优先：有 stableId 时以 stableId 为键，区分同名任务', () => {
		const a = task('a', '09:00', '10:00', { description: '写周报', stableId: 's-a' });
		const b = task('b', '09:00', '10:00', { description: '写周报', stableId: 's-b' });
		const items = project([a, b], [a, b]);
		expect(new Set(items.map((i) => i.key))).toEqual(new Set(['s:s-a', 's:s-b']));
	});

	it('全天任务不是时段：不进入可执行项', () => {
		const allday = task('allday', null, null, {
			startDate: new Date(2026, 11, 25),
			dueDate: new Date(2026, 11, 25),
			datePrecision: { startDate: 'day', dueDate: 'day' },
		});
		expect(project([allday], [allday])).toEqual([]);
	});

	it('从任务全集而非筛后模型补回被筛掉但仍占用时间的时段（隐藏会议仍算重叠）', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00', { tags: ['meeting'] });
		// 模型只含 a（b 被标签筛掉），但全集含 b
		const items = project([a], [a, b]);
		expect(items.map((i) => i.task.description).sort()).toEqual(['a', 'b']);
	});

	it('别的日子的任务不会被补回当日（补回必须与选中日求交）', () => {
		const a = task('a', '09:00', '10:00');
		const tomorrow = task('tomorrow', null, null, {
			startDate: new Date(2026, 11, 26, 9, 0),
			dueDate: new Date(2026, 11, 26, 10, 0),
			datePrecision: { startDate: 'time', dueDate: 'time' },
		});
		const items = project([a], [a, tomorrow]);
		expect(items.map((i) => i.task.description)).toEqual(['a']);
	});

	it('被筛掉的时段按配置的起止字段补回（scheduledDate 作起点也算时段）', () => {
		// 任务同时有默认字段（08:00 起）与计划日期（09:00 / 14:00）：
		// 配置起点为 scheduledDate 时必须以 scheduledDate 为准，而不是偷用 startDate。
		const visible = task('visible', '08:00', '10:00', {
			scheduledDate: new Date(2026, 11, 25, 9, 0),
			datePrecision: { startDate: 'time', dueDate: 'time', scheduledDate: 'time' },
		});
		const hidden = task('hidden', '08:00', '16:00', {
			scheduledDate: new Date(2026, 11, 25, 14, 0),
			datePrecision: { startDate: 'time', dueDate: 'time', scheduledDate: 'time' },
		});
		// 模型只含可见任务；被筛掉的 hidden 仍要按同一字段口径补回
		const model = buildDayTimelineModel([visible], TODAY, 'scheduledDate', 'dueDate');
		const items = projectExecutionItems(model, [visible, hidden], TODAY, 'scheduledDate', 'dueDate');
		expect(items.find((i) => i.task.description === 'visible')!.startMin).toBe(at(9, 0));
		const h = items.find((i) => i.task.description === 'hidden')!;
		expect(h.startMin).toBe(at(14, 0));
		expect(h.endMin).toBe(at(16, 0));
	});
});

describe('DayExecutionSelection · 自动当前项（R07-02 / R07-A1 自动部分）', () => {
	const state: DayExecutionSelectionState = {};

	it('09:45 有 A 09:00–10:00 与 B 09:30–11:00：自动选最近开始的 B', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00');
		const items = project([a, b], [a, b]);
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('auto');
		expect(r.item?.task.description).toBe('b');
		expect(r.overlaps.map((i) => i.task.description)).toEqual(['a']);
		expect(r.overlapKeys).toEqual(['vault/a.md:1']);
	});

	it('重叠时保留仍有效的自动当前项：先前选了 A，A 仍覆盖现在则继续选 A', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00');
		const items = project([a, b], [a, b]);
		const r = resolveCurrent(items, { ...state, autoKey: 'vault/a.md:1' }, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('auto');
		expect(r.item?.task.description).toBe('a');
		expect(r.retained).toBe(true);
		expect(r.overlaps).toHaveLength(1);
	});

	it('先前的自动项已不再覆盖现在时回退到最近开始的一项，且不标记保留', () => {
		const a = task('a', '09:00', '09:40');
		const b = task('b', '09:30', '11:00');
		const items = project([a, b], [a, b]);
		const r = resolveCurrent(items, { ...state, autoKey: 'vault/a.md:1' }, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('auto');
		expect(r.item?.task.description).toBe('b');
		expect(r.retained).toBe(false);
	});

	it('边界：开始含、结束不含', () => {
		const a = task('a', '09:00', '10:00');
		const items = project([a], [a]);
		// 10:00 整：结束不含 → 无当前项
		expect(resolveCurrent(items, state, at(10, 0), '2026-12-25').item).toBeUndefined();
		// 09:00 整：开始含 → 选中
		expect(resolveCurrent(items, state, at(9, 0), '2026-12-25').item?.task.description).toBe('a');
		// 08:59：尚未开始
		expect(resolveCurrent(items, state, at(8, 59), '2026-12-25').item).toBeUndefined();
	});

	it('已完成与已取消的时段不当活动项（R07-A7）', () => {
		const done = task('done', '09:00', '10:00', { completed: true });
		const cancelled = task('cancelled', '09:00', '10:00', { cancelled: true });
		const live = task('live', '09:30', '10:30');
		const items = project([done, cancelled, live], [done, cancelled, live]);
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.item?.task.description).toBe('live');
		// 完成/取消项也不计入重叠提示
		expect(r.overlaps).toEqual([]);
	});

	it('没有任何覆盖现在的时段时为空态', () => {
		const a = task('a', '09:00', '09:30');
		const items = project([a], [a]);
		const r = resolveCurrent(items, state, at(11, 0), '2026-12-25');
		expect(r.kind).toBe('none');
		expect(r.item).toBeUndefined();
		expect(r.overlaps).toEqual([]);
	});

	it('重叠提示排除当前项自身', () => {
		const a = task('a', '09:00', '10:00');
		const items = project([a], [a]);
		expect(resolveCurrent(items, state, at(9, 30), '2026-12-25').overlaps).toEqual([]);
	});
});

describe('DayExecutionSelection · 手动固定', () => {
	it('固定越过时段边界仍然有效：B 已在 10:30 结束，固定 B 仍选 B', () => {
		const b = task('b', '09:30', '10:30');
		const items = project([b], [b]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/b.md:1', dayKey: '2026-12-25' } };
		const r = resolveCurrent(items, state, at(10, 45), '2026-12-25');
		expect(r.kind).toBe('pinned');
		expect(r.item?.task.description).toBe('b');
	});

	it('固定优先于自动：固定 B 后，自动候选 A 不再是当前项', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00');
		const items = project([a, b], [a, b]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/b.md:1', dayKey: '2026-12-25' } };
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('pinned');
		expect(r.item?.task.description).toBe('b');
		// 自动仍在跑的 A 作为重叠提示出现
		expect(r.overlaps.map((i) => i.task.description)).toEqual(['a']);
	});

	it('固定的任务完成后固定失效，回落到自动', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00', { completed: true });
		const items = project([a, b], [a, b]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/b.md:1', dayKey: '2026-12-25' } };
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('auto');
		expect(r.item?.task.description).toBe('a');
	});

	it('固定的任务被取消后固定失效', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00', { cancelled: true });
		const items = project([a, b], [a, b]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/b.md:1', dayKey: '2026-12-25' } };
		expect(resolveCurrent(items, state, at(9, 45), '2026-12-25').kind).toBe('auto');
	});

	it('到午夜固定失效：dayKey 不是今天即失效（R07-A1 末句）', () => {
		const b = task('b', '09:30', '11:00');
		const items = project([b], [b]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/b.md:1', dayKey: '2026-12-24' } };
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('auto');
		expect(r.pinExpired).toBe(true);
	});

	it('固定的任务已不在当日时段中（被删/改期）时固定失效', () => {
		const a = task('a', '09:00', '10:00');
		const items = project([a], [a]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/gone.md:1', dayKey: '2026-12-25' } };
		const r = resolveCurrent(items, state, at(9, 30), '2026-12-25');
		expect(r.kind).toBe('auto');
		expect(r.pinExpired).toBe(true);
	});

	it('isPinValid 直接判定：固定今天有效，过期/错日/已完成/已取消无效', () => {
		const live = project([task('b', '09:30', '11:00')], [task('b', '09:30', '11:00')])[0];
		const done = project([task('c', '09:30', '11:00', { completed: true })], [task('c', '09:30', '11:00', { completed: true })])[0];
		const pin = { key: live.key, dayKey: '2026-12-25' };
		expect(isPinValid(pin, live, '2026-12-25')).toBe(true);
		expect(isPinValid(pin, live, '2026-12-26')).toBe(false);
		expect(isPinValid(pin, undefined, '2026-12-25')).toBe(false);
		expect(isPinValid({ key: done.key, dayKey: '2026-12-25' }, done, '2026-12-25')).toBe(false);
	});
});

describe('DayExecutionSelection · 专注会话优先（为 TSK-222 预留的输入）', () => {
	it('关联会话（含暂停）优先于固定与自动：固定 B，为 A 启动并暂停的会话 → 选 A', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00');
		const items = project([a, b], [a, b]);
		const state: DayExecutionSelectionState = {
			pin: { key: 'vault/b.md:1', dayKey: '2026-12-25' },
			focus: { sessionKey: 'sess-1', taskKey: 'vault/a.md:1', paused: true },
		};
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('focus');
		expect(r.item?.task.description).toBe('a');
		expect(r.sessionKey).toBe('sess-1');
	});

	it('结束专注后回到有效的固定（R07-A1：结束专注后回到有效的 B）', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '09:30', '11:00');
		const items = project([a, b], [a, b]);
		const state: DayExecutionSelectionState = { pin: { key: 'vault/b.md:1', dayKey: '2026-12-25' } };
		expect(resolveCurrent(items, state, at(9, 45), '2026-12-25').item?.task.description).toBe('b');
	});

	it('会话关联的任务不在当日时段时，不凭标题匹配，回落到固定/自动', () => {
		const a = task('a', '09:00', '10:00', { description: '写周报' });
		const other = task('other', '09:30', '11:00', { description: '写周报', filePath: 'vault/other.md' });
		const items = project([a, other], [a, other]);
		const state: DayExecutionSelectionState = { focus: { sessionKey: 's', taskKey: 'vault/missing.md:9', paused: false } };
		const r = resolveCurrent(items, state, at(9, 45), '2026-12-25');
		expect(r.kind).toBe('auto');
	});

	it('会话关联的时段进度在暂停时仍可读，进度按墙钟钳制', () => {
		const a = task('a', '09:00', '10:00');
		const items = project([a], [a]);
		const state: DayExecutionSelectionState = { focus: { sessionKey: 's', taskKey: 'vault/a.md:1', paused: true } };
		const r = resolveCurrent(items, state, at(9, 30), '2026-12-25');
		expect(slotProgress(r.item!, at(9, 30))).toEqual({ elapsedMin: 30, totalMin: 60, ratio: 0.5 });
	});
});

describe('DayExecutionSelection · 下一项', () => {
	it('取尚未开始的最早有效时段', () => {
		const a = task('a', '09:00', '10:00');
		const c = task('c', '11:00', '12:00');
		const d = task('d', '13:00', '14:00');
		const items = project([d, c, a], [d, c, a]);
		expect(resolveNext(items, at(9, 45), new Set())?.task.description).toBe('c');
	});

	it('略过当前专注或固定事项', () => {
		const a = task('a', '09:00', '10:00');
		const b = task('b', '11:00', '12:00');
		const items = project([a, b], [a, b]);
		// B 被固定（越过边界），B 虽未开始也不作为下一项
		expect(resolveNext(items, at(9, 45), new Set(['vault/b.md:1']))).toBeUndefined();
		// 固定 A 时，B 是下一项
		expect(resolveNext(items, at(9, 45), new Set(['vault/a.md:1']))?.task.description).toBe('b');
	});

	it('略过已完成、已取消与已经开始的时段', () => {
		const done = task('done', '11:00', '12:00', { completed: true });
		const cancelled = task('cancelled', '11:30', '12:00', { cancelled: true });
		const started = task('started', '09:30', '10:30');
		const next = task('next', '13:00', '14:00');
		const items = project([next, started, cancelled, done], [next, started, cancelled, done]);
		expect(resolveNext(items, at(10, 0), new Set())?.task.description).toBe('next');
	});

	it('恰好在此刻开始的时段算已开始，不是下一项', () => {
		const b = task('b', '11:00', '12:00');
		const items = project([b], [b]);
		expect(resolveNext(items, at(11, 0), new Set())).toBeUndefined();
	});

	it('无下一项时为空', () => {
		const a = task('a', '09:00', '10:00');
		const items = project([a], [a]);
		expect(resolveNext(items, at(11, 0), new Set())).toBeUndefined();
	});
});

describe('DayExecutionSelection · 时段进度', () => {
	it('进度限制在 0 至区间长度', () => {
		const item = project([task('a', '09:00', '10:00')], [task('a', '09:00', '10:00')])[0];
		expect(slotProgress(item, at(8, 0))).toEqual({ elapsedMin: 0, totalMin: 60, ratio: 0 });
		expect(slotProgress(item, at(9, 30))).toEqual({ elapsedMin: 30, totalMin: 60, ratio: 0.5 });
		expect(slotProgress(item, at(12, 0))).toEqual({ elapsedMin: 60, totalMin: 60, ratio: 1 });
	});

	it('零长度区间不除零', () => {
		const item: DayExecutionItem = {
			task: task('z', '09:00', '09:00'), key: 'k', startMin: 540, endMin: 540,
			continuesBefore: false, continuesAfter: false,
		};
		expect(slotProgress(item, at(9, 30))).toEqual({ elapsedMin: 0, totalMin: 0, ratio: 0 });
	});

	it('跨日延续的时段按当日分段裁剪进度', () => {
		const span = task('span', null, '03:00', {
			startDate: new Date(2026, 11, 24, 22, 0),
			dueDate: new Date(2026, 11, 25, 3, 0),
			datePrecision: { startDate: 'time', dueDate: 'time' },
		});
		const items = project([span], [span]);
		expect(items).toHaveLength(1);
		expect(items[0].startMin).toBe(0);
		expect(items[0].endMin).toBe(at(3, 0));
		expect(items[0].continuesBefore).toBe(true);
		// 00:30 时已过 30 分钟
		expect(slotProgress(items[0], at(0, 30))).toEqual({ elapsedMin: 30, totalMin: 180, ratio: 30 / 180 });
	});
});

describe('DayExecutionSelection · 分钟工具与常量', () => {
	it('minutesOfDay 取本地时分', () => {
		expect(minutesOfDay(new Date(2026, 11, 25, 9, 45))).toBe(585);
	});

	it('slot id 稳定且带 DayExecutionSelection 前缀语义', () => {
		expect(DAY_EXECUTION_SELECTION_SLOT_ID).toBe('day-execution-selection');
	});
});

describe('DayExecutionSelection · 今天口径（时区）', () => {
	afterEach(() => {
		setTimezoneOffset(null);
	});

	it('todayOf 按配置时区偏移换算日历日，跨 UTC 日界仍正确', () => {
		// 同一时刻：UTC+8 已是 12-26，UTC-5 仍是 12-25
		const instant = new Date('2026-12-25T20:00:00.000Z');
		setTimezoneOffset(480);
		expect(dayKeyOf(todayOf(instant))).toBe('2026-12-26');
		setTimezoneOffset(-300);
		expect(dayKeyOf(todayOf(instant))).toBe('2026-12-25');
	});

	it('todayOf 返回本地 00:00，可直接与选中日比较', () => {
		setTimezoneOffset(480);
		expect(todayOf(new Date('2026-12-25T20:00:00.000Z')).getTime()).toBe(new Date(2026, 11, 26).getTime());
	});
});
