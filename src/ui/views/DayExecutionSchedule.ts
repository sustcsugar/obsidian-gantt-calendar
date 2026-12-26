import type { GCTask } from '../../types';
import { getTaskDateField } from '../../types';
import type { DateFieldType } from '../../settings/types';
import { isVirtualTask } from '../../tasks/virtualTaskGenerator';
import { dayKeyOf, todayOf } from './DayExecutionSelection';
import {
	buildDayTimelineModel,
	getTaskInterval,
	formatMinutes,
	MINUTES_PER_DAY,
	type TimeBlock,
} from './week/timelineModel';

/**
 * TSK-221 · R07-04 / R07-05 · 已过时段与延长 / 重排（纯逻辑，无副作用）。
 *
 * 本模块只负责「算」：待处理判定、预览（拟写回的起止）、冲突检测、可写性保护，
 * 以及生成与 DayTimelineCanvas 拖放 / 缩放**同一套语义**的写回载荷
 * （区间任务只写结束字段、点任务双写升级为区间、精度标记、
 * 未配置为端点时绝不新增 scheduledDate，跨日调整保留 day/time 精度与次日边界）。
 * 真正落盘由 DayExecutionScheduleCommit 完成；界面由 DayExecutionSchedulePanel 渲染。
 *
 * 与宿主 / React / DOM 完全解耦，可独立用合成笔记验证。
 */

/** 延长时长的候选（分钟）。原型示例值 15 / 30 / 60。 */
export const EXTENSION_CHOICES: readonly number[] = [15, 30, 60] as const;
/** 默认延长时长（分钟）：R07-A3 示例为 15。 */
export const DEFAULT_EXTENSION_MINUTES = 15;
/** 单日分钟上限。 */
export const MAX_SCHEDULE_MINUTES = MINUTES_PER_DAY;
/**
 * 调整后结束允许的最晚日期窗口：选中日 D 的次日（D+1）24:00，即 D+2 00:00。
 * 延长按 max(now, 原结束) + 时长 计算，重排按原时长整段移动；两者都可跨入次日
 * （例如 23:50 延长 15 分钟 → 次日 00:05），但最晚只到次日结束。
 * 这给「午夜延长」定了明确边界：超过即拒绝并以 midnight 文案提示，不半写。
 */
export const MAX_SCHEDULE_WINDOW_END_DAYS = 2;
/** 重排默认起点的取整粒度（分钟），与画布精调步长一致。 */
export const RESCHEDULE_SNAP_MINUTES = 5;

/** 预览被拒绝的原因（供文案映射，枚举值保持稳定） */
export const ScheduleRejectReason = {
	/** 结束越过允许范围（最晚为选中日次日 24:00） */
	Midnight: 'midnight',
	/** 周期虚拟实例，只读 */
	Virtual: 'virtual',
	/** 入参非法（时长非正、起点早于现在、无可延长的时刻端点等） */
	Invalid: 'invalid',
} as const;
export type ScheduleRejectReason = (typeof ScheduleRejectReason)[keyof typeof ScheduleRejectReason];

/** 计算所需的只读上下文 */
export interface ScheduleContext {
	/** 选中日期（00:00） */
	day: Date;
	/** 当前时间（由调用方注入，便于测试与固定时钟） */
	now: Date;
	startField: DateFieldType;
	endField: DateFieldType;
	/** 任务全集（不含已取消；含被视图筛选掉的任务，冲突检测需要「隐藏的会议仍占用时间」） */
	tasks: GCTask[];
}

/** 与拟调整区间重叠的其他占用时段 */
export interface ScheduleConflict {
	task: GCTask;
	start: Date;
	end: Date;
}

/** 预览生成时任务的原始字段，用于识别「预览后笔记被改动」（含字段缺失与精度变化） */
export interface ScheduleOriginalFields {
	start?: Date;
	end?: Date;
	startPrecision?: 'day' | 'time';
	endPrecision?: 'day' | 'time';
}

/** 预览：拟写回的起止、冲突列表与写回载荷。`end` 为闭区间语义之外的半开终点。 */
export interface ScheduleProposal {
	/** 'extend' 保留原起点只改结束；'reschedule' 整段移动 */
	kind: 'extend' | 'reschedule';
	task: GCTask;
	/** 原起点（任务原区间的真实投影；用于展示「原时段」） */
	originalStart: Date;
	/** 原结束 */
	originalEnd: Date;
	/** 生成预览时的任务区间（真实投影，用于过期判定） */
	originalIntervalStart: Date;
	originalIntervalEnd: Date;
	/** 生成预览时的原字段值、缺失状态与精度（用于过期判定） */
	originalFields: ScheduleOriginalFields;
	/** 生成预览时使用的起止字段（自定义字段配置下的写回与比对依据） */
	startField: DateFieldType;
	endField: DateFieldType;
	start: Date;
	end: Date;
	/** 与拟调整区间重叠的其他占用时段（边界相接不算） */
	conflicts: ScheduleConflict[];
	/** 交给 updateTaskProperties 的字段更新 */
	updates: Partial<Record<DateFieldType, Date>>;
	/** 精度补丁：只标记本次实际写入的字段，其余沿用任务原精度 */
	precision: Partial<Record<DateFieldType, 'day' | 'time'>>;
	/** 稳定键：起止 + 冲突任务身份，用于「显式确认后才提交」的二次确认判定 */
	key: string;
	/** 预览生成时刻的时钟（提交时据此判断预览是否过期） */
	now: Date;
}

/** 待处理项：今天已结束且未完成、未取消的时段 */
export interface PendingSlot {
	block: TimeBlock;
	/** 时段标签（同日起止为 HH:mm – HH:mm；跨日带日期，避免歧义） */
	timeLabel: string;
	/** 结束已过去的分钟数（>= 0） */
	overdueMin: number;
}

/** 待处理模型 */
export interface DayScheduleModel {
	/** 今天已过且未完成 / 未取消的时段，按结束时间升序（最先过期的在前） */
	pending: PendingSlot[];
	/** 是否为「今天」（过去 / 未来不推导待处理，R07-08） */
	isToday: boolean;
}

/** 本地日历日相等（不看时刻）；用于同一挂钟日内的起止标签与起点校验 */
export function isSameCalendarDay(a: Date, b: Date): boolean {
	return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** 当日 00:00 */
function startOfDay(d: Date): Date {
	const r = new Date(d);
	r.setHours(0, 0, 0, 0);
	return r;
}

/** 截到分钟（写回字段的格式是 yyyy-MM-dd HH:mm，预览与写回必须一致） */
function floorMinute(d: Date): Date {
	const r = new Date(d);
	r.setSeconds(0, 0);
	return r;
}

/** 两个本地日历日相差的天数（to 相对 from） */
function calendarDayDiff(from: Date, to: Date): number {
	const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
	const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
	return Math.round((b - a) / 86400000);
}

/** 允许的最晚结束：选中日 D 的次日 24:00（D+2 00:00） */
function allowedEndOfDay(day: Date): Date {
	const end = startOfDay(day);
	end.setDate(end.getDate() + MAX_SCHEDULE_WINDOW_END_DAYS);
	return end;
}

/** 任务是否被视为「不活动」：已完成或已取消 */
function isInactive(task: GCTask): boolean {
	return task.completed === true || task.cancelled === true;
}

/**
 * 构建待处理模型（R07-04）。
 *
 * 复用 buildDayTimelineModel，使待处理判定与画布的时间块投影完全一致
 * （同一套 getTaskInterval 语义：区间 / 点 / 跨日裁剪）。只有「今天」才有待处理；
 * 过去是回顾、未来是预览，不随浏览日期推导（R07-08）。
 */
export function buildDayScheduleModel(ctx: ScheduleContext): DayScheduleModel {
	// 「今天」按配置时区判定，与 DayView.resolveDayMode / 选择器同口径（D-R07-2）
	const isToday = dayKeyOf(ctx.day) === dayKeyOf(todayOf(ctx.now));
	if (!isToday) return { pending: [], isToday: false };
	const model = buildDayTimelineModel(ctx.tasks, ctx.day, ctx.startField, ctx.endField);
	const pending: PendingSlot[] = [];
	for (const { block } of model.blocks) {
		if (isInactive(block.task)) continue;
		// 用真实结束时刻（而非裁剪后的段）判断是否已过；结束含 = 已过（结束不含口径）。
		// 任务时间与「现在」都是 createDate 解析出的系统本地 Date，绝对时间戳比较即同一基准
		// （日期解析契约，见 DayExecutionSelection.dayMinuteOf），不引入配置时区偏移。
		if (block.end.getTime() > ctx.now.getTime()) continue;
		const overdueMin = Math.max(0, Math.round((ctx.now.getTime() - block.end.getTime()) / 60000));
		pending.push({
			block,
			timeLabel: formatScheduleSpan(block.start, block.end),
			overdueMin,
		});
	}
	// 最先过期的在前；同一结束时刻按起点
	pending.sort((a, b) => a.block.end.getTime() - b.block.end.getTime() || a.block.start.getTime() - b.block.start.getTime());
	return { pending, isToday: true };
}

/**
 * 半开区间相交：[aStart, aEnd) 与 [bStart, bEnd)。边界相接返回 false。
 */
export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
	return aStart < bEnd && bStart < aEnd;
}

/**
 * 找出与 [start, end) 重叠的其他占用时段。
 * 按区间实际跨过的每个日历日取时间网格块（与画布一致，跨日调整也能看到次日占用），
 * 排除自身、已完成、已取消；全天 / ≥24h 长区间没有时刻网格块，不构成时段冲突。
 */
export function findScheduleConflicts(
	self: GCTask,
	start: Date,
	end: Date,
	ctx: ScheduleContext,
): ScheduleConflict[] {
	const s = start.getTime();
	const e = end.getTime();
	if (!(e > s)) return [];
	const conflicts = new Map<string, ScheduleConflict>();
	const day = startOfDay(start);
	while (day.getTime() < e) {
		const model = buildDayTimelineModel(ctx.tasks, day, ctx.startField, ctx.endField);
		for (const { block } of model.blocks) {
			const t = block.task;
			if (t === self || isInactive(t)) continue;
			// 同一任务的重复投影按文件:行号视为同一事项：周期实例与本体同文件同行，
			// 一方是虚拟实例时另一方就是同一周期任务在别的日期的出现，不是别的占用
			// （D-R07-4：原条件只在双方都不是虚拟实例时才排除，恰好把注释描述的情况漏掉）
			if (t.filePath === self.filePath && t.lineNumber === self.lineNumber) continue;
			if (!intervalsOverlap(s, e, block.start.getTime(), block.end.getTime())) continue;
			// 跨日区间会在两个日模型里各出现一次；按任务与真实起止去重
			const key = `${t.filePath}:${t.lineNumber}:${block.start.getTime()}:${block.end.getTime()}`;
			if (conflicts.has(key)) continue;
			conflicts.set(key, { task: t, start: new Date(block.start), end: new Date(block.end) });
		}
		day.setDate(day.getDate() + 1);
	}
	const list = [...conflicts.values()];
	// 稳定顺序：起点、标题
	list.sort((a, b) => a.start.getTime() - b.start.getTime() || a.task.description.localeCompare(b.task.description));
	return list;
}

/** 稳定键：用于判定「用户确认的正是当前这份预览」 */
function proposalKey(self: GCTask, start: Date, end: Date, conflicts: ScheduleConflict[]): string {
	const id = (t: GCTask) => `${t.filePath}:${t.lineNumber}`;
	return [id(self), start.getTime(), end.getTime(), ...conflicts.map((c) => id(c.task))].join('/');
}

/**
 * propose* 的统一返回：可辨识联合。
 * 通过校验 → { proposal }；被拒绝 → { proposal: null, reason }（便于界面按原因给文案）。
 */
export type ProposalResult = { proposal: ScheduleProposal } | { proposal: null; reason: ScheduleRejectReason };
const REJECT_CACHE: Record<ScheduleRejectReason, { proposal: null; reason: ScheduleRejectReason }> = {
	midnight: { proposal: null, reason: 'midnight' },
	virtual: { proposal: null, reason: 'virtual' },
	invalid: { proposal: null, reason: 'invalid' },
};
/** 把内部组装结果包装成统一返回 */
function finish(result: ScheduleProposal | { proposal: null; reason: ScheduleRejectReason }): ProposalResult {
	return 'proposal' in result ? result : { proposal: result };
}

/** 内部：根据原区间与新起止组装预览（含写回载荷） */
function assemble(
	kind: ScheduleProposal['kind'],
	task: GCTask,
	interval: NonNullable<ReturnType<typeof getTaskInterval>>,
	candidateStart: Date,
	candidateEnd: Date,
	ctx: ScheduleContext,
): ScheduleProposal | { proposal: null; reason: ScheduleRejectReason } {
	const newStart = floorMinute(candidateStart);
	const newEnd = floorMinute(candidateEnd);
	// 允许跨入次日，但最晚结束为选中日次日的 24:00（D+2 00:00）；超过即拒绝并提示
	if (newEnd.getTime() > allowedEndOfDay(ctx.day).getTime()) return REJECT_CACHE.midnight;
	if (!(newEnd.getTime() > newStart.getTime())) return REJECT_CACHE.invalid;

	const startVal = getTaskDateField(task, ctx.startField);
	const endVal = getTaskDateField(task, ctx.endField);
	const updates: Partial<Record<DateFieldType, Date>> = {};
	const precision: Partial<Record<DateFieldType, 'day' | 'time'>> = {};
	let effectiveStart = newStart;
	let effectiveEnd = newEnd;

	if (interval.kind === 'point') {
		// 点任务：延长 / 重排都升级为区间任务，双写起止（与画布 resize、整块拖动同语义）
		updates[ctx.startField] = newStart;
		updates[ctx.endField] = newEnd;
		precision[ctx.startField] = 'time';
		precision[ctx.endField] = 'time';
	} else if (kind === 'extend') {
		// 区间任务延长：保留原起点，只改结束
		updates[ctx.endField] = newEnd;
		precision[ctx.endField] = 'time';
		effectiveStart = interval.start;
	} else {
		// 区间任务重排：整段移动。保留两端原有精度规则（与 commitBlockMove 一致）：
		// 原端点是 day 精度则写回该日的 00:00，而不是把全天端点强制改成时刻。
		const startIsTime = task.datePrecision?.[ctx.startField] === 'time';
		const endIsTime = task.datePrecision?.[ctx.endField] === 'time';
		updates[ctx.startField] = startIsTime ? newStart : startOfDay(newStart);
		updates[ctx.endField] = endIsTime ? newEnd : startOfDay(newEnd);
		precision[ctx.startField] = startIsTime ? 'time' : 'day';
		precision[ctx.endField] = endIsTime ? 'time' : 'day';
		// 预览、冲突与确认键都以实际写回值为准（day 精度端点写回该日 00:00）
		effectiveStart = updates[ctx.startField]!;
		effectiveEnd = updates[ctx.endField]!;
		if (!(effectiveEnd.getTime() > effectiveStart.getTime())) return REJECT_CACHE.invalid;
	}
	// 计划日期保护：updates 只含配置的起止字段；仅当 scheduledDate 不是配置端点时才确保不动它
	if (ctx.startField !== 'scheduledDate' && ctx.endField !== 'scheduledDate') {
		delete (updates as Record<string, unknown>).scheduledDate;
	}

	// 延长：冲突按「实际扩展区间」（原结束 → 新结束，含原结束到当前的间隔）；
	// 重排：冲突按实际写回的整段新区间。
	const conflictStart = kind === 'extend' ? interval.end : effectiveStart;
	const conflicts = findScheduleConflicts(task, conflictStart, effectiveEnd, ctx);
	const originalFields: ScheduleOriginalFields = {
		start: startVal ? new Date(startVal) : undefined,
		end: endVal ? new Date(endVal) : undefined,
		startPrecision: task.datePrecision?.[ctx.startField],
		endPrecision: task.datePrecision?.[ctx.endField],
	};

	return {
		kind,
		task,
		originalStart: new Date(interval.start),
		originalEnd: new Date(interval.end),
		originalIntervalStart: new Date(interval.start),
		originalIntervalEnd: new Date(interval.end),
		originalFields,
		startField: ctx.startField,
		endField: ctx.endField,
		start: effectiveStart,
		end: effectiveEnd,
		conflicts,
		updates,
		precision,
		key: proposalKey(task, effectiveStart, effectiveEnd, conflicts),
		now: new Date(ctx.now),
	};
}

/** 可写性前置检查：虚拟实例只读、任务必须有时间网格里的区间 */
function guard(task: GCTask, ctx: ScheduleContext): ScheduleRejectReason | null {
	if (isVirtualTask(task)) return ScheduleRejectReason.Virtual;
	if (isInactive(task)) return ScheduleRejectReason.Invalid;
	if (!getTaskInterval(task, ctx.startField, ctx.endField)) return ScheduleRejectReason.Invalid;
	return null;
}

/** 分钟数 → 日期（当日 + 分钟，可到次日 00:00） */
export function minutesToDate(day: Date, minutes: number): Date {
	const d = startOfDay(day);
	d.setMinutes(d.getMinutes() + minutes);
	return d;
}

/** 向上取整到 step 分钟 */
export function ceilToStep(minutes: number, step: number): number {
	return Math.ceil(minutes / step) * step;
}

/**
 * 重排默认起点（分钟）：按当前时间（含秒/毫秒）向上取整到 5 分钟。
 * 例如 10:20:00 → 10:20；10:20:30 → 10:25。上限为 23:59（24:00 不是合法的当日开始时刻）。
 * 「当前时间」取系统本地时分：任务时间由 createDate 解析成系统本地 Date，
 * 默认起点要与时间轴上任务时间的落点同基准（日期解析契约，见 DayExecutionSelection.dayMinuteOf）。
 */
export function rescheduleStartMinutesFromNow(now: Date): number {
	const seconds = (now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
	const stepSeconds = RESCHEDULE_SNAP_MINUTES * 60;
	const rounded = Math.ceil(seconds / stepSeconds) * RESCHEDULE_SNAP_MINUTES;
	return Math.min(rounded, MAX_SCHEDULE_MINUTES - 1);
}

/**
 * 延长（R07-04）：保留原起点，新结束 = max(当前时间, 原结束) + 延长时长。
 * 冲突按「实际扩展区间」检测：从原结束到新结束（含原结束到当前的间隔）。
 * 当前时间与写回字段都按分钟精度处理（秒被截去），保证预览与落盘一致。
 */
export function proposeExtension(
	task: GCTask,
	extendMin: number,
	ctx: ScheduleContext,
): ProposalResult {
	const blocked = guard(task, ctx);
	if (blocked) return { ...REJECT_CACHE[blocked] };
	if (!Number.isFinite(extendMin) || extendMin <= 0 || !Number.isInteger(extendMin)) return { ...REJECT_CACHE.invalid };
	const interval = getTaskInterval(task, ctx.startField, ctx.endField);
	// guard 已确认任务有时间网格区间；此处仅收窄类型
	if (!interval) return { ...REJECT_CACHE.invalid };

	// 原结束：区间任务取真实结束；点任务取推算结束（锚 + 默认时长）。
	// 基准 = max(现在, 原结束)：两者都是系统本地 Date，绝对时间戳比较即同一基准（日期解析契约）。
	const base = new Date(Math.max(floorMinute(ctx.now).getTime(), floorMinute(interval.end).getTime()));
	const newEnd = new Date(base.getTime() + extendMin * 60000);
	return finish(assemble('extend', task, interval, interval.start, newEnd, ctx));
}

/**
 * 重排（R07-04）：整段移动到新起点，保留原时长；未指定起点时默认为「现在」向上取整到 5 分钟。
 * 冲突按新整段区间检测。提交前展示拟写回的起止。
 */
export function proposeReschedule(
	task: GCTask,
	ctx: ScheduleContext,
	newStart?: Date,
	durationMin?: number,
): ProposalResult {
	const blocked = guard(task, ctx);
	if (blocked) return { ...REJECT_CACHE[blocked] };
	const interval = getTaskInterval(task, ctx.startField, ctx.endField);
	if (!interval) return { ...REJECT_CACHE.invalid };

	const duration = durationMin ?? Math.round((interval.end.getTime() - interval.start.getTime()) / 60000);
	if (!Number.isFinite(duration) || duration <= 0) return { ...REJECT_CACHE.invalid };

	let start: Date;
	if (newStart) {
		start = floorMinute(newStart);
	} else {
		// 默认起点不早于现在（含秒），且落在当日可表示的最后时刻
		start = minutesToDate(ctx.day, rescheduleStartMinutesFromNow(ctx.now));
	}
	if (start.getTime() < ctx.now.getTime()) return { ...REJECT_CACHE.invalid };
	if (!isSameCalendarDay(start, ctx.day)) return { ...REJECT_CACHE.invalid };
	const end = new Date(start.getTime() + duration * 60000);
	return finish(assemble('reschedule', task, interval, start, end, ctx));
}

export interface ScheduleSpanFormatOptions {
	/** 相对哪一天显示「次日 / 昨日」等标签；缺省时同日显示 HH:mm，跨日显示两侧日期 */
	referenceDay?: Date;
	/** 跨日词的本地化文案；未提供时退回到 MM-DD */
	labels?: { nextDay?: string; previousDay?: string };
}

/**
 * 「HH:mm – HH:mm」标签。
 * - 同日起止：HH:mm – HH:mm（若相对参照日不在同一天，前缀一个日标签）；
 * - 跨日且提供 referenceDay：按相对日给出「次日 / 昨日」或 MM-DD 前缀；
 * - 跨日且未提供 referenceDay：两侧都带 MM-DD，避免歧义。
 */
export function formatScheduleSpan(start: Date, end: Date, options: ScheduleSpanFormatOptions = {}): string {
	const minuteText = (d: Date) => formatMinutes(d.getHours() * 60 + d.getMinutes());
	const dateText = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	const sameDay = isSameCalendarDay(start, end);
	if (sameDay && !options.referenceDay) return `${minuteText(start)} – ${minuteText(end)}`;
	if (!options.referenceDay) return `${dateText(start)} ${minuteText(start)} – ${dateText(end)} ${minuteText(end)}`;
	const ref = options.referenceDay;
	const tag = (d: Date) => {
		const diff = calendarDayDiff(ref, d);
		if (diff === 0) return '';
		if (diff === 1 && options.labels?.nextDay) return options.labels.nextDay;
		if (diff === -1 && options.labels?.previousDay) return options.labels.previousDay;
		return dateText(d);
	};
	const startTag = tag(start);
	if (sameDay) {
		// 同一天只需要一个日标签（如「次日 00:00 – 00:30」），避免两端重复
		return startTag
			? `${startTag} ${minuteText(start)} – ${minuteText(end)}`
			: `${minuteText(start)} – ${minuteText(end)}`;
	}
	const endTag = tag(end);
	const startLabel = startTag ? `${startTag} ${minuteText(start)}` : minuteText(start);
	const endLabel = endTag ? `${endTag} ${minuteText(end)}` : minuteText(end);
	return `${startLabel} – ${endLabel}`;
}

/** 「n 分钟」标签（由调用方按语言拼文案，这里只给数字） */
export function formatDurationMin(min: number): number {
	return Math.max(0, Math.round(min));
}

/**
 * 预览是否仍然有效：任务在笔记里的起止、字段存在性、缺失状态与精度都与生成预览时一致。
 * 不依赖 DOM；提交前在写锁内读取最新任务后比对。
 * 仅比较投影区间不够：点任务与跨日精度变化可能得到相同的投影时刻，却已不是同一份排程。
 */
export function isProposalCurrent(proposal: ScheduleProposal, latest: GCTask, ctx: ScheduleContext): boolean {
	if (ctx.startField !== proposal.startField || ctx.endField !== proposal.endField) return false;
	if (isInactive(latest)) return false;
	const latestInterval = getTaskInterval(latest, ctx.startField, ctx.endField);
	if (!latestInterval) return false;
	if (latestInterval.start.getTime() !== proposal.originalIntervalStart.getTime()) return false;
	if (latestInterval.end.getTime() !== proposal.originalIntervalEnd.getTime()) return false;
	const latestStart = getTaskDateField(latest, ctx.startField);
	const latestEnd = getTaskDateField(latest, ctx.endField);
	if ((latestStart?.getTime()) !== (proposal.originalFields.start?.getTime())) return false;
	if ((latestEnd?.getTime()) !== (proposal.originalFields.end?.getTime())) return false;
	if ((latest.datePrecision?.[ctx.startField]) !== proposal.originalFields.startPrecision) return false;
	if ((latest.datePrecision?.[ctx.endField]) !== proposal.originalFields.endPrecision) return false;
	return true;
}

/** 从 "HH:mm" 文本解析分钟数；非法返回 NaN（不使用正则字面量，遵守项目静态规则） */
export function parseClockMinutes(value: string): number {
	const parts = value.split(':');
	if (parts.length !== 2) return NaN;
	const h = Number(parts[0]);
	const m = Number(parts[1]);
	if (!Number.isInteger(h) || !Number.isInteger(m)) return NaN;
	if (h < 0 || h > 24 || m < 0 || m > 59) return NaN;
	const total = h * 60 + m;
	if (total > MAX_SCHEDULE_MINUTES) return NaN;
	return total;
}

/** 分钟数 → "HH:mm"（1440 → "24:00"） */
export function formatClockMinutes(total: number): string {
	return formatMinutes(total);
}
