import { isDay } from '../../../../projects/model';
import type { DateFieldType } from '../../../../settings/types';
import { RESERVED_METADATA_KEYS } from '../../../../tasks/taskMetadata';
import { SORT_OPTIONS } from '../../../../tasks/taskSorter';
import type { SortField, SortOrder, SortState, TaskTableField } from '../../../../types';

const additional = ['status', 'project', 'progress', 'cancelledDate', 'tags', 'filePath', 'repeat',
	'parent','warning','fileName','lineNumber','format'] as const;
type AdditionalField = Exclude<TaskTableField, SortField>;
export type TaskSortField = TaskTableField;
export type TaskSortRule = { field: TaskSortField; order: SortOrder };
export const taskSortFields: readonly TaskSortField[] = [...SORT_OPTIONS.map(option => option.field), ...additional];
export const taskGroupFields = ['none', 'project', 'status', 'priority', 'dueDate', 'tags'] as const;
export type TaskGroupField = typeof taskGroupFields[number];
export type TaskFilterField = TaskSortField | 'metadata';
export type TaskOperator = 'equals' | 'notEquals' | 'contains' | 'empty' | 'notEmpty' | 'range';

export interface TaskQueryCondition {
	field: TaskFilterField;
	key?: string;
	operator: TaskOperator;
	/** Text, exact option id, or inclusive local YYYY-MM-DD lower bound. */
	value?: string;
	end?: string;
}

/** Never save a second copy of viewFilters.task.sort. Search and folds are session state. */
export interface TaskQueryPreferences {
	/** Omitted inherits the existing sort. null explicitly requests source order. */
	primary?: { field: AdditionalField; order: SortOrder } | null;
	thenBy: TaskSortRule[];
	emptyLast: boolean;
	conditions: TaskQueryCondition[];
	groupBy: TaskGroupField;
}

export function isDateField(field: TaskFilterField): field is DateFieldType {
	return !field.startsWith('meta:') && field.endsWith('Date');
}

export function operatorsFor(field: TaskFilterField): TaskOperator[] {
	if (isDateField(field)) return ['range', 'empty', 'notEmpty'];
	if (field === 'project' || field === 'priority' || field === 'status' || field === 'progress')
		return ['equals', 'notEquals', 'empty', 'notEmpty'];
	return ['contains', 'equals', 'notEquals', 'empty', 'notEmpty'];
}

const internal = new Set([...RESERVED_METADATA_KEYS,'guid','desc','stableid','parenttid','sourceid','feishuguid','feishudesc']);
export function isCustomKey(key: unknown): key is string {
	return typeof key === 'string' && !!key.trim() && !internal.has(key.trim().toLowerCase());
}

export function isMetadataField(field: unknown): field is `meta:${string}` {
	return typeof field === 'string' && field.startsWith('meta:') && isCustomKey(field.slice(5));
}

function isAdditional(field: TaskSortField): field is AdditionalField {
	return isMetadataField(field) || isOption(additional,field);
}

function isOption<T extends string>(list: readonly T[], value: unknown): value is T {
	return typeof value === 'string' && list.some(option => option === value);
}

function readRule(input: unknown): TaskSortRule | undefined {
	if (!input || typeof input !== 'object' || !('field' in input) || !('order' in input)) return;
	const { field, order } = input;
	if ((isOption(taskSortFields, field) || isMetadataField(field)) && (order === 'asc' || order === 'desc')) return { field, order };
}

function uniqueRules(input: readonly unknown[]): TaskSortRule[] {
	const seen = new Set<TaskSortField>();
	const rules: TaskSortRule[] = [];
	for (const item of input) {
		const rule = readRule(item);
		if (!rule || seen.has(rule.field)) continue;
		seen.add(rule.field);
		rules.push(rule);
	}
	return rules;
}

function readCondition(input: unknown): TaskQueryCondition[] {
	if (!input || typeof input !== 'object' || !('field' in input) || !('operator' in input)) return [];
	const { field, operator } = input;
	if (field !== 'metadata' && !isOption(taskSortFields, field)) return [];
	if (!isOption(operatorsFor(field), operator)) return [];
	const result: TaskQueryCondition = { field, operator };
	if (field === 'metadata') {
		if (!('key' in input) || !isCustomKey(input.key)) return [];
		result.key = input.key;
	}
	if (operator === 'empty' || operator === 'notEmpty') return [result];
	if ('value' in input && typeof input.value === 'string' && input.value.trim()) result.value = input.value;
	if (operator === 'range') {
		if ('end' in input && typeof input.end === 'string' && input.end) result.end = input.end;
		if ((result.value && !isDay(result.value)) || (result.end && !isDay(result.end))) return [];
	}
	// Incomplete conditions can be edited in place. An empty operand never narrows the list.
	return [result];
}

/** Whitelist data for hydration, layout presets and serialization. */
export function normalizeTaskQuery(input: unknown): TaskQueryPreferences {
	const raw = input && typeof input === 'object' ? input : {};
	const primary = 'primary' in raw ? raw.primary : undefined;
	const rule = readRule(primary);
	const result: TaskQueryPreferences = {
		thenBy: 'thenBy' in raw && Array.isArray(raw.thenBy) ? uniqueRules(raw.thenBy) : [],
		emptyLast: 'emptyLast' in raw && raw.emptyLast === true,
		conditions: 'conditions' in raw && Array.isArray(raw.conditions) ? raw.conditions.flatMap(readCondition) : [],
		groupBy: 'groupBy' in raw && isOption(taskGroupFields, raw.groupBy) ? raw.groupBy : 'none',
	};
	if (primary === null) {
		result.primary = null;
		result.thenBy = [];
	} else if (rule && isAdditional(rule.field)) {
		result.primary = { field: rule.field, order: rule.order };
		result.thenBy = result.thenBy.filter(item => item.field !== rule.field);
	}
	return result;
}

export function resolveTaskSort(preferences: TaskQueryPreferences, sort: SortState): TaskSortRule[] {
	return preferences.primary === null ? [] : uniqueRules([preferences.primary ?? sort, ...preferences.thenBy]);
}

/** Apply both parts in one host update. Extended fields leave the legacy card sort intact. */
export function withTaskSort(preferences: TaskQueryPreferences, sort: SortState, rules: readonly TaskSortRule[]) {
	const [first, ...thenBy] = uniqueRules(rules);
	const next: TaskQueryPreferences = { ...preferences, thenBy };
	if (!first) next.primary = null;
	else if (isAdditional(first.field)) next.primary = { field: first.field, order: first.order };
	else {
		delete next.primary;
		sort = { field: first.field, order: first.order };
	}
	return { preferences: next, sort };
}

export function clickTaskSort(rules: readonly TaskSortRule[], field: TaskSortField, shift = false): TaskSortRule[] {
	const index = rules.findIndex(rule => rule.field === field);
	const order = (shift || index === 0) && rules[index]?.order === 'asc' ? 'desc' : 'asc';
	const next: TaskSortRule = { field, order };
	if (!shift) return [next];
	return index < 0 ? [...rules, next] : rules.map(rule => rule.field === field ? next : rule);
}
