import type { GCTask, SortState, TaskTableField } from '../../../types';
import type { TaskStatus } from '../../../tasks/taskStatus';
import type { DateFieldType } from '../../../settings/types';
import { compareDescription, comparePriority } from '../../../tasks/taskSorter';
import { getParentNode, getHierarchyNode, type TaskHierarchyIndex } from '../../../tasks/hierarchy/taskHierarchy';
import { computeNodeStats } from '../../../tasks/hierarchy/aggregate';
import { getVirtualMetadata } from '../../../tasks/virtualTaskGenerator';
import { projectSummary, type ProjectIndex } from '../../../projects/model';
import { i18n } from '../../../i18n/i18n';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { inferStatus } from '../../utils/taskFilters';

export interface CellContext {
	hierarchy: TaskHierarchyIndex | null;
	projects: ProjectIndex;
	statuses: TaskStatus[];
}

function value(task: GCTask, id: TaskTableField, ctx: CellContext): string | number | Date | undefined {
	switch (id) {
		case 'createdDate':
		case 'startDate':
		case 'scheduledDate':
		case 'dueDate':
		case 'completionDate':
		case 'cancelledDate':
			return task[id] instanceof Date && Number.isFinite(+task[id]) ? task[id] : undefined;
		case 'description':
		case 'fileName':
		case 'filePath':
		case 'repeat':
			return task[id];
		case 'lineNumber': return task.lineNumber || undefined;
		case 'format': return task.format === 'tasks' ? 'Tasks' : task.format === 'dataview' ? 'Dataview' : '';
		case 'tags': return task.tags?.map(tag=>'#'+tag).join('  ');
		case 'priority': return i18n.t(`common.priority.${task.priority || 'normal'}`);
		case 'project': return projectSummary(task,ctx.projects)?.name;
		case 'parent': return (getVirtualMetadata(task)?.sourceTask ?? getParentNode(ctx.hierarchy,task)?.task)?.description;
		case 'status': {
			const key = task.status || inferStatus(task);
			return ctx.statuses.find(s=>s.key === key)?.name ?? key;
		}
		case 'progress': {
			const node = !getVirtualMetadata(task) && getHierarchyNode(ctx.hierarchy,task);
			return node && node.hasChildren ? computeNodeStats(node).progress : task.completed ? 100 : 0;
		}
		case 'warning': {
			const node = getHierarchyNode(ctx.hierarchy,task);
			const issue = node && (node.duplicateTid || node.invalidParent || node.orphan || node.cyclic ||
				(node.tid && ctx.hierarchy?.duplicateTids.has(node.tid)) || getHierarchyNode(ctx.hierarchy,node.rootTask)?.cyclic);
			return [task.warning, issue && i18n.t('views.listMode.relationWarning')].filter(Boolean).join(' · ');
		}
		default: return task.metadataFields?.filter(f=>f.key === id.slice(5)).map(f=>f.value).join(' · ');
	}
}

export function cellText(task: GCTask, id: TaskTableField, ctx: CellContext): string {
	const v = value(task,id,ctx);
	if (v instanceof Date) {
		const precision = task.datePrecision?.[id as DateFieldType];
		return formatDate(v, precision === 'time' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
	}
	return id === 'progress' ? v+'%' : String(v ?? '');
}

const collator = new Intl.Collator('zh-CN', {numeric:true});

export function tableCompare(sort: SortState, ctx: CellContext) {
	const dir = sort.order === 'desc' ? -1 : 1;
	const key = sort.field;
	const cache = new WeakMap<GCTask, ReturnType<typeof value>>();
	function read(task: GCTask) {
		if (!cache.has(task)) cache.set(task,value(task,key,ctx));
		return cache.get(task);
	}
	return (a: GCTask, b: GCTask) => {
		if (key === 'description') return dir * compareDescription(a,b);
		if (key === 'priority') return dir * (comparePriority(a,b) || compareDescription(a,b));
		const x = read(a);
		const y = read(b);
		const missingX = x == null || x === '';
		const missingY = y == null || y === '';
		if (missingX !== missingY) return missingX ? 1 : -1;
		const result = typeof x === 'string' && typeof y === 'string' ? collator.compare(x,y) : Number(x) - Number(y);
		return dir * (result || compareDescription(a,b));
	};
}
