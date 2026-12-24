import { isDay } from '../projects/model';

const MINUTE = 60000;
export const durations = { focus: 25, break: 5, longBreak: 15 };
export type Mode = keyof typeof durations;
export type TimerAction = 'start'|'pause'|'resume'|'stop'|'reset'|'complete'|'restore'|'restorePaused';
export interface TimerEvent { action:TimerAction; at:number; elapsedMs:number }
export interface Trace { id:string; mode:Mode; events:TimerEvent[] }
export interface Session { trace?: Trace; projectId?: string; label: string; day: string; minutes: number; end: number }

export function validTrace(row:Session){
	const t=row.trace;
	if(t===undefined)return true;
	if(!t||typeof t.id!=='string'||!t.id||!Object.prototype.hasOwnProperty.call(durations,t.mode)||!Array.isArray(t.events)||!t.events.length)return false;
	let previous:TimerEvent|undefined;
	for(const event of t.events){
		if(!event||!Number.isSafeInteger(event.at)||!Number.isFinite(+new Date(event.at))||
			!Number.isSafeInteger(event.elapsedMs)||event.elapsedMs<0||event.elapsedMs>row.minutes*MINUTE)return false;
		const action=event.action;
		if(!previous){
			if(!['start','restore','restorePaused'].includes(action)||(action==='start'&&event.elapsedMs!==0))return false;
		}else{
			const paused=['pause','restorePaused'].includes(previous.action);
			if(['reset','stop','complete'].includes(previous.action)||event.elapsedMs<previous.elapsedMs)return false;
			if(paused&&(!['resume','stop','reset'].includes(action)||event.elapsedMs!==previous.elapsedMs))return false;
			if(!paused&&!['pause','stop','reset','complete'].includes(action))return false;
		}
		if(action==='complete'&&event.elapsedMs!==row.minutes*MINUTE)return false;
		previous=event;
	}
	return previous?.at===row.end;
}

export function session(value:unknown):Session {
	const s = value as Session;
	if (!s || typeof s.label !== 'string' || typeof s.day !== 'string' ||
		!Number.isSafeInteger(s.end) || !Number.isFinite(+new Date(s.end)) ||
		!Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > 180 ||
		(s.projectId !== undefined && typeof s.projectId !== 'string') ||
		!isDay(s.day)||!validTrace(s)) throw Error('Invalid focus session');
	return {...(s.trace?{trace:s.trace}:{}),end:s.end, minutes:s.minutes, day:s.day, label:s.label, projectId:s.projectId};
}

const statusByAction = {
	start:'running',resume:'running',restore:'running',pause:'paused',restorePaused:'paused',
	stop:'stopped',reset:'reset',complete:'completed'
} as const;
const iso=(at:number)=>new Date(at).toISOString();

/** Summary is a projection at the last event, never an independent timer. */
export function encodeRecord(row:Session){
	const {trace,day,minutes,label,projectId,end}=session(row);
	const events=trace?.events??[];
	const last=events.at(-1);
	const status=last?statusByAction[last.action]:'completed';
	const updatedAt=iso(end);
	return {
		id:trace?.id??null,mode:trace?.mode??'focus',label,projectId:projectId??null,
		summary:{
			status,day,plannedMinutes:minutes,actualDurationMs:last?.elapsedMs??minutes*MINUTE,
			startedAt:events[0]?.action==='start'?iso(events[0].at):null,
			updatedAt,endedAt:status==='running'||status==='paused'?null:updatedAt
		},
		events:events.map(({action,at,elapsedMs})=>({action,at:iso(at),elapsedMs}))
	};
}

type FocusRecord=ReturnType<typeof encodeRecord>;

function timestamp(value:string){
	const at=Date.parse(value);
	if(!Number.isFinite(at)||iso(at)!==value)throw Error('Invalid focus timestamp');
	return at;
}

export function decodeRecord(value:unknown):Session{
	const record=value as FocusRecord;
	if(!record?.summary||!Array.isArray(record.events))throw Error('Invalid focus record');
	const {id,mode,label,projectId,summary,events}=record;
	if(id===null&&(events.length||mode!=='focus'))throw Error('Invalid legacy summary');
	const trace=id===null?undefined:{id,mode,events:events.map(({action,at,elapsedMs})=>({action,at:timestamp(at),elapsedMs}))};
	const row=session({trace,label,projectId:projectId??undefined,day:summary.day,minutes:summary.plannedMinutes,end:timestamp(summary.updatedAt)});
	const expected=encodeRecord(row).summary;
	for(const field of Object.keys(expected) as (keyof typeof expected)[]){
		if(summary[field]!==expected[field])throw Error('Inconsistent focus summary');
	}
	return row;
}
