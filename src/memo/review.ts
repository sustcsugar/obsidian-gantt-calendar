import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';

import {validWeights} from './preferences';

const grades = {again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy} as const;
type Grade = keyof typeof grades;
export interface ReviewOptions {
	fsrsWeights?:number[];
 reviewArchived?:boolean;
	fsrsEnableShortTerm?:boolean;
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
	dueAt?:number;
	history?: {day:string; rating:Grade; due:string; at?:number}[];
	interval?: number;
	due?: string;
}

export function reviewQueue<T>(rows:T[],all:T[],day:string,limit:number,get:(row:T)=>ReviewState|undefined){
 const graded=(row:T)=>get(row)?.history?.at(-1)?.day===day;
 let remaining=limit-all.filter(graded).length;
 return rows.filter(row=>graded(row) || remaining-- > 0);
}

export function isDue(mark:ReviewState|undefined,day:string,now=Date.now()){
 return !!mark?.due && (mark.dueAt!==undefined?mark.dueAt<=now:mark.due<=day);
}

// Queue dates are local calendar days. Use UTC noon to make scheduling independent of DST.
export function review(previous: ReviewState, rating: Grade, day: string, options: ReviewOptions = {},now=new Date()):ReviewState {
	const short=!!options.fsrsEnableShortTerm;
	const date = short?now:new Date(day + 'T12:00:00Z');
	const history = previous.history ?? [];
	if (history.length && (short ? !isDue(previous,day,+date) : history[history.length - 1].day >= day)) return previous;
	const maximum = options.fsrsMaximumInterval ?? 36500;
	const scheduler = fsrs({
		enable_short_term: short,
		...(validWeights(options.fsrsWeights)?{w:options.fsrsWeights}:{}),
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
	const dueAt=short&&card.scheduled_days===0?+card.due:undefined;
	const due = new Date(+card.due-(short?card.due.getTimezoneOffset()*60000:0)).toISOString().slice(0,10);
	return {card, due, dueAt, interval: card.scheduled_days, history: [...history, {day, rating, due,at:+date}]};
}
