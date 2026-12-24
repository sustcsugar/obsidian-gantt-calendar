import { RegularExpressions } from '../utils/RegularExpressions';
import {isDay} from '../projects/model';
import type { App } from 'obsidian';
import type { Pomodoro, Session } from './pomodoro';

export const journalPath = 'Gantt Focus.md';
export function resolveJournalPath(value=''){
 const path=value.trim()||journalPath;
 const name=path.split('/').pop()!;
 if(path.split('/').some(part=>!part||part!==part.trim()||part.startsWith('.')||part.endsWith('.')||RegularExpressions.projectUnsafePath.test(part))
  ||(name.includes('.')&&!name.toLowerCase().endsWith('.md')))throw Error('Invalid Markdown path');
 return name.includes('.')?path:path+'.md';
}

export function reservedJournal(path:string,settings:{focusJournalPath?:string;focusJournal?:boolean}){
 if(settings.focusJournal===false)return false;
 try{return path.toLowerCase()===resolveJournalPath(settings.focusJournalPath).toLowerCase();}
 catch{return false;}
}

const header = '# Gantt Focus\n\n<!-- gantt-calendar:focus-v1 -->\n\n';
const key = (s: Session) => JSON.stringify([s.end,s.minutes,s.day,s.label,s.projectId]);

function session(value:unknown):Session {
	const s = value as Session;
	if (!s || typeof s.label !== 'string' || typeof s.day !== 'string' ||
		!Number.isSafeInteger(s.end) || !Number.isFinite(+new Date(s.end)) ||
		!Number.isInteger(s.minutes) || s.minutes < 1 || s.minutes > 180 ||
		(s.projectId !== undefined && typeof s.projectId !== 'string') ||
		!isDay(s.day)) throw Error('Invalid focus session');
	return {end:s.end, minutes:s.minutes, day:s.day, label:s.label, projectId:s.projectId};
}

export function mergeSessions(a:Session[],b:Session[]){
	const unique = new Map<string,Session>();
	for(const s of [...a,...b]) unique.set(key(s),s);
	return [...unique.values()].sort((x,y)=>x.end-y.end);
}

export function readJournal(text:string){
	const normalized=text.split('\r\n').join('\n');
	if(!normalized.startsWith(header))throw Error('Unexpected focus journal');
	return normalized.slice(header.length).split('\n').filter(Boolean).map(line=>{
		if(!line.startsWith('    '))throw Error('Unexpected focus journal line');
		return session(JSON.parse(line));
	});
}

export function writeJournal(text:string,rows:Session[]){
	const known = new Set((text ? readJournal(text) : []).map(key));
	const missing=mergeSessions([],rows).filter(s=>!known.has(key(s)));
	if(!missing.length)return text||header;
	const newline=text.includes('\r\n')?'\r\n':'\n';
	return (text||header)+(text&&!text.endsWith('\n')?newline:'')+
		missing.map(s=>'    '+JSON.stringify(session(s))+newline).join('');
}

/** One serialized read/merge per vault event. Only append missing sessions, never replace foreign notes. */
export function watchJournal(app:App,clock:Pomodoro,failed:()=>void,configured?:string){
	const path=resolveJournalPath(configured);
	const vault=app.vault;
	let stopped=false, pending=false, running=false, warned=false;
	let sessions=clock.snapshot().sessions;
	async function sync(){
		const file=vault.getFileByPath(path);
		if(!file){
			if(!sessions.length||stopped)return;
			const folder=path.slice(0,Math.max(0,path.lastIndexOf('/')));
			if(folder&&!vault.getAbstractFileByPath(folder))await vault.createFolder(folder);
			if(!stopped)await vault.create(path,writeJournal('',sessions));
			return;
		}
		const before=await vault.read(file);
		if(stopped||file.path!==path)return;
		const incoming=before?readJournal(before):[];
		const merged=mergeSessions(sessions,incoming);
		if(merged.length>new Set(incoming.map(key)).size){
			await vault.process(file,current=>{
				if(stopped||file.path!==path)return current;
				if(current)readJournal(current);
				return writeJournal(current,merged);
			});
		}
		if(!stopped&&merged.length>sessions.length)clock.importSessions(mergeSessions(sessions,merged));
	}
	async function flush(){
		if(running)return;
		running=true;
		while(pending&&!stopped){
			pending=false;
			try{await sync();warned=false;}
			catch{if(!warned&&!stopped)failed();warned=true;}
		}
		running=false;
	}
	const request=()=>{pending=true;void flush();};
	const changed=(file:{path:string})=>{if(file.path===path)request();};
	const refs=[vault.on('create',changed),vault.on('modify',changed),vault.on('rename',changed)];
	const unsubscribe=clock.subscribe(()=>{
		if(sessions===clock.snapshot().sessions)return;
		sessions=clock.snapshot().sessions;
		request();
	});
	request();
	return ()=>{stopped=true;unsubscribe();refs.forEach(ref=>vault.offref(ref));};
}
