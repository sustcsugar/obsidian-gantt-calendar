import { formatDate } from '../../../../dateUtils/format';
import type { ProjectIndex } from '../../../../projects/model';
import { getParentNode, type TaskHierarchyIndex } from '../../../../tasks/hierarchy/taskHierarchy';
import { getVirtualMetadata } from '../../../../tasks/virtualTaskGenerator';
import type { GCTask } from '../../../../types';
import type { ViewFilterState } from '../../../store/calendarStore';
import { branchLevels, projectList, type ListRow } from '../../../utils/listProjection';
import { compileExpression, taskExpression, type QuickDates } from './expressions';
import { queryFields, statusOf, tagText } from './fields';
import { resolveTaskSort, type TaskGroupField, type TaskQueryPreferences } from './preferences';

export interface TaskQueryInput {
	tasks: GCTask[];
	/** Candidate tasks with previews. The table must not pre-filter status, tags, scope or dates. */
	filtered?: GCTask[];
	projects: ProjectIndex;
	hierarchy: TaskHierarchyIndex | null;
	filter: ViewFilterState;
	preferences: TaskQueryPreferences;
	scope?: string;
	dates?: QuickDates;
	now?: Date;
	search?: string;
	flat?: boolean;
	collapsed?: Set<string>;
	revealed?: Set<string>;
	collapsedGroups?: ReadonlySet<string>;
}

export interface TaskQueryGroup {
	kind: 'group';
	key: string;
	field: Exclude<TaskGroupField, 'none'>;
	value: string;
	count: number;
	collapsed: boolean;
}

/** item.key is a window slot only. Always select/edit using row.key and row.task. */
export type TaskQueryItem = TaskQueryGroup | { kind: 'task'; key: string; row: ListRow };

function groupValues(task: GCTask, field: TaskQueryGroup['field'], project: (task: GCTask) => string): string[] {
	switch (field) {
		case 'priority': return [task.priority || ''];
		case 'status': return [statusOf(task)];
		case 'project': return [project(task)];
		case 'dueDate': return [task.dueDate && Number.isFinite(+task.dueDate) ? formatDate(task.dueDate) : ''];
		case 'tags': return task.tags?.map(tagText).filter(Boolean) ?? [];
	}
}

function groupRows(source: ListRow[], field: TaskGroupField, project: (task: GCTask) => string) {
	if (field === 'none') {
		const items: TaskQueryItem[] = [];
		for (const row of source) items.push({ kind: 'task', key: row.key, row });
		return () => ({ rows: source, groups: [] as TaskQueryGroup[], items });
	}
	const buckets = new Map<string, { value: string; rows: ListRow[] }>();
	for (const row of source) {
		const values = groupValues(row.task, field, project);
		if (!values.length) values.push('');
		for (const value of values) {
			const id = field === 'tags' ? value.toLowerCase() : value;
			const bucket = buckets.get(id);
			if (!bucket) buckets.set(id, { value, rows: [row] });
			else if (bucket.rows.at(-1) !== row) bucket.rows.push(row);
		}
	}
	// Map insertion order matches each group's first sorted member. Never sort a bucket again.
	return (folded?: ReadonlySet<string>) => {
		const rows: ListRow[] = [];
		const items: TaskQueryItem[] = [];
		const groups: TaskQueryGroup[] = [];
		for (const [id, bucket] of buckets) {
			const key = JSON.stringify([field, id]);
			const group: TaskQueryGroup = {
				kind: 'group', key, field, value: bucket.value, count: bucket.rows.length, collapsed: !!folded?.has(key),
			};
			groups.push(group);
			items.push(group);
			if (group.collapsed) continue;
			for (const original of bucket.rows) {
				const slotKey = field === 'tags' ? key + '/' + original.key : undefined;
				const row = { ...original, index: rows.length, slotKey };
				rows.push(row);
				items.push({ kind: 'task', key: slotKey ?? row.key, row });
			}
		}
		return { rows, groups, items };
	};
}

function withAncestors(tasks: GCTask[], hierarchy: TaskHierarchyIndex | null) {
	const included = new Set(tasks);
	for (const task of tasks) {
		let parent = getVirtualMetadata(task)?.sourceTask ?? getParentNode(hierarchy, task)?.task;
		while (parent && !included.has(parent)) {
			included.add(parent);
			parent = getParentNode(hierarchy, parent)?.task;
		}
	}
	return included;
}

/** Group folding changes only window slots, never the filtered and sorted task set. */
export function prepareTaskQuery(input: Omit<TaskQueryInput, 'collapsedGroups'>) {
	const { tasks, filtered, hierarchy, projects, preferences, filter, scope } = input;
	const { groupBy, emptyLast, emptyFirst } = preferences;
	const flat = !!input.flat || groupBy !== 'none';
	const search = input.search?.trim().toLowerCase() ?? '';
	const fields = queryFields(projects, hierarchy,input.now);
	const rules = resolveTaskSort(preferences, filter.sort);
	const compare = fields.compare(rules, emptyLast, emptyFirst);
	const expression = taskExpression(preferences, filter, input.dates, scope);
	const predicate = compileExpression(expression,fields.condition);
	const source = filtered ?? tasks;
	const allowed = predicate ? source.filter(predicate) : source;
	const hits = search ? allowed.filter(task => fields.matchesSearch(task, search)) : allowed;
	const collapsed = input.collapsed ?? new Set<string>();
	const revealed = input.revealed ?? new Set<string>();
	let ordered: GCTask[];
	let all = tasks;
	let context: Set<GCTask> | undefined;
	if (flat || hits === tasks) ordered = hits.slice();
	else {
		// Sort context parents with matching siblings before the shared DFS builds branch paths.
		const included = withAncestors(hits, hierarchy);
		if (included.size !== hits.length) {
			context = new Set(included);
			for (const task of hits) context.delete(task);
		}
		// Keep the source order on ties even when an ancestor is filtered out.
		ordered = [];
		for (const task of tasks) if (included.delete(task)) ordered.push(task);
		for (const task of included) ordered.push(task);
		// Never reveal a different project or tasks excluded by the search's base filters.
		if (search || predicate) all = allowed === hits ? ordered : [...withAncestors(allowed, hierarchy)];
		if (revealed.size && rules.length && all !== ordered) all = [...all].sort(compare);
	}
	if (rules.length) ordered.sort(compare);
	const { rows, branches } = projectList(hierarchy, all, ordered, '', collapsed, revealed, flat);
	if (!flat && (context || revealed.size)) {
		const eligible = revealed.size ? new Set(allowed) : undefined;
		const mark = (row: ListRow) => {
			if (context?.has(row.task) || (eligible && !eligible.has(row.task))) row.context = true;
		};
		rows.forEach(mark);
		branches.forEach(mark);
	}
	const visible = groupRows(rows, groupBy, fields.project);
	// Flat rows have no branch IDs. Resolve them only when the user opens List mode,
	// reusing the same filtered hits, ancestors and previews without sorting again.
	function treeLevels() {
		if (!flat || groupBy !== 'none') return branchLevels(branches);
		const candidates = search || predicate ? [...withAncestors(allowed, hierarchy)] : tasks;
		return branchLevels(projectList(hierarchy, candidates, hits, '', collapsed, revealed, false).branches);
	}
	return (collapsedGroups?: ReadonlySet<string>) => ({
		...visible(collapsedGroups),
		branches, count: hits.length, rules, flat, expression, treeLevels,
	});
}

export function runTaskQuery(input: TaskQueryInput) {
	return prepareTaskQuery(input)(input.collapsedGroups);
}
