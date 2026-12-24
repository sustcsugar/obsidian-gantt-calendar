import type { App } from 'obsidian';
import { getEffectiveTimezoneOffset } from '../dateUtils/timezone';

const STORAGE_KEY = 'gantt-calendar:focus-v1';
const MINUTE = 60000;
export const durations = { focus: 25, break: 5, longBreak: 15 };
export type Mode = keyof typeof durations;
export interface Session { projectId?: string; label: string; day: string; minutes: number; end: number }
interface ClockState {
	mode: Mode;
	lengths?:Partial<Record<Mode,number>>;
	sessions: Session[];
	active?: { projectId?: string; label: string; remaining: number; until: number | null };
}
const validMinutes=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=180;
function valid(data: unknown): data is ClockState {
	if (!data || typeof data !== 'object') return false;
	const { mode, sessions, active, lengths } = data as ClockState;
	if(lengths!==undefined&&(!lengths||typeof lengths!=='object'||!Object.values(lengths).every(validMinutes)))return false;
	return Object.prototype.hasOwnProperty.call(durations, mode) && Array.isArray(sessions)
		&& sessions.every(s => s && typeof s.day === 'string' && typeof s.label === 'string'
			&& Number.isFinite(s.minutes) && Number.isFinite(s.end))
		&& (!active || (typeof active.label === 'string' && Number.isFinite(active.remaining)
			&& active.remaining >= 0 && active.remaining <= (lengths?.[mode]??durations[mode]) * MINUTE
			&& (active.until === null || Number.isFinite(active.until))));
}

/** One clock per plugin instance. Only transitions are persisted. */
export class Pomodoro {
	private state: ClockState = { mode: 'focus', sessions: [] };
	private listeners = new Set<() => void>();
	private alarm?: number;
	private writable = true;
	constructor(private storage: Pick<App, 'loadLocalStorage' | 'saveLocalStorage'>,
		private notify: (event: Mode | 'storageError') => void) {
		try {
			const data: unknown = storage.loadLocalStorage(STORAGE_KEY);
			if (valid(data)) this.state = data;
			else if (data != null) this.writable = false;
		} catch { this.writable = false; }
		if (!this.writable) this.notify('storageError');
		this.schedule();
	}
	importSessions(sessions:Session[]){this.save({...this.state,sessions});}
	snapshot = () => this.state;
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
		if (this.writable) {
			try { this.storage.saveLocalStorage(STORAGE_KEY, next); }
			catch { this.writable = false; this.notify('storageError'); }
		}
		this.schedule();
		this.listeners.forEach(listener => listener());
	}
	private schedule() {
		window.clearTimeout(this.alarm);
		const { active, mode, sessions } = this.state;
		if (active?.until == null) return;
		const end = active.until;
		const delay = end - Date.now();
		if (delay > 0) {
			this.alarm = window.setTimeout(() => this.schedule(), Math.min(delay, this.minutes(mode) * MINUTE));
			return;
		}
		const day = new Date(end + getEffectiveTimezoneOffset() * MINUTE).toISOString().slice(0, 10);
		if (mode === 'focus') {
			const completed = { projectId: active.projectId, label: active.label, day, end, minutes: this.minutes(mode) };
			const long = (sessions.filter(s => s.day === day).length + 1) % 4 === 0;
			this.save({ lengths:this.state.lengths,mode: long ? 'longBreak' : 'break', sessions: [...sessions, completed] });
		} else this.save({ lengths:this.state.lengths,mode: 'focus', sessions });
		this.notify(mode);
	}
	select(mode: Mode) {
		if (!this.state.active) this.save({ ...this.state, mode });
	}
	start(label: string, projectId?: string) {
		if (this.state.active) return;
		const remaining = this.remaining();
		this.save({ ...this.state, active: { projectId, label: label.trim(), remaining, until: Date.now() + remaining } });
	}
	pause() {
		const { active } = this.state;
		if (active?.until == null) return;
		if (!this.remaining()) return this.schedule();
		this.save({ ...this.state, active: { ...active, until: null, remaining: this.remaining() } });
	}
	resume() {
		const { active } = this.state;
		if (active?.until === null) this.save({ ...this.state, active: { ...active, until: Date.now() + active.remaining } });
	}
	reset() {
		if (this.state.active && !this.remaining()) return this.schedule();
		this.save({ ...this.state,active:undefined });
	}
	dispose() {
		window.clearTimeout(this.alarm);
		this.listeners.clear();
	}
}
