import type { App } from 'obsidian';
import type { IPluginContext } from '../types';
import { SyncManager } from '../data-layer/sync/syncManager';
import { processTaskFile, refreshTaskView, TaskConflictError } from '../tasks/taskUpdater';
import { SyncStateManager } from '../data-layer/feishu-sync/syncState';
import { parseSingleTaskLine } from '../tasks/taskParser/main';
import { taskBodyLines } from '../tasks/taskParser/step1';
import { label } from './model';

const key='gantt-calendar:move-v1';
type FileState={path:string;before:string;after:string};
type Receipt={add:FileState;remove:FileState;offset:number;size:number};
export function pendingMove(app:App):Receipt|null{
	const value:unknown=app.loadLocalStorage?.(key);
	if(value==null)return null;
	const item=value as Partial<Receipt>;
	if(!item.add?.path||!item.remove?.path||!Number.isSafeInteger(item.offset)||!Number.isSafeInteger(item.size))
		throw new TaskConflictError(label('storage'));
	return item as Receipt;
}
export function clearMove(app:App){
	app.saveLocalStorage(key,null);
}
const digest=async(text:string)=>{
	const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
	return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
};
const fingerprint=async(s:FileState)=>({path:s.path,before:await digest(s.before),after:await digest(s.after)});

// Persist only fingerprints and insertion bounds. No note contents leave the files.
export async function stageMove(app:App,add:FileState,remove:FileState){
	if(pendingMove(app))throw new TaskConflictError(label('recoverTitle'));
	const size=add.after.length-add.before.length;
	let offset=0;
	while(offset<add.before.length&&add.before[offset]===add.after[offset])offset++;
	if(size<1||add.after.slice(offset+size)!==add.before.slice(offset))throw new TaskConflictError(label('changed'));
	const receipt={add:await fingerprint(add),remove:await fingerprint(remove),offset,size};
	app.saveLocalStorage(key,receipt);
	if(JSON.stringify(pendingMove(app))!==JSON.stringify(receipt))throw new TaskConflictError(label('storage'));
}
export async function recoverMove(plugin:IPluginContext,confirm:(question:string)=>Promise<boolean>){
	const {app}=plugin;
	const {vault}=app;
	return SyncManager.withProtocolLock(vault,async()=>{
		const receipt=pendingMove(app);
		if(!receipt)return;
		const {add,remove,offset,size}=receipt;
		const paths={from:remove.path,to:add.path};
		const fail=()=>new TaskConflictError(label('checkBoth',paths));
		const from=vault.getFileByPath(remove.path),to=vault.getFileByPath(add.path);
		if(!from||!to||from===to||from.extension!=='md'||to.extension!=='md')throw fail();
		const [original,target]=await Promise.all([vault.read(from),vault.read(to)]);
		const [src,dst]=await Promise.all([digest(original),digest(target)]);
		if(src===remove.before&&dst===add.after){
			const prior=target.slice(0,offset)+target.slice(offset+size);
			if(await digest(prior)!==add.before)throw fail();
			if(!await confirm(label('recoverAsk',paths)))return;
			if(await vault.read(from)!==original)throw fail();
			await processTaskFile(app,to,lines=>{
				if(vault.getFileByPath(add.path)!==to||vault.getFileByPath(remove.path)!==from||lines.join('\n')!==target)throw fail();
				lines.length=0;
				for(const line of prior.split('\n'))lines.push(line);
			});
		}else if(!(src===remove.before&&dst===add.before||src===remove.after&&dst===add.after))throw fail();
		if(src===remove.after&&dst===add.after){
			await remapMovedTasks(plugin,[{path:from.path,after:original},{path:to.path,after:target}]);
		}
		await Promise.all([from,to].map(file=>refreshTaskView(app,file.path,plugin.taskCache)));
		clearMove(app);
	},()=>{throw new TaskConflictError(label('syncBusy'));});
}

/** Idempotent if the app stops after both notes were written but before the local mapping was saved. */
export async function remapMovedTasks(plugin:IPluginContext,files:Pick<FileState,'path'|'after'>[]){
	if(!files.some(s=>s.after.includes('[guid::')))return;
	const state=new SyncStateManager(plugin.app);
	await state.load();
	let dirty=false;
	for(const {path,after} of files){
		const lines=after.split('\n');
		for(const i of taskBodyLines(lines)){
			const guid=parseSingleTaskLine(lines[i],path,path.split('/').pop(),i+1,['tasks','dataview'],plugin.settings.globalTaskFilter)?.feishuGuid;
			const record=guid&&state.getRecord(guid);
			const id=SyncStateManager.makeTaskId(path,i+1);
			if(guid&&record&&record.obsidianTaskId!==id){
				state.setRecord(guid,{...record,obsidianTaskId:id});
				dirty=true;
			}
		}
	}
	if(dirty)await state.save();
}
