import { getTaskDateField, resolveAnchorDateField, type GCTask } from '../../../types';
import { generateVirtualInstances, isVirtualTask } from '../../../tasks/virtualTaskGenerator';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';

export type Period = 'week' | 'month';
export function periodStart(date: Date, period: Period, monday: boolean): Date {
	const y = date.getFullYear(), m = date.getMonth();
	return new Date(y, m, period === 'month' ? 1 : date.getDate() - (date.getDay() + (monday ? 6 : 0)) % 7);
}
export function step(start: Date, period: Period, offset: number) {
	return period === 'month' ? new Date(start.getFullYear(), start.getMonth() + offset, 1)
		: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * offset);
}

type Dated = GCTask & { completionDate: Date };
export function buildReview(tasks: readonly GCTask[]) {
	const done: Dated[] = [], unknown: GCTask[] = [], created: Date[] = [];
	for (const task of tasks) {
		if (isVirtualTask(task)) continue;
		if (task.createdDate) created.push(task.createdDate);
		if (!task.completed || task.cancelled) continue;
		if (task.completionDate && Number.isFinite(task.completionDate.getTime())) done.push(task as Dated);
		else unknown.push(task);
	}
	done.sort((a, b) => b.completionDate.getTime() - a.completionDate.getTime());
	return { done, unknown, created };
}
export function onSchedule(task: Dated): boolean | undefined {
	const due = task.dueDate;
	if (!due || !Number.isFinite(due.getTime())) return;
	const finished = task.completionDate;
	const sameDay = formatDate(finished) === formatDate(due);
	if (sameDay && task.datePrecision?.dueDate !== 'time') return true;
	if (sameDay && task.datePrecision?.completionDate !== 'time') return;
	return finished <= due;
}

export function summarize(index: ReturnType<typeof buildReview>, start: Date, period: Period, today?: Date) {
	const end = step(start, period, 1);
	const days = [];
	for (const day = new Date(start); day < end; day.setDate(day.getDate() + 1)) {
		days.push({ day: new Date(day), count: 0 });
	}
	const inRange = (d: Date) => d >= start && d < end;
	const tasks = index.done.filter(t => inRange(t.completionDate));
	let eligible = 0, onTime = 0;
	for (const task of tasks) {
		const date = task.completionDate;
		const offset = period === 'month' ? date.getDate() - 1 : (date.getDay() + 7 - start.getDay()) % 7;
		days[offset].count++;
		const met = onSchedule(task);
		if (met !== undefined) eligible++;
		if (met) onTime++;
	}
	// Compare an unfinished period to the same number of elapsed calendar days.
	const prior = step(start, period, -1);
	const until = new Date(start);
	if (today && inRange(today)) {
		const elapsed = days.filter(d => d.day <= today).length;
		const aligned = new Date(prior);
		aligned.setDate(aligned.getDate() + elapsed);
		if (aligned < until) until.setTime(aligned.getTime());
	}
	const previous = index.done.filter(t => t.completionDate >= prior && t.completionDate < until).length;
	return { days, tasks, eligible, onTime, created: index.created.filter(inRange).length, end, previous, prior, until };
}

export function portrait(index: ReturnType<typeof buildReview>, year: number) {
	return annualCounts(index.done, year, task => task.completionDate);
}

export function anchorDate(task: GCTask) {
	const field = resolveAnchorDateField(task);
	return field ? getTaskDateField(task, field) : undefined;
}

export function plannedYear(tasks: GCTask[], year: number, limit: number, matches?:(task:GCTask)=>boolean) {
	const real = tasks.filter(t => !t.cancelled && !isVirtualTask(t));
	const previews = generateVirtualInstances(real, new Date(year, 0, 1), new Date(year, 11, 31, 23, 59, 59, 999), undefined, limit);
	const candidates=[...real,...previews];
	return annualCounts(matches?candidates.filter(matches):candidates, year, anchorDate);
}

function annualCounts(tasks: GCTask[], year: number, dateOf: (task: GCTask) => Date | undefined) {
	const byMonth: GCTask[][] = Array.from({length: 12}, () => []);
	const months = Array<number>(12).fill(0);
	const firstDay = Date.UTC(year, 0, 1) / 86400000;
	const activity = Array<number>(Date.UTC(year + 1, 0, 1) / 86400000 - firstDay).fill(0);
	const tagCounts = new Map<string, {tag:string; count:number; months:number[]}>();
	let total = 0, active = 0, streak = 0, run = 0;
	for (const t of tasks) {
		const date = dateOf(t);
		if (date?.getFullYear() !== year) continue;
		total++;
		months[date.getMonth()]++;
		byMonth[date.getMonth()].push(t);
		for (const tag of new Set(t.tags)) {
			const row = tagCounts.get(tag) ?? {tag, count:0, months:Array<number>(12).fill(0)};
			row.count++;
			row.months[date.getMonth()]++;
			tagCounts.set(tag, row);
		}
		// Calendar ordinals are independent of daylight-saving transitions and input order.
		activity[Date.UTC(year, date.getMonth(), date.getDate()) / 86400000 - firstDay]++;
	}
	for (const count of activity) {
		run = count ? run + 1 : 0;
		if (count) active++;
		streak = Math.max(streak, run);
	}
	const tagMonths = [...tagCounts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
	const tags = tagMonths.map(({tag,count}) => [tag,count] as const);
	const count = Math.max(...activity);
	const peak = new Date(year, 0, activity.indexOf(count) + 1);
	const best = count ? { count, date: formatDate(peak), day: peak } : null;
	return { total, months, byMonth, tags, tagMonths, active, streak, activity, best };
}
