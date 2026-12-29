import type { GCTask, TaskTableField } from '../../../types';
import type { TaskStatus } from '../../../tasks/taskStatus';
import type { DateFieldType } from '../../../settings/types';
import type { TaskHierarchyIndex } from '../../../tasks/hierarchy/taskHierarchy';
import { taskProgress, parentName, warningText } from '../taskTable/query/fields';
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
		case 'parent': return parentName(task,ctx.hierarchy);
		case 'status': {
			const key = task.status || inferStatus(task);
			return ctx.statuses.find(s=>s.key === key)?.name ?? key;
		}
		case 'progress': return taskProgress(task,ctx.hierarchy);
		case 'warning': return warningText(task,ctx.hierarchy);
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
