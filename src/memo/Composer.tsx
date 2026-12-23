import { MarkdownRenderer, Component } from 'obsidian';
import { useState,useEffect,useRef,useMemo,useSyncExternalStore } from 'react';
import type { IPluginContext } from '../types';
import { usePlugin,PluginContext } from '../ui/pluginContext';
import { Button,TextArea,TextInput } from '../ui/components/Controls';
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

export function Composer({day,initial,finish,tags=[]}:{day?:string;initial?:string;finish?:()=>void;tags?:string[]}){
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
 const fileInput=useRef<HTMLInputElement>(null);
 const editor=useRef<HTMLTextAreaElement>(null);
 const stamp=useRef(now());
 const [collapsed,collapse]=useState(!finish&&config.collapsedEditor);
 const heading=task&&config.taskHeading?config.taskHeading:config.heading;
 useEffect(()=>{if(!collapsed&&!finish&&config.autoFocus)editor.current?.focus({preventScroll:true});},[collapsed,finish,config.autoFocus]);
 const target=date||today();
 const timestamp=time||stamp.current.slice(0,config.seconds?8:5);
 const result=useMemo(()=>{
  try{return {path:destination(plugin,source,target,timestamp)};}
  catch(e){return {error:message(e)};}
 },[plugin,source,target,timestamp,config.single,config.folder,config.canvas]);
 function change(next:string){
  setText(next);
  if(initial===undefined)store.local({draft:next});
 }
 async function save(){
  if(!result.path||!text.trim()||busy)return;
  setBusy(true);
  setError('');
  try{
   await store.capture(text,target,source==='notes'?timestamp:time||now().slice(0,config.seconds?8:5),source,task,result.path);
   change('');
   setTime('');
   stamp.current=now();
   setPreview(false);
   finish?.();
   notifyTask(tr('随想已保存','Memo saved'));
  }catch(e){setError(message(e));}
  finally{setBusy(false);}
 }
 async function attach(file:File){
  if(busy||!result.path)return;
  setBusy(true);
  try{
   const path=await plugin.app.fileManager.getAvailablePathForAttachment(file.name,result.path);
   const attachment=await plugin.app.vault.createBinary(path,await file.arrayBuffer());
   const link=plugin.app.fileManager.generateMarkdownLink(attachment,result.path);
   change(text+(text?' ':'')+(file.type.startsWith('image/')&&!link.startsWith('!')?'!':'')+link);
  }catch(e){setError(message(e));}
  finally{setBusy(false);}
 }
 const tag=text.slice(text.lastIndexOf(' ')+1);
 const labels=sourceNames();
 if(collapsed)return <Button onClick={()=>collapse(false)}><Icon icon="pen-line"/>{tr('写随想','Write memo')}</Button>;
 return <div data-memo-compose>
  {preview?<Markdown key={text} text={text} path={result.path??''}/>:<TextArea value={text} disabled={busy}
   ref={editor} data-gc-initial-focus rows={finish?6:3} aria-label={tr('随想正文','Memo text')}
   placeholder={tr('记下此刻的想法…  #标签  [[链接]]','Write a thought…  #tags  [[links]]')}
   onChange={event=>change(event.target.value)}
   onPaste={event=>{const file=event.clipboardData.files[0];if(file){event.preventDefault();void attach(file);}}}
   onKeyDown={event=>{if(event.key==='Enter'&&!event.nativeEvent.isComposing&&(event.ctrlKey||event.metaKey)){event.preventDefault();void save();}}}/>}
  {tag.startsWith('#')&&<div data-memo-tools>{tags.filter(item=>item.startsWith(tag)).slice(0,6).map(item=>
   <Button key={item} onClick={()=>{change(text.slice(0,-tag.length)+item+' ');editor.current?.focus();}}>{item}</Button>)}</div>}
  <div data-memo-tools>
   {!finish&&config.collapsedEditor&&<Button aria-label={tr('收起','Collapse')} onClick={()=>collapse(true)}><Icon icon="chevron-up"/></Button>}
   <Button aria-label={tr('任务','Task')} aria-pressed={task} disabled={source==='canvas'} onClick={()=>setTask(!task)}><Icon icon="square-check"/></Button>
   <Button aria-label={tr('插入标签','Insert tag')} onClick={()=>{change(text+(text?' #':'#'));editor.current?.focus();}}><Icon icon="hash"/></Button>
   <Button aria-label={tr('附件','Attach')} onClick={()=>fileInput.current?.click()}><Icon icon="paperclip"/></Button>
   <TextInput hidden type="file" ref={fileInput} onChange={e=>{const file=e.target.files?.[0];if(file)void attach(file);e.target.value='';}}/>
   <Button aria-label={tr('预览','Preview')} aria-pressed={preview} onClick={()=>setPreview(!preview)}><Icon icon={preview?'pencil':'eye'}/></Button>
   <DayPicker value={date?new Date(date+'T00:00:00'):null} label={tr('今天','Today')} onPick={d=>setDate(window.moment(d).format('YYYY-MM-DD'))}/>
   <TextInput aria-label={tr('记录时间','Time')} placeholder={tr('现在','Now')} value={time} onChange={e=>setTime(e.target.value)}/>
   {config.enabled.length>1&&<MobileChoice compact={!isMobileWorkspace()} kind="memo-destination" label={tr('保存位置','Destination')} value={source}
    options={config.enabled.map(value=>({value,label:labels[value]}))} onSelect={v=>{setSource(v as Source);if(v==='canvas')setTask(false);}}/>}
   <Button intent="primary" disabled={busy||!text.trim()||!result.path} onClick={()=>void save()}><Icon icon="send"/>{config.saveLabel||tr('保存','Save')}</Button>
  </div>
  <small>{result.path}{source!=='canvas'&&heading?' · '+heading:''}</small>
  {(error||result.error)&&<div role="alert">{error||result.error}</div>}
 </div>;
}

export function quickMemo(plugin:IPluginContext,day?:string,text?:string){
 const close=openReactModal(<PluginContext.Provider value={plugin}>
  <Modal open mobileSheet={isMobileWorkspace()} title={tr('新随想','New memo')} onClose={()=>close()}>
   <div data-memo><Composer day={day} initial={text} finish={()=>close()}/></div>
  </Modal>
 </PluginContext.Provider>);
}
