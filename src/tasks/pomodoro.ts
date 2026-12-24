import { decodeRecord, encodeRecord, durations, validTrace, type Session, type TimerAction, type Mode } from './focusRecord';
import type { App } from 'obsidian';
import { getEffectiveTimezoneOffset } from '../dateUtils/timezone';

const STORAGE_KEY = 'gantt-calendar:focus-v1';
const MINUTE = 60000;
export { durations, type Mode, type Session, type TimerAction, type TimerEvent, type Trace } from './focusRecord';
interface ClockState {
	mode: Mode;
	lengths?:Partial<Record<Mode,number>>;
	sessions: Session[];
	other?: Session[];
	active?: { id?:string; projectId?: string; label: string; remaining: number; until: number | null };
}
export function completedFocus(row:Session){
	return !row.trace || (row.trace.mode==='focus' && row.trace.events.at(-1)?.action==='complete');
}
function dayOf(at:number){
	return new Date(at+getEffectiveTimezoneOffset()*MINUTE).toISOString().slice(0,10);
}
function newId(){
	const bytes=crypto.getRandomValues(new Uint8Array(16));
	return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
function snapshot(state:ClockState, previous?:ClockState & {records:Session[]}){
	const records=previous && previous.sessions===state.sessions && previous.other===state.other
		? previous.records : [...state.sessions,...(state.other??[])];
	return {...state,records};
}
const validMinutes=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=180;
function valid(data: unknown): data is ClockState {
	if (!data || typeof data !== 'object') return false;
	const { mode, sessions, active, lengths, other=[] } = data as ClockState;
	if(lengths!==undefined&&(!lengths||typeof lengths!=='object'||!Object.values(lengths).every(validMinutes)))return false;
	return Object.prototype.hasOwnProperty.call(durations, mode) && Array.isArray(sessions)
		&& Array.isArray(other) && [...sessions,...other].every(s => s && typeof s.day === 'string' && typeof s.label === 'string'
			&& Number.isFinite(s.minutes) && Number.isFinite(s.end) && validTrace(s))
		&& (!active || (typeof active.label === 'string' && Number.isFinite(active.remaining)
			&& active.remaining >= 0 && active.remaining <= (lengths?.[mode]??durations[mode]) * MINUTE
			&& (active.until === null || Number.isFinite(active.until))));
}

// Preserve the existing storage key so older installations can be upgraded in place.
function loadState(data:unknown):unknown {
	if(!data || typeof data!=='object' || !('version' in data))return data;
	if(data.version!==2 || !('records' in data) || !Array.isArray(data.records))throw Error('Unknown timer state');
	const {records,...state}=data;
	const rows=records.map(decodeRecord);
	return {...state,sessions:rows.filter(completedFocus),other:rows.filter(row=>!completedFocus(row))};
}

/** One clock per plugin instance. Only transitions are persisted. */
export class Pomodoro {
	private state: ClockState = { mode: 'focus', sessions: [] };
	private view=snapshot(this.state);
	private listeners = new Set<() => void>();
	private alarm?: number;
	private writable = true;
	constructor(private storage: Pick<App, 'loadLocalStorage' | 'saveLocalStorage'>,
		private notify: (event: Mode | 'storageError') => void) {
		try {
			const data=loadState(storage.loadLocalStorage(STORAGE_KEY));
			if (valid(data)) this.state = data;
			else if (data != null) this.writable = false;
		} catch { this.writable = false; }
		if (!this.writable) this.notify('storageError');
		this.view=snapshot(this.state);
		const active=this.state.active;
		if(active&&!active.id){
			const at=Math.min(Date.now(),active.until??Infinity);
			this.transition(active.until===null?'restorePaused':'restore',at,{...active,id:newId()});
		}else this.schedule();
	}
	importSessions(records:Session[]){
		const active=this.state.active;
		// Remote records never start a local countdown.
		const current=active&&this.state.other?.find(s=>s.trace?.id===active.id);
		const imported=active&&records.find(s=>s.trace?.id===active.id);
		const superseded=(imported?.trace?.events.length??0)>(current?.trace?.events.length??0);
		this.save({...this.state,active:superseded?undefined:active,
			sessions:records.filter(completedFocus),other:records.filter(s=>!completedFocus(s))});
	}
	snapshot = () => this.view;
	subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => { this.listeners.delete(listener); };
	};
	minutes(mode=this.state.mode){return this.state.lengths?.[mode]??durations[mode];}
	configure(mode:Mode,minutes:number){
		if(this.state.active||!validMinutes(minutes))return;
		this.save({...this.state,lengths:{...this.state.lengths,[mode]:minutes}});
	}
	remaining() {
		const { active, mode } = this.state;
		if (!active) return this.minutes(mode) * MINUTE;
		return active.until === null ? active.remaining : Math.max(0, active.until - Date.now());
	}
	private save(next: ClockState) {
		this.state = next;
		this.view = snapshot(next,this.view);
		if (this.writable) {
			try {
				const {mode,lengths,active}=next;
				this.storage.saveLocalStorage(STORAGE_KEY,{version:2,mode,lengths,active,records:this.view.records.map(encodeRecord)});
			}
			catch { this.writable = false; this.notify('storageError'); }
		}
		this.schedule();
		this.listeners.forEach(listener => listener());
	}
	private schedule() {
		window.clearTimeout(this.alarm);
		const { active, mode } = this.state;
		if (active?.until == null) return;
		const end = active.until;
		const delay = end - Date.now();
		if (delay > 0) {
			this.alarm = window.setTimeout(() => this.schedule(), Math.min(delay, this.minutes(mode) * MINUTE));
			return;
		}
		this.transition('complete',end,active);
		this.notify(mode);
	}
	private transition(action:TimerAction,at:number,active:NonNullable<ClockState['active']>){
		const {mode,sessions,other=[]}=this.state;
		const id=active.id!;
		const previous=other.find(row=>row.trace?.id===id)?.trace?.events??[];
		const minutes=this.minutes(mode), day=dayOf(at);
		const remaining=active.until===null?active.remaining:Math.max(0,active.until-at);
		const elapsedMs=Math.max(previous.at(-1)?.elapsedMs??0,minutes*MINUTE-remaining);
		const row:Session={projectId:active.projectId,label:active.label,day,end:at,minutes,
			trace:{id,mode,events:[...previous,{action,at,elapsedMs}]}};
		const rest=other.filter(s=>s.trace?.id!==id);
		const done=action==='complete';
		const next:ClockState={...this.state,other:rest,
			active:done||action==='reset'||action==='stop'?undefined:active};
		if(done&&mode==='focus'){
			next.sessions=[...sessions,row];
			next.mode=next.sessions.filter(s=>s.day===day).length%4===0?'longBreak':'break';
		}else{
			rest.push(row);
			if(done)next.mode='focus';
		}
		this.save(next);
	}
	select(mode: Mode) {
		if (!this.state.active) this.save({ ...this.state, mode });
	}
	start(label: string, projectId?: string) {
		if (this.state.active) return;
		const remaining = this.remaining();
		const at=Date.now();
		this.transition('start',at,{id:newId(),projectId,label:label.trim(),remaining,until:at+remaining});
	}
	pause() {
		const {active}=this.state;
		if(active?.until==null)return;
		const at=Date.now();
		if(active.until<=at)return this.schedule();
		this.transition('pause',at,{...active,until:null,remaining:Math.min(active.remaining,active.until-at)});
	}
	resume() {
		const {active}=this.state;
		if(active?.until!==null)return;
		const at=Date.now();
		this.transition('resume',at,{...active,until:at+active.remaining});
	}
	private finish(action:'stop'|'reset'){
		const {active}=this.state;
		if(!active)return;
		const at=Date.now();
		if(active.until!==null&&active.until<=at)return this.schedule();
		this.transition(action,at,active);
	}
	stop(){this.finish('stop');}
	reset(){this.finish('reset');}
	dispose() {
		window.clearTimeout(this.alarm);
		this.listeners.clear();
	}
}
