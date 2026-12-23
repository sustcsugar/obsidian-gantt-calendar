import { parseYaml, type TFile } from 'obsidian';
import type { IPluginContext } from '../types';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import { RegularExpressions } from '../utils/RegularExpressions';
import { declaration, label, projectInsertion, readProject, type Project } from './model';

export const statuses=['active','paused','completed','archived'] as const;
export type Status=typeof statuses[number];

function validate(path:string){
	if(RegularExpressions.projectUnsafePath.test(path)||path.split('/').some(part=>
		!part||part.startsWith('.')||part.endsWith('.')||part!==part.trim()))throw Error(label('badPath'));
}
export function projectPath(folder:string,title:string){
	const name=title.trim();
	if(!name||name.includes('/'))throw Error(label('badPath'));
	const path=(folder.trim()?folder.trim()+'/':'')+name;
	validate(path);
	return path+'.md';
}
export function projectText(name:string,id:string,template:string,heading?:string){
	const h=heading?.trim()||label('tasks');
	if(h.includes('\n')||h.includes('\r'))throw Error(label('badPath'));
	const fallback='# {{title}}\n\n```gantt-calendar\nview: project\n```\n\n## '+label('goal')+'\n\n## '+h+'\n';
	const lines=(template||fallback).split('{{date}}').join(formatDate(new Date())).split('{{title}}').join(name).split('\n');
	if(lines[0]?.trim()==='---'){
		const end=lines.findIndex((line,i)=>i>0 && ['---','...'].includes(line.trimEnd()));
		if(end<0)throw Error(label('badTemplate'));
		const yaml:unknown=parseYaml(lines.slice(1,end).join('\n'));
		if(yaml!=null&&(typeof yaml!=='object'||Array.isArray(yaml)||'gc-project-id' in yaml))throw Error(label('badTemplate'));
		lines.splice(1,0,'gc-project-id: '+id);
	}else lines.unshift('---','gc-project-id: '+id,'---','');
	const p=readProject('',lines);
	if(!p||p.status!=='active'||p.id!==id)throw Error(label('badTemplate'));
	projectInsertion(lines,p,heading);
	return lines.join('\n');
}

export async function newProject(plugin:IPluginContext,title:string,folder:string,template:string){
	const vault=plugin.app.vault;
	const path=projectPath(folder,title);
	if(vault.getAllLoadedFiles().some(f=>f.path.toLowerCase()===path.toLowerCase()))throw Error(label('exists'));
	let source='';
	if(template.trim()){
		validate(template.trim());
		const file=vault.getFileByPath(template.trim());
		if(!file||file.extension!=='md')throw Error(label('badTemplate'));
		source=await vault.read(file);
	}
	const id='gc-'+crypto.randomUUID();
	const text=projectText(title.trim(),id,source,plugin.settings.projectHeading);
	if(folder.trim()&&!vault.getAbstractFileByPath(folder.trim()))await vault.createFolder(folder.trim());
	const file=await vault.create(path,text);
	const project=readProject(file.path,text.split('\n'))!;
	plugin.projects?.accept(path,project);
	return project;
}

/** Converting a note and repairing a selected copy both require a fresh identity. */
export async function markProject(plugin:IPluginContext,file:TFile,duplicate?:Project){
	const {app,projects}=plugin;
	const path=file.path;
	const id='gc-'+crypto.randomUUID();
	let marked:Project|undefined;
	await app.fileManager.processFrontMatter(file,(data:Record<string,unknown>)=>{
		if(file.path!==path||file.extension!=='md'||app.vault.getFileByPath(path)!==file)throw Error(label('changed'));
		if(duplicate){
			if(!projects?.snapshot().duplicates.has(duplicate.id)||duplicate.path!==path||data['gc-project-id']!==duplicate.id)
				throw Error(label('changed'));
		}else if('gc-project-id' in data)throw Error(label('invalid'));
		data['gc-project-id']=id;
		marked=declaration(path,data);
	});
	if(!marked)throw Error(label('writeError'));
	projects?.accept(path,marked);
	return marked;
}

export async function modifyProject(plugin:IPluginContext,p:Project,change:{status:Status;goal?:string}|null){
	const file=plugin.app.vault.getFileByPath(p.path);
	if(!file||!p.id||plugin.projects?.snapshot().byId.get(p.id)?.path!==p.path)throw Error(label('invalid'));
	let next:Project|undefined;
	await plugin.app.fileManager.processFrontMatter(file,(data:Record<string,unknown>)=>{
		const actual=declaration(file.path,data);
		if(file.path!==p.path||actual?.id!==p.id||actual.status!==p.status||actual.goal!==p.goal)throw Error(label('changed'));
		if(change){
			data['gc-status']=change.status;
			if(change.goal!==undefined) {
				if(change.goal.trim())data['gc-goal']=change.goal.trim();
				else delete data['gc-goal'];
			}
		}else delete data['gc-project-id'];
		next=declaration(file.path,data);
	});
	plugin.projects?.accept(p.path,next);
}
