import { isDay } from '../../../../projects/model';
import type { DateFieldType } from '../../../../settings/types';
import { RESERVED_METADATA_KEYS } from '../../../../tasks/taskMetadata';
import { SORT_OPTIONS } from '../../../../tasks/taskSorter';
import type { SortField, SortOrder, SortState, TaskTableField } from '../../../../types';

const additional = ['status', 'project', 'progress', 'cancelledDate', 'tags', 'filePath', 'repeat',
	'parent','warning','fileName','lineNumber','format'] as const;
type AdditionalField = Exclude<TaskTableField, SortField>;
export type TaskSortField = TaskTableField;
export type TaskSortRule = { field: TaskSortField; order: SortOrder } | ExpressionSort;
/** Ascending puts the matching partition first. Boolean keys never filter tasks. */
export interface ExpressionSort { field:'expression'; order:SortOrder; expression:TaskExpression }
export interface TaskExpression {
	join:'and'|'or';
	not?:boolean;
	children:(TaskQueryCondition | TaskExpression)[];
}
export const maxDepth = 6;
export const maxNodes = 128;
export const taskSortFields: readonly TaskSortField[] = [...SORT_OPTIONS.map(option => option.field), ...additional];
export const taskGroupFields = ['none', 'project', 'status', 'priority', 'dueDate', 'tags'] as const;
export type TaskGroupField = typeof taskGroupFields[number];
export type TaskFilterField = TaskSortField | 'metadata' | 'anchor';
export type TaskOperator = 'equals' | 'notEquals' | 'contains' | 'empty' | 'notEmpty' | 'range'
	| 'oneOf' | 'allOf' | 'noneOf' | 'overdue' | 'today' | 'week' | 'month'
	| 'lt' | 'lte' | 'gt' | 'gte' | 'notContains' | 'incomplete' | 'unscheduled' | 'late' | 'done' | 'cancelled';

export interface TaskQueryCondition {
	field: TaskFilterField;
	key?: string;
	not?: boolean;
	values?: string[];
	operator: TaskOperator;
	/** Text, exact option id, or inclusive local YYYY-MM-DD lower bound. */
	value?: string;
	end?: string;
}

/** Never save a second copy of viewFilters.task.sort. Search and folds are session state. */
export interface TaskQueryPreferences {
	/** Omitted inherits the existing sort. null explicitly requests source order. */
	primary?: { field: AdditionalField; order: SortOrder } | ExpressionSort | null;
	thenBy: TaskSortRule[];
	emptyLast: boolean;
	emptyFirst?: boolean;
	/** Absent only for legacy filters. An explicit empty group means all tasks. */
	expression?: TaskExpression;
	/** Legacy AND clauses, folded into expression on the first edit. */
	conditions: TaskQueryCondition[];
	groupBy: TaskGroupField;
}

export function isDateField(field: TaskFilterField): field is DateFieldType {
	return !field.startsWith('meta:') && field.endsWith('Date');
}

export const numericField = (field:TaskFilterField) => field === 'progress' || field === 'lineNumber';
export const multiOperator = (op: TaskOperator) => op === 'oneOf' || op === 'allOf' || op === 'noneOf';
export const relativeOperator = (op:TaskOperator):op is 'today'|'week'|'month'|'overdue' => op === 'today' || op === 'week' || op === 'month' || op === 'overdue';
export const statusOperator = (op:TaskOperator) => op==='incomplete'||op==='unscheduled'||op==='late'||op==='done'||op==='cancelled';
export const unaryOperator = (op:TaskOperator) => statusOperator(op) || relativeOperator(op) || op === 'empty' || op === 'notEmpty';

export function operatorsFor(field: TaskFilterField): TaskOperator[] {
	if (field==='anchor') return ['today','week','month'];
	if (field==='status') return ['oneOf','noneOf','equals','notEquals','incomplete','unscheduled','late','done','cancelled','empty','notEmpty'];
	if (isDateField(field)) return ['range','today','week','month','overdue','equals','lt','lte','gt','gte','empty','notEmpty'];
	if (field==='lineNumber') return ['equals','notEquals','range','lt','lte','gt','gte','contains','empty','notEmpty'];
	if (field==='progress') return ['equals','notEquals','range','lt','lte','gt','gte','empty','notEmpty'];
	if (field === 'tags') return ['oneOf','allOf','noneOf','contains','notContains','equals','notEquals','empty','notEmpty'];
	if (field==='format') return ['oneOf','noneOf','equals','notEquals','contains','empty','notEmpty'];
	if (field === 'project' || field === 'priority')
		return ['oneOf','noneOf','equals','notEquals','empty','notEmpty'];
	return ['contains', 'notContains', 'equals', 'notEquals', 'empty', 'notEmpty'];
}

export function validBound(value:string) {
	if (value.length===10) return isDay(value);
	if (value.length!==16 || value[10]!=='T' || value[13]!==':' || !isDay(value.slice(0,10))) return false;
	const date = new Date(value);
	return Number.isFinite(+date) && date.getDate()===Number(value.slice(8,10)) &&
		String(date.getHours()).padStart(2,'0')===value.slice(11,13) && String(date.getMinutes()).padStart(2,'0')===value.slice(14);
}

export function conditionIssue(rule:TaskQueryCondition) {
	const {operator,field,value,end} = rule;
	if (unaryOperator(operator)) return;
	if (multiOperator(operator)) return rule.values?.length ? undefined : 'missing';
	if (!value?.trim() && !(operator==='range' && end?.trim())) return 'missing';
	for (const bound of [value,operator==='range'?end:undefined]) {
		if (!bound) continue;
		if (isDateField(field) && !validBound(bound)) return 'date';
		if (numericField(field) && (!Number.isFinite(Number(bound)) || (field==='progress'
			? +bound<0 || +bound>100 : !Number.isInteger(+bound) || +bound<1))) return 'number';
	}
	if (operator==='range' && value && end && (numericField(field) ? +value>+end : value>(end.length===10 ? end+'T23:59' : end))) return 'range';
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
	if (order !== 'asc' && order !== 'desc') return;
	if (field === 'expression' && 'expression' in input) {
		const expression=readExpression(input.expression);
		if (expression) return {field,order,expression};
	}
	if (isOption(taskSortFields, field) || isMetadataField(field)) return { field, order };
}

function uniqueRules(input: readonly unknown[]): TaskSortRule[] {
	const seen = new Set<TaskSortField>();
	const rules: TaskSortRule[] = [];
	for (const item of input) {
		const rule = readRule(item);
		if (!rule) continue;
		if (rule.field==='expression') { rules.push(rule); continue; }
		if (seen.has(rule.field)) continue;
		seen.add(rule.field);
		rules.push(rule);
	}
	return rules;
}

function readCondition(input: unknown, structured=false): TaskQueryCondition[] {
	if (!input || typeof input !== 'object' || !('field' in input) || !('operator' in input)) return [];
	const { field, operator } = input;
	if (field !== 'metadata' && field !== 'anchor' && !isOption(taskSortFields, field)) return [];
	if (!isOption(operatorsFor(field), operator)) return [];
	const result: TaskQueryCondition = { field, operator };
	if ('not' in input && input.not===true) result.not=true;
	if (field === 'metadata') {
		if (!('key' in input) || !isCustomKey(input.key)) return [];
		result.key = input.key;
	}
	if (unaryOperator(operator)) return [result];
	if (multiOperator(operator)) {
		if ('values' in input && Array.isArray(input.values)) result.values=[...new Set(input.values.filter((v):v is string=>typeof v==='string' && !!v.trim()))];
		return [result];
	}
	if ('value' in input && typeof input.value === 'string' && (structured || input.value.trim())) result.value = input.value;
	if (operator === 'range' && 'end' in input && typeof input.end === 'string' && input.end) result.end = input.end;
	if (!structured && conditionIssue(result)==='date') return [];
	return [result];
}

export const emptyExpression = ():TaskExpression=>({join:'and',children:[]});
export const nodeCount = (group:TaskExpression):number=>group.children.reduce((n,item)=>n+1+('join' in item?nodeCount(item):0),0);

/** Read only known fields and operators. Never execute user text or recurse unboundedly. */
function readExpression(raw:unknown) {
	let budget=maxNodes;
	function parse(value:unknown,depth:number):TaskExpression|undefined {
		if (depth>maxDepth || !value || typeof value!=='object' || !('join' in value) ||
			(value.join!=='and' && value.join!=='or') || !('children' in value) || !Array.isArray(value.children)) return;
		const group:TaskExpression={join:value.join,children:[]};
		if ('not' in value && value.not===true) group.not=true;
		for(const child of value.children as unknown[]) {
			if (--budget<0) return;
			const item = child && typeof child==='object' && 'join' in child ? parse(child,depth+1) : readCondition(child,true)[0];
			if(!item) return;
			group.children.push(item);
		}
		return group;
	}
	return parse(raw,1);
}

/** Whitelist data for hydration, layout presets and serialization. */
export function normalizeTaskQuery(input: unknown): TaskQueryPreferences {
	const raw = input && typeof input === 'object' ? input : {};
	const primary = 'primary' in raw ? raw.primary : undefined;
	const rule = readRule(primary);
	const result: TaskQueryPreferences = {
		thenBy: 'thenBy' in raw && Array.isArray(raw.thenBy) ? uniqueRules(raw.thenBy) : [],
		emptyLast: 'emptyLast' in raw && raw.emptyLast === true,
		conditions: 'conditions' in raw && Array.isArray(raw.conditions) ? raw.conditions.flatMap(item=>readCondition(item)) : [],
		groupBy: 'groupBy' in raw && isOption(taskGroupFields, raw.groupBy) ? raw.groupBy : 'none',
	};
	if ('expression' in raw) {
		const expression = readExpression(raw.expression);
		if (expression) {result.expression=expression;result.conditions=[];}
	}
	if ('emptyFirst' in raw && raw.emptyFirst===true && !result.emptyLast) result.emptyFirst=true;
	if (primary === null) {
		result.primary = null;
		result.thenBy = [];
	} else if (rule?.field==='expression') result.primary=rule;
	else if (rule && isAdditional(rule.field)) {
		result.primary = { field: rule.field, order: rule.order };
		result.thenBy = result.thenBy.filter(item => item.field !== rule.field);
	}
	return result;
}

export function resolveTaskSort(preferences: TaskQueryPreferences, sort: SortState): TaskSortRule[] {
	return preferences.primary === null ? [] : uniqueRules([preferences.primary ?? sort, ...preferences.thenBy]);
}

/** Apply both parts in one host update. Extended fields leave the legacy sort intact. */
export function withTaskSort(preferences: TaskQueryPreferences, sort: SortState, rules: readonly TaskSortRule[]) {
	const [first, ...thenBy] = uniqueRules(rules);
	const next: TaskQueryPreferences = { ...preferences, thenBy };
	if (!first) next.primary = null;
	else if (first.field==='expression') next.primary = first;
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
