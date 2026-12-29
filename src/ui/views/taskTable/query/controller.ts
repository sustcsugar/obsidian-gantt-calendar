import { useMemo, useState } from 'react';
import { DEFAULT_SORT_STATE, type SortState } from '../../../../types';
import type { TaskStatus } from '../../../../tasks/taskStatus';
import { isCustomKey, operatorsFor, clickTaskSort, withTaskSort,
	type TaskQueryPreferences, type TaskSortRule, type TaskSortField, type TaskQueryCondition,
} from './preferences';
import { prepareTaskQuery, type TaskQueryInput } from './projection';
import { statusOf } from './fields';

export interface TaskQueryOptions extends Omit<TaskQueryInput, 'search' | 'collapsedGroups' | 'revealed'> {
	onChange: (preferences: TaskQueryPreferences, sort: SortState) => void;
	statuses?: readonly Pick<TaskStatus, 'key' | 'name'>[];
	/** If provided, save the host's normal tree fold set here. Search folds are always temporary. */
	onCollapsedChange?: (next: Set<string>) => void;
}

type Panel = 'sort' | 'filters' | null;
const emptySet = new Set<string>();

function toggle(ids: ReadonlySet<string>, id: string) {
	const next = new Set(ids);
	if (!next.delete(id)) next.add(id);
	return next;
}

/** Controlled preferences and store sort, local live search, transient tree reveals and group folds. */
export function useTaskQuery(options: TaskQueryOptions) {
	const { tasks, filtered, hierarchy, filter, flat, scope, projects, preferences, onChange, statuses } = options;
	const [panel, setPanel] = useState<Panel>(null);
	const [search, setText] = useState('');
	const [collapsedGroups, setGroups] = useState(emptySet);
	const [local, setLocal] = useState<Set<string>>();
	const [temporary, setTemporary] = useState(emptySet);
	const [revealed, setRevealed] = useState(emptySet);
	const searching = !!search.trim();
	const collapsed = searching ? temporary : local ?? options.collapsed ?? emptySet;
	function setCollapsed(next: Set<string>) {
		if (searching) setTemporary(next);
		else if (options.onCollapsedChange) options.onCollapsedChange(next);
		else setLocal(next);
	}
	function setSearch(text: string) {
		setText(text);
		setTemporary(emptySet);
		setRevealed(emptySet);
	}
	const project = useMemo(() => prepareTaskQuery({
		tasks, filtered, hierarchy, filter, flat, scope, projects, preferences,
		search, collapsed, revealed,
	}), [tasks, filtered, hierarchy, filter, flat, scope, projects, preferences, search, collapsed, revealed]);
	const result = useMemo(() => project(collapsedGroups), [project, collapsedGroups]);
	const catalog = useMemo(() => {
		const metadata = new Set<string>();
		const states = new Map(statuses?.map(s => [s.key, s.name]));
		for (const task of tasks) {
			const status = statusOf(task);
			if (!states.has(status)) states.set(status, '');
			for (const field of task.metadataFields ?? []) if (isCustomKey(field.key)) metadata.add(field.key);
		}
		return { metadata: [...metadata].sort(), states };
	}, [tasks, statuses]);

	const { rules } = result;
	function update(patch: Partial<TaskQueryPreferences>) {
		if (patch.conditions) setRevealed(emptySet);
		onChange({ ...preferences, ...patch }, filter.sort);
	}
	function setRules(next: TaskSortRule[], resetEmpty = false) {
		const state = withTaskSort(preferences, filter.sort, next);
		if (resetEmpty) state.preferences.emptyLast = false;
		onChange(state.preferences, state.sort);
	}
	function moveSort(field: TaskSortField, offset: -1 | 1) {
		const i = rules.findIndex(rule => rule.field === field);
		if (i < 0 || !rules[i + offset]) return;
		const next = rules.slice();
		next.splice(i + offset, 0, ...next.splice(i, 1));
		setRules(next);
	}
	function addCondition(field: TaskQueryCondition['field'], key?: string) {
		const rule: TaskQueryCondition = { field, operator: operatorsFor(field)[0] };
		if (field === 'metadata') {
			if (!isCustomKey(key)) return;
			rule.key = key;
		}
		setPanel('filters');
		update({ conditions: [...preferences.conditions, rule] });
	}
	function editCondition(index: number, rule?: TaskQueryCondition) {
		const conditions = preferences.conditions.slice();
		if (rule) conditions[index] = rule;
		else conditions.splice(index, 1);
		update({ conditions });
	}
	return {
		...result, ...catalog, preferences, projects, search, setSearch, panel, setPanel, collapsed, setCollapsed,
		revealed, setRevealed, update, setRules, moveSort, addCondition, editCondition,
		/** Route legacy toolbar sort selections through here to exit a table-only override. */
		setPrimary: (sort: TaskSortRule) => setRules([sort, ...rules.slice(1)]),
		clickSort: (field: TaskSortField, shift = false) => setRules(clickTaskSort(rules, field, shift)),
		removeSort: (field: TaskSortField) => setRules(rules.filter(rule => rule.field !== field)),
		resetSort: () => setRules([DEFAULT_SORT_STATE], true),
		toggleGroup: (key: string) => setGroups(previous => toggle(previous, key)),
		clearFilters: () => { setSearch(''); update({ conditions: [] }); },
	};
}

export type TaskQueryController = ReturnType<typeof useTaskQuery>;
