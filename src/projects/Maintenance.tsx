import { Button, TextInput } from '../ui/components/Controls';
import { useState } from 'react';
import { migrationCandidates, applyMigration } from './migration';
import { pendingMove, clearMove, recoverMove } from './journal';
import type { GCTask,IPluginContext } from '../types';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { notifyTask } from '../ui/mobile/feedback';
import { label,type Project } from './model';

export async function checkRecovery(plugin:IPluginContext){
	if(!pendingMove(plugin.app))return;
	await recoverMove(plugin,question=>showConfirmDialog(plugin.app,label('recoverTitle'),question));
}
export function Recovery({plugin}:{plugin:IPluginContext}){
	const [error,setError]=useState('');
	const [busy,setBusy]=useState(false);
	const receipt=pendingMove(plugin.app);
	if(!receipt)return null;
	async function recover(){
		setBusy(true);
		try{await checkRecovery(plugin);setError('');}
		catch(e){setError(e instanceof Error?e.message:label('writeError'));}
		finally{setBusy(false);}
	}
	return <>
		<Button disabled={busy} onClick={()=>void recover()}>{label('recoverTitle')}</Button>
		{error&&<><small role="alert">{error}</small><Button disabled={busy} data-danger onClick={()=>{
			void showConfirmDialog(plugin.app,label('unblock'),label('forget',{from:receipt.remove.path,to:receipt.add.path})).then(ok=>{
				if(ok&&JSON.stringify(pendingMove(plugin.app))===JSON.stringify(receipt)){clearMove(plugin.app);setError('');}
			});
		}}>{label('unblock')}</Button></>}
	</>;
}
export function Migration({plugin,p,busy,setBusy}:{plugin:IPluginContext;p:Project;busy:boolean;setBusy:(v:boolean)=>void}){
	const [tag,setTag]=useState('');
	const [preview,setPreview]=useState<GCTask[]>([]);
	const [error,setError]=useState('');
	async function migrate(){
		if(busy||!preview.length)return;
		setBusy(true);
		try{
			if(!await showConfirmDialog(plugin.app,label('migrate'),label('migrationPrompt',{count:preview.length,path:p.path})))return;
			if(p.status==='paused'&&!await showConfirmDialog(plugin.app,label('paused'),label('confirmPaused')))return;
			const count=await applyMigration(plugin,p,preview);
			notifyTask(label('migrationCount',{count}));
			setTag('');setError('');
		}catch(e){setError(e instanceof Error?e.message:label('writeError'));}
		finally{setBusy(false);setPreview([]);}
	}
	return <details data-migrate>
		<summary>{label('migrate')}</summary>
		<TextInput aria-label={label('tagHint')} placeholder={label('tagHint')} value={tag}
			onChange={e=>{setTag(e.target.value);setPreview([]);setError('');}}/>
		<Button disabled={!tag.trim()} onClick={()=>{
			const items=migrationCandidates(plugin.taskCache.getAllTasks('project.migrate'),plugin.projects!.snapshot(),tag.trim());
			setPreview(items);setError(items.length?'':label('migrationEmpty'));
		}}>{label('preview')}</Button>
		{preview.length>0&&<>
			<ul>{preview.map(t=><li key={t.filePath+':'+t.lineNumber}>{t.description}<small> · {t.filePath} · {t.lineNumber}</small></li>)}</ul>
			<Button onClick={()=>void migrate()}>{label('migrate')} · {preview.length}</Button>
		</>}
		{error&&<small role="alert">{error}</small>}
	</details>;
}
