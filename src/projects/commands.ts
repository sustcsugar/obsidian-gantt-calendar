import type GanttCalendarPlugin from '../../main';
import { notifyTask } from '../ui/mobile/feedback';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { parseSingleTaskLine } from '../tasks/taskParser/main';
import { isVirtualTask } from '../tasks/virtualTaskGenerator';
import { useCalendarStore } from '../ui/store/calendarStore';
import { projectActions, report } from './actions';
import { openEditTaskModal, openCreateTaskModal } from '../ui/modals/TaskFormModal';
import { impact, openPicker, updateProject } from './Picker';
import { markProject } from './lifecycle';
import { label, writable, type ProjectIndex } from './model';

export function create(plugin:GanttCalendarPlugin,id?:string,date?:Date){
	const project=id===undefined?undefined:plugin.projects.snapshot().byId.get(id);
	if(id!==undefined&&(!project||!writable(project))){
		notifyTask(label('invalid'));
		return;
	}
	openCreateTaskModal({app:plugin.app,plugin,project,targetDate:date,onSuccess:()=>{}});
}

export function reconcileCommands(plugin:GanttCalendarPlugin, previous:Map<string,string>, index:ProjectIndex){
	const next=new Map<string,string>();
	const names=new Set<string>(),duplicates=new Set<string>();
	for(const p of index.byId.values()){
		const name=p.path.split('/').pop()!.slice(0,-3);
		if(names.has(name))duplicates.add(name);
		names.add(name);
	}
	for(const p of index.byId.values()){
		if(!writable(p))continue;
		const name=p.path.split('/').pop()!.slice(0,-3);
		next.set(p.id,label('direct',{name:duplicates.has(name)?p.path:name}));
	}
	const commandId=(id:string)=>'create-task-in-'+(id==='current-note'?'project:'+id:id);
	for(const [id,name] of previous){
		if(next.get(id)===name)continue;
		plugin.removeCommand(commandId(id));
		previous.delete(id);
	}
	for(const [id,name] of next){
		if(previous.has(id))continue;
		plugin.addCommand({id:commandId(id),name,callback:()=>create(plugin,id)});
		previous.set(id,name);
	}
}

export function registerProjectCommands(plugin:GanttCalendarPlugin){
	const registry=plugin.projects;
	plugin.addCommand({id:'create-task',name:label('create'),callback:()=>create(plugin)});
	plugin.addCommand({id:'create-project-task',name:label('choose'),callback:()=>{
		openPicker(plugin,'choose',p=>create(plugin,p.id));
	}});
	plugin.addCommand({id:'create-current-project-task',name:label('current'),checkCallback:checking=>{
		const index=registry.snapshot();
		const project=index.byPath.get(plugin.app.workspace.getActiveFile()?.path??'');
		if(!project||!index.byId.has(project.id)||!writable(project))return false;
		if(!checking)create(plugin,project.id);
		return true;
	}});
	plugin.addCommand({id:'insert-calendar-block',name:label('insert'),editorCallback:(editor,ctx)=>{
		const view=registry.snapshot().byPath.has(ctx.file?.path??'')?'project':'calendar';
		const cursor=editor.getCursor('to');
		const prefix=cursor.ch?'\n':'';
		editor.replaceRange(prefix+'```gantt-calendar\nview: '+view+'\n```\n',cursor);
	}});
	plugin.addCommand({id:'mark-as-project',name:label('convert'),checkCallback:checking=>{
		const file=plugin.app.workspace.getActiveFile();
		if(!file||file.extension!=='md'||registry.snapshot().byPath.has(file.path))return false;
		if(!checking)void (async()=>{
			const path=file.path;
			if(!await showConfirmDialog(plugin.app,label('convert'),label('impact',impact(plugin,path))))return;
			try{
				if(file.path!==path)throw Error(label('changed'));
				await markProject(plugin,file);
			}catch{notifyTask(label('invalid'));}
		})();
		return true;
	}});
	registerWorkflowCommands(plugin);
	const previous=new Map<string,string>();
	const refresh=()=>reconcileCommands(plugin,previous,registry.snapshot());
	plugin.register(registry.subscribe(refresh));
	refresh();
}

function registerWorkflowCommands(plugin:GanttCalendarPlugin){
	const {projects,app,pomodoro}=plugin;
	for(const [id,mode] of [['create-project','newProject'],['open-project','openProject'],['manage-projects','manage']] as const){
		plugin.addCommand({id,name:label(mode),callback:()=>openPicker(plugin,mode)});
	}
	for(const [id,key] of [['edit-project','editProject'],['archive-project','archive'],['restore-project','restore'],['unmark-project','unmark']] as const){
		plugin.addCommand({id,name:label(key),checkCallback:checking=>{
			const index=projects.snapshot();
			const p=index.byPath.get(app.workspace.getActiveFile()?.path??'');
			if(!p||!index.byId.has(p.id))return false;
			if(key==='archive'&&p.status==='archived'||key==='restore'&&p.status!=='archived')return false;
			if(!checking){
				if(key==='editProject')openPicker(plugin,'editProject',undefined,p);
				else void updateProject(plugin,p,key==='archive'?'archived':key==='restore'?'active':null).catch(report);
			}
			return true;
		}});
	}
	plugin.addCommand({id:'create-task-in-current-note',name:label('inNote'),editorCheckCallback:(checking,_editor,ctx)=>{
		const file=ctx.file;
		if(!file||file.extension!=='md')return false;
		if(!checking)openCreateTaskModal({app,plugin,location:file,onSuccess:()=>{}});
		return true;
	}});
	for(const [id,key] of [['edit-current-task','editTask'],['bind-task-project','bind'],['unbind-task-project','unbind'],
		['move-task-to-project','move'],['open-task-project','openOwner'],['focus-current-task','focusTask']] as const){
		plugin.addCommand({id,name:label(key),editorCheckCallback:(checking,editor,ctx)=>{
			const file=ctx.file;
			if(!file)return false;
			const line=editor.getCursor().line;
			const {enabledTaskFormats,globalTaskFilter,taskStatuses}=plugin.settings;
			const parsed=parseSingleTaskLine(editor.getLine(line),file.path,file.name,line+1,['tasks','dataview'],globalTaskFilter,taskStatuses);
			if(!parsed)return false;
			const candidates=(plugin.taskCache.getTasksByFilePath?.(file.path)??plugin.taskCache.getAllTasks('project.cursor')).filter(t=>t.filePath===file.path&&t.lineNumber===line+1&&!isVirtualTask(t));
			const task=candidates[0];
			if(candidates.length!==1||task.content!==parsed.content||task.checkboxSymbol!==parsed.checkboxSymbol)return false;
			if(key==='editTask'){
				if(!checking)openEditTaskModal(app,task,enabledTaskFormats,()=>{},true,plugin);
				return true;
			}
			const action=projectActions(plugin,task).find(a=>a.key===id);
			if(!checking)action?.onClick();
			return !!action;
		}});
	}
	for(const [id,key,target] of [['open-task-review','reviewCmd','review'],['open-completion-history','historyCmd','history']] as const){
		plugin.addCommand({id,name:label(key),checkCallback:checking=>{
			if(plugin.settings.disabledViews?.includes('home'))return false;
			if(!checking)void plugin.activateView().then(()=>{
				useCalendarStore.setState({viewType:'home',homeSection:{target}});
			});
			return true;
		}});
	}
	for(const [id,key] of [['start-pomodoro','startClock'],['toggle-pomodoro','toggleClock'],['stop-pomodoro','stopClock']] as const){
		plugin.addCommand({id,name:label(key),checkCallback:checking=>{
			if(!pomodoro)return false;
			const active=pomodoro.snapshot().active;
			if((key==='startClock')===!!active)return false;
			if(!checking){
				if(key==='startClock'){pomodoro.select('focus');pomodoro.start('');}
				else if(key==='toggleClock'){
					if(active?.until===null)pomodoro.resume();
					else pomodoro.pause();
				}else void showConfirmDialog(app,label(key),label('endConfirm')).then(ok=>{
					if(ok&&pomodoro.snapshot().active===active)pomodoro.reset();
				});
			}
			return true;
		}});
	}
}
