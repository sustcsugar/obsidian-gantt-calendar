import type { TFile } from 'obsidian';
import type { GCTask, IPluginContext } from '../types';
import { SyncManager } from '../data-layer/sync/syncManager';
import { SyncStateManager } from '../data-layer/feishu-sync/syncState';
import { changeProjectLink, latestTaskInFile, processTaskFile, projectValues, refreshTaskView, TaskConflictError } from '../tasks/taskUpdater';
import { parseSingleTaskLine } from '../tasks/taskParser/main';
import { taskBodyLines } from '../tasks/taskParser/step1';
import { RegularExpressions } from '../utils/RegularExpressions';
import { notifyTask } from '../ui/mobile/feedback';
import { label, membership, projectInsertion, type Project } from './model';
import { assertCurrent } from './routing';

type Snapshot={file:TFile;path:string;before:string;after:string};
const busy=():never=>{throw new TaskConflictError(label('syncBusy'));};
const changed=():never=>{throw new TaskConflictError(label('changed'));};

async function transfer(plugin:IPluginContext,add:Snapshot,remove:Snapshot,p:Project,undo=false){
	const {app,projects}=plugin;
	const vault=app.vault;
	const uncertain=()=>new TaskConflictError(label('checkBoth',{from:remove.path,to:add.path}));
	const same=(s:Snapshot)=>s.file.path===s.path && vault.getFileByPath(s.path)===s.file;
	let inserted=false,removalStarted=false;
	const replace=(s:Snapshot,reverse=false)=>processTaskFile(app,s.file,lines=>{
		if(!same(s)||lines.join('\n')!==(reverse?s.after:s.before))changed();
		if(!reverse&&!undo)assertCurrent(projects!.snapshot(),p);
		if(!reverse){
			if(s===add)inserted=true;
			else removalStarted=true;
		}
		lines.length=0;
		for(const line of (reverse?s.before:s.after).split('\n'))lines.push(line);
	});
	if(!same(add)||!same(remove)||await vault.read(remove.file)!==remove.before)changed();
	try{
		await replace(add);
		if(!same(add)||await vault.read(add.file)!==add.after)throw uncertain();
		await replace(remove);
	}catch(error){
		// A rejected host write can have committed. Only compensate a verified insertion.
		if(!inserted)throw error;
		if(!same(add)||!same(remove))throw uncertain();
		const [src,dst]=await Promise.all([vault.read(remove.file),vault.read(add.file)]).catch(()=>{throw uncertain();});
		if(dst===add.before && src!==remove.after)throw error;
		if(dst!==add.after)throw uncertain();
		if(!removalStarted || src!==remove.after){
			if(!removalStarted || src===remove.before){
				await replace(add,true).catch(()=>{throw uncertain();});
				throw error;
			}
			throw uncertain();
		}
	}
	await Promise.all([add,remove].map(s=>refreshTaskView(app,s.path,plugin.taskCache)));
	if([add,remove].some(s=>s.after.includes('[guid::')||s.before.includes('[guid::'))){
		try {
			const state=new SyncStateManager(app);
			await state.load();
			let dirty=false;
			for(const s of [add,remove]){
				const lines=s.after.split('\n');
				for(const i of taskBodyLines(lines)){
					const guid=parseSingleTaskLine(lines[i],s.path,s.file.name,i+1,['tasks','dataview'],plugin.settings.globalTaskFilter)?.feishuGuid;
					const record=guid&&state.getRecord(guid);
					if(guid&&record){
						state.setRecord(guid,{...record,obsidianTaskId:SyncStateManager.makeTaskId(s.path,i+1)});
						dirty=true;
					}
				}
			}
			if(dirty)await state.save();
		}catch{notifyTask(label('syncPending'));}
	}
}

export async function moveTask(plugin:IPluginContext,task:GCTask,p:Project){
	const {app,settings,projects}=plugin;
	const vault=app.vault;
	return SyncManager.withProtocolLock(vault,async()=>{
		const index=projects!.snapshot();
		assertCurrent(index,p);
		const source=vault.getFileByPath(task.filePath),target=vault.getFileByPath(p.path);
		if(!source||!target||source===target||membership(task,index).startsWith(':'))throw new TaskConflictError(label('invalid'));
		const [before,original]=await Promise.all([vault.read(source),vault.read(target)]);
		const lines=before.split('\n'),destination=original.split('\n');
		const latest=latestTaskInFile(app,task,lines);
		const at=latest.lineNumber-1;
		const line=lines[at];
		if(latest.content!==task.content||latest.checkboxSymbol!==task.checkboxSymbol)changed();
		const next=lines.slice(at+1).find(s=>s.trim());
		if(line.trimStart()!==line || (next && (next.trimStart()!==next || next.startsWith('>'))) ||
			RegularExpressions.unsafeMove.test(line))throw new TaskConflictError(label('unsafe'));
		const pos=projectInsertion(destination,p,settings.projectHeading);
		const moved=projectValues(latest).length?changeProjectLink(line,p.id):line;
		const incoming=moved.endsWith('\r')?moved.slice(0,-1):moved;
		const parsed=parseSingleTaskLine(incoming,p.path,target.name,pos+1,['tasks','dataview'],settings.globalTaskFilter,settings.taskStatuses);
		if(!parsed||membership(parsed,index)!==p.id||parsed.tid!==latest.tid||parsed.parentTid!==latest.parentTid||
			parsed.feishuGuid!==latest.feishuGuid||parsed.description!==latest.description)changed();
		for(const i of taskBodyLines(destination)){
			const other=parseSingleTaskLine(destination[i],p.path,target.name,i+1,['tasks','dataview'],settings.globalTaskFilter);
			if(other && ((latest.tid&&latest.tid===other.tid)||(latest.feishuGuid&&latest.feishuGuid===other.feishuGuid)||
				destination[i].trimEnd()===incoming))changed();
		}
		destination.splice(pos,0,incoming+(original.includes('\r\n')?'\r':''));
		lines.splice(at,1);
		const from={path:task.filePath,file:source,before,after:lines.join('\n')};
		const to={path:p.path,file:target,before:original,after:destination.join('\n')};
		await transfer(plugin,to,from,p);
		const reverse=(s:Snapshot)=>({...s,before:s.after,after:s.before});
		return ()=>SyncManager.withProtocolLock(vault,()=>transfer(plugin,reverse(from),reverse(to),p,true),busy);
	},busy);
}
