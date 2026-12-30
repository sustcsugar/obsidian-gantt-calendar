import type { GCTask } from '../../../types';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import type { Card } from './layout';
import { anchorDate, buildReview, step, type Period } from './review';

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
export function filterRows(tasks: GCTask[], card: Card, _today: Date, filters: Filters, _monday: boolean) {
	const { date, tag, range } = card.follow ? filters : {};
	const end = range && step(range.start, range.period, 1);
	const rows = tasks.filter((t) => {
		if (t.cancelled) return false;
		if (tag && !t.tags?.includes(tag)) return false;
		const anchor = anchorDate(t);
		const actual = t.completed ? t.completionDate : anchor;
		if (date && (!actual || !formatDate(actual).startsWith(date))) return false;
		if (range && end && range.kind !== 'focus') {
			if ((range.kind === 'open' && t.completed) || (range.kind === 'done' && !t.completed)) return false;
			if (!actual || actual < range.start || actual >= end) return false;
		}
		return true;
	});
	return rows.slice(0, card.limit ?? 100);
}
