import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { getAllTags } from 'obsidian';
import { Button, TextArea, TextInput } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { usePlugin } from '../ui/pluginContext';
import { tr, type MemoSettings } from './model';
import { formatSelection, tokenAt } from './editorText';

interface Props {
 children?:ReactNode;
 text:string;
 tags:string[];
 config:MemoSettings;
 busy:boolean;
 focus:boolean|number;
 dialog:boolean;
 change:(text:string)=>void;
 save:()=>Promise<void>;
 attach:(files:File[],insert:(link:string)=>void)=>Promise<void>;
}
type Snapshot={text:string;start:number;end:number};

export function EditorField({text,tags,config,busy,focus,dialog,change,save,attach,children}:Props){
 const plugin=usePlugin();
 const [imeText,showComposition]=useState<string>();
 const [expanded,expand]=useState(false);
 const [drag,highlight]=useState(false);
 const [caret,setCaret]=useState(-1);
 const [active,select]=useState(0);
 const plain=useRef<HTMLTextAreaElement>(null);
 const file=useRef<HTMLInputElement>(null);
 const selection=useRef({start:text.length,end:text.length});
 const composing=useRef(false);
 const pending=useRef(false);
 const latest=useRef(text);
 const undo=useRef<Snapshot[]>([]);
 const redo=useRef<Snapshot[]>([]);

 useLayoutEffect(()=>{
  if(latest.current!==text){
   latest.current=text;
   selection.current={start:text.length,end:text.length};
   undo.current=[];
   redo.current=[];
   setCaret(-1);
  }
  if(!pending.current)return;
  pending.current=false;
  const {start,end}=selection.current;
  plain.current?.focus({preventScroll:true});
  plain.current?.setSelectionRange(start,end);
 });
 useLayoutEffect(()=>{
  if(focus)plain.current?.focus({preventScroll:true});
 },[focus]);

 function remember(){
  if(!plain.current)return;
  const pos={start:plain.current.selectionStart,end:plain.current.selectionEnd};
  selection.current=pos;
  select(0);
  setCaret(!composing.current&&pos.start===pos.end?pos.start:-1);
 }
 const snapshot=()=>({text:latest.current,...selection.current});
 function commit(next:Snapshot,history=true,restore=true){
  if(busy||composing.current)return;
  if(history&&next.text!==latest.current){
   undo.current.push(snapshot());
   if(undo.current.length>60)undo.current.shift();
   redo.current=[];
  }
  selection.current={start:next.start,end:next.end};
  latest.current=next.text;
  pending.current=restore;
  setCaret(next.start===next.end?next.end:-1);
  select(0);
  change(next.text);
 }
 function input(value:string){
  if(composing.current){showComposition(value);return;}
  const previous=snapshot();
  remember();
  if(previous.text!==value){
   undo.current.push(previous);
   if(undo.current.length>60)undo.current.shift();
   redo.current=[];
   latest.current=value;
   change(value);
  }
 }
 function insert(value:string,from=selection.current.start,to=selection.current.end){
  const end=from+value.length;
  commit({text:latest.current.slice(0,from)+value+latest.current.slice(to),start:end,end});
 }
 function format(mark:string){
  const {start,end}=selection.current;
  commit(formatSelection(text,start,end,mark));
 }
 function history(back:boolean){
  const next=(back?undo:redo).current.pop();
  if(next){
   (back?redo:undo).current.push(snapshot());
   commit(next,false);
  }
 }
 const token=config.editorSuggestions&&latest.current===text&&caret>=0?tokenAt(text,caret):null;
 const kind=token?.kind;
 const vaultTags=useMemo(()=>{
  if(!config.vaultSuggestions||kind!=='#')return [];
  const cache=plugin.app.metadataCache;
  return plugin.app.vault.getMarkdownFiles().flatMap(f=>{
   const meta=cache.getFileCache(f);
   return meta?getAllTags(meta)??[]:[];
  });
 },[plugin,kind,config.vaultSuggestions]);
 const notes=useMemo(()=>kind==='[['?plugin.app.vault.getMarkdownFiles():[],[kind,plugin]);
 const query=token?.query.toLowerCase()??'';
 const choices=useMemo(()=>{
  if(kind==='[[')return notes.filter(f=>f.path.toLowerCase().includes(query)).slice(0,7)
   .map(f=>({name:f.path.slice(0,-3),value:'[['+f.path.slice(0,-3)+']]'}));
  if(kind==='#')return Array.from(new Set([...tags,...vaultTags])).filter(tag=>tag.toLowerCase().startsWith('#'+query))
   .slice(0,7).map(name=>({name,value:name+' '}));
  if(kind==='@')return [tr('今天','Today'),tr('明天','Tomorrow'),tr('后天','In two days'),tr('一周后','Next week')]
   .map((label,i)=>{
    const value=window.moment().add(i===3?7:i,'days').format('YYYY-MM-DD');
    return {name:label+' · '+value,value};
   }).filter(item=>item.name.toLowerCase().includes(query));
  return [];
 },[kind,notes,tags,vaultTags,query]);
 function choose(i:number){
  if(!token||!choices[i])return;
  const skip=kind==='[['&&text.startsWith(']]',caret)?2:0;
  insert(choices[i].value,token.from,caret+skip);
  setCaret(-1);
 }
 function key(event:KeyboardEvent){
  if(composing.current||event.nativeEvent.isComposing||event.key==='Process'||busy)return;
  const cmd=event.ctrlKey||event.metaKey;
  const key=event.key;
  if(cmd&&key==='Enter')void save();
  else if(cmd&&key.toLowerCase()==='z')history(!event.shiftKey);
  else if(cmd&&key.toLowerCase()==='b')format('**');
  else if(cmd&&key.toLowerCase()==='i')format('*');
  else if(choices.length&&key==='Escape')setCaret(-1);
  else if(choices.length&&(key==='ArrowDown'||key==='ArrowUp'))
   select((active+(key==='ArrowDown'?1:-1)+choices.length)%choices.length);
  else if(choices.length&&key==='Tab'&&!event.shiftKey)choose(active);
  else return;
  event.preventDefault();
  event.stopPropagation();
 }
 const label=tr('随想正文','Memo text');
 const placeholder=tr('记下此刻的想法…  #标签  [[链接]]  @日期','Write a thought…  #tags  [[links]]  @date');
 const field={
  'aria-label':label,'data-gc-initial-focus':true,onKeyDown:key,
  onFocus:remember,
  onKeyUp:()=>{if(!choices.length)remember();},onClick:remember,
  onCompositionStart:()=>{composing.current=true;setCaret(-1);},
  onCompositionEnd:()=>{
   composing.current=false;
   showComposition(undefined);
   input(plain.current?.value??text);
  }
 };
 const action=(icon:string,name:string,run:()=>void,pressed?:boolean)=>(
  <Button key={icon} aria-label={name} disabled={busy} aria-pressed={pressed}
   onMouseDown={e=>e.preventDefault()} onClick={()=>{remember();run();}}><Icon icon={icon}/></Button>
 );
 function receiveFiles(files:File[]){
  if(files.length)void attach(files,link=>insert(link));
 }
 return <div data-editor-field data-expanded={expanded} data-dropping={drag}
  onDragOver={e=>{e.preventDefault();highlight(true);}} onDragLeave={()=>highlight(false)}
  onDrop={e=>{
   e.preventDefault();e.stopPropagation();highlight(false);
   if(e.dataTransfer.files.length)receiveFiles(Array.from(e.dataTransfer.files));
   else if(e.dataTransfer.getData('text/plain'))insert(e.dataTransfer.getData('text/plain'));
  }}
  onPaste={e=>{
   if(e.clipboardData.files.length){e.preventDefault();receiveFiles(Array.from(e.clipboardData.files));}
  }}>
  <div data-memo-input-box>
    <TextArea {...field} ref={plain} rows={expanded?12:dialog?6:3} disabled={busy} value={imeText??text}
     placeholder={placeholder} onSelect={remember} onChange={e=>input(e.target.value)}/>
   <div data-memo-tools>
    {action('hash',tr('插入标签','Insert tag'),()=>insert(selection.current.start&&text[selection.current.start-1]?.trim()?' #':'#'))}
    {action('paperclip',tr('添加附件','Add attachment'),()=>file.current?.click())}
    <TextInput hidden multiple type="file" ref={file} onChange={e=>{receiveFiles(Array.from(e.target.files??[]));e.target.value='';}}/>
    {action(expanded?'minimize-2':'maximize-2',expanded?tr('收起编辑器','Collapse editor'):tr('展开编辑器','Expand editor'),()=>{
     pending.current=true;
     expand(!expanded);
    },expanded)}
    {children}
   </div>
  </div>
  {!!choices.length&&<div data-editor-options data-memo-tools>
   {choices.map((item,i)=><Button key={item.name} aria-pressed={active===i}
    onMouseDown={e=>e.preventDefault()} onClick={()=>choose(i)}>{item.name}</Button>)}
  </div>}
 </div>;
}
