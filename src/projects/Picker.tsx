import { Button, TextInput } from '../ui/components/Controls';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { TFile } from 'obsidian';
import { Migration, Recovery } from './Maintenance';
import type { IPluginContext } from '../types';
import { Modal } from '../ui/components/Modal';
import { Icon } from '../ui/components/Icon';
import { openReactModal } from '../ui/modals/modalHost';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { notifyTask } from '../ui/mobile/feedback';
import { isMobileWorkspace } from '../ui/utils/platform';
import { bem, BLOCKS } from '../utils/bem';
import { openFileInExistingLeaf } from '../utils/fileOpener';
import { i18n } from '../i18n/i18n';
import { DayPicker } from '../ui/components/DateTimePicker';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import { label, writable, isDay, type ProjectDates, type Project } from './model';
import { markProject, modifyProject, newProject, projectPath, statuses, type Status } from './lifecycle';
import type { Assignment, Location } from './routing';

const picker=bem(BLOCKS.EMBED,'picker');
export function stateName(status:string){
	return statuses.find(s=>s===status)?label(status as Status):label('invalid');
}
export function impact(plugin:IPluginContext,path:string,id?:string){
	let inside=0,linked=0;
	for(const task of plugin.taskCache.getAllTasks('project.impact')){
		const fields=task.metadataFields?.filter(f=>f.key==='gc-project')??[];
		if(!fields.length&&task.filePath===path)inside++;
		if(id&&fields.some(f=>f.value===id))linked++;
	}
	return {path,inside,linked};
}
export async function updateProject(plugin:IPluginContext,p:Project,status:Status|null,goal?:string,dates?:ProjectDates){
	const prompt=status?label('confirmStatus',{path:p.path,state:stateName(status)}):label('effect',impact(plugin,p.path,p.id));
	if((!status||p.status!==status)&&!await showConfirmDialog(plugin.app,status?label('editProject'):label('unmark'),prompt))return false;
	await modifyProject(plugin,p,status?{status,goal,dates}:null);
	return true;
}

type Mode='choose'|'openProject'|'manage'|'newProject'|'editProject'|'move'|'bind';
interface Props {
	plugin:IPluginContext;
	mode:Mode;
	current?:Project;
	pick?:(p:Assignment)=>void;
	clear?:boolean;
	/** When assigning from a cell, distinguish an explicit link from the source note's project. */
	assignment?:'none'|'inherit'|'explicit';
	inheritedPath?:string;
	close:()=>void;
}
export function Picker({plugin,mode,current,pick,clear,assignment,inheritedPath,close}:Props){
	const registry=plugin.projects!;
	const index=useSyncExternalStore(registry.subscribe,registry.snapshot);
	const [q,search]=useState('');
	const [screen,show]=useState(mode);
	const [title,setTitle]=useState('');
	const [folder,setFolder]=useState(plugin.settings.projectFolder??'Projects');
	const [template,setTemplate]=useState(plugin.settings.projectTemplate??'');
	const [editing,setEditing]=useState(current);
	const [goal,setGoal]=useState(current?.goal??'');
	const [status,setStatus]=useState(current?.status??'active');
	const [dates,setDates]=useState<ProjectDates>({start:current?.start,due:current?.due});
	const dateInputs=<div data-project-dates>{(['start','due'] as const).map(key=>{
		const value=dates[key];
		const name=label(key==='start'?'startDay':'dueDay');
		return <div key={key}>{value&&<small>{name}</small>}
			<DayPicker label={name} value={value&&isDay(value)?new Date(value+'T00:00:00'):null}
				onPick={date=>setDates(old=>({...old,[key]:formatDate(date)}))}/>
			{value&&<Button aria-label={label('clearDay')+' · '+name} onClick={()=>setDates(old=>({...old,[key]:undefined}))}><Icon icon="x"/></Button>}
		</div>;
	})}</div>;
	const [busy,setBusy]=useState(false);
	const [error,setError]=useState('');
	const creating=screen==='newProject',edit=screen==='editProject';
	const back=()=>{
		if(busy)return;
		setError('');
		if(mode===screen)close();
		else show(mode);
	};
	const finish=(project:Project)=>{
		if(pick)pick(project);
		else void openFileInExistingLeaf(plugin.app,project.path);
		close();
	};
	const existing=(path:string)=>path?plugin.app.vault.getFileByPath(path):null;
	async function convert(path:string,copy?:Project){
		const file=existing(path);
		if(!file||busy)return;
		setBusy(true);
		try{
			const prompt=label(copy?'repairNote':'impact',impact(plugin,path,copy?.id));
			if(!await showConfirmDialog(plugin.app,label(copy?'repair':'convert'),prompt))return;
			if(file.path!==path)throw Error(label('changed'));
			const p=await markProject(plugin,file,copy);
			if(!copy)finish(p);
		}catch(err){setError(err instanceof Error?err.message:label('writeError'));}
		finally{setBusy(false);}
	}
	async function save(remove=false){
		if(busy)return;
		setBusy(true);
		setError('');
		try{
			if(creating){
				const project=await newProject(plugin,title,folder,template,dates);
				notifyTask(label('created',{path:project.path}));
				finish(project);
			}else if(editing && await updateProject(plugin,editing,remove?null:status as Status,goal,dates)){
				if(mode==='manage')show(mode);
				else close();
			}
		}catch(err){setError(err instanceof Error?err.message:label('writeError'));}
		finally{setBusy(false);}
	}
	const choices=Array.from(index.byPath.values()).filter(p=>(screen==='manage'||(index.byId.has(p.id)&&(screen==='openProject'||writable(p))))&&
		(p.path+' '+p.id).toLowerCase().includes(q.trim().toLowerCase())).sort((a,b)=>
			Number(b.id===current?.id)-Number(a.id===current?.id)||a.path.localeCompare(b.path));
	let path='';
	try{path=projectPath(folder,title);}catch{/* Show a validation hint until the path is valid. */}
	return <Modal open mobileSheet={isMobileWorkspace()} width={500} title={label(screen)} onClose={back}
		headerActions={(creating||edit)?<>
			<Button intent="cancel" onClick={back} disabled={busy}>{i18n.t('common.cancel')}</Button>
			<Button className="mod-cta" disabled={busy||(creating?!path:!statuses.some(v=>v===status))} onClick={()=>void save()}>{i18n.t('common.save')}</Button>
		</>:undefined}>
		<div className={picker} data-project-panel={screen} aria-busy={busy}>
			{creating?<fieldset disabled={busy}>
				<label>{label('name')}<TextInput value={title} onChange={e=>setTitle(e.target.value)}/></label>
				<label>{label('folder')}<TextInput value={folder} onChange={e=>setFolder(e.target.value)}/></label>
				<label>{label('template')}<TextInput value={template} onChange={e=>setTemplate(e.target.value)}/></label>
				{dateInputs}
				<small>{path||label('badPath')}</small>
				{existing(path)&&!index.byPath.has(path)&&<Button onClick={()=>void convert(path)}>{label('convert')}</Button>}
			</fieldset>:edit&&editing?<fieldset disabled={busy}>
				<strong>{editing.path}</strong><small>{editing.id}</small>
				<label>{label('goal')}<TextInput value={goal} onChange={e=>setGoal(e.target.value)}/></label>
				{dateInputs}
				<span>{label('state')}</span>
				<div data-project-states>{statuses.map(value=><Button key={value} aria-pressed={value===status}
					onClick={()=>setStatus(value)}>{stateName(value)}</Button>)}</div>
				<Button onClick={()=>finish(editing)}><Icon icon="file-text"/>{label('openProject')}</Button>
				{writable(editing)&&<Migration plugin={plugin} p={editing} busy={busy} setBusy={setBusy}/>}
				<Button data-danger onClick={()=>void save(true)}>{label('unmark')}</Button>
			</fieldset>:<>
				{screen==='manage'&&<Recovery plugin={plugin}/>}
				<TextInput type="search" data-gc-initial-focus={assignment ? true : undefined}
					aria-label={label('search')} placeholder={label('search')} value={q}
					onChange={e=>search(e.target.value)} onKeyDown={e=>{
						if(!e.nativeEvent.isComposing&&e.key==='Enter'&&choices.length===1&&screen!=='manage')finish(choices[0]);
					}}/>
				{!assignment&&screen!=='openProject'&&<Button data-project-new onClick={()=>{setTitle(q.trim());setDates({});show('newProject');}}>
					<Icon icon="plus"/>{label('newProject')}</Button>}
				{clear&&<>
					<Button data-project-choice="none" aria-pressed={assignment && assignment==='none'} onClick={()=>{pick?.('none');close();}}>
						<Icon icon={assignment==='none'?'check':'circle-off'}/>{label('none')}</Button>
					<Button data-project-choice="inherit" aria-pressed={assignment && assignment==='inherit'} onClick={()=>{pick?.(undefined);close();}}>
						<Icon icon={assignment==='inherit'?'check':'file-symlink'}/>{label('inherit')}
						{inheritedPath&&<small>{inheritedPath}</small>}</Button>
				</>}
				{choices.map(p=><Button key={p.path} disabled={busy||!p.id} data-project-id={p.id}
					aria-pressed={assignment && assignment==='explicit' && p.id===current?.id} onClick={()=>{
					if(index.duplicates.has(p.id))return void convert(p.path,p);
					if(screen!=='manage')return finish(p);
					setEditing(p);setDates({start:p.start,due:p.due});setGoal(p.goal??'');setStatus(p.status);show('editProject');
				}}>
					<Icon icon={p.id===current?.id&&assignment!=='inherit'?'check':'folder'}/><span>{p.path}</span>
					<small>{index.byId.has(p.id)?stateName(p.status):label(p.id?'repair':'conflict')}</small>
				</Button>)}
				{!choices.length&&<small>{label('noProjects')}</small>}
			</>}
			{error&&<small role="alert">{error}</small>}
		</div>
	</Modal>;
}
export function openPicker(plugin:IPluginContext,mode:Mode,choose?:(p:Project)=>void,current?:Project){
	const close=openReactModal(<Picker plugin={plugin} mode={mode} current={current} close={()=>close()}
		pick={choose?p=>{if(p&&p!=='none')choose(p);}:undefined}/>);
}

export function LocationPicker({plugin,pick,close}:{plugin:IPluginContext;pick:(value:Location)=>void;close:()=>void}){
	const [q,search]=useState('');
	const files=useMemo(()=>plugin.app.vault.getMarkdownFiles().sort((a,b)=>a.path.localeCompare(b.path)),[plugin]);
	const [limit,more]=useState(60);
	const matches=files.filter(f=>f.path.toLowerCase().includes(q.trim().toLowerCase()));
	const choose=(f?:TFile|'daily')=>{pick(f);close();};
	return <Modal open title={label('saveIn')} mobileSheet={isMobileWorkspace()} onClose={close}>
		<div className={picker} data-project-panel="location">
			<Button onClick={()=>choose()}><Icon icon="wand-sparkles"/>{label('automatic')}</Button>
			<Button onClick={()=>choose('daily')}><Icon icon="calendar"/>{label('pinDaily')}</Button>
			<TextInput type="search" value={q} placeholder={label('noteSearch')} aria-label={label('noteSearch')} onChange={e=>{search(e.target.value);more(60);}}/>
			{matches.slice(0,limit).map(file=><Button key={file.path} onClick={()=>choose(file)}><Icon icon="file-text"/>{file.path}</Button>)}
			{matches.length>limit&&<Button onClick={()=>more(limit+60)}>{i18n.t('mobile.more')}</Button>}
		</div>
	</Modal>;
}
