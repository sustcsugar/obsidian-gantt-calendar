import { Tooltip } from '../ui/components/Tooltip';
import { useSyncExternalStore } from 'react';
import type { GCTask, IPluginContext } from '../types';
import { Icon } from '../ui/components/Icon';
import { membership, projectIndex, projectName, projectPath } from './model';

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
