import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { getAllTags } from 'obsidian';
import { Button, TextArea, TextInput } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { usePlugin } from '../ui/pluginContext';
import { tr, type MemoSettings } from './model';
import { drawRich, formatSelection, readRich, restoreVisual, tokenAt, visualSelection } from './editorText';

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
 error:(message:string)=>void;
}
type Snapshot={text:string;start:number;end:number};

export function EditorField({text,tags,config,busy,focus,dialog,change,save,attach,error,children}:Props){
 const plugin=usePlugin();
 const [imeText,showComposition]=useState<string>();
 const [visual,showVisual]=useState(config.visualEditor);
 const [expanded,expand]=useState(false);
 const [tools,showTools]=useState(config.editorToolbar);
 const [drag,highlight]=useState(false);
 const [caret,setCaret]=useState(-1);
 const [active,select]=useState(0);
 const plain=useRef<HTMLTextAreaElement>(null);
 const rich=useRef<HTMLDivElement>(null);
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
  if(rich.current&&!composing.current&&(pending.current||readRich(rich.current)!==text))drawRich(rich.current,text);
  if(!pending.current)return;
  pending.current=false;
  const {start,end}=selection.current;
  (rich.current??plain.current)?.focus({preventScroll:true});
  if(rich.current)restoreVisual(rich.current,start,end);
  else plain.current?.setSelectionRange(start,end);
 });
 useLayoutEffect(()=>{
  if(focus)(rich.current??plain.current)?.focus({preventScroll:true});
 },[focus]);

 function remember(){
  const pos=plain.current?{start:plain.current.selectionStart,end:plain.current.selectionEnd}:
   rich.current?visualSelection(rich.current):undefined;
  if(!pos)return;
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
  else if(visual&&key==='Enter')insert('\n');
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
   input(plain.current?.value??(rich.current?readRich(rich.current):text));
  }
 };
 const action=(icon:string,name:string,run:()=>void,pressed?:boolean)=>(
  <Button key={icon} title={name} aria-label={name} disabled={busy} aria-pressed={pressed}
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
   else if(visual){e.preventDefault();insert(e.clipboardData.getData('text/plain'));}
  }}>
  <div data-memo-input-box>
   {visual?<div {...field} ref={rich} role="textbox" aria-multiline="true" data-rich data-placeholder={placeholder}
    contentEditable={busy?false:'plaintext-only'} onInput={e=>input(readRich(e.currentTarget))}
    onMouseUp={remember} onTouchEnd={remember}/>:
    <TextArea {...field} ref={plain} rows={expanded?12:dialog?6:3} disabled={busy} value={imeText??text}
     placeholder={placeholder} onSelect={remember} onChange={e=>input(e.target.value)}/>}
   {children&&<div data-memo-tools>{children}</div>}
  </div>
  {!!choices.length&&<div data-editor-options data-memo-tools>
   {choices.map((item,i)=><Button key={item.name} aria-pressed={active===i}
    onMouseDown={e=>e.preventDefault()} onClick={()=>choose(i)}>{item.name}</Button>)}
  </div>}
  <div data-memo-tools data-editor-formats>
   {action('type',tr('格式工具','Formatting'),()=>showTools(!tools),tools)}
   {tools&&<>
    {action('bold',tr('加粗','Bold'),()=>format('**'))}
    {action('italic',tr('斜体','Italic'),()=>format('*'))}
    {action('strikethrough',tr('删除线','Strikethrough'),()=>format('~~'))}
    {action('highlighter',tr('高亮','Highlight'),()=>format('=='))}
    {action('code',tr('行内代码','Inline code'),()=>format('`'))}
   </>}
   {action('hash',tr('插入标签','Insert tag'),()=>insert(selection.current.start&&text[selection.current.start-1]?.trim()?' #':'#'))}
   {action('link',tr('笔记链接','Note link'),()=>{
    const {start,end}=selection.current;
    commit({text:text.slice(0,start)+'[['+text.slice(start,end)+']]'+text.slice(end),start:start+2,end:end+2});
   })}
   {action('at-sign',tr('插入日期','Insert date'),()=>insert(selection.current.start&&text[selection.current.start-1]?.trim()?' @':'@'))}
   {action('paperclip',tr('附件','Attach'),()=>file.current?.click())}
   <TextInput hidden multiple type="file" ref={file} onChange={e=>{receiveFiles(Array.from(e.target.files??[]));e.target.value='';}}/>
   {config.pasteShortcut&&action('clipboard-paste',tr('粘贴','Paste'),()=>{
    void navigator.clipboard.readText().then(value=>{if(value)insert(value);}).catch(()=>error(tr('无法读取剪贴板','Cannot read clipboard')));
   })}
   <span data-space/>
   {action('remove-formatting',tr('可视化编辑','Visual editor'),()=>{pending.current=true;showVisual(!visual);},visual)}
   {action(expanded?'minimize-2':'maximize-2',tr('展开编辑器','Expand editor'),()=>expand(!expanded),expanded)}
  </div>
 </div>;
}
