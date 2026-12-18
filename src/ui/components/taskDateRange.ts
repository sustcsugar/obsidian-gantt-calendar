export type Dates = Record<string, Date | null>;
export type Precision = Record<string, 'time' | 'day'>;
export interface Selection {
	dates: Dates;
	precision: Precision;
	field: string;
	phase: 'first' | 'pair' | 'adjust';
	implicit: boolean;
	locked: boolean;
}

export function parseClock(text: string): number | null {
	const parts = text.trim().split(':');
	if (parts.length > 2 || parts.some(p => !p || [...p].some(c => c < '0' || c > '9'))) return null;
	if (parts.length === 2 && parts[1].length !== 2) return null;
	const digits = parts.join('');
	if (digits.length > 4) return null;
	const h = Number(digits.length <= 2 ? digits : digits.slice(0, -2));
	const m = digits.length <= 2 ? 0 : Number(digits.slice(-2));
	return h < 24 && m < 60 ? h * 60 + m : null;
}

export const endpoint = (key: string) => key === 'startDate' || key === 'dueDate';
export const ordinal = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
export const timed = (s: Selection, field = s.field) => !!s.dates[field] &&
	(s.precision[field] === 'time' || (!s.precision[field] && !!(s.dates[field]?.getHours() || s.dates[field]?.getMinutes())));

export function replaceDate(s: Selection, value: Date | null, time: boolean): Selection {
	const { field, dates, precision } = s;
	const next = { ...dates, [field]: value };
	if (field === 'startDate' && value && time && s.locked && dates.startDate && dates.dueDate &&
		timed(s, 'startDate') && timed(s, 'dueDate')) {
		next.dueDate = new Date(+value + (+dates.dueDate - +dates.startDate));
	}
	return { ...s, dates: next, implicit: s.implicit && field !== 'dueDate',
		precision: { ...precision, [field]: time && value ? 'time' : 'day' } };
}

// Hover and click share this pure calculation. A provisional due date is not a chosen endpoint.
export function pickDate(s: Selection, day: Date): Selection {
	let { field } = s;
	const { startDate: start, dueDate: due } = s.dates;
	const n = ordinal(day);
	if (endpoint(field) && s.phase === 'pair' && !!start !== !!due) {
		const first = (start || due)!;
		const earlier = n < ordinal(first) || (n === ordinal(first) && !!due);
		const precision = timed(s, start ? 'startDate' : 'dueDate') ? 'time' : 'day';
		return { ...s, field: earlier ? 'startDate' : 'dueDate', phase: 'adjust', implicit: false,
			dates: { ...s.dates, startDate: earlier ? day : first, dueDate: earlier ? first : day },
			precision: { ...s.precision, startDate: earlier ? 'day' : precision, dueDate: earlier ? precision : 'day' } };
	}
	if (endpoint(field) && s.phase === 'adjust' && start && due) {
		const distance = Math.abs(n - ordinal(start)) - Math.abs(n - ordinal(due));
		if (distance) field = distance < 0 ? 'startDate' : 'dueDate';
	}
	const prev = s.dates[field];
	const value = new Date(day);
	if (prev && timed(s, field)) value.setHours(prev.getHours(), prev.getMinutes(), prev.getSeconds(), prev.getMilliseconds());
	const result = replaceDate({ ...s, field }, value, timed(s, field));
	if (!endpoint(field)) return result;
	if (s.implicit && field === 'startDate' && !start) result.dates.dueDate = null;
	result.implicit = false;
	result.phase = result.dates.startDate && result.dates.dueDate ? 'adjust' : 'pair';
	return result;
}
