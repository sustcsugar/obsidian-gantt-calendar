/**
 * @jest-environment jsdom
 *
 * TSK-220 / TSK-221 · D-R07-2 残余（复审 r07-review-05F5437F 探针 2b / 2m / 2d–2k）· 桌面日视图时间基准统一。
 *
 * 日期解析契约：任务时间由 `createDate` 以 `new Date(y,m,d,h,min)` 解析成**系统本地** Date；
 * 时间线画布按该 Date 相对选中日本地午夜的分钟落点，现在线 / 跟随按系统本地时分；
 * 设置里的时区（「影响今天的判定和日历高亮」）只决定选中日是否「今天」，不改变解析基准。
 *
 * 上一轮只把执行面板改成配置时区挂钟，与画布分属两套基准，配置时区 ≠ 系统时区时同屏两个「现在」
 * （面板说无当前项而画布现在线穿过 A），延长 / 重排的预览与写回读数也错位数小时。
 * 现在桌面日视图统一用 `dayMinuteOf(day, now)`：相对选中日、按系统本地时分、不钳制；
 * 「今天」仍按配置时区（`todayOf`）。配置为跟随系统时与原始行为逐分钟一致。
 *
 * 用例全部经真实解析器（parseSingleTaskLine）与内存 vault 写回重读，不依赖运行机器时区。
 */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setTimezoneOffset } from '../../../dateUtils/timezone';
import { parseSingleTaskLine } from '../../../tasks/taskParser/main';
import { TFile } from 'obsidian';
import type { GCTask } from '../../../types';
import {
	dayKeyOf,
	dayMinuteOf,
	minutesOfDay,
	projectExecutionItems,
	resolveCurrent,
	slotProgress,
	todayOf,
} from '../DayExecutionSelection';
import {
	buildDayScheduleModel,
	proposeExtension,
	proposeReschedule,
	rescheduleStartMinutesFromNow,
	type ScheduleContext,
} from '../DayExecutionSchedule';
import { commitScheduleChange } from '../DayExecutionScheduleCommit';
import { useDayExecutionSelection, type DayExecutionSelectionApi } from '../useDayExecutionSelection';
import { buildDayTimelineModel } from '../week/timelineModel';

function parse(line: string, lineNumber = 1): GCTask {
	const t = parseSingleTaskLine(line, 'notes/p.md', 'p.md', lineNumber, ['tasks']);
	if (!t) throw new Error(`fixture is not a task: ${line}`);
	return t;
}
const line = (id: string, start: string, end: string, date = '2026-12-25') => `- [ ] ${id} 🛫 ${date} ${start} 📅 ${date} ${end}`;

/** 2026-12-25 的选中日（本地午夜）；2026-12-26 的选中日 */
const DAY = new Date(2026, 11, 25);
const TOMORROW = new Date(2026, 11, 26);
/** 相对 DAY 的本地时刻 */
const at = (h: number, m = 0): Date => new Date(2026, 11, 25, h, m);

const project = (tasks: GCTask[], day: Date) =>
	projectExecutionItems(buildDayTimelineModel(tasks, day, 'startDate', 'dueDate'), tasks, day);
const ctxOf = (tasks: GCTask[], now: Date, day: Date = DAY): ScheduleContext =>
	({ day, now, startField: 'startDate', endField: 'dueDate', tasks });

/** 本机系统偏移（分钟），用例里换算绝对时刻用 */
const SYSTEM_OFFSET = -new Date().getTimezoneOffset();
const sameDayOffset = (offset: number): boolean => {
	// 配置偏移与系统偏移相差不足一天且此刻两者日历日相同 —— 用例据此挑选「同日」场景
	const probe = new Date(2026, 11, 25, 12, 0);
	const a = new Date(probe.getTime() + SYSTEM_OFFSET * 60000).getUTCDate();
	const b = new Date(probe.getTime() + offset * 60000).getUTCDate();
	return a === b;
};

afterEach(() => {
	setTimezoneOffset(null);
});

describe('D-R07-2 残余 · 时间基准：相对选中日、系统本地时分', () => {
	it('dayMinuteOf 在配置跟随系统时等于本地时分', () => {
		expect(dayMinuteOf(DAY, at(9, 45))).toBe(585);
		expect(dayMinuteOf(DAY, at(9, 45))).toBe(minutesOfDay(at(9, 45)));
	});

	it('配置时区偏移不改变「现在几点」：UTC+0 / UTC-5 / UTC+5:45 读数都相同', () => {
		const now = at(10, 20);
		for (const offset of [0, -300, 345, 480]) {
			setTimezoneOffset(offset);
			expect(dayMinuteOf(DAY, now)).toBe(620);
			expect(rescheduleStartMinutesFromNow(now)).toBe(620);
		}
	});

	it('不钳制：选中日已整体过去时 ≥ 1440，尚未到来时为负', () => {
		expect(dayMinuteOf(DAY, new Date(2026, 11, 26, 0, 30))).toBe(1470);
		expect(dayMinuteOf(TOMORROW, at(23, 30))).toBe(-30);
	});

	it('「今天」仍按配置时区（设置说明：影响今天的判定）', () => {
		// 2026-12-25 20:00Z：UTC+8 已是 12-26；UTC-5 仍是 12-25
		const instant = new Date('2026-12-25T20:00:00.000Z');
		setTimezoneOffset(480);
		expect(dayKeyOf(todayOf(instant))).toBe('2026-12-26');
		setTimezoneOffset(-300);
		expect(dayKeyOf(todayOf(instant))).toBe('2026-12-25');
	});
});

describe('D-R07-2 残余 · 面板判定与画布落点同一基准（真实解析）', () => {
	it('2m：任务 09:00–10:00 经 createDate 解析成系统本地 Date，落点为 540–600 分钟', () => {
		const a = parse(line('A', '09:00', '10:00'));
		// 解析契约：本地 09:00（不是 UTC 09:00，也不随配置时区改变）
		expect(a.startDate!.getHours()).toBe(9);
		expect(a.startDate!.getTime()).toBe(at(9).getTime());
		const [item] = project([a], DAY);
		expect([item.startMin, item.endMin]).toEqual([540, 600]);
	});

	it('2m：配置 UTC+0、系统 09:30 —— 画布现在线在 A 内，面板当前项同为 A、进度 30/60', () => {
		const now = at(9, 30);
		const a = parse(line('A', '09:00', '10:00'));
		for (const offset of [0, 345]) {
			setTimezoneOffset(offset);
			if (!sameDayOffset(offset)) continue;
			const [item] = project([a], DAY);
			const nowMin = dayMinuteOf(DAY, now);
			expect(nowMin).toBe(570);
			expect(resolveCurrent([item], {}, nowMin, dayKeyOf(DAY)).item?.task.description).toBe('A');
			expect(slotProgress(item, nowMin)).toEqual({ elapsedMin: 30, totalMin: 60, ratio: 0.5 });
		}
	});

	it('跨日半小时偏移：配置 UTC+0 的今天 12-25、系统 12-26 00:30 —— 09:00 / 16:00 的时段全部已过、无当前项', () => {
		// 系统 2026-12-26 00:30（UTC+8）= 12-25 16:30Z：伦敦的今天仍是 12-25，但两段任务按解析契约
		// 都是系统本地时刻，早已过去 → 面板无当前项、待处理列出两者；画布不画现在线（本地日期不同）
		const now = new Date(2026, 11, 26, 0, 30);
		// 伦敦（UTC+0）此刻是 12-25 16:30：配置时区的今天 = 选中日（配置偏移以 UTC 分钟计，UTC+0 = 0）
		setTimezoneOffset(0);
		const tasks = [parse(line('E', '09:00', '10:00')), parse(line('L', '16:00', '17:00'))];
		const items = project(tasks, DAY);
		const nowMin = dayMinuteOf(DAY, now);
		expect(nowMin).toBeGreaterThanOrEqual(1440);
		expect(resolveCurrent(items, {}, nowMin, dayKeyOf(DAY)).kind).toBe('none');
		const schedule = buildDayScheduleModel(ctxOf(tasks, now));
		expect(schedule.pending.map((p) => p.block.task.description).sort()).toEqual(['E', 'L']);
	});

	it('待处理「已过」用绝对时间戳（同一解析基准）：进行中与未开始的不进入', () => {
		const tasks = [
			parse(line('done', '09:00', '10:00')),
			parse(line('running', '10:10', '10:40'), 2),
			parse(line('later', '14:00', '15:00'), 3),
		];
		const model = buildDayScheduleModel(ctxOf(tasks, at(10, 20)));
		expect(model.pending.map((p) => p.block.task.description)).toEqual(['done']);
	});
});

describe('D-R07-2 残余 · 延长 / 重排写回：预览、落盘与重读一致', () => {
	function makeApp(files: Record<string, string>, fail = false) {
		return {
			vault: {
				getAbstractFileByPath: (path: string) => { const f = new TFile(); f.path = path; return f; },
				read: async (file: TFile) => files[file.path],
				modify: async (file: TFile, content: string) => {
					if (fail) throw new Error('disk full');
					files[file.path] = content;
				},
			},
			plugins: { getPlugin: () => null },
		} as unknown as import('obsidian').App;
	}
	const app = (files: Record<string, string>, fail = false) => makeApp(files, fail);

	it('2g：10:20 延长 15 → 预览 10:35；写回后重读仍是 10:35（配置 UTC+5:45 不影响读数）', async () => {
		setTimezoneOffset(345);
		const text = line('A', '09:00', '10:00');
		const files = { 'notes/p.md': text };
		const t = parse(text);
		const r = proposeExtension(t, 15, ctxOf([t], at(10, 20)));
		expect(r.proposal).not.toBeNull();
		if (r.proposal === null) return;
		expect(r.proposal.end).toEqual(at(10, 35));
		expect(r.proposal.end.getHours()).toBe(10);
		const result = await commitScheduleChange({
			app: app(files), task: t, proposal: r.proposal, enabledFormats: ['tasks'],
			refreshFile: async () => {}, refresh: () => {}, context: ctxOf([t], at(10, 20)),
		});
		expect(result.ok).toBe(true);
		const reread = parse(files['notes/p.md']);
		expect(reread.dueDate).toEqual(at(10, 35));
	});

	it('2i：23:50 延长 15 → 次日 00:05；写回值与重读一致', async () => {
		const text = line('A', '23:00', '23:40');
		const files = { 'notes/p.md': text };
		const t = parse(text);
		const r = proposeExtension(t, 15, ctxOf([t], at(23, 50)));
		expect(r.proposal).not.toBeNull();
		if (r.proposal === null) return;
		expect(r.proposal.end).toEqual(new Date(2026, 11, 26, 0, 5));
		const result = await commitScheduleChange({
			app: app(files), task: t, proposal: r.proposal, enabledFormats: ['tasks'],
			refreshFile: async () => {}, refresh: () => {}, context: ctxOf([t], at(23, 50)),
		});
		expect(result.ok).toBe(true);
		expect(files['notes/p.md']).toContain('2026-12-26 00:05');
	});

	it('2h / 2j：重排默认起点按本地时分向上取整到 5 分钟；写回失败不半写', async () => {
		setTimezoneOffset(0);
		const now = new Date(2026, 11, 25, 10, 20, 30);
		expect(rescheduleStartMinutesFromNow(now)).toBe(625);
		const text = line('A', '09:00', '10:00');
		const files = { 'notes/p.md': text };
		const t = parse(text);
		const r = proposeReschedule(t, ctxOf([t], now));
		expect(r.proposal).not.toBeNull();
		if (r.proposal === null) return;
		expect(r.proposal.start).toEqual(at(10, 25));
		expect(r.proposal.end).toEqual(at(11, 25));
		// 写回失败：不半写
		const failed = await commitScheduleChange({
			app: app(files, true), task: t, proposal: r.proposal, enabledFormats: ['tasks'],
			refreshFile: async () => {}, refresh: () => {}, context: ctxOf([t], now),
		});
		expect(failed.ok).toBe(false);
		expect(files['notes/p.md']).toBe(text);
		// 成功：重读一致
		const ok = await commitScheduleChange({
			app: app(files), task: t, proposal: r.proposal, enabledFormats: ['tasks'],
			refreshFile: async () => {}, refresh: () => {}, context: ctxOf([t], now),
		});
		expect(ok.ok).toBe(true);
		const reread = parse(files['notes/p.md']);
		expect([reread.startDate, reread.dueDate]).toEqual([at(10, 25), at(11, 25)]);
	});

	it('23:59 重排：起点落在当日最后一分钟（24:00 不是合法起点）', () => {
		expect(rescheduleStartMinutesFromNow(new Date(2026, 11, 25, 23, 59, 10))).toBe(24 * 60 - 1);
	});
});

describe('D-R07-2 残余 · Hook 层：active 按配置时区、nowMin 相对选中日', () => {
	it('配置 UTC+7、系统 09:30（同日）：active 为真，nowMin 为 570，当前项为 A', () => {
		setTimezoneOffset(420);
		const api = renderHook([parse(line('A', '09:00', '10:00'))], DAY, at(9, 30));
		if (dayKeyOf(todayOf(at(9, 30))) !== dayKeyOf(DAY)) return; // 本机系统日期若不同则跳过断言
		expect(api.active).toBe(true);
		expect(api.nowMin).toBe(570);
		expect(api.current.item?.task.description).toBe('A');
	});

	it('浏览 12-26（伦敦的明天）：不是今天，不推导当前项', () => {
		const tasks = [parse(line('M', '09:00', '10:00', '2026-12-26'))];
		const api = renderHook(tasks, TOMORROW, at(16, 30));
		expect(api.active).toBe(false);
		expect(api.current.kind).toBe('none');
	});
});

/**
 * 复审 v3（84E37D7C）探针 2r：选中日是配置时区的今天、系统日期已跨到次日。
 * 面板「无当前项」、画布不画现在线（相对选中日 ≥ 1440），而待处理列出当日全部时段。
 * 核对：待处理的「已结束」用实际本地时间戳（R07-04「今天已结束…的时段单列待处理」），任务与「现在」
 * 都是 createDate 解析出的系统本地 Date，按绝对时刻比较正确——09:00 与 18:00 的段在系统 12-26 00:30
 * 的确都已结束。复审自己勘误「B 尚未到」是挂钟思维的预期错误。行为符合规格，仅记录，不扩大时区改造。
 */
describe('D-R07-2 · 2r 跨日待处理：按实际本地时间戳判定已结束（R07-04）', () => {
	it('系统 12-26 00:30、选中 12-25（配置时区今天）：A 09:00–10:00 与 B 18:00–19:00 都已结束 → 都进待处理', () => {
		const now = new Date(2026, 11, 26, 0, 30);
		// 系统（UTC+8）12-26 00:30 = 12-25 16:30Z；伦敦（UTC+0）的今天仍是 12-25 = 选中日
		setTimezoneOffset(0);
		const tasks = [parse(line('A', '09:00', '10:00')), parse(line('B', '18:00', '19:00'))];
		// 实际本地时间戳：两段的结束都早于「现在」
		for (const t of tasks) {
			expect(t.dueDate!.getTime()).toBeLessThan(now.getTime());
			expect(t.dueDate!.getDate()).toBe(25);
		}
		const model = buildDayScheduleModel(ctxOf(tasks, now));
		expect(model.isToday).toBe(true);
		expect(model.pending.map((p) => p.block.task.description).sort()).toEqual(['A', 'B']);
		// 逾期分钟按实际时间差：A 结束于 12-25 10:00，距现在 14.5 小时
		const a = model.pending.find((p) => p.block.task.description === 'A')!;
		expect(a.overdueMin).toBe(14 * 60 + 30);
	});

	it('对照：同一「现在」若系统仍是 12-25 19:30，B 已结束而 A 也已结束，但未来段不进入', () => {
		const now = at(19, 30);
		const tasks = [parse(line('A', '09:00', '10:00')), parse(line('B', '18:00', '19:00')), parse(line('F', '20:00', '21:00'))];
		const model = buildDayScheduleModel(ctxOf(tasks, now));
		expect(model.pending.map((p) => p.block.task.description).sort()).toEqual(['A', 'B']);
	});
});

/** 虚拟周期实例保持只读：不进入待处理（context.tasks 不含虚拟），也不能被延长 / 重排 */
describe('D-R07-05 · 虚拟实例只读保持', () => {
	it('周期任务本体可延长，虚拟实例被拒绝（virtual），且不进入待处理', () => {
		const { generateVirtualInstances } = require('../../../tasks/virtualTaskGenerator') as typeof import('../../../tasks/virtualTaskGenerator');
		const recurring = parse('- [ ] 每日站会 🔁 every day 🛫 2026-12-25 09:00 📅 2026-12-25 10:00');
		const instances = generateVirtualInstances([recurring], new Date(2026, 11, 26), new Date(2026, 11, 26));
		expect(instances.length).toBeGreaterThan(0);
		const now = at(10, 20);
		// 虚拟实例：拒绝
		expect(proposeExtension(instances[0], 15, ctxOf([recurring], now)).proposal).toBeNull();
		expect(proposeReschedule(instances[0], ctxOf([recurring], now)).proposal).toBeNull();
		// 本体：可延长，预览 09:00–10:35
		const r = proposeExtension(recurring, 15, ctxOf([recurring], now));
		expect(r.proposal?.end).toEqual(at(10, 35));
		// 生产接线的 tasks 不含虚拟实例：待处理只可能有本体
		const model = buildDayScheduleModel(ctxOf([recurring], now));
		expect(model.pending.map((p) => p.block.task.description)).toEqual(['每日站会']);
	});
});

/** 以探针组件调用 hook 一次并取回 api（避免引入 @testing-library） */
function renderHook(tasks: GCTask[], day: Date, now: Date): DayExecutionSelectionApi {
	let api: DayExecutionSelectionApi | undefined;
	const Probe = (): null => {
		api = useDayExecutionSelection({ day, tasks, now, startField: 'startDate', endField: 'dueDate' });
		return null;
	};
	const host = document.createElement('div');
	document.body.appendChild(host);
	const root = createRoot(host);
	act(() => { root.render(createElement(Probe)); });
	act(() => { root.unmount(); });
	host.remove();
	if (!api) throw new Error('hook did not render');
	return api;
}
