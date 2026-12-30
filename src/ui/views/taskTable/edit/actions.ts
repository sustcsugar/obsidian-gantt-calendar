import type { DateFieldType } from '../../../../settings/types';
import type { GCTask } from '../../../../types';
import type { Project } from '../../../../projects/model';
import type { Assignment } from '../../../../projects/routing';
import { parseRepeatRule } from '../../../../tasks/recurrenceCalculator';
import type { TaskUpdates } from '../../../../tasks/taskSerializer';
import { extractTags, extractTaskDescription, normalizeSpaces } from '../../../../tasks/taskParser/utils';
import { RegularExpressions } from '../../../../utils/RegularExpressions';
import { ordinal } from '../../../components/taskDateRange';
import type { FailureReason } from './labels';

export type TableAction =
	| { kind: 'description' | 'status'; value: string }
	| { kind: 'project'; value: Assignment; inherited?: Project }
	| { kind: 'priority'; value: NonNullable<TaskUpdates['priority']> }
	| { kind: 'tags' | 'addTags' | 'removeTags'; value: string[] }
	| { kind: 'repeat'; value: string | null }
	| { kind: 'completed'; value: boolean }
	| { kind: 'date'; field: DateFieldType; value: Date | null; precision: 'day' | 'time' }
	| { kind: 'delete' } | { kind: 'open' };

export type DateShortcut = 'today' | 'tomorrow' | 'weekend' | 'monday';
export function dateShortcut(key: DateShortcut, now = new Date()): Date {
	const weekday = now.getDay() || 7;
	const days = { today: 0, tomorrow: 1, weekend: Math.max(0, 6 - weekday), monday: 8 - weekday };
	return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days[key]);
}

export class TableEditError extends Error {
	constructor(readonly reason: FailureReason) { super(reason); }
}

function statusPatch(task: GCTask, status: string, now: Date): TaskUpdates {
	const completed = status === 'done', cancelled = status === 'canceled';
	return {
		status, completed, cancelled,
		completionDate: completed ? task.completionDate ?? now : null,
		cancelledDate: cancelled ? task.cancelledDate ?? now : null,
	};
}

function datePatch(task: GCTask, action: Extract<TableAction, { kind:'date' }>, now: Date): TaskUpdates {
	const { field, precision } = action;
	const value = action.value && new Date(action.value);
	if (value) {
		if (!Number.isFinite(+value)) throw new TableEditError('invalid');
		if (precision === 'day') value.setHours(0,0,0,0);
		else value.setSeconds(0,0);
	}
	const linked = field === 'completionDate' ? 'done' : field === 'cancelledDate' ? 'canceled' : null;
	const status = linked && (value || task.status === linked) ? statusPatch(task, value ? linked : 'todo', now) : {};
	const dates = { ...task.datePrecision, [field]: precision };
	const start = field === 'startDate' ? value : task.startDate;
	const due = field === 'dueDate' ? value : task.dueDate;
	if ((field === 'startDate' || field === 'dueDate') && start && due &&
		(dates.startDate === 'time' && dates.dueDate === 'time' ? due < start : ordinal(due) < ordinal(start))) {
		throw new TableEditError('order');
	}
	return { ...status, [field]: value, datePrecision: { [field]: precision } };
}

/** Assignment needs a live project index and approval. Never turn unverified choices into a patch here. */
export function tablePatch(task: GCTask, action: Exclude<TableAction, {kind:'delete' | 'open' | 'project'}>, now: Date): TaskUpdates | null {
	switch (action.kind) {
		case 'completed':
			return task.completed === action.value ? null : statusPatch(task, action.value ? 'done' : 'todo', now);
		case 'status':
			return task.status === action.value && !task.cancelled && !task.completed && task.checkboxSymbol === ' '
				? null : statusPatch(task, action.value, now);
		case 'priority': return task.priority === action.value ? null : {priority: action.value};
		case 'date': return datePatch(task, action, now);
		case 'description': {
			const title = normalizeSpaces(action.value);
			if (!title || action.value.includes('\n') || action.value.includes('\r') || title.includes('%%') ||
				RegularExpressions.projectReserved.test(title) || extractTaskDescription(title) !== title) throw new TableEditError('invalid');
			return task.description === title ? null : {content:title};
		}
		case 'repeat': {
			const rule = action.value && parseRepeatRule(action.value);
			if (action.value !== null && (!rule || rule.interval < 1 || !Number.isSafeInteger(rule.interval) ||
				action.value.includes('\n') || action.value.includes('\r'))) throw new TableEditError('invalid');
			return (task.repeat ?? null) === action.value ? null : { repeat: action.value };
		}
		case 'tags':
		case 'addTags':
		case 'removeTags': {
			const changes = new Set(action.value.map(tag => tag.trim()).map(tag => tag.startsWith('#') ? tag.slice(1) : tag));
			for (const tag of changes) {
				if (!tag || extractTags('#' + tag)[0] !== tag) throw new TableEditError('invalid');
			}
			const before = task.tags ?? [];
			const tags = action.kind === 'tags' ? [...changes] : action.kind === 'addTags'
				? [...new Set([...before, ...changes])] : before.filter(tag => !changes.has(tag));
			return JSON.stringify(before) === JSON.stringify(tags) ? null : {tags};
		}
	}
}
