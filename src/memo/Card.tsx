import { useEffect,useState } from 'react';
import { Button,TextArea } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { usePlugin } from '../ui/pluginContext';
import { DropdownMenu,type MenuItemDef } from '../ui/components/DropdownMenu';
import { openEditTaskModal } from '../ui/modals/TaskFormModal';
import { promptForText } from '../ui/modals/TextPrompt';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { notifyTask,presentFeedback } from '../ui/mobile/feedback';
import { openFileInExistingLeaf } from '../utils/fileOpener';
import { updateTaskCompletion } from '../tasks/taskUpdater';
import { completeRecurringTask } from '../tasks/recurringTaskCompleter';
import { settleCompletedTask } from '../tasks/completionSettlement';
import { resolveAnchorDateField } from '../types';
import { DisplayBody } from './displayBody';
import { dragText } from './display';
import { message,quickMemo } from './Composer';
import { type Entry, memoLink,copyMemos,keyOf,tr,replaceEntry,removeEntry,restoreEntry,purgeEntry,commentEntry } from './model';
import { storeFor,settings,today,now } from './service';
import { parseSingleTaskLine } from '../tasks/taskParser/main';
import { review } from './review';
import { shareMemo } from './share';


export function report(error:unknown){notifyTask(message(error));}
export function MemoCard({row,selected,toggle,chooseTag,reviewing,masked}:{
 row:Entry;selected:boolean;toggle:()=>void;chooseTag:(tag:string)=>void;reviewing:boolean;masked:boolean
}){
 const plugin=usePlugin(),store=storeFor(plugin),config=settings(plugin);
 const [edit,setEdit]=useState<string>();
 const [busy,setBusy]=useState(false);
 const [shown,setShown]=useState(false);
 // Leaving the masked state clears per-card reveals without remounting the card.
 useEffect(()=>{if(!masked)setShown(false);},[masked]);
 const hidden=masked&&!shown;
 const {app}=plugin;
 const mark=store.snapshot().local.marks[keyOf(row)]??{};
 const task=row.checkbox!==undefined;
 const source=()=>openFileInExistingLeaf(app,row.path,row.line+1);
 const formats=plugin.settings.enabledTaskFormats;
 const taskItem=()=>{
  const parsed=parseSingleTaskLine(row.raw.split('\n')[0],row.path,row.path.split('/').pop(),row.line+1,
   ['tasks','dataview'],plugin.settings.globalTaskFilter,plugin.settings.taskStatuses);
  if(!parsed||row.node)return;
  return plugin.taskCache.getAllTasks('Memo').find(t=>t.filePath===row.path&&t.lineNumber===row.line+1&&
   t.checkboxSymbol===parsed.checkboxSymbol&&t.content===parsed.content);
 };
 async function run(action:()=>unknown){
  if(busy)return;
  setBusy(true);
  try{await action();}
  catch(e){report(e);}
  finally{setBusy(false);}
 }
 const editNow=()=>{
  if(!task)return setEdit(row.body);
  const item=taskItem();
  if(item)openEditTaskModal(app,item,formats,()=>{},true,plugin);
  else void source();
 };
  const toggleTask=async()=>{
    const item=taskItem();
    if(!item)return source();
    const completing=!item.completed;
    // 写回返回文件里实际写入的那一行（锁内最新），结算用它而不是渲染时的 item（复审 v4 F-1）
    const saved=item.repeat&&!item.completed
      ?await completeRecurringTask(app,item,formats,resolveAnchorDateField(item)??'dueDate')
      :await updateTaskCompletion(app,item,!item.completed,formats);
    // 写回成功后结算关联专注会话（仅完成方向；取消完成或写回抛错都不结算）
    if(completing)settleCompletedTask(saved);
  };
 const actions:MenuItemDef[]=[];
 function add(key:string,title:string,icon:string,act:()=>unknown){
  actions.push({key,title,icon,onClick:()=>void run(act)});
 }
 add('source',tr('定位原文','Open source'),'file-text',source);
 add('copy',tr('复制文本','Copy text'),'copy',()=>navigator.clipboard.writeText(copyMemos([row],config)));
 add('image',tr('导出图片','Export image'),'image',()=>shareMemo([row],config,app));
 const link=memoLink(row);
 add('link',tr('复制引用链接','Copy reference'),'link',()=>navigator.clipboard.writeText(link));
 if(row.deleted){
  if(!row.legacy&&!row.readOnly){
   add('restore',tr('恢复','Restore'),'undo-2',()=>store.modify(row,t=>restoreEntry(t,row)));
   if(!task&&!row.block){
    const title=tr('永久删除','Delete permanently');
    add('purge',title,'trash-2',async()=>{
     const warning=tr('这条随想将无法恢复。','This memo cannot be restored.');
     if(await showConfirmDialog(app,title,warning+'\n\n'+row.body,{isDestructive:true,confirmText:title}))
      await store.modify(row,t=>purgeEntry(t,row));
    });
   }
  }
  else add('recover',tr('复制到新随想','Copy to new memo'),'notebook-pen',()=>quickMemo(plugin,row.day,row.body));
 }else{
  if(!row.readOnly)add('edit',tr('编辑','Edit'),'pencil',editNow);
  add('pin',mark.pin?tr('取消置顶','Unpin'):tr('置顶','Pin'),'pin',()=>store.mark([row],{pin:!mark.pin}));
  add('archive',mark.archive?tr('取消归档','Unarchive'):tr('归档','Archive'),'archive',()=>store.mark([row],{archive:!mark.archive}));
  add('review',mark.due?tr('停止复习','Stop review'):tr('加入复习','Add to review'),'book-open',()=>store.mark([row],{due:mark.due?undefined:today(),dueAt:undefined}));
  add('quote',tr('引用到新随想','Quote in new memo'),'quote',()=>quickMemo(plugin,undefined,link+'\n> '+row.body));
  if(!task&&!row.readOnly){
   if(!row.node&&!row.block&&!row.legacy)add('block',tr('创建并复制块引用','Create and copy block reference'),'link-2',async()=>{
    const id='gc-'+crypto.randomUUID();
    if(!await showConfirmDialog(app,tr('为原文添加块 ID','Add block ID to source'),memoLink({...row,block:'^'+id})))return;
    const ref=await store.createReference(row,id);
    try{await navigator.clipboard.writeText(ref.link);}
    catch(error){await ref.undo();throw error;}
    presentFeedback('undo',{message:tr('已复制块引用','Block reference copied'),timeout:8000,
     action:{icon:'undo-2',label:tr('撤销','Undo'),run:()=>void ref.undo().catch(report)}});
   });
   if(config.comments)add('comment',tr('添加评论','Comment'),'message-circle',async()=>{
    const body=await promptForText(tr('评论','Comment'),row.body.slice(0,50));
    if(body)await store.modify(row,t=>commentEntry(t,row,now().slice(0,5)+' '+body));
   });
   if(!row.block)add('delete',tr('移至回收站','Move to trash'),'trash-2',async()=>{
    if(await showConfirmDialog(app,tr('移至回收站','Move to trash'),row.body,{isDestructive:true}))
     await store.modify(row,t=>removeEntry(t,row));
   });
  }
 }
 const ratings=[['again',tr('重来','Again')],['hard',tr('困难','Hard')],['good',tr('记得','Good')],['easy',tr('简单','Easy')]] as const;
 return <article data-pinned={!!mark.pin} aria-busy={busy} data-selected={selected}
  draggable={!hidden&&edit===undefined} onDragStart={e=>{
   if(hidden||edit!==undefined)return e.preventDefault();
   e.dataTransfer.setData('text/plain',dragText(row,config));
  }}>
  <header>
   {masked?<Button aria-label={tr('切换遮蔽','Toggle mask')} onClick={()=>setShown(!shown)}><Icon icon={hidden?'eye':'eye-off'}/></Button>:
    <Button aria-label={tr('选择','Select')} aria-pressed={selected} onClick={toggle}><Icon icon={selected?'square-check':'square'}/></Button>}
   {mark.pin&&<Icon icon="pin"/>}
   <Button disabled={hidden} onClick={()=>void source()}><time>{row.day} · {row.time}</time></Button>
   {task&&!row.deleted&&!row.readOnly&&<Button inert={hidden} data-concealed={hidden} aria-label={tr('切换任务状态','Toggle task')} onClick={()=>void run(toggleTask)}>{config.taskLabel&&tr('任务','Task')} [{row.checkbox}]</Button>}
   {hidden?<div inert data-concealed><Button><Icon icon="ellipsis"/></Button></div>:<DropdownMenu sections={[{items:actions}]}>{trigger=><Button {...trigger} aria-label={tr('更多操作','More actions')}><Icon icon="ellipsis"/></Button>}</DropdownMenu>}
  </header>
  <div data-memo-layer>
   {hidden&&<span data-memo-mask aria-hidden="true">••••••••</span>}
   <div data-memo-content data-masked={hidden} inert={hidden} aria-hidden={hidden}>
    {edit!==undefined?<div>
     <TextArea rows={4} aria-label={tr('编辑随想','Edit memo')} value={edit} onChange={e=>setEdit(e.target.value)}/>
     <div data-memo-tools>
      <Button onClick={()=>setEdit(undefined)}>{tr('取消','Cancel')}</Button>
      <Button intent="primary" disabled={!edit.trim()||busy} onClick={()=>void run(async()=>{
       await store.modify(row,t=>replaceEntry(t,row,edit));setEdit(undefined);
      })}>{tr('保存','Save')}</Button>
     </div>
    </div>:<div>
     <DisplayBody row={row} config={config} action={()=>{
      if(config.doubleClick==='source')void run(source);
      if(config.doubleClick==='copy')void run(()=>navigator.clipboard.writeText(copyMemos([row],config)));
      if(config.doubleClick==='edit'&&!row.deleted&&!row.readOnly)editNow();
     }}/>
     {config.sourcePath&&<small>{row.path}</small>}
     {!!row.tags.length&&<footer>{row.tags.map(tag=><Button key={tag} onClick={()=>chooseTag(tag)}>{tag}</Button>)}</footer>}
    </div>}
    {!!mark.history?.length&&<details>
     <summary>{tr('复习记录','Review history')} · {mark.history.length} {mark.due&&' → '+mark.due}</summary>
     {mark.history.slice().reverse().map((item,i)=><div key={item.day+i}>{item.day} · {ratings.find(([key])=>key===item.rating)?.[1]} → {item.due}</div>)}
    </details>}
    {reviewing&&<footer>{ratings.map(([key,label])=><Button key={key} onClick={()=>store.mark([row],review(mark,key,today(),config))}>{label}</Button>)}</footer>}
   </div>
  </div>
 </article>;
}
