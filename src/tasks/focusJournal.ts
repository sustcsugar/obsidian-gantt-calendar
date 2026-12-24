import { RegularExpressions } from '../utils/RegularExpressions';
import { decodeRecord, encodeRecord, session } from './focusRecord';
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

const legacyHeader = '# Gantt Focus\n\n<!-- gantt-calendar:focus-v1 -->\n\n';
const header = legacyHeader.replace('focus-v1','focus-v2');
const openBlock = '```json\n';
const closeBlock = '\n```';
const key = (s: Session) => s.trace?'id:'+s.trace.id:JSON.stringify([s.end,s.minutes,s.day,s.label,s.projectId]);

export function mergeSessions(a:Session[],b:Session[]){
	const unique = new Map<string,Session>();
	for(const row of [...a,...b]){
		const id=key(row),old=unique.get(id);
		if(old?.trace&&row.trace){
			const left=old.trace.events,right=row.trace.events;
			const count=Math.min(left.length,right.length);
			if(row.minutes!==old.minutes||row.projectId!==old.projectId||row.label!==old.label||row.trace.mode!==old.trace.mode||
				left.slice(0,count).some((e,i)=>e.at!==right[i].at||e.action!==right[i].action||e.elapsedMs!==right[i].elapsedMs))
				throw Error('Diverging timer histories');
			if(left.length>=right.length)continue;
		}
		if(!old||row.trace)unique.set(id,row);
	}
	return [...unique.values()].sort((x,y)=>x.end-y.end);
}

function parseJournal(text:string){
	const normalized=text.split('\r\n').join('\n');
	if(normalized.startsWith(legacyHeader)){
		const rows=normalized.slice(legacyHeader.length).split('\n').filter(Boolean).map(line=>{
			if(!line.startsWith('    '))throw Error('Unexpected focus journal line');
			return session(JSON.parse(line));
		});
		return {rows,blocks:undefined};
	}
	if(!normalized.startsWith(header))throw Error('Unexpected focus journal');
	const body=normalized.slice(header.length).trim();
	if(!body)return {rows:[],blocks:[]};
	if(!body.endsWith(closeBlock))throw Error('Incomplete focus record');
	const blocks=body.slice(0,-closeBlock.length).split(closeBlock+'\n\n');
	const rows=blocks.map(block=>{
		if(!block.startsWith(openBlock))throw Error('Unexpected focus record');
		return decodeRecord(JSON.parse(block.slice(openBlock.length)));
	});
	return {rows,blocks};
}

export function readJournal(text:string){
	return parseJournal(text).rows;
}

export function writeJournal(text:string,rows:Session[]){
	return updateJournal(text,rows,text?parseJournal(text):{rows:[],blocks:undefined});
}

function updateJournal(text:string,rows:Session[],parsed:ReturnType<typeof parseJournal>){
	const existing=parsed.rows;
	const merged=new Map(mergeSessions(existing,rows).map(s=>[key(s),s]));
	const ordered=existing.map(current=>{
		const id=key(current),next=merged.get(id);
		if(!next)throw Error('Duplicate journal row');
		merged.delete(id);
		return next;
	});
	if(parsed.blocks && !merged.size && ordered.every((s,i)=>s===existing[i]))return text;
	const blocks=[...ordered,...merged.values()].map((row,i)=>{
		const content=parsed.blocks && existing[i]===row ? parsed.blocks[i] : openBlock+JSON.stringify(encodeRecord(row),null,2);
		return content+closeBlock+'\n\n';
	});
	const result=header+blocks.join('');
	return text.includes('\r\n')?result.split('\n').join('\r\n'):result;
}

/** Serialize vault changes and preserve the longest consistent event stream per round. */
export function watchJournal(app:App,clock:Pomodoro,failed:()=>void,configured?:string){
	const path=resolveJournalPath(configured);
	const vault=app.vault;
	let stopped=false, pending=false, running=false, warned=false;
	let sessions=clock.snapshot().records;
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
		if(stopped||file.path!==path||(!before&&!sessions.length))return;
		const parsed=before?parseJournal(before):{rows:[],blocks:undefined};
		const localRows=sessions;
		const updated=updateJournal(before,localRows,parsed);
		if(updated!==before){
			await vault.process(file,current=>{
				if(stopped||file.path!==path)return current;
				return current===before && localRows===sessions ? updated : writeJournal(current,sessions);
			});
		}
		if(stopped)return;
		const merged=mergeSessions(sessions,parsed.rows);
		const local=new Set(sessions);
		if(merged.some(row=>!local.has(row)))clock.importSessions(merged);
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
		if(sessions===clock.snapshot().records)return;
		sessions=clock.snapshot().records;
		request();
	});
	request();
	return ()=>{stopped=true;unsubscribe();refs.forEach(ref=>vault.offref(ref));};
}
