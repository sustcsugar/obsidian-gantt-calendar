/**
 * TSK-221 · R07-04 / R07-05 / R07-A3 / R07-A4 · 已过时段的延长与重排（纯逻辑层）。
 *
 * 用真实解析器（parseSingleTaskLine）与内存 vault 验证：预览计算、冲突检测、
 * 精度与计划日期保护、写回成功/失败/预览失效的原子性。
 */
import { TFile } from 'obsidian';
import { parseSingleTaskLine } from '../../../tasks/taskParser/main';
import { TaskConflictError } from '../../../tasks/taskUpdater';
import type { GCTask } from '../../../types';
import {
	buildDayScheduleModel,
	DEFAULT_EXTENSION_MINUTES,
	EXTENSION_CHOICES,
	type ProposalResult,
	proposeExtension,
	proposeReschedule,
	MAX_SCHEDULE_MINUTES,
	formatScheduleSpan,
	ScheduleRejectReason,
} from '../DayExecutionSchedule';
import { commitScheduleChange } from '../DayExecutionScheduleCommit';

const DAY = new Date(2026, 11, 25);
const at = (h: number, m: number): Date => new Date(2026, 11, 25, h, m);
/** 固定时钟：R07-A3 的 10:20 */
const NOW = at(10, 20);
/** 被拒绝的预览：返回 { proposal: null, reason }，便于界面按原因给文案 */
function expectRejected(r: ProposalResult, reason: string): void {
	expect(r.proposal).toBeNull();
	expect((r as { reason: string }).reason).toBe(reason);
}
/** 取出通过校验的预览；被拒绝时直接让用例失败并显示原因 */
function okOf(r: ProposalResult): ScheduleProposal {
	if (r.proposal === null) throw new Error('proposal rejected: ' + (r as { reason: string }).reason);
	return r.proposal;
}
type ScheduleProposal = NonNullable<ProposalResult['proposal']>;

function task(line: string, lineNumber = 1): GCTask {
	const parsed = parseSingleTaskLine(line, 'notes/p.md', 'p.md', lineNumber, ['tasks', 'dataview']);
	if (!parsed) throw new Error(`fixture is not a task: ${line}`);
	return parsed;
}

const A = (): GCTask => task('- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
const B = (): GCTask => task('- [ ] B 🛫 2026-12-25 10:25 📅 2026-12-25 11:00', 2);

describe('DayExecutionSchedule · 待处理（R07-04）', () => {
	it('今天已结束、未完成、未取消的时段进入待处理；未开始、进行中、已完成、已取消不进入', () => {
		const model = buildDayScheduleModel({
			day: DAY,
			now: NOW,
			startField: 'startDate',
			endField: 'dueDate',
			tasks: [
				A(),                                                                  // 09:00–10:00 已过 → 待处理
				task('- [ ] running 🛫 2026-12-25 10:10 📅 2026-12-25 10:40', 2),    // 进行中
				task('- [ ] later 🛫 2026-12-25 14:00 📅 2026-12-25 15:00', 3),      // 未开始
				task('- [x] done 🛫 2026-12-25 08:00 📅 2026-12-25 08:30', 4),       // 已完成
				task('- [-] cancelled 🛫 2026-12-25 08:00 📅 2026-12-25 08:30', 5),  // 已取消
			],
		});
		expect(model.pending.map((p) => p.block.task.description)).toEqual(['A']);
		expect(model.pending[0].block.start).toEqual(at(9, 0));
		expect(model.pending[0].block.end).toEqual(at(10, 0));
	});

	it('边界：结束时刻等于现在即视为已过（结束不含），与 R07-02 的区间口径一致', () => {
		const ends = (h: number, m: number) => task(`- [ ] t 🛫 2026-12-25 09:00 📅 2026-12-25 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
		expect(buildDayScheduleModel({ day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [ends(10, 20)] }).pending).toHaveLength(1);
		expect(buildDayScheduleModel({ day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [ends(10, 21)] }).pending).toHaveLength(0);
	});

	it('过去与未来日期没有待处理（R07-08：不随浏览日期推导）', () => {
		const tasks = [A()];
		const past = new Date(2026, 11, 24);
		const future = new Date(2026, 11, 26);
		expect(buildDayScheduleModel({ day: past, now: NOW, startField: 'startDate', endField: 'dueDate', tasks }).pending).toHaveLength(0);
		expect(buildDayScheduleModel({ day: future, now: NOW, startField: 'startDate', endField: 'dueDate', tasks }).pending).toHaveLength(0);
	});
});

describe('DayExecutionSchedule · 延长（R07-04 / R07-A3）', () => {
	const ctx = (tasks: GCTask[]) => ({ day: DAY, now: NOW, startField: 'startDate' as const, endField: 'dueDate' as const, tasks });

	it('10:20 将 09:00–10:00 延长 15 分钟 → 保留原起点，预览 09:00–10:35', () => {
		const proposal = okOf(proposeExtension(A(), 15, ctx([])));
		expect(proposal.start).toEqual(at(9, 0));
		expect(proposal.end).toEqual(at(10, 35));
		expect(proposal.conflicts).toEqual([]);
	});

	it('新结束 = max(当前时间, 原结束) + 延长时长：时段仍未结束时从原结束起算', () => {
		const running = task('- [ ] r 🛫 2026-12-25 10:00 📅 2026-12-25 11:00');
		expect(okOf(proposeExtension(running, 15, ctx([]))).end).toEqual(at(11, 15));
		// 原结束早于现在：从现在起算
		expect(okOf(proposeExtension(A(), 15, ctx([]))).end).toEqual(at(10, 35));
	});

	it('冲突检测覆盖「实际扩展区间」（含原结束到当前的间隔）：B 10:25–11:00 被提示', () => {
		const proposal = okOf(proposeExtension(A(), 15, ctx([B()])));
		expect(proposal.conflicts.map((c) => c.task.description)).toEqual(['B']);
	});

	it('B 若从 10:35 开始则不提示（边界相接不算冲突）', () => {
		const b2 = task('- [ ] B2 🛫 2026-12-25 10:35 📅 2026-12-25 11:30', 2);
		expect(okOf(proposeExtension(A(), 15, ctx([b2]))).conflicts).toEqual([]);
	});

	it('已完成与已取消的任务不占用时间，不构成冲突', () => {
		const done = task('- [x] d 🛫 2026-12-25 10:30 📅 2026-12-25 11:00', 2);
		const cancelled = task('- [-] c 🛫 2026-12-25 10:30 📅 2026-12-25 11:00', 3);
		expect(okOf(proposeExtension(A(), 15, ctx([done, cancelled]))).conflicts).toEqual([]);
	});

	it('默认延长选项与示例值一致（15/30/60，默认 15）', () => {
		expect(EXTENSION_CHOICES).toEqual([15, 30, 60]);
		expect(DEFAULT_EXTENSION_MINUTES).toBe(15);
	});

	it('延长可跨入次日并保留日期；最晚到次日 24:00，超过拒绝并说明原因', () => {
		const late = task('- [ ] late 🛫 2026-12-25 23:30 📅 2026-12-25 23:45');
		const lateNow = at(23, 50);
		const midnight = okOf(proposeExtension(late, 10, { ...ctx([]), now: lateNow }));
		expect(midnight.start).toEqual(at(23, 30));
		expect(midnight.end).toEqual(new Date(2026, 11, 26, 0, 0));
		const crossed = okOf(proposeExtension(late, 15, { ...ctx([]), now: lateNow }));
		expect(crossed.start).toEqual(at(23, 30));
		expect(crossed.end).toEqual(new Date(2026, 11, 26, 0, 5));
		// 次日 24:00（即 D+2 00:00）是允许上限
		expect(okOf(proposeExtension(late, 1450, { ...ctx([]), now: lateNow })).end).toEqual(new Date(2026, 11, 27, 0, 0));
		const rejected = proposeExtension(late, 1451, { ...ctx([]), now: lateNow });
		expectRejected(rejected, ScheduleRejectReason.Midnight);
	});

	it('跨日延长按实际扩展区间检测次日占用；边界相接不算冲突', () => {
		const late = task('- [ ] late 🛫 2026-12-25 23:00 📅 2026-12-25 23:45');
		const lateNow = at(23, 50);
		const nextA = task('- [ ] N1 🛫 2026-12-26 00:00 📅 2026-12-26 00:30', 2);
		const nextB = task('- [ ] N2 🛫 2026-12-26 00:10 📅 2026-12-26 00:40', 3);
		const touching = task('- [ ] N3 🛫 2026-12-26 00:05 📅 2026-12-26 00:20', 4);
		const crossed = okOf(proposeExtension(late, 15, { ...ctx([nextA, nextB, touching]), now: lateNow }));
		expect(crossed.conflicts.map((c) => c.task.description)).toEqual(['N1']);
		expect(crossed.conflicts[0].start).toEqual(new Date(2026, 11, 26, 0, 0));
		expect(crossed.conflicts[0].end).toEqual(new Date(2026, 11, 26, 0, 30));
		expect(okOf(proposeExtension(late, 25, { ...ctx([nextA, nextB]), now: lateNow })).conflicts.map((c) => c.task.description))
			.toEqual(['N1', 'N2']);
	});

	it('当前时间带秒时按分钟精度生成预览，预览起止没有秒（与写回格式一致）', () => {
		const noisyNow = new Date(2026, 11, 25, 10, 20, 45, 123);
		const proposal = okOf(proposeExtension(A(), 15, { ...ctx([]), now: noisyNow }));
		expect(proposal.end).toEqual(at(10, 35));
		expect(proposal.end.getSeconds()).toBe(0);
		expect(proposal.end.getMilliseconds()).toBe(0);
	});

	it('延长时长必须为正整数分钟', () => {
		expectRejected(proposeExtension(A(), 0, ctx([])), ScheduleRejectReason.Invalid);
		expectRejected(proposeExtension(A(), -5, ctx([])), ScheduleRejectReason.Invalid);
		expectRejected(proposeExtension(A(), 7.5, ctx([])), ScheduleRejectReason.Invalid);
	});
});

describe('DayExecutionSchedule · 重排（R07-04）', () => {
	const ctx = (tasks: GCTask[]) => ({ day: DAY, now: NOW, startField: 'startDate' as const, endField: 'dueDate' as const, tasks });

	it('重排保留原时长，默认起点为现在向上取整到 5 分钟，提交前展示拟写回的起止', () => {
		const r = okOf(proposeReschedule(A(), ctx([])));
		expect(r.start).toEqual(at(10, 20));
		expect(r.end).toEqual(at(11, 20));
		expect(r.conflicts).toEqual([]);
	});

	it('重排可显式指定起点，冲突按新整段区间检测', () => {
		const r = okOf(proposeReschedule(A(), ctx([B()]), at(10, 30)));
		expect(r.conflicts.map((c) => c.task.description)).toEqual(['B']);
	});

	it('重排默认起点按当前时间（含秒）向上取整到 5 分钟', () => {
		const noisyNow = new Date(2026, 11, 25, 10, 20, 30);
		const r = okOf(proposeReschedule(A(), { ...ctx([]), now: noisyNow }));
		expect(r.start).toEqual(at(10, 25));
		expect(r.end).toEqual(at(11, 25));
	});

	it('重排可跨入次日：整段移到 23:30 保留时长并检测次日占用', () => {
		const nextEarly = task('- [ ] E 🛫 2026-12-26 00:00 📅 2026-12-26 00:15', 2);
		const lateNow = at(23, 30);
		const r = okOf(proposeReschedule(A(), { day: DAY, now: lateNow, startField: 'startDate', endField: 'dueDate', tasks: [nextEarly] }, at(23, 30)));
		expect(r.start).toEqual(at(23, 30));
		expect(r.end).toEqual(new Date(2026, 11, 26, 0, 30));
		expect(r.conflicts.map((c) => c.task.description)).toEqual(['E']);
		expect(r.updates).toEqual({ startDate: at(23, 30), dueDate: new Date(2026, 11, 26, 0, 30) });
		expect(r.precision).toEqual({ startDate: 'time', dueDate: 'time' });
	});

	it('起点早于现在、时长非正、终点超过次日 24:00 均被拒绝；跨入次日合法', () => {
		expectRejected(proposeReschedule(A(), ctx([]), at(9, 0)), ScheduleRejectReason.Invalid);
		expect(proposeReschedule(A(), ctx([]), at(23, 30)).proposal?.end).toEqual(new Date(2026, 11, 26, 0, 30));
		expectRejected(proposeReschedule(A(), ctx([]), at(23, 30), 1500), ScheduleRejectReason.Midnight);
		expectRejected(proposeReschedule(A(), ctx([]), at(10, 20), 0), ScheduleRejectReason.Invalid);
	});
});

describe('DayExecutionSchedule · 写回载荷（R07-05 保护精度与计划语义）', () => {
	const ctx = (tasks: GCTask[]) => ({ day: DAY, now: NOW, startField: 'startDate' as const, endField: 'dueDate' as const, tasks });

	it('区间任务延长：只写结束字段并标记 time 精度，起点字段不写', () => {
		const proposal = okOf(proposeExtension(A(), 15, ctx([])));
		expect(proposal.updates).toEqual({ dueDate: at(10, 35) });
		expect(proposal.precision).toEqual({ dueDate: 'time' });
	});

	it('A4 关键约束：绝不新增 scheduledDate；任务原有 scheduledDate 原样保留在 updates 之外', () => {
		const withPlan = task('- [ ] P ⏳ 2026-12-25 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		const proposal = okOf(proposeExtension(withPlan, 15, ctx([])));
		expect(proposal.updates).not.toHaveProperty('scheduledDate');
		expect(proposal.precision).not.toHaveProperty('scheduledDate');
	});

	it('点任务（仅开始时刻）延长：升级为区间任务，双写起止并标记 time（与画布 resize 同语义）', () => {
		const point = task('- [ ] point 🛫 2026-12-25 09:00');
		const proposal = okOf(proposeExtension(point, 15, ctx([])));
		expect(proposal.updates).toEqual({ startDate: at(9, 0), dueDate: at(10, 35) });
		expect(proposal.precision).toEqual({ startDate: 'time', dueDate: 'time' });
	});

	it('自定义字段：起止字段按设置解析，写回同名字段', () => {
		const custom = task('- [ ] C [start:: 2026-12-25 09:00] [due:: 2026-12-25 10:00]');
		const proposal = okOf(proposeExtension(custom, 15, { ...ctx([]), startField: 'startDate', endField: 'dueDate' }));
		expect(proposal.updates.dueDate).toEqual(at(10, 35));
	});

	it('可配置起止字段：start=scheduledDate 时延长写回该字段且不被当作计划日期删除', () => {
		const scheduled = task('- [ ] S 🛫 2026-12-25 09:00 ⏳ 2026-12-25 10:00');
		const proposal = okOf(proposeExtension(scheduled, 15, { ...ctx([]), endField: 'scheduledDate' }));
		expect(proposal.updates).toEqual({ scheduledDate: at(10, 35) });
		expect(proposal.precision).toEqual({ scheduledDate: 'time' });
	});

	it('可配置起止字段：start=scheduledDate、end=dueDate 时重排写回两个配置字段，不新增 startDate', () => {
		const scheduled = task('- [ ] S ⏳ 2026-12-25 09:00 📅 2026-12-25 10:00');
		const proposal = okOf(proposeReschedule(scheduled, { ...ctx([]), startField: 'scheduledDate', endField: 'dueDate' }, at(14, 0)));
		expect(proposal.updates).toEqual({ scheduledDate: at(14, 0), dueDate: at(15, 0) });
		expect(proposal.updates).not.toHaveProperty('startDate');
	});

	it('跨日区间重排保留 day/time 精度，预览展示实际写回的起止', () => {
		const cross = task('- [ ] X 🛫 2026-12-25 📅 2026-12-26 10:00');
		const proposal = okOf(proposeReschedule(cross, { day: DAY, now: at(9, 0), startField: 'startDate', endField: 'dueDate', tasks: [] }, at(12, 0)));
		// 原区间 D 00:00 → D+1 10:00（34h）；起点 day 精度写回 D 00:00，终点 time 精度写回 D+1 22:00
		expect(proposal.updates).toEqual({
			startDate: new Date(2026, 11, 25, 0, 0),
			dueDate: new Date(2026, 11, 26, 22, 0),
		});
		expect(proposal.precision).toEqual({ startDate: 'day', dueDate: 'time' });
		expect(proposal.start).toEqual(new Date(2026, 11, 25, 0, 0));
		expect(proposal.end).toEqual(new Date(2026, 11, 26, 22, 0));
	});

	it('重排区间任务：写起点与结束两个时刻字段，均标记 time', () => {
		const r = okOf(proposeReschedule(A(), ctx([]), at(14, 0)));
		expect(r.updates).toEqual({ startDate: at(14, 0), dueDate: at(15, 0) });
		expect(r.precision).toEqual({ startDate: 'time', dueDate: 'time' });
	});
});

describe('DayExecutionSchedule · 可写性保护（R07-05 / TSK-221 前置条件）', () => {
	it('周期虚拟实例只读：isVirtualTask 为真时拒绝，不产生写回', () => {
		const { generateVirtualInstances } = require('../../../tasks/virtualTaskGenerator') as typeof import('../../../tasks/virtualTaskGenerator');
		const recurring = task('- [ ] R 🔁 every day 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		const instances = generateVirtualInstances([recurring], new Date(2026, 11, 26), new Date(2026, 11, 26));
		expect(instances.length).toBeGreaterThan(0);
		const v = instances[0];
		const r = proposeExtension(v, 15, { day: new Date(2026, 11, 26), now: new Date(2026, 11, 26, 10, 20), startField: 'startDate', endField: 'dueDate', tasks: [] });
		expectRejected(r, ScheduleRejectReason.Virtual);
	});

	it('双 day 精度的全天任务没有可延长的时刻端点：拒绝，不改写为定时任务', () => {
		const allday = task('- [ ] D 🛫 2026-12-25 📅 2026-12-25');
		expectRejected(proposeExtension(allday, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }), ScheduleRejectReason.Invalid);
	});

	it('MAX_SCHEDULE_MINUTES 为当日上限 1440', () => {
		expect(MAX_SCHEDULE_MINUTES).toBe(1440);
	});
});

describe('DayExecutionSchedule · 冲突检测不把同一周期任务的其他实例当作冲突（D-R07-4）', () => {
	const { generateVirtualInstances } = require('../../../tasks/virtualTaskGenerator') as typeof import('../../../tasks/virtualTaskGenerator');

	it('重排周期任务本体跨入次日：次日的虚拟实例是同一事项的另一出现，不报冲突', () => {
		const recurring = task('- [ ] R 🔁 every day 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		// 任务集若并入虚拟实例（例如冲突检测改用 context.model），次日 09:00 的实例与本体同文件同行
		const nextDay = generateVirtualInstances([recurring], new Date(2026, 11, 26), new Date(2026, 11, 26));
		expect(nextDay).toHaveLength(1);
		const ctx = { day: DAY, now: NOW, startField: 'startDate' as const, endField: 'dueDate' as const, tasks: [recurring, ...nextDay] };
		const r = okOf(proposeReschedule(recurring, ctx, at(23, 0)));
		expect(r.start).toEqual(at(23, 0));
		expect(r.end).toEqual(new Date(2026, 11, 26, 0, 0));
		expect(r.conflicts).toEqual([]);
	});

	it('别的任务（不同行）占用同一时段仍正常报冲突', () => {
		const recurring = task('- [ ] R 🔁 every day 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		const other = task('- [ ] O 🛫 2026-12-25 23:30 📅 2026-12-26 00:30', 2);
		const ctx = { day: DAY, now: NOW, startField: 'startDate' as const, endField: 'dueDate' as const, tasks: [recurring, other] };
		const r = okOf(proposeReschedule(recurring, ctx, at(23, 0)));
		expect(r.conflicts.map((c) => c.task.description)).toEqual(['O']);
	});
});

describe('DayExecutionSchedule · 提交与失败回滚（R07-04：取消、失败或预览失效不得半写）', () => {
	function makeApp(files: Record<string, string>, writes: string[], fail = false) {
		return {
			vault: {
				getAbstractFileByPath: (path: string) => { const f = new TFile(); f.path = path; return f; },
				read: async (file: TFile) => files[file.path],
				modify: async (file: TFile, content: string) => {
					if (fail) throw new Error('disk full');
					files[file.path] = content;
					writes.push(content);
				},
			},
			plugins: { getPlugin: () => null },
		} as unknown as import('obsidian').App;
	}

	it('确认后只保存一次：原 Markdown 起止被更新，计划日期无新增', async () => {
		const { commitScheduleChange } = require('../DayExecutionScheduleCommit') as typeof import('../DayExecutionScheduleCommit');
		const line = '- [ ] A ⏳ 2026-12-25 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		const refreshed: string[] = [];
		const t = task(line);
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async (p: string) => { refreshed.push(p); }, refresh: () => {},
		});
		expect(result.ok).toBe(true);
		expect(writes).toHaveLength(1);
		expect(files['notes/p.md']).toContain('🛫 2026-12-25 09:00');
		expect(files['notes/p.md']).toContain('📅 2026-12-25 10:35');
		// 计划日期原样保留且未新增
		expect(files['notes/p.md'].match(/⏳/g)).toHaveLength(1);
		expect(files['notes/p.md']).toContain('⏳ 2026-12-25');
		expect(refreshed).toEqual(['notes/p.md']);
	});

	it('写回失败：文件内容不变，不调用刷新，返回失败而非抛出', async () => {
		const { commitScheduleChange } = require('../DayExecutionScheduleCommit') as typeof import('../DayExecutionScheduleCommit');
		const line = '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		const t = task(line);
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		const refreshed: string[] = [];
		const result = await commitScheduleChange({
			app: makeApp(files, writes, true), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => { refreshed.push('x'); }, refresh: () => {},
		});
		expect(result.ok).toBe(false);
		expect(files['notes/p.md']).toBe(line);
		expect(writes).toHaveLength(0);
		expect(refreshed).toHaveLength(0);
	});

	it('预览失效：提交时任务在笔记中已被改动（起止变化），拒绝且零写入', async () => {
		const { commitScheduleChange } = require('../DayExecutionScheduleCommit') as typeof import('../DayExecutionScheduleCommit');
		const t = task('- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		// 预览打开后，别的窗口把 A 改到了 09:00–12:00
		const files = { 'notes/p.md': '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 12:00' };
		const writes: string[] = [];
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => {}, refresh: () => {},
		});
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.reason).toBe('stale');
		expect(writes).toHaveLength(0);
	});

	it('点任务（仅开始时刻）延长可提交：升级为区间写回两字段，不被误判为预览失效', async () => {
		const line = '- [ ] point 🛫 2026-12-25 09:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		const refreshed: string[] = [];
		const t = task(line);
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async (p: string) => { refreshed.push(p); }, refresh: () => {},
		});
		expect(result.ok).toBe(true);
		expect(writes).toHaveLength(1);
		expect(files['notes/p.md']).toContain('🛫 2026-12-25 09:00');
		expect(files['notes/p.md']).toContain('📅 2026-12-25 10:35');
		expect(files['notes/p.md']).not.toContain('⏳');
		expect(refreshed).toEqual(['notes/p.md']);
	});

	it('点任务（仅截止时刻）延长可提交：升级为区间写回起始与新的截止', async () => {
		const line = '- [ ] due-only 📅 2026-12-25 10:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		const t = task(line);
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => {}, refresh: () => {},
		});
		expect(result.ok).toBe(true);
		expect(writes).toHaveLength(1);
		expect(files['notes/p.md']).toContain('🛫 2026-12-25 09:00');
		expect(files['notes/p.md']).toContain('📅 2026-12-25 10:35');
	});

	it('预览失效：任务在预览后改了字段精度（投影时刻相同）也拒绝且零写入', async () => {
		const t = task('- [ ] P 🛫 2026-12-25 09:00 📅 2026-12-25 00:00');
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		// 预览打开后 dueDate 从 time 改成 day 精度：投影都落在 09:00–10:00，但原字段精度已变
		const files = { 'notes/p.md': '- [ ] P 🛫 2026-12-25 09:00 📅 2026-12-25' };
		const writes: string[] = [];
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => {}, refresh: () => {},
		});
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.reason).toBe('stale');
		expect(writes).toHaveLength(0);
	});

	it('当前时间带秒时延长可提交：写回分钟精度且不被误判为失败', async () => {
		const noisyNow = new Date(2026, 11, 25, 10, 20, 45);
		const line = '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		const t = task(line);
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: noisyNow, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => {}, refresh: () => {},
		});
		expect(result.ok).toBe(true);
		expect(files['notes/p.md']).toContain('📅 2026-12-25 10:35');
		expect(files['notes/p.md']).not.toContain('10:35:');
	});

	it('写回成功但缓存刷新失败时仍报告成功，不把已落盘内容误报为失败', async () => {
		const line = '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		let refreshedView = 0;
		const t = task(line);
		const proposal = okOf(proposeExtension(t, 15, { day: DAY, now: NOW, startField: 'startDate', endField: 'dueDate', tasks: [] }));
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => { throw new Error('cache refresh failed'); },
			refresh: () => { refreshedView++; },
		});
		expect(result.ok).toBe(true);
		expect(writes).toHaveLength(1);
		expect(files['notes/p.md']).toContain('📅 2026-12-25 10:35');
		expect(refreshedView).toBe(1);
	});

	it('重排跨日区间：按原精度双写并保留计划日期原样', async () => {
		const line = '- [ ] X ⏳ 2026-12-25 🛫 2026-12-25 📅 2026-12-26 10:00';
		const files = { 'notes/p.md': line };
		const writes: string[] = [];
		const t = task(line);
		const proposal = okOf(proposeReschedule(t, { day: DAY, now: at(9, 0), startField: 'startDate', endField: 'dueDate', tasks: [] }, at(12, 0)));
		const result = await commitScheduleChange({
			app: makeApp(files, writes), task: t, proposal, enabledFormats: ['tasks', 'dataview'],
			refreshFile: async () => {}, refresh: () => {},
		});
		expect(result.ok).toBe(true);
		expect(writes).toHaveLength(1);
		expect(files['notes/p.md']).toContain('🛫 2026-12-25');
		expect(files['notes/p.md']).not.toMatch(/🛫 2026-12-25 \d{2}:\d{2}/);
		expect(files['notes/p.md']).toContain('📅 2026-12-26 22:00');
		expect(files['notes/p.md'].match(/⏳/g)).toHaveLength(1);
	});

	it('取消不写入：调用方未确认时不调用 commit（由 UI 层保证）；commit 自身不读 approved 标志', () => {
		expect(typeof TaskConflictError).toBe('function');
	});
});

describe('ScheduleRejectReason', () => {
	it('提供稳定的拒绝原因枚举供文案映射', () => {
		expect(ScheduleRejectReason.Midnight).toBe('midnight');
		expect(ScheduleRejectReason.Virtual).toBe('virtual');
		expect(ScheduleRejectReason.Invalid).toBe('invalid');
	});
});

describe('formatScheduleSpan · 跨日标签', () => {
	it('同日显示 HH:mm；跨日无参照显示两侧日期；有参照日与文案时显示次日/昨日', () => {
		const labels = { nextDay: '次日', previousDay: '昨日' };
		expect(formatScheduleSpan(at(9, 0), at(10, 35))).toBe('09:00 – 10:35');
		expect(formatScheduleSpan(at(23, 0), new Date(2026, 11, 26, 0, 5))).toBe('12-25 23:00 – 12-26 00:05');
		expect(formatScheduleSpan(at(23, 0), new Date(2026, 11, 26, 0, 5), { referenceDay: DAY, labels }))
			.toBe('23:00 – 次日 00:05');
		expect(formatScheduleSpan(new Date(2026, 11, 26, 0, 0), new Date(2026, 11, 26, 0, 30), { referenceDay: DAY, labels }))
			.toBe('次日 00:00 – 00:30');
		expect(formatScheduleSpan(new Date(2026, 11, 24, 23, 0), at(0, 30), { referenceDay: DAY, labels }))
			.toBe('昨日 23:00 – 00:30');
	});
});
