import { compileExpression, datePredicate, type Predicate } from './expressions';
import { membership, projectName, type ProjectIndex } from '../../../../projects/model';
import type { DateFieldType } from '../../../../settings/types';
import { computeNodeStats } from '../../../../tasks/hierarchy/aggregate';
import { getHierarchyNode, getParentNode, type TaskHierarchyIndex } from '../../../../tasks/hierarchy/taskHierarchy';
import { i18n } from '../../../../i18n/i18n';
import { compareDescription, comparePriority } from '../../../../tasks/taskSorter';
import { getVirtualMetadata, isVirtualTask } from '../../../../tasks/virtualTaskGenerator';
import { resolveAnchorDateField, type GCTask } from '../../../../types';
import { matchingField } from '../../../utils/listProjection';
import { inferStatus } from '../../../utils/taskFilters';
import { isCustomKey, isDateField, isMetadataField, numericField, type TaskQueryCondition, type TaskSortField, type TaskSortRule } from './preferences';

export function parentName(task:GCTask, hierarchy: TaskHierarchyIndex | null) {
	return (getVirtualMetadata(task)?.sourceTask ?? getParentNode(hierarchy,task)?.task)?.description;
}

export function warningText(task:GCTask, hierarchy: TaskHierarchyIndex | null) {
	const node = getHierarchyNode(hierarchy,task);
	const issue = node && (node.duplicateTid || node.invalidParent || node.orphan || node.cyclic ||
		(node.tid && hierarchy?.duplicateTids.has(node.tid)) || getHierarchyNode(hierarchy,node.rootTask)?.cyclic);
	return [task.warning, issue && i18n.t('views.listMode.relationWarning')].filter(Boolean).join(' · ');
}

const collator = new Intl.Collator('zh-CN', { numeric: true });
export const statusOf = (task: GCTask) => task.status || inferStatus(task);
export function tagText(tag: string) {
	const text = tag.trim();
	return text.startsWith('#') ? text.slice(1) : text;
}

export function taskProgress(task: GCTask, hierarchy: TaskHierarchyIndex | null) {
	const node = !isVirtualTask(task) && getHierarchyNode(hierarchy, task);
	return node && node.hasChildren ? computeNodeStats(node).progress : task.completed && !task.cancelled ? 100 : 0;
}

/** Cache only within one projection. A new project index or hierarchy always gets fresh values. */
export function queryFields(projects: ProjectIndex, hierarchy: TaskHierarchyIndex | null, now=new Date(), monday=true,
	statusPredicate?:(selected:string[])=>Predicate) {
	const ids = new Map<GCTask, string>();
	const names = new Map<string, string>();
	function project(task: GCTask) {
		let id = ids.get(task);
		if (!id) {
			id = membership(task, projects);
			ids.set(task, id);
		}
		return id;
	}
	function name(id: string) {
		if (!names.has(id)) names.set(id, projectName(projects, id));
		return names.get(id)!;
	}
	function matchesSearch(task: GCTask, text: string) {
		if (!text || matchingField(task, text)) return true;
		if (task.metadataFields?.some(f => isCustomKey(f.key) && f.value.toLowerCase().includes(text))) return true;
		const id = project(task);
		return id !== 'none' && (id.toLowerCase().includes(text) || name(id).toLowerCase().includes(text));
	}
	function values(task: GCTask, { field, key }: TaskQueryCondition): string[] {
		if (isDateField(field) || field==='anchor') return [];
		switch (field) {
			case 'metadata': return task.metadataFields?.filter(f => f.key === key).map(f => f.value) ?? [];
			case 'tags': return task.tags ?? [];
			case 'status': return [statusOf(task)];
			case 'project': return [project(task)];
			case 'progress': return [String(taskProgress(task, hierarchy))];
			default: return [String(sortValue(task, field) ?? '')];
		}
	}
	function condition(rule: TaskQueryCondition): Predicate {
		const { operator, field, value, end } = rule;
		if (isDateField(field)) return datePredicate(rule,field,now);
		if (field==='anchor') {
			const predicates=new Map<DateFieldType,Predicate>();
			return task=>{
				const key=resolveAnchorDateField(task);
				if (!key) return false;
				if (!predicates.has(key)) predicates.set(key,datePredicate(rule,key,now,monday));
				return predicates.get(key)!(task);
			};
		}
		if (field==='status') {
			if (operator==='oneOf' && statusPredicate && rule.values?.length) return statusPredicate(rule.values);
			if (operator==='incomplete') return t=>!t.completed&&!t.cancelled;
			if (operator==='unscheduled') return t=>!t.completed&&!t.cancelled&&!t.dueDate&&!t.startDate&&!t.scheduledDate;
			if (operator==='done') return t=>t.completed&&!t.cancelled;
			if (operator==='cancelled') return t=>!!t.cancelled;
			if (operator==='late') {
				const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
				return t=>!t.completed&&!t.cancelled&&!!t.dueDate&&t.dueDate<today;
			}
		}
		const exactId = field === 'project' || field === 'status';
		const clean = (s:string) => exactId ? s : (field==='tags'?tagText(s):s.trim()).toLowerCase();
		const wanted=clean(value ?? '');
		const selected=rule.values?.map(clean) ?? [];
		const numeric=numericField(field);
		return task=>{
			const actual=values(task,rule).map(clean).filter(Boolean);
			const empty=!actual.length || (field==='project' && actual[0]==='none');
			const matches=(s:string)=>actual.some(v=>v===s || (field==='tags' && v.startsWith(s+'/')));
			const number=Number(actual[0]);
			switch (operator) {
				case 'empty': return empty;
				case 'notEmpty': return !empty;
				case 'oneOf': return selected.some(matches);
				case 'noneOf': return !selected.some(matches);
				case 'allOf': return selected.every(matches);
				case 'range': return !empty && (!wanted || number>=+wanted) && (!end || number<=+end);
				case 'lt': return number<+wanted;
				case 'lte': return number<=+wanted;
				case 'gt': return number>+wanted;
				case 'gte': return number>=+wanted;
				case 'contains': return actual.some(s=>s.includes(wanted));
				case 'notContains': return !actual.some(s=>s.includes(wanted));
				case 'equals': return numeric ? number===+wanted : actual.includes(wanted);
				case 'notEquals': return numeric ? number!==+wanted : !actual.includes(wanted);
				default: return false;
			}
		};
	}
	function sortValue(task: GCTask, field: Exclude<TaskSortField, DateFieldType>): number | string | undefined {
		if (isMetadataField(field)) return task.metadataFields?.filter(f=>f.key === field.slice(5)).map(f=>f.value).join(' · ') || undefined;
		switch (field) {
			case 'parent': return parentName(task,hierarchy);
			case 'warning': return warningText(task,hierarchy) || undefined;
			case 'status': return statusOf(task);
			case 'project': return project(task) === 'none' ? undefined : name(project(task));
			case 'progress': return taskProgress(task, hierarchy);
			case 'tags': return task.tags?.join(' ') || undefined;
			default: return task[field] || undefined;
		}
	}
	function compare(rules: readonly TaskSortRule[], emptyLast: boolean, emptyFirst=false) {
		// Compute expensive projections lazily, especially for rarely used tiebreakers.
		const keys = rules.map(rule => {
			const {order}=rule;
			const direction = order === 'asc' ? 1 : -1;
			const missing = emptyLast ? 1 : emptyFirst ? -1 : direction;
			if (rule.field==='expression') {
				const test=compileExpression(rule.expression,condition);
				if (!test) return ()=>0;
				const ranks=new Map<GCTask,number>();
				const rank=(task:GCTask)=>{
					if (!ranks.has(task)) ranks.set(task,test(task)?0:1);
					return ranks.get(task)!;
				};
				return (a:GCTask,b:GCTask)=>(rank(a)-rank(b))*direction;
			}
			const {field}=rule;
			if (isDateField(field)) {
				return (a: GCTask, b: GCTask) => {
					const x = a[field]?.getTime(), y = b[field]?.getTime();
					if (x === y) return 0;
					if (x === undefined || !Number.isFinite(x)) return Number.isFinite(y) ? missing : 0;
					if (y === undefined || !Number.isFinite(y)) return -missing;
					return (x - y) * direction;
				};
			}
			const cache = new Map<GCTask, ReturnType<typeof sortValue>>();
			const get = (task: GCTask) => {
				if (!cache.has(task)) cache.set(task, sortValue(task, field));
				return cache.get(task);
			};
			return (a: GCTask, b: GCTask) => {
				if (field === 'priority' && ((!emptyLast && !emptyFirst) || (a.priority && b.priority))) return comparePriority(a, b) * direction;
				if (field === 'description' && ((!emptyLast && !emptyFirst) || (a.description && b.description))) return compareDescription(a, b) * direction;
				const x = get(a), y = get(b);
				if (x === y) return 0;
				if (x === undefined || y === undefined) return x === undefined ? missing : -missing;
				const result = typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y));
				return result * direction;
			};
		});
		return (a: GCTask, b: GCTask) => {
			for (const key of keys) {
				const diff = key(a, b);
				if (diff) return diff;
			}
			return 0;
		};
	}
	return { compare, condition, project, matchesSearch };
}
