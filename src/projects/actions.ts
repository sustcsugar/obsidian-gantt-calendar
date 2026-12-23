import type { GCTask, IPluginContext } from '../types';
import { isVirtualTask } from '../tasks/virtualTaskGenerator';
import { taskUndo } from '../tasks/taskUndo';
import { refreshTaskView, updateTaskProperties, TaskConflictError } from '../tasks/taskUpdater';
import { notifyTask } from '../ui/mobile/feedback';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { openFileInExistingLeaf } from '../utils/fileOpener';
import { i18n } from '../i18n/i18n';
import { label, membership, projectName, type Project } from './model';
import { openPicker } from './Picker';
import { moveTask } from './move';
import { verifyOwner, type Assignment } from './routing';

export function report(error:unknown){
	notifyTask(error instanceof Error?error.message:label('writeError'));
}
export async function approveAssignment(plugin:IPluginContext,choice:Assignment){
	if(typeof choice!=='object')return true;
	await verifyOwner(plugin,choice);
	if(choice.status!=='paused')return true;
	if(!await showConfirmDialog(plugin.app,label('paused'),label('confirmPaused')))return false;
	await verifyOwner(plugin,choice);
	return true;
}
async function bind(plugin:IPluginContext,task:GCTask,choice:Project|'none'){
	const {app,settings:{enabledTaskFormats:enabledFormats}}=plugin;
	if(!await approveAssignment(plugin,choice))return;
	const updates={projectLink:choice==='none'?'none':choice.id};
	await updateTaskProperties(app,task,updates,enabledFormats);
	taskUndo.registerProperty({app,oldTask:task,updates,enabledFormats,onRefresh:()=>{}},i18n.t('modals.editTask.success'));
	await refreshTaskView(app,task.filePath,plugin.taskCache);
}
export function beginMove(plugin:IPluginContext,task:GCTask,onMoved?:()=>void){
	const index=plugin.projects!.snapshot();
	const id=membership(task,index);
	async function confirm(p:Project){
		if(task.filePath===p.path && id===p.id)return notifyTask(label('already'));
		const target=p.path+' · ## '+(plugin.settings.projectHeading?.trim()||label('tasks'));
		const message=label('movePreview',{title:task.description,from:projectName(index,id),to:p.path,source:task.filePath,target});
		if(!await showConfirmDialog(plugin.app,label('move'),task.filePath===p.path?label('bind')+' '+p.path:message,{confirmText:task.filePath===p.path?label('bind'):label('moveAction')}))return;
		if(task.filePath===p.path)await bind(plugin,task,p);
		else {
			if(!await approveAssignment(plugin,p))return;
			if(membership(task,plugin.projects!.snapshot())!==id)throw new TaskConflictError(label('changed'));
			const undo=await moveTask(plugin,task,p);
			taskUndo.registerMove(undo,label('moved',{path:p.path}));
		}
		onMoved?.();
	}
	openPicker(plugin,'move',p=>void confirm(p).catch(report),index.byId.get(id));
}

export function projectActions(plugin:IPluginContext,task:GCTask){
	if(!plugin.projects||isVirtualTask(task))return [];
	const index=plugin.projects.snapshot();
	const id=membership(task,index),owner=index.byId.get(id);
	const actions=[
		{key:'bind-task-project',title:label('bind'),icon:'folder-plus',onClick:()=>openPicker(plugin,'bind',p=>void bind(plugin,task,p).catch(report),owner)},
		{key:'move-task-to-project',title:label('move'),icon:'folder-input',onClick:()=>beginMove(plugin,task)}
	];
	if(id!=='none')actions.push({key:'unbind-task-project',title:label('unbind'),icon:'unlink',onClick:()=>void bind(plugin,task,'none').catch(report)});
	if(owner)actions.push({key:'open-task-project',title:label('openOwner'),icon:'folder-open',onClick:()=>void openFileInExistingLeaf(plugin.app,owner.path)});
	if(plugin.pomodoro&&!plugin.pomodoro.snapshot().active)actions.push({key:'focus-current-task',title:label('focusTask'),icon:'timer',onClick:()=>{
		const clock=plugin.pomodoro!;
		if(clock.snapshot().active)return;
		clock.select('focus');
		clock.start(task.description,owner?.id);
		notifyTask(label('startClock')+' · '+task.description);
	}});
	return actions;
}
