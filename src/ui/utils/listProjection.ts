import type { GCTask } from '../../types';
import {
	getHierarchyNode,
	getParentNode,
	type TaskHierarchyIndex,
} from '../../tasks/hierarchy/taskHierarchy';
import { computeNodeStats, type GroupStats } from '../../tasks/hierarchy/aggregate';
import { getVirtualMetadata } from '../../tasks/virtualTaskGenerator';
import { taskKey } from './taskKey';

export interface ListRow {
	task: GCTask;
	key: string;
	id: string;
	depth: number;
	index: number;
	/** Distinguishes repeated tag slots for focus and range gestures only. */
	slotKey?: string;
	context: boolean;
	warning: boolean;
	preview: boolean;
	hidden: number;
	branch: boolean;
	stats?: GroupStats;
	parent?: ListRow;
	last: boolean;
}

/** Level 1 shows the roots. Include branches hidden below a folded parent. */
export function branchLevels(branches: ListRow[]) {
	return {
		maxDepth: branches.reduce((max, row) => Math.max(max, row.depth + 1), 0),
		collapsedAt: (level: number) => new Set(branches.filter(row => row.depth >= level - 1).map(row => row.id)),
	};
}

export function matchingField(t: GCTask, search: string) {
	return [t.description, t.filePath, ...(t.tags ?? []).map((tag) => '#' + tag)].find((v) =>
		v?.toLowerCase().includes(search),
	);
}

/** 卡片内的搜索命中片段：只匹配可见的描述与标签，不把来源文件名带进任务卡片 */
export function visibleSearchHit(t: GCTask, search: string) {
	for (const value of [t.description, ...(t.tags ?? []).map((tag) => '#' + tag)]) {
		const at = value?.toLowerCase().indexOf(search) ?? -1;
		if (at >= 0) return value.slice(at, at + search.length);
	}
	return undefined;
}

export function projectList(
	index: TaskHierarchyIndex | null,
	all: GCTask[],
	filtered: GCTask[],
	query: string,
	collapsed: Set<string>,
	revealed: Set<string>,
	flat: boolean,
) {
	const q = query.trim().toLowerCase();
	const matched = filtered.filter((t) => !q || matchingField(t, q));
	const included = new Set(matched);
	const allowed = new Set(filtered);
	const children = new Map<GCTask | undefined, GCTask[]>();
	const ids = new Map<GCTask, string>();
	const warnings = new Set<GCTask>();
	const hits = new Set(matched);
	const ordered = flat ? matched : [...filtered, ...all.filter((t) => !allowed.has(t))];
	for (const t of ordered) {
		const meta = getVirtualMetadata(t);
		const node = !flat && !meta ? getHierarchyNode(index, t) : undefined;
		const parent = flat ? undefined : (meta?.sourceTask ?? getParentNode(index, t)?.task);
		const tid = node?.tid;
		const duplicate = tid && index?.duplicateTids.has(tid);
		const id = tid && !duplicate ? tid : '~' + taskKey(t);
		ids.set(t, id);
		if (
			node &&
			(duplicate ||
				node.duplicateTid ||
				node.invalidParent ||
				node.orphan ||
				node.cyclic ||
				(node.rootTask && getHierarchyNode(index, node.rootTask)?.cyclic))
		)
			warnings.add(t);
		const siblings = children.get(parent);
		if (siblings) siblings.push(t);
		else children.set(parent, [t]);
	}
	if (!flat) {
		for (const t of matched) {
			let p = getVirtualMetadata(t)?.sourceTask ?? getParentNode(index, t)?.task;
			while (p && !included.has(p)) {
				included.add(p);
				p = getParentNode(index, p)?.task;
			}
		}
	}
	const rows: ListRow[] = [];
	const branches: ListRow[] = [];
	const stack: { task: GCTask; parent?: ListRow; extra: boolean; last: boolean; skip: boolean }[] = [];
	const push = (parent?: ListRow, extra = false, skip = false) => {
		const childrenHere = children.get(parent?.task) ?? [];
		let last = true;
		for (let i = childrenHere.length - 1; i >= 0; i--) {
			const task = childrenHere[i];
			if (!included.has(task) && !(extra && (!q || allowed.has(task)))) continue;
			stack.push({ task, parent, extra, last, skip });
			last = false;
		}
	};
	push();
	while (stack.length) {
		const { task, parent, extra, last, skip } = stack.pop()!;
		const id = ids.get(task)!;
		const preview = !!getVirtualMetadata(task);
		const node = !flat && !preview ? getHierarchyNode(index, task) : undefined;
		const descendants = children.get(task) ?? [];
		const branch = descendants.length > 0;
		const show = extra || revealed.has(id);
		const hidden = branch && !show && !descendants.some((child) => included.has(child));
		const row: ListRow = {
			task,
			id,
			key: taskKey(task),
			index: rows.length,
			depth: parent ? parent.depth + 1 : 0,
			parent,
			last,
			preview,
			branch,
			context: included.has(task) && !hits.has(task),
			warning: warnings.has(task),
			hidden: 0,
			stats: node?.hasChildren ? computeNodeStats(node) : undefined,
		};
		if (!skip) rows.push(row);
		if (branch) {
			branches.push(row);
			if (hidden) {
				const todo = descendants.slice();
				while (todo.length) {
					const child = todo.pop()!;
					row.hidden++;
					for (const x of children.get(child) ?? []) todo.push(x);
				}
			}
			push(row, show, skip || collapsed.has(id));
		}
	}
	return { rows, branches, count: matched.length };
}
