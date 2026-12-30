import type { Card } from './layout';
import { DEFAULT_SORT_STATE } from '../../../types';
import { DEFAULT_TASK_STATUSES } from '../../../tasks/taskStatus';
import { useProjectIndex } from '../../../projects/Scope';
import { usePlugin } from '../../pluginContext';
import { useCalendarStore } from '../../store/calendarStore';
import { projectView, viewState } from '../viewQuery';
import { useQueryControls } from '../taskTable/query/controller';
import { QueryToolbar } from '../taskTable/query/TaskQueryToolbar';
import { emptyExpression, normalizeTaskQuery, withTaskSort, type TaskExpression, type TaskQueryCondition } from '../taskTable/query/preferences';

/** Only a mandatory single project can scope clocks or prefill a new task. */
export function singleProject(root:TaskExpression) {
	if (root.not || (root.join==='or' && root.children.length!==1)) return;
	for (const item of root.children) {
		if ('join' in item || item.not || item.field!=='project') continue;
		if (item.operator==='equals' && item.value) return item.value;
		if (item.operator==='oneOf' && item.values?.length===1) return item.values[0];
	}
}

export function selectHomeProject(root:TaskExpression,id:string):TaskExpression {
	const project:TaskQueryCondition={field:'project',operator:'oneOf',values:[id]};
	const children=root.join==='and' && !root.not
		?root.children.filter(item=>'join' in item || item.field!=='project' || item.not ||
			(item.operator!=='equals' && item.operator!=='oneOf'))
		:[root];
	const expression:TaskExpression={join:'and',children:[...children,project]};
	return normalizeTaskQuery({expression}).expression??root;
}

export function cardState(card:Card) {
	if (card.query) return viewState('card',{query:card.query,querySort:card.querySort});
	const expression=emptyExpression();
	if (card.project) expression.children.push({field:'project',operator:'oneOf',values:[card.project]});
	if (card.kind==='tasks') {
		if (card.status==='open'||card.status==='done')
			expression.children.push({field:'status',operator:card.status==='open'?'incomplete':'done'});
		if (card.tag?.trim()) {
			const tag=card.tag.trim();
			expression.children.push({field:'tags',operator:'equals',value:tag.startsWith('#')?tag.slice(1):tag});
		}
		if (card.day==='today'||card.day==='week'||card.day==='month')
			expression.children.push({field:'anchor',operator:card.day});
	}
	const {preferences,sort}=withTaskSort(normalizeTaskQuery({expression}),DEFAULT_SORT_STATE,
		card.sort==='priority'||card.sort==='due'?[{field:card.sort==='due'?'dueDate':'priority',order:'asc'}]:[]);
	return viewState('card',{query:preferences,querySort:sort});
}

export function CardQuery({card,change}:{card:Card;change:(patch:Partial<Card>)=>void}) {
	const plugin=usePlugin();
	const projects=useProjectIndex(plugin.projects);
	const tasks=useCalendarStore(s=>s.tasks);
	const hierarchy=useCalendarStore(s=>s.hierarchy);
	const state=cardState(card);
	const controls=useQueryControls({
		...state,tasks,projects,statuses:plugin.settings.taskStatuses??DEFAULT_TASK_STATUSES,
		count:projectView(tasks,projects,hierarchy,state,false,new Date(),plugin.settings.startOnMonday).rows.length,
		onChange:(query,querySort)=>change({query,querySort,project:undefined,day:undefined,status:undefined,tag:undefined,sort:undefined}),
	});
	return <QueryToolbar query={controls} sortable={card.kind==='tasks'}/>;
}
