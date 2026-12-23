import type { TFile } from 'obsidian';
import type { IPluginContext } from '../types';
import { createTaskInDailyNote, insertTaskToFile, manualDay, type CreateTaskData } from '../utils/dailyNoteHelper';
import { findDailyNoteForDate, getResolvedDailyNoteSettings } from '../utils/dailyNoteSettingsBridge';
import { label, readProject, writable, type Project, type ProjectIndex } from './model';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { TaskConflictError } from '../tasks/taskUpdater';

export type Assignment=Project|'none'|undefined;
export type Location=TFile|'daily'|undefined;
export function assertCurrent(index:ProjectIndex,p:Project){
	const actual=index.byId.get(p.id);
	if(!actual||actual.path!==p.path||actual.status!==p.status||!writable(actual))throw new TaskConflictError(label('invalid'));
}

export function route(index:ProjectIndex,choice:Assignment,location:Location){
	const selected=typeof choice==='object'?choice:undefined;
	if(selected)assertCurrent(index,selected);
	const path=location==='daily'?undefined:location?.path??selected?.path;
	const destination=path?index.byPath.get(path):undefined;
	if(destination)assertCurrent(index,destination);
	const owner=choice==='none'?undefined:selected??destination;
	const link=owner?.id===destination?.id?null:owner?.id??'none';
	return {path,destination,owner,link};
}

export function dailyPath(plugin:IPluginContext){
	const {settings,app,dailyNoteIndex}=plugin;
	const now=new Date();
	if(!settings.followObsidianDailyNote||!dailyNoteIndex){
		const manual=manualDay(app,settings,now);
		return manual.ambiguous?label('dailyConflict'):manual.path;
	}
	const resolved=getResolvedDailyNoteSettings(settings);
	const file=dailyNoteIndex&&findDailyNoteForDate(now,dailyNoteIndex,app,settings);
	if(file)return file.path;
	const name=window.moment(now).format(resolved.momentFormat);
	const folder=resolved.folder;
	return (folder&&folder!=='/'?(folder.endsWith('/')?folder:folder+'/'):'')+name+'.md';
}

export async function verifyOwner(plugin:IPluginContext,p:Project){
	assertCurrent(plugin.projects!.snapshot(),p);
	const file=plugin.app.vault.getFileByPath(p.path);
	if(!file)throw new TaskConflictError(label('invalid'));
	const actual=readProject(p.path,(await plugin.app.vault.read(file)).split('\n'));
	if(actual?.id!==p.id||actual.status!==p.status||file.path!==p.path)throw new TaskConflictError(label('changed'));
}

export async function approveRoute(plugin:IPluginContext,choice:Assignment,location:Location){
	const index=plugin.projects!.snapshot();
	const {path,destination,owner}=route(index,choice,location);
	const physical=destination??(!path?index.byPath.get(dailyPath(plugin)):undefined);
	if(physical)assertCurrent(index,physical);
	if(owner)await verifyOwner(plugin,owner);
	if((physical?.status==='paused'||owner?.status==='paused')&&
		!await showConfirmDialog(plugin.app,label('paused'),label('confirmPaused')))return false;
	if(physical && physical.id!==owner?.id)return showConfirmDialog(plugin.app,label('saveIn'),
		label('confirmRoute',{owner:owner?.path??label('none'),path:physical.path}));
	return true;
}

// A template can introduce an owner that was not present when the user chose the destination.
export async function approveNewDaily(plugin:IPluginContext,p:Project,owner:Project|undefined,confirm:(question:string)=>Promise<boolean>){
	const registry=plugin.projects!;
	const index=registry.snapshot();
	const other=index.byId.get(p.id);
	if(!p.id||!writable(p)||index.duplicates.has(p.id)||other&&other.path!==p.path)throw new TaskConflictError(label('invalid'));
	registry.accept(p.path,p);
	if(p.status==='paused'&&!await confirm(label('confirmPaused')))return false;
	if(p.id!==owner?.id&&!await confirm(label('confirmRoute',{owner:owner?.path??label('none'),path:p.path})))return false;
	return owner?.id??'none';
}

export async function saveRoutedTask(plugin:IPluginContext,choice:Assignment,location:Location,data:CreateTaskData,expectedPath?:string){
	const {app,settings,projects}=plugin;
	if(projects?.ready===false)throw new TaskConflictError(label('notReady'));
	const index=projects!.snapshot();
	const {path,destination,owner,link}=route(index,choice,location);
	const target=path??dailyPath(plugin);
	if(expectedPath && target!==expectedPath)throw new TaskConflictError(label('changed'));
	let physical=destination??index.byPath.get(target);
	const original=app.vault.getFileByPath(target);
	if(physical)assertCurrent(index,physical);
	if(owner && owner.id!==physical?.id)await verifyOwner(plugin,owner);
	const input:CreateTaskData={...data,projectLink:!path&&physical?owner?.id??'none':link,
		onDailyCreated:async file=>{
			if(original||file.path!==target||dailyPath(plugin)!==target)throw new TaskConflictError(label('changed'));
			const p=readProject(file.path,(await app.vault.read(file)).split('\n'));
			if(!p)return true;
			const choice=await approveNewDaily(plugin,p,owner,q=>showConfirmDialog(app,label('saveIn'),q));
			if(!choice)return false;
			physical=p;
			input.projectLink=choice;
			return true;
		},
		validateTarget:(file,declared)=>{
			if((original&&original!==file)||(!path&&dailyPath(plugin)!==target))throw new TaskConflictError(label('changed'));
			if(file.path!==target || file!==app.vault.getFileByPath(target) || declared?.id!==physical?.id || declared?.status!==physical?.status)
				throw new TaskConflictError(label('changed'));
			if(owner)assertCurrent(projects!.snapshot(),owner);
			if(physical)assertCurrent(projects!.snapshot(),physical);
		}};
	if(!path)return createTaskInDailyNote(app,input,settings,plugin.dailyNoteIndex);
	const file=app.vault.getFileByPath(path);
	if(!file||file.extension!=='md'||(location&&file!==location))throw new TaskConflictError(label('invalid'));
	return insertTaskToFile(app,file,input,settings,destination,!destination);
}
