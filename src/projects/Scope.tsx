import { Tooltip } from '../ui/components/Tooltip';
import { Button } from '../ui/components/Controls';
import { ToolbarSlot, ToolbarTarget } from '../ui/components/ToolbarSlot';
import { useContext, useMemo, useState, useSyncExternalStore } from 'react';
import type { GCTask, IPluginContext } from '../types';
import { Icon } from '../ui/components/Icon';
import { MobileChoice } from '../ui/mobile/MobileChoice';
import { label, membership, projectIndex, projectName, projectPath, type ProjectIndex } from './model';
import { openPicker } from './Picker';

const empty=projectIndex([]);
const fallback=()=>empty;
const noop=()=>()=>{};
export function useProjectIndex(registry?:IPluginContext['projects']){
	return useSyncExternalStore(registry?.subscribe??noop,registry?.snapshot??fallback);
}
export function ProjectBadge({task,plugin}:{task:GCTask;plugin:IPluginContext}){
	const index=useProjectIndex(plugin.projects);
	const id=membership(task,index);
	if(id==='none'||!plugin.projects)return null;
	const name=projectName(index,id);
	const path=id.startsWith(':')?undefined:projectPath(index,id);
	return <Tooltip text={path??name}><span data-project-badge data-warning={id.startsWith(':')||undefined}>
		<Icon icon={id.startsWith(':')?'alert-triangle':'folder'}/><span>{name}</span>
	</span></Tooltip>;
}
export function useViewProjects(plugin:IPluginContext, tasks:GCTask[]){
	const target=useContext(ToolbarTarget);
	const index=useProjectIndex(plugin.projects);
	const [scope,change]=useState('');
	const active=target && plugin.projects ? scope : '';
	const visible=useMemo(()=>active ? tasks.filter(task=>membership(task,index)===active) : tasks,[tasks,index,active]);
	const control=target && <ToolbarSlot><ProjectScope plugin={plugin} index={index} scope={active} change={change}/></ToolbarSlot>;
	return {visible,control,active,index};
}

export function ProjectScope({plugin,index,scope,change,grouped,toggle,manage}:{
	plugin:IPluginContext;index:ProjectIndex;scope:string;change:(v:string)=>void;manage?:boolean;grouped?:boolean;toggle?:()=>void;
}){
	if(!plugin.projects)return null;
	const options=[
		{value:'',label:label('all'),icon:'folders'},
		...['none',':missing',':conflict',...Array.from(index.byId.keys()).sort((a,b)=>projectName(index,a).localeCompare(projectName(index,b)))]
			.map(value=>({value,label:projectName(index,value),icon:value.startsWith(':')?'alert-triangle':value==='none'?'circle-off':'folder'}))
	];
	if(scope&&!options.some(o=>o.value===scope))options.push({value:scope,label:label('badLink'),icon:'alert-triangle'});
	const names=new Set<string>();
	const duplicates=new Set<string>();
	for(const option of options){
		if(names.has(option.label))duplicates.add(option.label);
		names.add(option.label);
	}
	const choices=options.map(option=>duplicates.has(option.label)
		? {...option,label:projectPath(index,option.value)??option.label} : option);
	return <div data-project-scope data-view-project={!!scope}>
		<MobileChoice kind="project" label={label('filterByProject')} value={scope} options={choices}
			triggerLabel={scope ? projectName(index,scope) : label('project')} onSelect={change}/>
		{toggle&&<Button data-group-project aria-pressed={grouped} onClick={toggle} aria-label={label('group')}><Icon icon="group"/></Button>}
		{manage&&<Button aria-label={label('manage')} onClick={()=>openPicker(plugin,'manage')}><Icon icon="folder-cog"/></Button>}
	</div>;
}
