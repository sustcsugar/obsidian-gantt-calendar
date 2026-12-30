/**
 * 任务数据适配器
 * 将插件的 GCTask 格式转换为 甘特图格式
 */

import type { GCTask } from '../../types';
import { getTaskDateField } from '../../types';
import { buildIntervalTimeLabel } from '../../ui/views/week/timelineModel';
import type { GanttChartTask, DateFieldType } from '../types';
import type { StatusFilterState } from '../../types';
import { ganttCollapseKey, visitHierarchy } from './hierarchyOrder';
import { getHierarchyNode, getParentNode, getAncestorChain, type TaskHierarchyIndex } from '../../tasks/hierarchy/taskHierarchy';
import { getVirtualMetadata } from '../../tasks/virtualTaskGenerator';
import { i18n } from '../../i18n/i18n';
import { scheduleEnvelope, summarizeLeaves, computeNodeStats, type LeafSummary } from '../../tasks/hierarchy/aggregate';

function validDate(value?: Date): Date | undefined {
	return value && Number.isFinite(value.getTime()) ? value : undefined;
}

/**
 * 任务数据适配器
 */
export class TaskDataAdapter {
	/**
	 * 转换单个任务为 甘特图格式
	 *
	 * @param task - 原始任务对象
	 * @param startField - 开始时间字段
	 * @param endField - 结束时间字段
	 * @returns 甘特图任务对象，如果缺少必要字段则返回 null
	 */
	static toGanttChartTask(
		task: GCTask,
		startField: DateFieldType,
		endField: DateFieldType,
		id?: string,
		summary?: LeafSummary,
		keepContext = false
	): GanttChartTask | null {
		const ownStart = validDate(getTaskDateField(task, startField));
		const ownEnd = validDate(getTaskDateField(task, endField));
		const fallback = !ownStart && !summary?.earliestLeafStart ? this.resolveStartCandidate(task, startField) : null;
		const timedEnd = task.datePrecision?.[endField] === 'time';
		const invalidPlan = ownStart && ownEnd && ownStart > ownEnd &&
			(ownStart.toDateString() !== ownEnd.toDateString() || (timedEnd && task.datePrecision?.[startField] === 'time'));
		const { start: startDate, end: endDate, startDerived, endDerived, startFromEnd, endFromStart } =
			scheduleEnvelope(ownStart ?? fallback?.date, ownEnd, invalidPlan ? undefined : summary, timedEnd);
		const startSourceField = startFromEnd ? endField : fallback?.field ?? startField;
		const endSourceField = endFromStart ? startField : endField;
		if ((!startDate || !endDate) && !keepContext) return null;
		const start = startDate ? this.formatDate(startDate) : '';
		const end = endDate ? this.formatDate(endDate) : '';
		const noBarReason = !start || !end ? 'unscheduled' : invalidPlan || start > end ? 'conflict' : undefined;
		const createdDate = validDate(task.createdDate);
		const leadStart = !summary && createdDate && startDate && createdDate < startDate
			? this.formatDate(createdDate) : undefined;

		const preview = getVirtualMetadata(task);
		const sourceTask = preview?.sourceTask ?? task;
		const sourceId = id ?? this.generateTaskId(sourceTask);
		return {
			id: preview ? sourceId + '@' + preview.occurrenceDate.getTime() : sourceId,
			isVirtual: Boolean(preview),
			name: task.description || i18n.t('gantt.untitledTask'),
			timeLabel: startDate && endDate && !noBarReason ? buildIntervalTimeLabel(
				startDate, endDate,
				startDerived ? !!summary?.startTimed : task.datePrecision?.[startSourceField] === 'time',
				endDerived ? !!summary?.endTimed : task.datePrecision?.[endSourceField] === 'time'
			) : undefined,
			start,
			end,
			noBarReason,
			startDerived, endDerived,
			plannedStart: summary && ownStart ? this.formatDate(ownStart) : undefined,
			plannedEnd: summary && ownEnd ? this.formatDate(ownEnd) : undefined,
			leadStart,
			startSourceField,
			endSourceField,
			sourceTask,
			checkboxSymbol: task.checkboxSymbol,
			progress: this.calculateProgress(task),

			// 保存原始任务信息，避免后续查找
			completed: task.completed,
			cancelled: task.cancelled,
			filePath: task.filePath,
			fileName: task.fileName,
			lineNumber: task.lineNumber,

			// 完整任务信息（用于更新时保留原始数据）
			content: task.content,
			description: task.description,
			tags: task.tags,
			priority: task.priority,
			format: task.format,
			status: task.status,
			createdDate: task.createdDate,
			startDate: task.startDate,
			scheduledDate: task.scheduledDate,
			dueDate: task.dueDate,
			cancelledDate: task.cancelledDate,
			completionDate: task.completionDate,
			repeat: task.repeat,
			datePrecision: task.datePrecision,
			metadataFields: task.metadataFields,
		};
	}

	/**
	 * 批量转换任务列表
	 *
	 * @param tasks - 原始任务列表
	 * @param startField - 开始时间字段
	 * @param endField - 结束时间字段
	 * @returns 甘特图任务数组
	 */
	static toGanttChartTasks(
		tasks: GCTask[],
		startField: DateFieldType,
		endField: DateFieldType
	): GanttChartTask[] {
		// Uniqueness must be decided over tasks that pass field validation, so convert first,
		// then append an occurrence suffix only when a duplicate id appears (e.g. recurring
		// virtual instances). Regular tasks keep a fully stable id across inserts/sorts.
		const results: GanttChartTask[] = [];
		const seenIds = new Map<string, number>();
		for (const task of tasks) {
			const converted = this.toGanttChartTask(task, startField, endField);
			if (!converted) continue;

			const occurrence = (seenIds.get(converted.id) ?? 0) + 1;
			seenIds.set(converted.id, occurrence);
			if (occurrence > 1) {
				converted.id = `${converted.id}#${occurrence}`;
			}
			results.push(converted);
		}
		return results;
	}

	/**
	 * 解析任务的有效开始日期（配置字段优先，再走两个受支持的回退字段）。
	 *
	 * 返回实际命中的字段，供 timeLabel 判断时刻精度；全部缺失时返回 null。
	 */
	private static resolveStartCandidate(
		task: GCTask,
		startField: DateFieldType
	): { date: Date; field: DateFieldType } | null {
		const candidates: DateFieldType[] = startField === 'createdDate'
			? [startField, 'startDate']
			: startField === 'startDate'
				? [startField, 'createdDate']
				: [startField, 'createdDate', 'startDate'];

		for (const candidate of candidates) {
			const value = getTaskDateField(task, candidate);
			if (value && !isNaN(value.getTime())) {
				return { date: value, field: candidate };
			}
		}
		return null;
	}

	/**
	 * 层级批量转换：父子整块排序 + 聚合日期/进度注入。
	 *
	 * 与 toGanttChartTasks 的区别：
	 * - 行序按「父 + 子树」整块重排（visitHierarchy）
	 * - 父行的日期/进度由子任务聚合，范围覆盖自身计划和后代
	 * - 父行即使自身没有日期，只要子任务能推出范围也能渲染
	 * - 行上带 level / isAggregate / childProgress / collapsed
	 */
	static toGanttChartTasksHierarchical(
		tasks: GCTask[],
		startField: DateFieldType,
		endField: DateFieldType,
		index: TaskHierarchyIndex,
		opts: { collapsedTids?: ReadonlySet<string> } = {}
	): GanttChartTask[] {
		const selected = new Set(tasks);
		const visible = new Map<GCTask, GanttChartTask>();
		const paths = new Map<GCTask, () => string[]>();
		const summaries = summarizeLeaves(index.roots,
			(task) => this.resolveStartCandidate(task, startField)?.date,
			(task) => validDate(getTaskDateField(task, endField)),
			(task) => validDate(getTaskDateField(task, startField)),
			(task, side) => !!task.datePrecision && task.datePrecision[side === 'end' ? endField :
				this.resolveStartCandidate(task, startField)?.field ?? startField] === 'time'
		);

		// 子先父后。仅当存在可展示直接子行时，才保留无排期的父行。
		for (const [node, summary] of summaries) {
			if (!selected.has(node.task)) continue;
			let hiddenByFilter = 0;
			let hiddenByDate = 0;
			for (const child of node.children) {
				if (visible.has(child.task)) continue;
				if (!selected.has(child.task)) hiddenByFilter++;
				else hiddenByDate++;
			}
			const keep = node.children.length > hiddenByFilter + hiddenByDate;
			const gantt = this.toGanttChartTask(node.task, startField, endField, undefined,
				node.hasChildren ? summary : undefined, keep);
			if (!gantt) continue;
			gantt.tid = node.tid ?? undefined;
			if (node.hasChildren) gantt.collapseKey = ganttCollapseKey(node);
			const parent = getParentNode(index, node.task);
			if (parent) {
				gantt.parentTask = parent.task;
				let path = paths.get(parent.task);
				if (!path) {
					path = () => getAncestorChain(index, parent).reverse().map(n => n.task.description);
					paths.set(parent.task, path);
				}
				gantt.getAncestorNames = path;
			}
			if (node.orphan) gantt.hierarchyIssue = i18n.t('taskCard.parentMissing');
			else if (node.cyclic) gantt.hierarchyIssue = i18n.t('gantt.cyclicRelation');
			else if (node.invalidParent) gantt.hierarchyIssue = i18n.t('taskHierarchy.repeatParentRejected');
			else if (node.duplicateTid || (node.tid && index.duplicateTids.has(node.tid))) {
				gantt.hierarchyIssue = i18n.t('gantt.duplicateIdentity');
			}
			if (node.hasChildren) {
				gantt.isAggregate = true;
				gantt.progress = computeNodeStats(node).progress;
				gantt.childProgress = { done: summary.leafDone, total: summary.leafTotal };
				gantt.cancelledLeaves = summary.cancelledLeaves;
				gantt.hiddenByFilter = hiddenByFilter;
				gantt.hiddenByDate = hiddenByDate;
				if (summary.earliestLeafStart) gantt.earliestLeafStart = this.formatDate(summary.earliestLeafStart);
				if (summary.latestLeafEnd) gantt.latestLeafEnd = this.formatDate(summary.latestLeafEnd);
			}
			visible.set(node.task, gantt);
			selected.delete(node.task);
		}
		// 虚拟预览和远程任务不在真实关系树中。
		for (const task of selected) {
			const gantt = this.toGanttChartTask(task, startField, endField);
			if (gantt) visible.set(task, gantt);
		}

		const seenIds = new Map<string, number>();
		const result: GanttChartTask[] = [];
		visitHierarchy(tasks, {
			parentOf: task => visible.get(task)?.parentTask,
			isVisible: task => visible.has(task),
			keyOf: task => visible.get(task)?.collapseKey,
		}, opts, row => {
			const gantt = visible.get(row.task)!;
			const occurrence = (seenIds.get(gantt.id) ?? 0) + 1;
			seenIds.set(gantt.id, occurrence);
			if (occurrence > 1) gantt.id += '#' + occurrence;
			gantt.level = row.level;
			gantt.treeLines = row.treeLines;
			gantt.hasChildren = row.hasChildren;
			gantt.collapsed = row.collapsed;
			gantt.parentHidden = Boolean(gantt.parentTask && !row.parentKey);
			if (row.parentKey && gantt.parentTask) gantt.parentId = visible.get(gantt.parentTask)?.id;
			result.push(gantt);
		});
		return result;
	}

	/** 折叠只投影已排序的可展示行，不重复生成日期和祖先信息。 */
	static projectExpandedRows(rows: GanttChartTask[], collapsed: ReadonlySet<string>): GanttChartTask[] {
		if (!collapsed.size) return rows;
		const result: GanttChartTask[] = [];
		let hiddenBelow = Infinity;
		for (const row of rows) {
			const depth = row.level ?? 0;
			if (depth > hiddenBelow) continue;
			const key = row.collapseKey ?? row.tid;
			if (row.hasChildren && key && collapsed.has(key)) {
				result.push({ ...row, collapsed: true });
				hiddenBelow = depth;
			} else {
				result.push(row);
				hiddenBelow = Infinity;
			}
		}
		return result;
	}

	/**
	 * 生成唯一任务ID
	 *
	 * 格式: `{fileName}-{lineNumber}-{pathHash}`
	 *
	 * @param task - 原始任务对象
	 * @returns 唯一任务ID
	 */
	private static generateTaskId(task: GCTask): string {
		// 优先用稳定身份：行号漂移后甘特的 data-task-bar 仍指向同一条任务，
		// 增量更新才不会把"整段下移"误判成"全部删除 + 全部新增"。
		if (task.stableId) {
			return `s-${task.stableId}`;
		}
		// 移除文件扩展名并替换特殊字符
		const sanitizedName = task.fileName.replace(/\.md$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
		// Same-named files in different folders are disambiguated by a short path hash
		const pathHash = this.hashString(task.filePath);
		return `${sanitizedName}-${task.lineNumber}-${pathHash}`;
	}

	/**
	 * Deterministic string hash (djb2 variant, base36 output).
	 * Only used to build a short stable path fingerprint; not cryptographic.
	 */
	private static hashString(input: string): string {
		let hash = 5381;
		for (let i = 0; i < input.length; i++) {
			hash = ((hash << 5) + hash + input.charCodeAt(i)) | 0;
		}
		return (hash >>> 0).toString(36);
	}

	/**
	 * 格式化日期为 YYYY-MM-DD
	 *
	 * @param date - 日期对象
	 * @returns 格式化的日期字符串
	 */
	private static formatDate(date: Date): string {
		const year = date.getFullYear();
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const day = String(date.getDate()).padStart(2, '0');
		return `${year}-${month}-${day}`;
	}

	/**
	 * 计算任务进度百分比
	 *
	 * @param task - 任务对象
	 * @returns 进度百分比 (0-100)
	 */
	private static calculateProgress(task: GCTask): number {
		if (task.completed) return 100;
		if (task.cancelled) return 0;

		// 可根据更多条件计算进度
		return 0;
	}

	/**
	 * 应用筛选条件到任务列表
	 *
	 * @param tasks - 原始任务列表
	 * @param statusFilter - 状态筛选条件
	 * @param selectedTags - 选中的标签列表
	 * @param tagOperator - 标签组合方式 (AND/OR/NOT)
	 * @param hierarchy - 仅层级甘特提供，平铺模式按任务自身筛选
	 * @returns 筛选后的任务列表
	 */
	static applyFilters(
		tasks: GCTask[],
		statusFilter: StatusFilterState,
		selectedTags: string[] = [],
		tagOperator: 'AND' | 'OR' | 'NOT' = 'OR',
		hierarchy?: TaskHierarchyIndex | null
	): GCTask[] {
		let filtered = tasks;

		const { selectedStatuses } = statusFilter;
		if (selectedStatuses.length > 0) {
			filtered = filtered.filter(TaskDataAdapter.statusPredicate(selectedStatuses, hierarchy));
		}

		// 标签筛选（大小写不敏感匹配）
		if (selectedTags.length > 0) {
			// 将选中的标签转换为小写，用于大小写不敏感匹配
			const selectedTagsLower = selectedTags.map(tag => tag.toLowerCase());

			filtered = filtered.filter(task => {
				// 对于没有标签的任务
				if (!task.tags || task.tags.length === 0) {
					if (tagOperator === 'NOT') {
						return true;  // NOT 模式：保留没有标签的任务
					} else {
						return false;  // AND/OR 模式：过滤掉没有标签的任务
					}
				}

				// 将任务标签转换为小写用于匹配
				const taskTagsLower = task.tags.map(tag => tag.toLowerCase());

				if (tagOperator === 'AND') {
					return selectedTagsLower.every(tag => taskTagsLower.includes(tag));
				} else if (tagOperator === 'OR') {
					return selectedTagsLower.some(tag => taskTagsLower.includes(tag));
				} else {
					// NOT: 排除包含任一选中标签的任务
					return !selectedTagsLower.some(tag => taskTagsLower.includes(tag));
				}
			});
		}

		return filtered;
	}

	/**
	 * 根据时间颗粒度调整日期（仅支持周视图）
	 *
	 * @param date - 原始日期
	 * @returns 调整后的日期
	 */
	static adjustDateByGranularity(date: Date): Date {
		const adjusted = new Date(date);
		// 按天对齐
		adjusted.setHours(0, 0, 0, 0);
		return adjusted;
	}

	/**
	 * 推断任务状态（当任务没有明确的 status 字段时）
	 */
	/** Apply root completion semantics inside a status clause, never ahead of an OR group. */
	static statusPredicate(selectedStatuses: string[], hierarchy?: TaskHierarchyIndex | null) {
		const hideDone = hierarchy && !selectedStatuses.includes('done');
		return (task:GCTask) => {
			const taskStatus = task.status || TaskDataAdapter.getInferredStatus(task);
			if (hideDone) {
				const root = getHierarchyNode(hierarchy, task)?.rootTask;
				if (root && root !== task) {
					// 已完成的根项隐藏整组，防止待办子项被提升到顶层。
					if (root.completed || root.status === 'done') return false;
					// 已勾选子孙跟随未完成的根项。其余状态和标签仍逐项匹配。
					if (taskStatus === 'done' && !root.cancelled) {
						return selectedStatuses.includes(root.status || TaskDataAdapter.getInferredStatus(root));
					}
				}
			}
			return selectedStatuses.includes(taskStatus);
		};
	}

	private static getInferredStatus(task: GCTask): string {
		if (task.completed) return 'done';
		if (task.cancelled) return 'canceled';
		return 'todo';
	}
}
