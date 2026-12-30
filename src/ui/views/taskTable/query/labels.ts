import { isChineseLanguage } from '../../../../i18n/i18n';
import { projectName, projectPath } from '../../../../projects/model';
import { getPriorityOptions, mobileDateFields, statusIcon } from '../../../mobile/choiceIcons';
import type { Choice } from '../../../mobile/MobileChoice';
import type { QueryControls } from './controller';
import { isDateField, isMetadataField, type TaskSortField, type TaskOperator, type TaskQueryCondition, type TaskExpression, conditionIssue, unaryOperator } from './preferences';
import type { TaskQueryGroup } from './projection';

export const copy = (zh: string, en: string) => isChineseLanguage() ? zh : en;
export const direction = (order: 'asc' | 'desc') => order === 'asc' ? copy('升序', 'Ascending') : copy('降序', 'Descending');

export function fieldLabel(field: TaskSortField) {
	if (isMetadataField(field)) return field.slice(5);
	if (isDateField(field)) return mobileDateFields[field].label();
	switch (field) {
		case 'description': return copy('任务描述', 'Task description');
		case 'priority': return copy('优先级', 'Priority');
		case 'status': return copy('状态', 'Status');
		case 'project': return copy('项目', 'Project');
		case 'progress': return copy('进度', 'Progress');
		case 'filePath': return copy('文件路径', 'File path');
		case 'tags': return copy('标签', 'Tags');
		case 'repeat': return copy('重复规则', 'Recurrence');
		case 'parent': return copy('父任务','Parent');
		case 'fileName': return copy('来源文件','Source file');
		case 'lineNumber': return copy('行号','Line');
		case 'format': return copy('格式','Format');
		case 'warning': return copy('警告','Warning');
	}
}

export function fieldOption(value: TaskSortField): Choice {
	const icons = {
		description: 'text', priority: 'flag', status: 'circle-dot', project: 'folder', progress: 'chart-pie',
		filePath: 'file-text', tags: 'tags', repeat: 'repeat',
		parent:'list-tree', fileName:'file', lineNumber:'hash', format:'code', warning:'alert-triangle',
	};
	return { value, label: fieldLabel(value), icon: isMetadataField(value) ? 'braces' : isDateField(value) ? mobileDateFields[value].icon : icons[value] };
}

export function operatorLabel(operator: TaskOperator) {
	switch (operator) {
		case 'incomplete': return copy('未完成','Incomplete');
		case 'unscheduled': return copy('未排期','Unscheduled');
		case 'late': return copy('逾期未完成','Past due and open');
		case 'done': return copy('已完成','Completed');
		case 'cancelled': return copy('已取消','Cancelled');
		case 'contains': return copy('包含', 'Contains');
		case 'equals': return copy('等于', 'Is');
		case 'notEquals': return copy('不等于', 'Is not');
		case 'range': return copy('范围内', 'Between');
		case 'oneOf': return copy('任一', 'Any of');
		case 'allOf': return copy('全部', 'All of');
		case 'noneOf': return copy('都不是', 'None of');
		case 'notContains': return copy('不包含', 'Does not contain');
		case 'today': return copy('今天', 'Today');
		case 'week': return copy('本周', 'This week');
		case 'month': return copy('本月', 'This month');
		case 'overdue': return copy('已逾期', 'Overdue');
		case 'lt': return copy('小于', 'Less than');
		case 'lte': return copy('不大于', 'At most');
		case 'gt': return copy('大于', 'Greater than');
		case 'gte': return copy('不小于', 'At least');
		case 'empty': return copy('为空', 'Is empty');
		case 'notEmpty': return copy('非空', 'Is not empty');
	}
}

function statusLabel(query: QueryControls, key: string) {
	const configured = query.states.get(key);
	if (configured) return configured;
	switch (key) {
		case 'done': return copy('已完成', 'Done');
		case 'todo': return copy('待办', 'To do');
		case 'canceled': return copy('已取消', 'Cancelled');
		default: return key;
	}
}

export function valueOptions(query: QueryControls, field: string): Choice[] | undefined {
	if (field === 'priority') return getPriorityOptions();
	if (field === 'tags') return query.tags.map(value=>({value,label:'#'+value}));
	if (field === 'format') return [{value:'tasks',label:'Tasks'}, {value:'dataview',label:'Dataview'}];
	if (field === 'status') return [...query.states.keys()].map(value => ({
		value, label: statusLabel(query, value), icon: statusIcon(value),
	}));
	if (field === 'project') {
		return ['none', ':missing', ':conflict', ...query.projects.byId.keys()].map(value => ({
			value, label: projectPath(query.projects, value) ?? projectName(query.projects, value),
			icon: value.startsWith(':') ? 'alert-triangle' : 'folder',
		}));
	}
}

export function groupLabel(query: QueryControls, group: TaskQueryGroup) {
	const { field, value } = group;
	if (!value) return copy('无值', 'No value');
	switch (field) {
		case 'priority': return getPriorityOptions().find(option => option.value === value)?.label ?? value;
		case 'project': return projectPath(query.projects, value) ?? projectName(query.projects, value);
		case 'status': return statusLabel(query, value);
		case 'tags': return '#' + value;
		case 'dueDate': return value;
	}
}

export function opLabel(field: TaskQueryCondition['field'], op:TaskOperator) {
	if (isDateField(field)) {
		if (op==='lt') return copy('早于','Before');
		if (op==='lte') return copy('不晚于','On or before');
		if (op==='gt') return copy('晚于','After');
		if (op==='gte') return copy('不早于','On or after');
	}
	return operatorLabel(op);
}
export function operand(query:QueryControls,field:string,value:string) {
	if (field==='tags') return '#'+value;
	if (field==='project') return projectPath(query.projects,value) ?? projectName(query.projects,value);
	if (field==='status') return statusLabel(query,value);
	if (field==='priority') return getPriorityOptions().find(o=>o.value===value)?.label ?? value;
	return value;
}
export const conditionName=(rule:TaskQueryCondition)=>rule.field==='metadata' ? rule.key! : rule.field==='anchor'?copy('排期日期','Planned date'):fieldLabel(rule.field);
export function summarize(query:QueryControls,group:TaskExpression) {
	let active=0,issues=0;
	function describe(node:TaskExpression|TaskQueryCondition):string {
		const not=node.not?copy('非 ','NOT '):'';
		if ('join' in node) {
			if (!node.children.length) return not+'(…)';
			const separator=node.join==='and'?copy(' 且 ',' AND '):copy(' 或 ',' OR ');
			return not+'('+node.children.map(describe).join(separator)+')';
		}
		if (conditionIssue(node)) issues++; else active++;
		const {field,operator,value,end,values}=node;
		const text=operator==='range' ? [value||'…',end||'…'].join(' – ') :
			(values ?? (value ? [value] : [])).map(v=>operand(query,field,v)).join(', ') || '…';
		return not+conditionName(node)+' '+opLabel(field,operator)+(unaryOperator(operator)?'':' '+text);
	}
	const text=describe(group);
	return {active,issues,text};
}
