import { useMemo, useState } from 'react';
import { DEFAULT_SORT_STATE, type SortState } from '../../../../types';
import type { TaskStatus } from '../../../../tasks/taskStatus';
import { isCustomKey, operatorsFor, clickTaskSort, withTaskSort, emptyExpression, maxNodes, nodeCount,
	type TaskQueryPreferences, type TaskExpression, type TaskSortRule, type TaskSortField, type TaskQueryCondition,
} from './preferences';
import { prepareTaskQuery, type TaskQueryInput } from './projection';
import { statusOf } from './fields';

export interface TaskQueryOptions extends Omit<TaskQueryInput, 'search' | 'collapsedGroups' | 'revealed'> {
	onChange: (preferences: TaskQueryPreferences, sort: SortState) => void;
	statuses?: readonly Pick<TaskStatus, 'key' | 'name'>[];
	/** If provided, save the host's normal tree fold set here. Search folds are always temporary. */
	onCollapsedChange?: (next: Set<string>) => void;
}

export type Panel = 'sort' | 'filters' | 'search' | null;
const emptySet = new Set<string>();

function toggle(ids: ReadonlySet<string>, id: string) {
	const next = new Set(ids);
	if (!next.delete(id)) next.add(id);
	return next;
}

/** Controlled preferences and store sort, local live search, transient tree reveals and group folds. */
export function useTaskQuery(options: TaskQueryOptions) {
	const { tasks, filtered, hierarchy, filter, flat, scope, dates, now, projects, preferences, onChange, statuses } = options;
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
		tasks, filtered, hierarchy, filter, flat, scope, dates, now, projects, preferences,
		search, collapsed, revealed,
	}), [tasks, filtered, hierarchy, filter, flat, scope, dates, now, projects, preferences, search, collapsed, revealed]);
	const result = useMemo(() => project(collapsedGroups), [project, collapsedGroups]);
	const catalog = useMemo(() => {
		const metadata = new Set<string>();
		const tags = new Set<string>();
		const states = new Map(statuses?.map(s => [s.key, s.name]));
		for (const task of tasks) {
			for (const tag of task.tags ?? []) {
				tags.add(tag);
				let slash=tag.indexOf('/');
				while (slash>0) {
					tags.add(tag.slice(0,slash));
					slash=tag.indexOf('/',slash+1);
				}
			}
			const status = statusOf(task);
			if (!states.has(status)) states.set(status, '');
			for (const field of task.metadataFields ?? []) if (isCustomKey(field.key)) metadata.add(field.key);
		}
		return { metadata: [...metadata].sort(), states, tags:[...tags].sort() };
	}, [tasks, statuses]);

	const { rules } = result;
	function update(patch: Partial<TaskQueryPreferences>) {
		if (patch.expression) setRevealed(emptySet);
		onChange({ ...preferences, ...patch }, filter.sort);
	}
	function setRules(next: TaskSortRule[], resetEmpty = false) {
		const state = withTaskSort(preferences, filter.sort, next);
		if (resetEmpty) {state.preferences.emptyLast=false;delete state.preferences.emptyFirst;}
		onChange(state.preferences, state.sort);
	}
	function changeFilter(expression:TaskExpression) {
		update({expression,conditions:[]});
	}
	function addCondition(field: TaskQueryCondition['field'], key?: string) {
		setPanel('filters');
		if (nodeCount(result.expression)>=maxNodes) return;
		const rule:TaskQueryCondition={field,operator:operatorsFor(field)[0]};
		if (field==='metadata') {
			if (!isCustomKey(key)) return;
			rule.key=key;
		}
		const root=result.expression;
		changeFilter({...root,children:[...root.children,rule]});
	}
	return {
		...result, ...catalog, preferences, projects, search, setSearch, panel, setPanel, collapsed, setCollapsed,
		revealed, setRevealed, update, setRules, addCondition, changeFilter,
		/** Route legacy toolbar sort selections through here to exit a table-only override. */
		setPrimary: (sort: TaskSortRule) => setRules([sort, ...rules.slice(1)]),
		clickSort: (field: TaskSortField, shift = false) => setRules(clickTaskSort(rules, field, shift)),
		removeSort: (field: TaskSortField) => setRules(rules.filter(rule => rule.field !== field)),
		resetSort: () => setRules([DEFAULT_SORT_STATE], true),
		toggleGroup: (key: string) => setGroups(previous => toggle(previous, key)),
		clearFilters: () => { setSearch(''); changeFilter(emptyExpression()); },
	};
}

export type TaskQueryController = ReturnType<typeof useTaskQuery>;
