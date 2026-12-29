/**
 * 甘特图行序：把「父任务 + 其子任务」作为一个整块参与现有排序。
 *
 * 输入是已经按用户排序规则排好的任务数组，输出是重排后的行序：
 *   - 顶层任务保持原排序位置
 *   - 每个顶层的子树紧跟在它下面（DFS，同一父下按原排序）
 *   - 父任务被筛选掉 / 不可渲染时，子任务提升为顶层（不消失）
 *   - 折叠的父任务不展开子行（子行完全不进结果数组，不是 display:none）
 */

import type { GCTask } from '../../types';
import {
	getParentNode,
	getTaskKey,
	type HierarchyNode,
	type TaskHierarchyIndex,
} from '../../tasks/hierarchy/taskHierarchy';

// NUL cannot occur in a Markdown task ID. Session keys never enter plugin settings.
export const sessionFoldPrefix = '\0gantt:';

export function ganttCollapseKey(node: HierarchyNode): string {
	if (node.tid) return node.tid;
	const { filePath, stableId, lineNumber, description } = node.task;
	// Stable IDs can be reused for a replacement at the same line. Reset on title change.
	return sessionFoldPrefix + JSON.stringify([filePath, stableId ?? lineNumber, description]);
}

export interface HierarchyRow {
	task: GCTask;
	/** 显示层级，0 = 顶层（父被筛掉时子任务从 0 重新计） */
	level: number;
	treeLines: boolean[];
	/** 父任务在本帧的定位键；顶层为 null */
	parentKey: string | null;
	hasChildren: boolean;
	collapsed: boolean;
}

export interface OrderOptions {
	/** 已折叠的父任务标识，含会话键 */
	collapsedTids?: ReadonlySet<string>;
}

/**
 * 重排行序。
 *
 * @param sorted 已排序的任务（保持其相对顺序）
 * @param index 层级索引（由全量任务构建）
 */
export function orderTasksWithHierarchy(
	sorted: readonly GCTask[],
	index: TaskHierarchyIndex,
	opts: OrderOptions = {}
): HierarchyRow[] {
	const rows: HierarchyRow[] = [];
	const visible = new Set(sorted);
	visitHierarchy(sorted, {
		parentOf: task => getParentNode(index, task)?.task,
		isVisible: task => visible.has(task),
		keyOf: task => {
			const node = index.byKey.get(getTaskKey(task));
			return node && ganttCollapseKey(node);
		},
	}, opts, row => rows.push(row));
	return rows;
}

interface RowSources {
	parentOf(task: GCTask): GCTask | undefined;
	isVisible(task: GCTask): boolean;
	keyOf(task: GCTask): string | null | undefined;
}

/** 按任务对象连接同一帧的行。只为有可见子行的父项建桶，避免重复拼接几十万条路径键。 */
export function visitHierarchy(
	sorted: readonly GCTask[], sources: RowSources, opts: OrderOptions, emit: (row: HierarchyRow) => void
): void {
	const children = new Map<GCTask, GCTask[]>();
	const roots: GCTask[] = [];
	for (const task of sorted) {
		if (!sources.isVisible(task)) continue;
		const parent = sources.parentOf(task);
		if (!parent || !sources.isVisible(parent)) {
			roots.push(task);
			continue;
		}
		const bucket = children.get(parent);
		if (bucket) bucket.push(task);
		else children.set(parent, [task]);
	}

	const visited = new Set<GCTask>();
	const stack: HierarchyRow[] = [];
	for (const root of roots) {
		stack.push({ task: root, level: 0, parentKey: null, treeLines: [], hasChildren: false, collapsed: false });
		while (stack.length) {
			const frame = stack.pop()!;
			if (visited.has(frame.task)) continue;
			visited.add(frame.task);
			const bucket = children.get(frame.task);
			if (!bucket) {
				emit(frame);
				continue;
			}
			frame.hasChildren = true;
			const key = sources.keyOf(frame.task);
			frame.collapsed = !!key && !!opts.collapsedTids?.has(key);
			emit(frame);
			if (frame.collapsed) continue;
			const parentKey = getTaskKey(frame.task);
			const guides = frame.treeLines.slice(-3);
			for (let i = bucket.length - 1; i >= 0; i--) {
				stack.push({
					task: bucket[i], level: frame.level + 1, parentKey,
					treeLines: [...guides, i < bucket.length - 1], hasChildren: false, collapsed: false,
				});
			}
		}
	}
}
