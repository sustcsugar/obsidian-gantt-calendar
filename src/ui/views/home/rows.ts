import type { GCTask } from '../../../types';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { sortTasks } from '../../../tasks/taskSorter';
import type { Card } from './layout';
import { anchorDate, buildReview, periodStart, step, type Period } from './review';

export type Filters = {
	project?: string;
	date?: string;
	tag?: string;
	range?: { start: Date; period: Period; kind: 'all' | 'done' | 'open' | 'focus' };
};
const cache = new WeakMap<readonly GCTask[], ReturnType<typeof buildReview>>();
export function reviewFor(tasks: GCTask[]) {
	let index = cache.get(tasks);
	if (!index) {
		index = buildReview(tasks);
		cache.set(tasks, index);
	}
	return index;
}
export function filterRows(tasks: GCTask[], card: Card, today: Date, filters: Filters, monday: boolean) {
	const { date, tag, range } = card.follow ? filters : {};
	const fixed = card.tag?.trim();
	const period = card.day === 'month' ? 'month' : 'week';
	const from = periodStart(today, period, monday),
		to = step(from, period, 1);
	const end = range && step(range.start, range.period, 1);
	const day = formatDate(today);
	const rows = tasks.filter((t) => {
		if (t.cancelled) return false;
		if (fixed && !t.tags?.includes(fixed.startsWith('#') ? fixed.slice(1) : fixed)) return false;
		if (tag && !t.tags?.includes(tag)) return false;
		if ((card.status === 'open' && t.completed) || (card.status === 'done' && !t.completed)) return false;
		const anchor = anchorDate(t);
		if (card.day === 'today' && (!anchor || formatDate(anchor) !== day)) return false;
		if ((card.day === 'week' || card.day === 'month') && (!anchor || anchor < from || anchor >= to)) return false;
		const actual = t.completed ? t.completionDate : anchor;
		if (date && (!actual || !formatDate(actual).startsWith(date))) return false;
		if (range && end && range.kind !== 'focus') {
			if ((range.kind === 'open' && t.completed) || (range.kind === 'done' && !t.completed)) return false;
			if (!actual || actual < range.start || actual >= end) return false;
		}
		return true;
	});
	const sorted =
		card.sort === 'priority'
			? sortTasks(rows, { field: 'priority', order: 'asc' })
			: card.sort === 'due'
				? sortTasks(rows, { field: 'dueDate', order: 'asc' })
				: rows;
	return sorted.slice(0, card.limit ?? 100);
}
