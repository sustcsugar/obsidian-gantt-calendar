import { formatDate } from '../../../../dateUtils/format';
import type { DateFieldType, GanttCalendarSettings } from '../../../../settings/types';
import type { GCTask } from '../../../../types';
import type { ViewFilterState } from '../../../store/calendarStore';
import {
	conditionIssue, emptyExpression, isDateField, relativeOperator, type TaskExpression,
	type TaskQueryCondition, type TaskQueryPreferences,
} from './preferences';

export type QuickDates = Pick<GanttCalendarSettings,'taskViewTimeFieldFilter'|'taskViewDateRangeMode'>;

/** Legacy constraints become editable nodes. Once edited, even an empty tree is authoritative. */
export function taskExpression(prefs:TaskQueryPreferences,filter:ViewFilterState,dates?:QuickDates,scope?:string):TaskExpression {
	if (prefs.expression) return prefs.expression;
	const root=emptyExpression();
	const {selectedStatuses}=filter.status, {selectedTags,operator}=filter.tag;
	if (selectedStatuses.length) root.children.push({field:'status',operator:'oneOf',values:selectedStatuses});
	if (selectedTags.length) root.children.push({field:'tags',operator:operator==='NOT'?'noneOf':operator==='AND'?'allOf':'oneOf',values:selectedTags});
	if (scope) root.children.push({field:'project',operator:'oneOf',values:[scope]});
	if (dates && dates.taskViewDateRangeMode!=='all') {
		const range=dates.taskViewDateRangeMode;
		root.children.push({field:dates.taskViewTimeFieldFilter,operator:range==='week'||range==='month'?range:'today'});
	}
	root.children.push(...prefs.conditions);
	return root;
}

export function relativeDates(operator:'today'|'week'|'month',now:Date,monday=true) {
	const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
	if (operator==='week') start.setDate(start.getDate()-(start.getDay()+(monday?6:0))%7);
	if (operator==='month') start.setDate(1);
	const end=new Date(start);
	if (operator==='week') end.setDate(end.getDate()+6);
	if (operator==='month') end.setMonth(end.getMonth()+1,0);
	end.setHours(23,59,59,999);
	return {start,end};
}

/** Narrow recurring expansion only when a positive date constraint is mandatory.
 * OR/NOT need the whole preview horizon so excluded sources can still produce matches. */
export function previewRange(root:TaskExpression, fallback:DateFieldType,now:Date) {
	const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
	const end=new Date(start.getFullYear()+1,start.getMonth(),start.getDate(),23,59,59,999);
	if (!root.not && root.join==='and') {
		for (const child of root.children) {
			if ('join' in child || child.not || !isDateField(child.field) || conditionIssue(child)) continue;
			const {field,operator,value,end:through}=child;
			if (operator==='today'||operator==='week'||operator==='month') return {field,...relativeDates(operator,now)};
			if (operator==='range' || operator==='equals') {
				const last=operator==='equals'?value:through;
				const from=value?new Date(lower(value)):start;
				return {field,start:from,end:last?new Date(upper(last)):new Date(from.getFullYear()+1,from.getMonth(),from.getDate(),23,59,59,999)};
			}
		}
	}
	return {start,end,field:fallback};
}

const lower=(v:string)=>v.length===10?v+'T00:00':v;
const upper=(v:string)=>v.length===10?v+'T23:59':v;
export function datePredicate(rule:TaskQueryCondition,field:DateFieldType,now:Date,monday=true) {
	const {operator,value,end}=rule;
	const relative=relativeOperator(operator) && operator!=='overdue' ? relativeDates(operator,now,monday) : undefined;
	const min=relative ? formatDate(relative.start)+'T00:00' : value ? lower(value) : '';
	const max=relative ? formatDate(relative.end)+'T23:59' : end ? upper(end) : '';
	const through=value?upper(value):'';
	const current=formatDate(now,'yyyy-MM-ddTHH:mm');
	return (task:GCTask)=>{
		const date=task[field];
		const present=date instanceof Date && Number.isFinite(+date);
		if (operator==='empty') return !present;
		if (operator==='notEmpty') return present;
		if (!present) return false;
		const day=formatDate(date);
		const timed=task.datePrecision?.[field]==='time';
		const stamp=timed ? formatDate(date,'yyyy-MM-ddTHH:mm') : day+'T00:00';
		switch (operator) {
			case 'overdue': return timed ? stamp<current : day<current.slice(0,10);
			case 'equals': return stamp>=min && stamp<=through && (timed || value?.length===10);
			case 'lt': return stamp<min;
			case 'lte': return stamp<=through;
			case 'gt': return stamp>through;
			case 'gte': return stamp>=min;
			default: return (!min || stamp>=min) && (!max || stamp<=max);
		}
	};
}

export type Predicate=(task:GCTask)=>boolean;
/** Skip incomplete nodes before OR or NOT. Empty groups have no effect, including in a sort. */
export function compileExpression(group:TaskExpression,leaf:(rule:TaskQueryCondition)=>Predicate):Predicate|undefined {
	const tests:Predicate[]=[];
	for (const child of group.children) {
		if ('join' in child) {
			const test=compileExpression(child,leaf);
			if (test) tests.push(test);
		} else if (!conditionIssue(child)) {
			const test=leaf(child);
			tests.push(child.not ? task=>!test(task) : test);
		}
	}
	if (!tests.length) return;
	const every=group.join==='and';
	return task=>{
		for (const test of tests) if (test(task)!==every) return group.not ? every : !every;
		return group.not ? !every : every;
	};
}
