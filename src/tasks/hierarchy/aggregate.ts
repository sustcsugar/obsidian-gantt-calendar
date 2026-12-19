/**
 * 任务分组的聚合计算（纯函数）。
 *
 * 进度：等权 —— 已完成叶子数 / 叶子总数，递归到最底层任务计数，
 *       避免「孙子任务被算两次」。取消任务计入分母、不计入分子。
 * 时间：显示范围覆盖自身计划和有效后代。计划本身保留供原文编辑。
 */

import type { GCTask } from '../../types';
import type { DateFieldType } from '../../settings/types';
import type { HierarchyNode, TaskHierarchyIndex } from './taskHierarchy';

export interface GroupStats {
	leafTotal: number;
	leafDone: number;
	/** 0-100，向下取整 */
	progress: number;
	hasChildren: boolean;
}

// 节点属于一代只读索引。悬浮显示复用本代统计，旧代随索引被回收。
const groupStats = new WeakMap<HierarchyNode, GroupStats>();

export interface AggregateDates {
	start?: Date;
	end?: Date;
	/** 该侧是否由子任务推导而来（UI 需要标注来源） */
	startDerived: boolean;
	endDerived: boolean;
	startFromEnd?: boolean;
	endFromStart?: boolean;
}

export interface LeafSummary {
	leafTotal: number;
	leafDone: number;
	cancelledLeaves: number;
	earliestLeafStart?: Date;
	latestLeafEnd?: Date;
	startTimed?: boolean;
	endTimed?: boolean;
}

/** 逆序折叠森林，结果按子先父后排列。日期含中间层计划，进度只计叶子。 */
export function summarizeLeaves(
	roots: readonly HierarchyNode[],
	getStart?: (task: GCTask) => Date | undefined,
	getEnd?: (task: GCTask) => Date | undefined,
	getPlanStart = getStart,
	isTimed?: (task: GCTask, side: 'start' | 'end') => boolean
): Map<HierarchyNode, LeafSummary> {
	const nodes = [...roots];
	for (const node of nodes) {
		for (const child of node.children) nodes.push(child);
	}
	const result = new Map<HierarchyNode, LeafSummary>();
	for (const node of nodes.reverse()) {
		if (!node.hasChildren) {
			const task = node.task;
			result.set(node, {
				leafTotal: 1,
				leafDone: task.completed && !task.cancelled ? 1 : 0,
				cancelledLeaves: task.cancelled ? 1 : 0,
				earliestLeafStart: getStart?.(task),
				latestLeafEnd: getEnd?.(task),
				startTimed: isTimed?.(task, 'start'),
				endTimed: isTimed?.(task, 'end'),
			});
			continue;
		}
		const sum: LeafSummary = { leafTotal: 0, leafDone: 0, cancelledLeaves: 0 };
		for (const child of node.children) {
			const part = result.get(child);
			if (!part) continue;
			sum.leafTotal += part.leafTotal;
			sum.leafDone += part.leafDone;
			sum.cancelledLeaves += part.cancelledLeaves;
			const plannedStart = child.hasChildren ? getPlanStart?.(child.task) : undefined;
			const plannedEnd = child.hasChildren ? getEnd?.(child.task) : undefined;
			const invalid = plannedStart && plannedEnd && plannedStart > plannedEnd &&
				(plannedStart.toDateString() !== plannedEnd.toDateString() || (isTimed?.(child.task, 'start') && isTimed?.(child.task, 'end')));
			const bounds = child.hasChildren && !invalid
				? scheduleEnvelope(plannedStart, plannedEnd, part, isTimed?.(child.task, 'end'))
				: undefined;
			const start = bounds?.start ?? part.earliestLeafStart;
			const end = bounds?.end ?? part.latestLeafEnd;
			const startTimed = bounds && !bounds.startDerived ? isTimed?.(child.task, bounds.startFromEnd ? 'end' : 'start') : part.startTimed;
			const endTimed = bounds && !bounds.endDerived ? isTimed?.(child.task, bounds.endFromStart ? 'start' : 'end') : part.endTimed;
			if (start && end && start > end && (start.toDateString() !== end.toDateString() || (startTimed && endTimed))) continue;
			if (start && (!sum.earliestLeafStart || start < sum.earliestLeafStart)) {
				sum.earliestLeafStart = start;
				sum.startTimed = startTimed;
			}
			if (end && (!sum.latestLeafEnd || endsLater(end, endTimed, sum.latestLeafEnd, sum.endTimed))) {
				sum.latestLeafEnd = end;
				sum.endTimed = endTimed;
			}
		}
		result.set(node, sum);
		groupStats.set(node, toGroupStats(sum, true));
	}
	return result;
}

function endsLater(a: Date, timedA: boolean | undefined, b: Date, timedB: boolean | undefined): boolean {
	if (a.getDate() !== b.getDate() || a.getMonth() !== b.getMonth() || a.getFullYear() !== b.getFullYear()) return a > b;
	// 同一天的全天截止包含当天所有时刻。
	if (!timedA || !timedB) return !timedA && !!timedB;
	return a > b;
}

export function scheduleEnvelope(ownStart?: Date, ownEnd?: Date, children?: LeafSummary, endTimed?: boolean): AggregateDates {
	const first = children?.earliestLeafStart;
	const last = children?.latestLeafEnd;
	// 只有一个计划日期且完全落在后代区间外时，仍让摘要覆盖该计划点。
	if (first && last && first <= last) {
		if (ownStart && !ownEnd && ownStart > last && (children?.endTimed || ownStart.toDateString() !== last.toDateString())) {
			return { start: first, end: ownStart, startDerived: true, endDerived: false, endFromStart: true };
		}
		if (ownEnd && !ownStart && ownEnd < first && (endTimed || ownEnd.toDateString() !== first.toDateString())) {
			return { start: ownEnd, end: last, startDerived: false, endDerived: true, startFromEnd: true };
		}
	}
	const startDerived = Boolean(first && (!ownStart || first < ownStart));
	const endDerived = Boolean(last && (!ownEnd || endsLater(last, children?.endTimed, ownEnd, endTimed)));
	return { start: startDerived ? first : ownStart, end: endDerived ? last : ownEnd, startDerived, endDerived };
}

export function toGroupStats(summary: LeafSummary, hasChildren: boolean): GroupStats {
	const { leafTotal, leafDone } = summary;
	return { leafTotal, leafDone, progress: leafTotal ? Math.floor(100 * leafDone / leafTotal) : 0, hasChildren };
}

/** 父任务自身的完成状态仅用于勾选，不参与分组统计。 */
export function computeGroupStats(index: TaskHierarchyIndex, tid: string): GroupStats {
	const node = index.byTid.get(tid);
	if (!node) {
		return { leafTotal: 0, leafDone: 0, progress: 0, hasChildren: false };
	}
	return computeNodeStats(node);
}

/** 按节点直接算（调用方已持有节点时少一次查找） */
export function computeNodeStats(node: HierarchyNode): GroupStats {
	const cached = groupStats.get(node);
	if (cached) return cached;
	const summary = summarizeLeaves([node]).get(node);
	return summary ? (groupStats.get(node) ?? toGroupStats(summary, node.hasChildren))
		: { leafTotal: 0, leafDone: 0, progress: 0, hasChildren: node.hasChildren };
}

/**
 * 分组时间范围。
 *
 * @param getField 解析某任务某日期字段的有效值（由甘特适配器提供回退链）
 */
export function computeAggregateDates(
	index: TaskHierarchyIndex,
	tid: string,
	getField: (task: GCTask, field: DateFieldType) => Date | undefined,
	startField: DateFieldType,
	endField: DateFieldType
): AggregateDates {
	const node = index.byTid.get(tid);
	if (!node) return { startDerived: false, endDerived: false };
	return computeNodeAggregateDates(node, getField, startField, endField);
}

export function computeNodeAggregateDates(
	node: HierarchyNode,
	getField: (task: GCTask, field: DateFieldType) => Date | undefined,
	startField: DateFieldType,
	endField: DateFieldType,
	/** 可选：解析父任务自身显式日期（默认与 getField 相同）。用于甘特的 start 回退链区分。 */
	getExplicitField: (task: GCTask, field: DateFieldType) => Date | undefined = getField
): AggregateDates {
	const explicitStart = getExplicitField(node.task, startField);
	const explicitEnd = getExplicitField(node.task, endField);

	if (!node.hasChildren) {
		return { start: explicitStart, end: explicitEnd, startDerived: false, endDerived: false };
	}

	const summary = summarizeLeaves([node],
		(task) => getField(task, startField),
		(task) => getField(task, endField),
		(task) => getExplicitField(task, startField),
		(task, side) => task.datePrecision?.[side === 'start' ? startField : endField] === 'time'
	).get(node);
	return scheduleEnvelope(explicitStart, explicitEnd, summary, node.task.datePrecision?.[endField] === 'time');
}
