import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';

const grades = {again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy} as const;
type Grade = keyof typeof grades;
export interface ReviewOptions {
	showHomeMemos?: boolean;
	floatingMemo?: boolean;
	showDayMemos?: boolean;
	fsrsRequestRetention?: number;
	fsrsMaximumInterval?: number;
	fsrsEnableFuzz?: boolean;
	fsrsDailyLimit?: number;
}
export interface ReviewState {
	card?: Card;
	history?: {day:string; rating:Grade; due:string}[];
	interval?: number;
	due?: string;
}

// Queue dates are local calendar days. Use UTC noon to make scheduling independent of DST.
export function review(previous: ReviewState, rating: Grade, day: string, options: ReviewOptions = {}) {
	const date = new Date(day + 'T12:00:00Z');
	const history = previous.history ?? [];
	if (history.length && history[history.length - 1].day >= day) return previous;
	const maximum = options.fsrsMaximumInterval ?? 36500;
	const scheduler = fsrs({
		enable_short_term: false,
		enable_fuzz: options.fsrsEnableFuzz ?? false,
		request_retention: options.fsrsRequestRetention ?? 0.9,
		maximum_interval: maximum,
	});
	const {card} = scheduler.next(previous.card ?? createEmptyCard(date), date, grades[rating]);
	// FSRS can separate adjacent ratings beyond the configured maximum.
	if (card.scheduled_days > maximum) {
		card.scheduled_days = maximum;
		card.due = new Date(date.getTime() + maximum * 86400000);
	}
	const due = card.due.toISOString().slice(0,10);
	return {card, due, interval: card.scheduled_days, history: [...history, {day, rating, due}]};
}
