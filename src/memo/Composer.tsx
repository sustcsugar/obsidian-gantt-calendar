import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { EditorField } from './editorField';
import { countWords } from './editorText';
import { MarkdownRenderer, Component } from 'obsidian';
import { useState,useEffect,useRef,useMemo,useSyncExternalStore } from 'react';
import type { IPluginContext } from '../types';
import { usePlugin,PluginContext } from '../ui/pluginContext';
import { Button,TextInput } from '../ui/components/Controls';
import { DayPicker } from '../ui/components/DateTimePicker';
import { Icon } from '../ui/components/Icon';
import { Modal } from '../ui/components/Modal';
import { MobileChoice } from '../ui/mobile/MobileChoice';
import { notifyTask } from '../ui/mobile/feedback';
import { openReactModal } from '../ui/modals/modalHost';
import { isMobileWorkspace } from '../ui/utils/platform';
import { destination,now,settings,storeFor,today } from './service';
import { type Source,tr } from './model';

export function sourceNames():Record<Source,string>{
 return {
  daily:tr('日记','Daily note'),week:tr('周记','Weekly'),month:tr('月记','Monthly'),year:tr('年记','Yearly'),
  single:tr('单文件','Single file'),notes:tr('独立笔记','Separate note'),canvas:tr('白板','Canvas')
 };
}
export function message(error:unknown){
 return error instanceof Error?error.message:tr('保存失败','Unable to save');
}

export function Markdown({text,path}:{text:string;path:string}){
 const plugin=usePlugin();
 const ref=useRef<HTMLDivElement>(null);
 const [failed,fail]=useState(false);
 useEffect(()=>{
  const element=ref.current;
  if(!element)return;
  const component=new Component();
  component.load();
  void MarkdownRenderer.render(plugin.app,text,element,path,component).catch(()=>fail(true));
  return ()=>component.unload();
 },[plugin,text,path]);
 return failed?<div>{text}</div>:<div ref={ref} data-memo-markdown/>;
}

export function Composer({day,initial,finish,tags=[],onEdit,focusRequest=0}:{focusRequest?:number;onEdit?:(value:string)=>void;day?:string;initial?:string;finish?:()=>void;tags?:string[]}){
 const plugin=usePlugin(),store=storeFor(plugin),config=settings(plugin);
 const [text,setText]=useState(initial??store.snapshot().local.draft);
 const localDraft=useSyncExternalStore(store.subscribeDraft,store.readDraft);
 useEffect(()=>{if(initial===undefined)setText(localDraft);},[initial,localDraft]);
 const [task,setTask]=useState(config.checkbox&&config.destination!=='canvas');
 const [date,setDate]=useState(day||'');
 const [time,setTime]=useState('');
 const [source,setSource]=useState(config.destination);
 const [preview,setPreview]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const count=countWords(text);
 const over=config.maxWordCount>0&&count>config.maxWordCount;
 const stamp=useRef(now());
 const [collapsed,collapse]=useState(!finish&&config.collapsedEditor);
 const heading=task&&config.taskHeading?config.taskHeading:config.heading;

 const target=date||today();
 const timestamp=time||stamp.current.slice(0,config.seconds?8:5);
 const result=useMemo(()=>{
  try{return {path:destination(plugin,source,target,timestamp)};}
  catch(e){return {error:message(e)};}
 },[plugin,source,target,timestamp,config.single,config.folder,config.canvas]);
 function change(next:string){
  setText(next);
  onEdit?.(next);
  if(initial===undefined)store.local({draft:next});
 }
 async function save(){
  if(!result.path||!text.trim()||busy||over)return;
  setBusy(true);
  setError('');
  try{
   await store.capture(text,target,source==='notes'?timestamp:time||now().slice(0,config.seconds?8:5),source,task,result.path);
   if(initial!==undefined||store.readDraft()===text)change('');
   setTime('');
   stamp.current=now();
   setPreview(false);
   finish?.();
   notifyTask(tr('随想已保存','Memo saved'));
  }catch(e){setError(message(e));}
  finally{setBusy(false);}
 }
 async function attach(files:File[],insert:(value:string)=>void){
  if(busy||!result.path)return;
  setBusy(true);
  setError('');
  const links:string[]=[];
  try{
   for(const file of files){
    const path=await plugin.app.fileManager.getAvailablePathForAttachment(file.name,result.path);
    const attachment=await plugin.app.vault.createBinary(path,await file.arrayBuffer());
    const link=plugin.app.fileManager.generateMarkdownLink(attachment,result.path);
    links.push((file.type.startsWith('image/')&&!link.startsWith('!')?'!':'')+link);
   }
  }catch(e){setError(message(e));}
  finally{
   setBusy(false);
   if(links.length){
    if(initial===undefined&&store.readDraft()!==text)change(store.readDraft()+' '+links.join(' '));
    else insert(links.join(' '));
   }
  }
 }
 const labels=sourceNames();
 useEffect(()=>{if(focusRequest)collapse(false);},[focusRequest]);
 if(collapsed)return <Button onClick={()=>collapse(false)}><Icon icon="pen-line"/>{tr('写随想','Write memo')}</Button>;
 return <div data-memo-compose>
  {preview?<Markdown key={text} text={text} path={result.path??''}/>:<EditorField text={text} busy={busy}
   tags={tags} dialog={!!finish} focus={focusRequest||(!finish&&config.autoFocus)} config={config}
   save={save} attach={attach} change={change} error={setError}/>}
  <div data-memo-tools>
   {!finish&&config.collapsedEditor&&<Button aria-label={tr('收起','Collapse')} onClick={()=>collapse(true)}><Icon icon="chevron-up"/></Button>}
   <Button data-memo-task aria-label={tr('任务','Task')} aria-pressed={task} disabled={source==='canvas'} onClick={()=>setTask(!task)}><Icon icon="square-check"/></Button>
   <Button aria-label={tr('预览','Preview')} aria-pressed={preview} onClick={()=>setPreview(!preview)}><Icon icon={preview?'pencil':'eye'}/></Button>
   <DayPicker value={date?new Date(date+'T00:00:00'):null} label={tr('今天','Today')} onPick={d=>setDate(window.moment(d).format('YYYY-MM-DD'))}/>
   <TextInput aria-label={tr('记录时间','Time')} placeholder={tr('现在','Now')} value={time} onChange={e=>setTime(e.target.value)}/>
   {config.enabled.length>1&&<MobileChoice compact={!isMobileWorkspace()} kind="memo-destination" label={tr('保存位置','Destination')} value={source}
    options={config.enabled.map(value=>({value,label:labels[value]}))} onSelect={v=>{setSource(v as Source);if(v==='canvas')setTask(false);}}/>}
   <Button data-memo-submit intent="primary" disabled={busy||!text.trim()||!result.path||over} title={!text.trim()?tr('请输入正文','Enter memo text'):undefined} onClick={()=>void save()}>{config.saveIcon&&<Icon icon={config.saveIcon}/>}{config.saveLabel||tr('保存','Save')}</Button>
  </div>
  <small>{(config.enableWordCount||over)&&<span data-editor-count data-over={over}>{count}{config.maxWordCount>0?' / '+config.maxWordCount:''} {tr('字','words')} · </span>}{result.path}{source!=='canvas'&&heading?' · '+heading:''}</small>
  {over&&<div role="alert">{tr('字数超过上限，请缩短正文。','Above word limit. Shorten the memo.')}</div>}
  {(error||result.error)&&<div role="alert">{error||result.error}</div>}
 </div>;
}

export function quickMemo(plugin:IPluginContext,day?:string,text?:string){
 let edited=text;
 let checking=false;
 function requestClose(){
  if(checking)return;
  if(text===undefined||edited===text||!edited?.trim())return close();
  checking=true;
  void showConfirmDialog(plugin.app,tr('放弃更改？','Discard changes?'),
   tr('关闭后将丢失此次编辑内容。','Your edits will be lost.'),
   {confirmText:tr('放弃','Discard')}).then(confirmed=>{
    checking=false;
    if(confirmed)close();
   });
 }
 const close=openReactModal(<PluginContext.Provider value={plugin}>
  <Modal open mobileSheet={isMobileWorkspace()} title={tr('新随想','New memo')} onClose={requestClose}>
   <div data-memo><Composer day={day} initial={text} onEdit={value=>{edited=value;}} finish={()=>close()}/></div>
  </Modal>
 </PluginContext.Provider>);
}
