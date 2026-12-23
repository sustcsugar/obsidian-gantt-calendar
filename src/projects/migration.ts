import type { GCTask, IPluginContext } from '../types';
import { isVirtualTask } from '../tasks/virtualTaskGenerator';
import { updateTaskProperties, refreshTaskView, TaskConflictError, projectValues } from '../tasks/taskUpdater';
import { label, membership, type Project, type ProjectIndex } from './model';
import { verifyOwner, assertCurrent } from './routing';
import { SyncManager } from '../data-layer/sync/syncManager';

export function migrationCandidates(tasks:GCTask[],index:ProjectIndex,tag:string){
	const name=tag.startsWith('#')?tag.slice(1):tag;
	return tasks.filter(t=>!isVirtualTask(t)&&t.tags?.includes(name)&&!projectValues(t).length&&membership(t,index)==='none');
}
export async function applyMigration(plugin:IPluginContext,p:Project,rows:GCTask[]){
	const {app,projects}=plugin;
	return SyncManager.withProtocolLock(app.vault,async()=>{
		const written=new Set<string>();
		let count=0;
		try{
			await verifyOwner(plugin,p);
			for(const task of rows){
				const updates={projectLink:p.id};
				await updateTaskProperties(app,task,updates,plugin.settings.enabledTaskFormats,latest=>{
					const index=projects!.snapshot();
					assertCurrent(index,p);
					if(latest.content!==task.content||latest.checkboxSymbol!==task.checkboxSymbol||latest.lineNumber!==task.lineNumber||
						projectValues(latest).length||membership(latest,index)!=='none')throw new TaskConflictError(label('changed'));
					return {updates};
				});
				count++;
				written.add(task.filePath);
			}
			return count;
		}catch(error){
			throw new TaskConflictError(label('migrationCount',{count})+' · '+(error instanceof Error?error.message:label('writeError')));
		}finally{
			for(const path of written)await refreshTaskView(app,path,plugin.taskCache);
		}
	},()=>{throw new TaskConflictError(label('syncBusy'));});
}
