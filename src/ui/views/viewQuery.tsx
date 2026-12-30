import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_SORT_STATE, type GCTask, type SortState } from '../../types';
import { DEFAULT_TASK_STATUSES } from '../../tasks/taskStatus';
import { SORT_OPTIONS } from '../../tasks/taskSorter';
import type { TaskHierarchyIndex } from '../../tasks/hierarchy/taskHierarchy';
import { TaskDataAdapter } from '../../gantt/adapters/taskDataAdapter';
import type { ListPreferences } from '../../settings/types';
import type { ProjectIndex } from '../../projects/model';
import { useProjectIndex } from '../../projects/Scope';
import { usePlugin } from '../pluginContext';
import { ToolbarSlot } from '../components/ToolbarSlot';
import { useCalendarStore, type ViewFilterState } from '../store/calendarStore';
import { compareDefaultDate, normalizeSortRules, resolveMobileSortRules } from '../mobile/model';
import { useQueryControls } from './taskTable/query/controller';
import { QueryToolbar } from './taskTable/query/TaskQueryToolbar';
import { compileExpression, taskExpression } from './taskTable/query/expressions';
import { queryFields } from './taskTable/query/fields';
import { normalizeTaskQuery, resolveTaskSort, withTaskSort, type TaskSortRule } from './taskTable/query/preferences';

type Scope = 'day'|'week'|'month'|'gantt'|'sidebar'|'mobile'|'home'|'card';
const all:ViewFilterState = {status:{selectedStatuses:[]},tag:{selectedTags:[],operator:'OR'},sort:DEFAULT_SORT_STATE};

function validSort(sort?:SortState) {
	return sort && (sort.order==='asc'||sort.order==='desc') && SORT_OPTIONS.some(o=>o.field===sort.field) ? sort : undefined;
}

/** A missing expression imports the old constraints. An empty expression is an explicit clear. */
export function viewState(scope:Scope, saved:ListPreferences={}, filter=all) {
	const sortable=scope!=='day' && scope!=='week' && scope!=='home';
	const defaultRules:TaskSortRule[]=scope==='mobile'||scope==='card'?[]:[DEFAULT_SORT_STATE];
	let preferences=normalizeTaskQuery(saved.query);
	let sort=validSort(saved.querySort) ?? validSort(filter.sort) ?? DEFAULT_SORT_STATE;
	if (!saved.query) {
		if (scope==='mobile') {
			({preferences,sort}=withTaskSort({...preferences,emptyLast:true},sort,resolveMobileSortRules(saved)));
		} else if (scope==='sidebar' && typeof saved.sort==='string') {
			const [field,order]=saved.sort.split(':');
			if (field==='priority'||field==='startDate'||field==='dueDate')
				sort={field,order:order==='desc'?'desc':'asc'};
		}
	}
	const rules=sortable?resolveTaskSort(preferences,sort):[];
	const expression=taskExpression(preferences,filter);
	return {preferences,sort,expression,rules,sortable,defaultRules,scope};
}

export function projectView(candidates:GCTask[], projects:ProjectIndex, hierarchy:TaskHierarchyIndex|null,
	state:ReturnType<typeof viewState>, grouped=false, now=new Date(), monday=true) {
	const {expression,rules,preferences,scope}=state;
	const fields=queryFields(projects,hierarchy,now,monday,
		grouped?selected=>TaskDataAdapter.statusPredicate(selected,hierarchy):undefined);
	const predicate=compileExpression(expression,fields.condition);
	const hits=predicate?candidates.filter(predicate):candidates;
	const compare=rules.length?fields.compare(rules,preferences.emptyLast,preferences.emptyFirst)
		:scope==='mobile'?compareDefaultDate:undefined;
	return {rows:compare?hits.slice().sort(compare):hits,predicate};
}

export function useViewQuery(scope:Exclude<Scope,'card'>, tasks:GCTask[], candidates=tasks, useStore=useCalendarStore) {
	const plugin=usePlugin();
	const projects=useProjectIndex(plugin.projects);
	const hierarchy=useStore(s=>s.hierarchy);
	const saved=useStore(s=>s.listPrefs[scope]);
	const update=useStore(s=>s.updateListPrefs);
	const filter=useStore(s=>scope==='mobile'||scope==='home'?all:s.viewFilters[scope]);
	const state=useMemo(()=>viewState(scope,saved,filter),[scope,saved,filter]);
	const grouped=scope==='gantt' && !!plugin.settings.enableTaskHierarchy;
	const [now,tick]=useState(()=>new Date());
	useEffect(()=>{
		const timer=window.setInterval(()=>tick(new Date()),60000);
		return ()=>window.clearInterval(timer);
	},[]);
	const monday=plugin.settings.startOnMonday;
	const result=useMemo(()=>projectView(candidates,projects,hierarchy,state,grouped,now,monday),
		[candidates,projects,hierarchy,state,grouped,now,monday]);
	const controls=useQueryControls({
		...state,tasks,projects,count:result.rows.length,statuses:plugin.settings.taskStatuses??DEFAULT_TASK_STATUSES,
		onChange:(query,querySort)=>{
			const rules=resolveTaskSort(query,querySort);
			const mobile=scope==='mobile' && JSON.stringify(rules)!==JSON.stringify(state.rules);
			update(scope,{query,querySort,...(mobile?{sortRules:normalizeSortRules(rules)}:{})});
		},
	});
	const control=<ToolbarSlot><QueryToolbar query={controls} sortable={state.sortable}/></ToolbarSlot>;
	return {...result,control,controls,now};
}
