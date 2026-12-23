import type { GCTask, IPluginContext } from '../types';
import { isVirtualTask } from '../tasks/virtualTaskGenerator';
import { taskUndo } from '../tasks/taskUndo';
import { refreshTaskView, updateTaskProperties, TaskConflictError } from '../tasks/taskUpdater';
import { notifyTask } from '../ui/mobile/feedback';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { openFileInExistingLeaf } from '../utils/fileOpener';
import { i18n, isChineseLanguage } from '../i18n/i18n';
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
	if(!await approveAssignment(plugin,choice))return false;
	const updates={projectLink:choice==='none'?'none':choice.id};
	await updateTaskProperties(app,task,updates,enabledFormats);
	taskUndo.registerProperty({app,oldTask:task,updates,enabledFormats,onRefresh:()=>{}},i18n.t('modals.editTask.success'));
	await refreshTaskView(app,task.filePath,plugin.taskCache);
	return true;
}
export function beginMove(plugin: IPluginContext, task: GCTask, onMoved?: () => void) {
	const index = plugin.projects!.snapshot();
	const id = membership(task, index);
	const owner = index.byId.get(id);
	async function transfer(project: Project) {
		if (!owner) {
			const target = project.path + ' · ## ' + (plugin.settings.projectHeading?.trim() || label('tasks'));
			const sameFile = task.filePath === project.path;
			const message = sameFile ? label('bind') + ' ' + project.path : label('movePreview', {
				title: task.description, from: projectName(index, id), to: project.path, source: task.filePath, target,
			});
			if (!await showConfirmDialog(plugin.app, label('move'), message, {
				confirmText: label(sameFile ? 'bind' : 'moveAction'),
			})) return;
		}
		if (task.filePath === project.path) {
			if (!await bind(plugin, task, project)) return;
		} else {
			if (!await approveAssignment(plugin, project)) return;
			if (membership(task, plugin.projects!.snapshot()) !== id) throw new TaskConflictError(label('changed'));
			const undo = await moveTask(plugin, task, project);
			taskUndo.registerMove(undo, label('moved', { path: project.path }));
		}
		onMoved?.();
	}
	if (owner) {
		if (owner.path === task.filePath) return notifyTask(label('already'));
		return transfer(owner).catch(report);
	}
	if (id !== 'none') return notifyTask(label(id === ':conflict' ? 'conflict' : 'badLink'));
	notifyTask(isChineseLanguage() ? '请先选择项目，移动时将同时绑定该项目。' : 'Choose a project to link this task and move it into the project note.');
	openPicker(plugin, 'move', project => void transfer(project).catch(report));
}

export function projectActions(plugin:IPluginContext,task:GCTask){
	if(!plugin.projects||isVirtualTask(task))return [];
	const index=plugin.projects.snapshot();
	const id=membership(task,index),owner=index.byId.get(id);
	const actions=[
		{key:'bind-task-project',title:label('bind'),icon:'folder-plus',onClick:()=>openPicker(plugin,'bind',p=>void bind(plugin,task,p).catch(report),owner)},
		{key:'move-task-to-project',title:label('move'),icon:'folder-input',onClick:()=>void beginMove(plugin,task)}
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
