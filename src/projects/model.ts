import { parseYaml } from 'obsidian';
import type { GCTask } from '../types';
import { i18n } from '../i18n/i18n';
import { RegularExpressions } from '../utils/RegularExpressions';
import { taskBodyLines } from '../tasks/taskParser/step1';
import { isVirtualTask } from '../tasks/virtualTaskGenerator';

type Key = keyof typeof import('../i18n/locales/en.json')['project'];
export const label = (key:Key, params?:Record<string,unknown>)=>i18n.t(`project.${key}`,params);

export interface ProjectDates {start?:string;due?:string}
export function isDay(value:string){
	if(!RegularExpressions.projectDay.test(value))return false;
	const date=new Date(value+'T00:00:00Z');
	return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
}
export function checkDates({start,due}:ProjectDates){
	if((start&&!isDay(start))||(due&&!isDay(due))||(start&&due&&start>due))throw Error(label('dateError'));
}
export interface Project extends ProjectDates {
	id:string;
	path:string;
	status:string;
	goal?:string;
}
export function validId(id:unknown):id is string {
	return typeof id==='string' && id!=='none' && RegularExpressions.projectId.test(id);
}
export function readProjectStatus(data:object):unknown {
	if('gc-project-status' in data)return data['gc-project-status'];
	return 'gc-status' in data ? data['gc-status'] : 'active';
}

export function declaration(path:string, data:unknown):Project|undefined {
	if (!data || typeof data!=='object' || !('gc-project-id' in data)) return;
	const id=data['gc-project-id'];
	const status=readProjectStatus(data);
	const goal='gc-goal' in data && typeof data['gc-goal']==='string'?data['gc-goal']:undefined;
	const text=(v:unknown)=>v==null||v===''?undefined:typeof v==='string'?v:'invalid';
	const start=text('gc-project-start' in data?data['gc-project-start']:undefined);
	const due=text('gc-project-due' in data?data['gc-project-due']:undefined);
	return {path,goal,start,due,id:validId(id)?id:'',status:typeof status==='string'?status:'invalid'};
}
export const writable = (p: Project)=>p.status==='active'||p.status==='paused';
export function projectIndex(projects:Iterable<Project>) {
	const byPath=new Map<string,Project>(),byId=new Map<string,Project>(),duplicates=new Set<string>();
	for (const p of projects) {
		byPath.set(p.path,p);
		if (!p.id) continue;
		if (byId.has(p.id)) duplicates.add(p.id);
		byId.set(p.id,p);
	}
	for (const id of duplicates) byId.delete(id);
	return {byPath,byId,duplicates};
}
export type ProjectIndex=ReturnType<typeof projectIndex>;
export function readProject(path:string, lines:string[]){
	if(lines[0]?.trim()!=='---')return;
	const end=lines.findIndex((l,i)=>i>0&&(l.trimEnd()==='---'||l.trimEnd()==='...'));
	if(end<0)throw Error(label('invalid'));
	return declaration(path,parseYaml(lines.slice(1,end).join('\n')));
}
export function projectInsertion(lines:string[], project:Project, headingName?:string) {
	const actual=readProject(project.path,lines);
	if(!actual||actual.id!==project.id||actual.status!==project.status||!writable(actual)) throw Error(label('invalid'));
	// Append to the existing section without matching headings inside fenced examples.
	const heading='## '+(headingName?.trim()||label('tasks'));
	if(heading.includes('\n')||heading.includes('\r'))throw Error(label('badPath'));
	const headings=new Set(headingName?.trim()?[heading]:['## 任务','## Tasks']);
	let position=-1;
	let inside=false;
	for(const i of taskBodyLines(lines)){
		const line=lines[i].trimEnd();
		if(headings.has(line)){
			if(position>=0)throw Error(label('ambiguous'));
			position=lines.length;
			inside=true;
		}else if(inside && (line.startsWith('# ')||line.startsWith('## '))){
			position=i;
			inside=false;
		}
	}
	if(position<0){
		lines.push('',heading,'');
		position=lines.length-1;
	}
	if(position>0 && !lines[position-1].trim())position--;
	const probe=lines.slice();
	probe.splice(position,0,'- [ ]');
	if(!Array.from(taskBodyLines(probe)).includes(position)) throw Error(label('ambiguous'));
	return position;
}

const views=['project','overview','list','calendar','gantt','review','pomodoro','home','memo'] as const;
export type View=typeof views[number];
export interface BlockConfig {
 date?:string; from?:string; to?:string; limit?:number; tag?:string; source?:string; query?:string;
	view:View;
	project?:string;
	status?:'all'|'open'|'done'|'cancelled';
	sort?:'due'|'scheduled'|'start'|'completion'|'description';
}
export function parseBlock(source:string):BlockConfig {
	const options:unknown=source.trim()?parseYaml(source):{};
	if(!options||typeof options!=='object'||Array.isArray(options)) throw Error(label('config'));
	if('view' in options && options.view==='memo'){
		const block:BlockConfig={view:'memo'};
		for(const [key,value] of Object.entries(options)){
			if(key==='view')continue;
			if(key==='limit'&&typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=200){block.limit=value;continue;}
			if(typeof value!=='string'||!value.trim())throw Error(label('config'));
			if((key==='from'||key==='to'||key==='date')&&(isDay(value)||(key==='date'&&value==='today')))block[key]=value;
			else if(key==='tag'||key==='query')block[key]=value;
			else if(key==='source'&&['daily','week','month','year','notes','single','canvas'].includes(value))block.source=value;
			else throw Error(label('config'));
		}
		if((block.date&&(block.from||block.to))||(block.from&&block.to&&block.from>block.to))throw Error(label('config'));
		return block;
	}
	const fields:Record<string,readonly string[]>={view:views,status:['all','open','done','cancelled'],sort:['due','scheduled','start','completion','description']};
	for(const [key,value] of Object.entries(options)){
		if(key==='project'? !validId(value) : !Object.prototype.hasOwnProperty.call(fields,key)||typeof value!=='string'||!fields[key].includes(value))throw Error(label('config'));
	}
	return {view:'project',...options};
}

export function membership(task:GCTask,index:ProjectIndex):string {
	const fields=task.metadataFields?.filter(f=>f.key==='gc-project')??[];
	if(fields.length>1)return ':conflict';
	const inherited=index.byPath.get(task.filePath);
	if(!fields.length&&!inherited)return 'none';
	const id=fields.length?fields[0].value:inherited?.id;
	if(id==='none')return 'none';
	if(!validId(id)||index.duplicates.has(id))return ':conflict';
	return index.byId.has(id)?id:':missing';
}

export function projectName(index:ProjectIndex,id:string){
	if(id==='none')return label('none');
	if(id===':conflict')return label('conflict');
	const path=index.byId.get(id)?.path;
	if(!path)return label('badLink');
	// TSK-225：展示层只取路径末段并去掉 .md；归属与写回仍使用完整路径。
	return stripMarkdown(path.slice(path.lastIndexOf('/')+1));
}
/** 去掉末尾的 .md 扩展名（大小写不敏感） */
const stripMarkdown = (name:string)=>name.toLowerCase().endsWith('.md')?name.slice(0,-3):name;
/** 完整项目路径（不含 .md），用于同名消歧的 title 提示。 */
export function projectPath(index:ProjectIndex,id:string){
	const path=index.byId.get(id)?.path;
	return path?stripMarkdown(path):undefined;
}
/** 悬浮详情项目行数据（TSK-228）：未归属返回 undefined。 */
export function projectSummary(task:GCTask,index:ProjectIndex|undefined){
	if(!index)return undefined;
	const id=membership(task,index);
	if(id==='none')return undefined;
	return {name:projectName(index,id),path:id.startsWith(':')?undefined:projectPath(index,id),warning:id.startsWith(':')};
}

export function filterTasks(tasks:GCTask[], config:BlockConfig,index:ProjectIndex,id?:string) {
	const result=tasks.filter(t=>{
		if(isVirtualTask(t))return false;
		if(id && membership(t,index)!==id)return false;
		switch(config.status){
			case 'open':return !t.completed&&!t.cancelled;
			case 'done':return t.completed&&!t.cancelled;
			case 'cancelled':return t.cancelled;
			default:return true;
		}
	});
	const sort=config.sort;
	if(sort==='description')result.sort((a,b)=>a.description.localeCompare(b.description));
	else if(sort){
		const field=({due:'dueDate',scheduled:'scheduledDate',start:'startDate',completion:'completionDate'} as const)[sort];
		result.sort((a,b)=>(a[field]?.getTime()??Infinity)-(b[field]?.getTime()??Infinity));
	}
	return result;
}
