import {useState,useRef} from 'react';
import {Button,TextInput} from '../ui/components/Controls';
import {Modal} from '../ui/components/Modal';
import {openReactModal} from '../ui/modals/modalHost';
import {isMobileWorkspace} from '../ui/utils/platform';
import {tr} from './model';
import {type MemoStore} from './service';
import {historyBackup,restoreHistory} from './history';

export function openHistory(store:MemoStore,ownerDocument:Document){
 function Transfer(){
  const [plan,setPlan]=useState<ReturnType<typeof restoreHistory>>();
  const anchor=useRef<HTMLAnchorElement>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function run(action:()=>Promise<void>){
   setBusy(true);setMessage('');
   try{await action();}
   catch(e){setMessage(String(e));}
   finally{setBusy(false);}
  }
  async function download(){
   const {items,local}=await store.preview();
   const backup=historyBackup(items,local.marks);
   if(!backup.records.length)return setMessage(tr('暂无复习记录','No review records'));
   const link=anchor.current;
   if(!link)return;
   const url=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));
   link.href=url;
   link.click();
   window.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function inspect(file:File){
   if(file.size>32*1024*1024)throw Error(tr('备份超过 32 MiB','Backup exceeds 32 MiB'));
   const data:unknown=JSON.parse(await file.text());
   const {items,local}=await store.preview();
   const preview=restoreHistory(data,items,local.marks);
   setPlan(preview);
   return async()=>{
    const fresh=await store.preview();
    const {updates}=restoreHistory(data,fresh.items,fresh.local.marks);
    if(JSON.stringify(updates)!==JSON.stringify(preview.updates))throw Error(tr('记录已变化，请重新预览','Records changed. Preview again.'));
    const marks={...fresh.local.marks};
    for(const [key,state] of Object.entries(updates))marks[key]={...marks[key],...state};
    store.local({marks});close();
   };
  }
  const [apply,setApply]=useState<()=>Promise<void>>();
  return <Modal open title={tr('复习备份','Review backup')} ownerDocument={ownerDocument} mobileSheet={isMobileWorkspace()} onClose={close}>
   <a ref={anchor} hidden download="memo-review.json"/>
   <p>{tr('备份含当前来源的随想正文、路径和复习进度，请妥善保管。只读入本插件的 JSON 备份。','Contains text, paths and schedules from enabled sources. Keep private. Only this plugin’s JSON backups are supported.')}</p>
   <Button disabled={busy} onClick={()=>void run(download)}>{tr('导出备份','Export backup')}</Button>
   <TextInput type="file" accept=".json" disabled={busy} aria-label={tr('选择备份','Select backup')} onChange={e=>{
    const file=e.target.files?.[0];e.target.value='';setPlan(undefined);setApply(undefined);
    if(file)void run(async()=>{const next=await inspect(file);setApply(()=>next);});
   }}/>
   {plan&&<details><summary>{tr('跳过已有、无效或未匹配的记录','Skipped existing, invalid or unmatched')} · {plan.skipped.length}</summary>
    <pre>{plan.skipped.slice(0,100).join('\n')}</pre></details>}
   {plan&&apply&&<Button intent="primary" disabled={busy||!Object.keys(plan.updates).length} onClick={()=>void run(apply)}>
    {tr('恢复进度','Restore progress')} · {Object.keys(plan.updates).length}</Button>}
   {message&&<p role="alert">{message}</p>}
  </Modal>;
 }
 const close=openReactModal(<Transfer/>);
}
