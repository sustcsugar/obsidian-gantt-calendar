import { isChineseLanguage } from '../../../../i18n/i18n';
import { projectName, projectPath } from '../../../../projects/model';
import { getPriorityOptions, mobileDateFields, statusIcon } from '../../../mobile/choiceIcons';
import type { Choice } from '../../../mobile/MobileChoice';
import type { TaskQueryController } from './controller';
import { isDateField, isMetadataField, type TaskSortField, type TaskOperator } from './preferences';
import type { TaskQueryGroup } from './projection';

export const copy = (zh: string, en: string) => isChineseLanguage() ? zh : en;
export const direction = (order: 'asc' | 'desc') => order === 'asc' ? copy('升序', 'Ascending') : copy('降序', 'Descending');

export function fieldLabel(field: TaskSortField) {
	if (isMetadataField(field)) return field.slice(5);
	if (isDateField(field)) return mobileDateFields[field].label();
	switch (field) {
		case 'description': return copy('任务名称', 'Title');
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
		case 'contains': return copy('包含', 'Contains');
		case 'equals': return copy('等于', 'Is');
		case 'notEquals': return copy('不等于', 'Is not');
		case 'range': return copy('日期范围', 'Date range');
		case 'empty': return copy('为空', 'Is empty');
		case 'notEmpty': return copy('非空', 'Is not empty');
	}
}

function statusLabel(query: TaskQueryController, key: string) {
	const configured = query.states.get(key);
	if (configured) return configured;
	switch (key) {
		case 'done': return copy('已完成', 'Done');
		case 'todo': return copy('待办', 'To do');
		case 'canceled': return copy('已取消', 'Cancelled');
		default: return key;
	}
}

export function valueOptions(query: TaskQueryController, field: string): Choice[] | undefined {
	if (field === 'priority') return getPriorityOptions();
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

export function groupLabel(query: TaskQueryController, group: TaskQueryGroup) {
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
