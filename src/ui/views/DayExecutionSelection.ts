import type { GCTask } from '../../types';
import type { DateFieldType } from '../../settings/types';
import { getEffectiveTimezoneOffset } from '../../dateUtils/timezone';
import {
	MINUTES_PER_DAY,
	getTaskInterval,
	type DaySegment,
	type DayTimelineModel,
} from './week/timelineModel';

/**
 * 日视图「当前事项与下一项」的纯函数核心（TSK-220 · R07-02）。
 *
 * 无 React、无 DOM 副作用，供 useDayExecutionSelection hook、执行面板区块与集成方调用。
 *
 * 行为规格（R07-02 / R07-A1 / R07-A7）：
 * - 今天按「当前关联的专注会话（含暂停）→ 有效手动固定 → 自动」选择。
 * - 自动从覆盖现在、未完成、未取消的时段选取，边界为开始含、结束不含。
 * - 重叠时保留仍有效的自动当前项，否则选最近开始的一项，并报告重叠。
 * - 手动固定可越过时段边界，至任务完成、取消、解除固定或本地当日结束失效。
 * - 下一项取尚未开始的最早有效时段，略过当前专注或固定事项。
 * - 时段进度限制在 0 至区间长度。取消任务不当活动项。
 * - 过去与未来不随浏览日期推导新的当前执行项（由调用方按 mode 决定是否调用）。
 */

/** 面板区块的稳定 id（注册到 dayExecutionSlots 时使用） */
export const DAY_EXECUTION_SELECTION_SLOT_ID = 'day-execution-selection';

/** 某时刻在系统本地当日已过去的分钟数（本地时分；与 dayFollowZoom / 画布同口径） */
export function minutesOfDay(date: Date): number {
	return date.getHours() * 60 + date.getMinutes();
}

/**
 * 「现在」相对选中日的分钟数（系统本地，不钳制）——桌面日视图执行判定的统一时间基准。
 *
 * 日期解析契约：任务时间由 `createDate` 以 `new Date(y,m,d,h,min)` 解析成**系统本地** Date，
 * 时间线画布按该 Date 相对选中日本地午夜的分钟绘制，现在线 / 跟随也按本地时分（D-R07-2 残余）。
 * 设置里的时区只承诺「影响今天的判定」，不改变任务时间的解析基准。
 * 所以选择器、概览、待处理、延长与重排都用这一个基准；配置时区只决定选中日是否「今天」（`todayOf`）。
 *
 * 相对选中日而不是绝对时分：选中日是配置时区的今天而系统日期已跨到次日时，值 ≥ 1440，
 * 当日时段自然全部「已过」、无当前项，与画布（本地日期不同则不画现在线）一致。
 */
export function dayMinuteOf(day: Date, now: Date): number {
	const dayStart = new Date(day);
	dayStart.setHours(0, 0, 0, 0);
	return Math.floor((now.getTime() - dayStart.getTime()) / 60000);
}

/** 本地日历日键（YYYY-MM-DD），固定只在当日有效 */
export function dayKeyOf(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

/** 两个时刻是否同一日历日（比较本地年月日，而非时间戳） */
export function isSameCalendarDay(a: Date, b: Date): boolean {
	return a.getFullYear() === b.getFullYear()
		&& a.getMonth() === b.getMonth()
		&& a.getDate() === b.getDate();
}

/**
 * 给定时刻在插件配置时区下的日历日（本地 00:00）。
 *
 * 与 DayView 的 resolveDayMode / getTodayInTimezone 同口径：选中日是否「今天」、
 * 固定是否在本地当日有效都以此为准，避免配置时区与系统时区不同时出现
 * 「视图按今天渲染、选择器却认为不是今天」。
 */
export function todayOf(now: Date = new Date()): Date {
	const offset = getEffectiveTimezoneOffset();
	const shifted = new Date(now.getTime() + offset * 60000);
	return new Date(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
}

/** 可执行时段：时间块在当日的一个分段 */
export interface DayExecutionItem {
	task: GCTask;
	/** 任务稳定身份键：优先 stableId，否则 filePath:lineNumber（与 taskKey 同口径，区分同名任务） */
	key: string;
	/** 段起点相对当日 00:00 的分钟 [0, 1440] */
	startMin: number;
	/** 段终点（≤ 1440） */
	endMin: number;
	/** 延续自前一日 */
	continuesBefore: boolean;
	/** 延续至后一日 */
	continuesAfter: boolean;
}

/** 手动固定：键 + 固定时的本地日，午夜后失效 */
export interface DayExecutionPin {
	key: string;
	dayKey: string;
}

/**
 * 专注会话关联（为 TSK-222 预留）。
 * 222 负责把专注服务的会话标识与任务稳定键关联后写入这里；
 * 本模块只按 taskKey 精确匹配，不凭标题匹配。
 */
export interface DayExecutionFocusLink {
	/** 专注服务的会话标识（Pomodoro.snapshot().active.id） */
	sessionKey: string;
	/** 关联任务的稳定键 */
	taskKey: string;
	/** 是否处于暂停；暂停仍优先于固定与自动 */
	paused: boolean;
}

/** 选择器的可变状态（由 hook 持有；纯函数只读） */
export interface DayExecutionSelectionState {
	pin?: DayExecutionPin;
	/** 最近一次自动选中的键，用于重叠时「保留仍有效的自动当前项」 */
	autoKey?: string;
	focus?: DayExecutionFocusLink;
}

/** 当前事项的来源 */
export type DayExecutionCurrentKind = 'focus' | 'pinned' | 'auto' | 'none';

/** 当前事项的解析结果 */
export interface DayExecutionCurrent {
	kind: DayExecutionCurrentKind;
	item?: DayExecutionItem;
	/** 与当前项（或若无当前项则与现在）重叠的其他活动时段 */
	overlaps: DayExecutionItem[];
	/** 重叠时段的键（便于 UI 渲染稳定 key） */
	overlapKeys: string[];
	/** 自动项是否因「仍有效」而被保留 */
	retained: boolean;
	/** 固定存在但已失效（完成/取消/解除/午夜/不在当日）——供 UI 提示并清理状态 */
	pinExpired: boolean;
	/** 专注来源时的会话标识 */
	sessionKey?: string;
	/** 解析后应写回的 autoKey（无自动项时为 undefined） */
	nextAutoKey?: string;
}

/** 时段进度 */
export interface DayExecutionProgress {
	elapsedMin: number;
	totalMin: number;
	ratio: number;
}

/**
 * 从单日时间线模型与任务全集投影出可执行时段。
 *
 * 模型是「视图筛选后」的结果；任务全集含被筛掉的时段，它们仍占用时间，
 * 重叠提示与下一项须把它们算进去（与 DayView 为忙闲条另建 availability 的做法一致）。
 * 全天任务没有时刻，不进入可执行项。
 *
 * @param day 选中日（00:00）：被筛掉的任务按自身区间与该日求交后才补回
 * @param startField 起点字段（与 buildDayTimelineModel 同源）
 * @param endField 终点字段（与 buildDayTimelineModel 同源）
 */
export function projectExecutionItems(
	model: DayTimelineModel,
	allTasks: GCTask[],
	day: Date,
	startField: DateFieldType = 'startDate',
	endField: DateFieldType = 'dueDate',
): DayExecutionItem[] {
	const dayStart = new Date(day);
	dayStart.setHours(0, 0, 0, 0);
	const dayEnd = new Date(dayStart);
	dayEnd.setDate(dayEnd.getDate() + 1);
	const seen = new Set<string>();
	const items: DayExecutionItem[] = [];
	const push = (task: GCTask, seg: { startMin: number; endMin: number; continuesBefore: boolean; continuesAfter: boolean }) => {
		const item: DayExecutionItem = {
			task, key: executionKeyOf(task),
			startMin: seg.startMin, endMin: seg.endMin,
			continuesBefore: seg.continuesBefore, continuesAfter: seg.continuesAfter,
		};
		if (seen.has(item.key)) return;
		seen.add(item.key);
		items.push(item);
	};
	for (const { block, seg } of model.blocks) push(block.task, seg);
	// 模型里没有、但全集里仍有当日时段的任务（被筛掉）：按任务自身区间与选中日求交补回
	for (const task of allTasks) {
		if (task.cancelled) continue;
		if (seen.has(executionKeyOf(task))) continue;
		const seg = intervalClippedToDay(task, dayStart, dayEnd, startField, endField);
		if (seg) push(task, seg);
	}
	return items.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
}

/** 任务稳定键：与 taskKey 同口径（stableId 优先，否则 filePath:lineNumber），区分同名任务 */
export function executionKeyOf(task: GCTask): string {
	return task.stableId ? `s:${task.stableId}` : `${task.filePath}:${task.lineNumber}`;
}

/**
 * 任务自身区间与 [dayStart, dayEndExclusive) 求交后的当日分段。
 *
 * 复用 timelineModel.getTaskInterval 的投影语义（配置起止字段、日期精度、
 * 点任务方向、倒置容错），这里只做「裁剪到当日」这一层；双 day 精度与
 * ≥24h 长区间路由到全天列表，不进入可执行时段。
 */
function intervalClippedToDay(
	task: GCTask,
	dayStart: Date,
	dayEnd: Date,
	startField: DateFieldType,
	endField: DateFieldType,
): { startMin: number; endMin: number; continuesBefore: boolean; continuesAfter: boolean } | null {
	const interval = getTaskInterval(task, startField, endField);
	if (!interval) return null;
	const durationMin = Math.round((interval.end.getTime() - interval.start.getTime()) / 60000);
	if (interval.kind === 'interval' && durationMin >= MINUTES_PER_DAY) return null;
	const s = interval.start.getTime();
	const e = interval.end.getTime();
	if (e <= dayStart.getTime() || s >= dayEnd.getTime()) return null;
	const segStart = s < dayStart.getTime() ? dayStart : interval.start;
	const segEnd = e > dayEnd.getTime() ? dayEnd : interval.end;
	return {
		startMin: Math.round((segStart.getTime() - dayStart.getTime()) / 60000),
		endMin: Math.round((segEnd.getTime() - dayStart.getTime()) / 60000),
		continuesBefore: s < dayStart.getTime(),
		continuesAfter: e > dayEnd.getTime(),
	};
}

/** 时段是否为活动项：未完成且未取消 */
export function isLiveItem(item: DayExecutionItem): boolean {
	return !item.task.completed && !item.task.cancelled;
}

/** 时段是否覆盖某分钟：开始含、结束不含 */
export function coversMinute(item: DayExecutionItem, minute: number): boolean {
	return item.startMin <= minute && minute < item.endMin;
}

/**
 * 固定是否仍有效：同一本地日、任务仍在当日时段中且未完成未取消。
 * 固定可越过时段边界，所以不检查时间覆盖。
 */
export function isPinValid(pin: DayExecutionPin, item: DayExecutionItem | undefined, todayKey: string): boolean {
	if (!item) return false;
	if (pin.dayKey !== todayKey) return false;
	return isLiveItem(item);
}

/**
 * 解析当前事项。
 *
 * @param items       当日可执行时段（含被筛掉的任务）
 * @param state       当前状态（固定、上一自动项、专注关联）
 * @param nowMin      现在的当日分钟
 * @param todayKey    现在的本地日键（固定有效期）
 */
export function resolveCurrent(
	items: DayExecutionItem[],
	state: DayExecutionSelectionState,
	nowMin: number,
	todayKey: string,
): DayExecutionCurrent {
	const byKey = new Map(items.map((i) => [i.key, i] as const));
	const live = items.filter(isLiveItem);

	// 1. 当前关联的专注会话（含暂停）
	const focusLink = state.focus;
	if (focusLink) {
		const item = byKey.get(focusLink.taskKey);
		// 只按稳定键精确匹配；关联的任务不在当日时段时不凭标题回退
		if (item && isLiveItem(item)) {
			return {
				kind: 'focus', item, sessionKey: focusLink.sessionKey,
				overlaps: live.filter((i) => i.key !== item.key && coversMinute(i, nowMin)),
				overlapKeys: live.filter((i) => i.key !== item.key && coversMinute(i, nowMin)).map((i) => i.key),
				retained: false, pinExpired: false,
			};
		}
	}

	// 2. 有效手动固定
	const pin = state.pin;
	if (pin) {
		const item = byKey.get(pin.key);
		if (isPinValid(pin, item, todayKey)) {
			const overlaps = live.filter((i) => i.key !== item!.key && coversMinute(i, nowMin));
			return {
				kind: 'pinned', item, overlaps, overlapKeys: overlaps.map((i) => i.key),
				retained: false, pinExpired: false,
			};
		}
		// 固定失效：继续按自动解析，并标记以便调用方清理
		const auto = resolveAuto(live, state.autoKey, nowMin);
		return { ...auto, pinExpired: true };
	}

	// 3. 自动
	return resolveAuto(live, state.autoKey, nowMin);
}

function resolveAuto(live: DayExecutionItem[], autoKey: string | undefined, nowMin: number): DayExecutionCurrent {
	const active = live.filter((i) => coversMinute(i, nowMin));
	if (active.length === 0) {
		return { kind: 'none', overlaps: [], overlapKeys: [], retained: false, pinExpired: false };
	}
	let chosen: DayExecutionItem | undefined;
	let retained = false;
	if (autoKey) {
		chosen = active.find((i) => i.key === autoKey);
		retained = chosen !== undefined;
	}
	if (!chosen) {
		// 最近开始的一项；同一开始时刻取结束更早者，保证确定性
		chosen = active.reduce((best, i) => (i.startMin > best.startMin || (i.startMin === best.startMin && i.endMin < best.endMin) ? i : best));
	}
	const overlaps = active.filter((i) => i.key !== chosen.key);
	return {
		kind: 'auto', item: chosen, overlaps, overlapKeys: overlaps.map((i) => i.key),
		retained, pinExpired: false, nextAutoKey: chosen.key,
	};
}

/**
 * 解析下一项：尚未开始（startMin > nowMin）的最早有效时段，略过 excludeKeys（当前专注或固定事项）。
 */
export function resolveNext(items: DayExecutionItem[], nowMin: number, excludeKeys: Set<string>): DayExecutionItem | undefined {
	return items
		.filter((i) => isLiveItem(i) && i.startMin > nowMin && !excludeKeys.has(i.key))
		.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)[0];
}

/** 时段进度：限制在 0 至区间长度 */
export function slotProgress(item: DayExecutionItem, nowMin: number): DayExecutionProgress {
	const totalMin = Math.max(0, item.endMin - item.startMin);
	const elapsedMin = Math.max(0, Math.min(nowMin - item.startMin, totalMin));
	return { elapsedMin, totalMin, ratio: totalMin === 0 ? 0 : elapsedMin / totalMin };
}

/** 距下一项开始的分钟数（已开始或无下一项返回 null） */
export function minutesUntil(item: DayExecutionItem | undefined, nowMin: number): number | null {
	if (!item || item.startMin <= nowMin) return null;
	return item.startMin - nowMin;
}

export type { DaySegment };
