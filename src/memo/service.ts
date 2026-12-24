import { reservedJournal } from '../tasks/focusJournal';
import { validComposition,validMemoDay } from './legacy';
import type {ReviewState} from './review';
import { TFile, type TAbstractFile } from 'obsidian';
import { createDailyNote } from 'obsidian-daily-notes-interface';
import { getResolvedDailyNoteSettings } from '../utils/dailyNoteSettingsBridge';
import { RegularExpressions as R } from '../utils/RegularExpressions';
import type { IPluginContext } from '../types';
import {
 removeEntry,addBlock,memoLink,appendCanvas,appendEntry,defaults,entries,keyOf,parseCanvas,tr,updateCanvas,renameEntryTag,tagsOf,
 type Entry,type MemoSettings,type Source
} from './model';

type SendFormat='quote'|'callout'|'text'|'list';
type MemoContext=Pick<IPluginContext,'app'|'settings'>;
export const today=()=>window.moment().format('YYYY-MM-DD');
export const now=()=>window.moment().format('HH:mm:ss');
export const settings=(p:MemoContext)=>({...defaults,...p.settings.memo});
const journal={week:'GGGG-[W]WW',month:'YYYY-MM',year:'YYYY'};
function paths(p:MemoContext) {
 const d={...getResolvedDailyNoteSettings(p.settings)};
 const custom=p.settings.memo?.journal?.daily;
 if(custom){d.folder=custom.folder;d.momentFormat=custom.format||d.momentFormat;}
 const folder=d.folder==='/'?'':d.folder;
 return {...d,base:folder && !folder.endsWith('/')?folder+'/':folder};
}
function verifyPath(path:string,extension:string){
 if(!path.endsWith('.'+extension)||path.split('/').some(part=>!part||part.startsWith('.')||R.projectUnsafePath.test(part)))
  throw Error(tr('请检查速记保存路径','Check the Memo destination'));
 return path;
}
function validateDay(day:string){
 const when=window.moment(day,'YYYY-MM-DD',true);
 if(!validMemoDay(day)||!when.isValid())throw Error(tr('日期无效','Invalid date'));
 return when;
}
export function destination(p:MemoContext,source:Source,day:string,time:string){
 const s=settings(p),d=paths(p),when=validateDay(day);
 if(source==='daily'){
  const expected=d.base+when.format(d.momentFormat)+'.md';
  const name=expected.split('/').pop();
  const matches=p.app.vault.getMarkdownFiles().filter(f=>f.path.startsWith(d.base)&&f.name===name);
  if(matches.length>1&&!matches.some(f=>f.path===expected))throw Error(tr('多份同名日记','Ambiguous daily note'));
  return verifyPath(matches.length===1 && !d.momentFormat.includes('/')?matches[0].path:expected,'md');
 }
 if(source==='single')return verifyPath(s.single,'md');
 if(source==='canvas')return verifyPath(s.canvas,'canvas');
 const independent=source==='notes'?undefined:s.journal?.[source];
 const folder=independent?.folder??s.folder;
 const base=folder?folder+'/':'';
 return verifyPath(base+(source==='notes'?day+' '+time.split(':').join('-'):when.format(independent?.format||journal[source]))+'.md','md');
}

export function scanSource(file:TFile,d:ReturnType<typeof paths>,s:MemoSettings):{source:Source;day:string;legacy?:boolean;custom?:boolean}|undefined{
 const fallback=()=>window.moment(file.stat.ctime).format('YYYY-MM-DD');
 const {path,basename}=file;
 if(s.legacyTrash && file.extension==='md' && (path===s.legacyTrash||path===s.legacyTrash+'.md'||path===d.base+s.legacyTrash+'.md'||path===d.base+s.legacyTrash))return {source:'daily',day:fallback(),legacy:true};
 if(s.enabled.includes('canvas')&&path===s.canvas&&file.extension==='canvas')return {source:'canvas',day:fallback()};
 if(file.extension!=='md')return;
 if(s.enabled.includes('single')&&path===s.single)return {source:'single',day:fallback()};
 if(s.enabled.includes('daily')&&path.startsWith(d.base)){
  const part=d.momentFormat.includes('/')?path.slice(d.base.length,-3):basename;
  const date=window.moment(part,d.momentFormat,true);
  if(date.isValid())return {source:'daily',day:date.format('YYYY-MM-DD')};
 }

 for(const source of ['week','month','year'] as const){
  const independent=s.journal?.[source];
  const folder=independent?.folder??s.folder,base=folder?folder+'/':'';
  if(!s.enabled.includes(source)||!path.startsWith(base))continue;
  const format=independent?.format||journal[source];
  const date=window.moment(format.includes('/')?path.slice(base.length,-3):basename,format,true);
  if(date.isValid())return {source,day:date.format('YYYY-MM-DD')};
 }
 if(s.enabled.includes('notes')&&(!s.folder||path.startsWith(s.folder+'/')))return {source:'notes',day:fallback()};
 if((s.customFolder||s.customTag)&&(!s.customFolder||path.startsWith(s.customFolder+'/')))return {source:'notes',day:fallback(),custom:true};
}

type Mark=ReviewState & {pin?:boolean;archive?:boolean};
export interface SavedFilter {
 version:1; id:string; name:string; pinned:boolean;
 query:string; page:string; since:string; until:string; source:string; ascending:boolean;
}
interface State { filters?:SavedFilter[]; pinnedTags?:string[]; marks:Record<string,Mark>; queries:string[]; draft:string }
const storageKey='gantt-calendar:memo:local:v1';
export class MemoStore {
 private files=new Map<string,{rows:Entry[];text:string;file:TFile}>();
 private childText=new WeakMap<Entry,string>();
 private changes=new Map<string,number>();
 private listeners=new Set<()=>void>();
 private revision=0;
 private scheduled=false;
 private draftListeners=new Set<()=>void>();
 readDraft=()=>this.state.local.draft;
 subscribeDraft=(fn:()=>void)=>{
  this.draftListeners.add(fn);
  return ()=>{this.draftListeners.delete(fn);};
 };
 private config='';
 private pending=new Set<string>();
 private state:{items:Entry[];loading:boolean;errors:string[];local:State};
 private errors=new Set<string>();
 private releases:(()=>void)[]=[];
 constructor(private plugin:MemoContext){
  const data=plugin.app.loadLocalStorage(storageKey) as Partial<State>|null;
  this.state={items:[],errors:[],loading:true,local:{marks:{},queries:[],draft:'',...data}};
 }
 snapshot=()=>this.state;
 subscribe=(fn:()=>void)=>{
  this.listeners.add(fn);
  if(this.listeners.size===1){
   const v=this.plugin.app.vault;
   const onChange=(file:TAbstractFile)=>{if(file instanceof TFile)void this.refresh(file);};
   const forget=(path:string)=>{
    this.changes.delete(path);
    this.files.delete(path);
    this.errors.delete(path);
    this.schedule();
   };
   const refs=[v.on('create',onChange),v.on('modify',onChange),v.on('delete',f=>forget(f.path)),v.on('rename',(f,path)=>{forget(path);onChange(f);})];
   this.releases=refs.map(ref=>()=>v.offref(ref));
   void this.load();
  }
  return ()=>{
   this.listeners.delete(fn);
   if(!this.listeners.size){
    this.releases.forEach(f=>f());
    this.releases=[];
    this.revision++;
    this.files.clear();
    this.changes.clear();
    this.state={...this.state,loading:true,items:[]};
   }
  };
 };
 private publish(change:Partial<typeof this.state>){
  this.state={...this.state,...change};
  this.listeners.forEach(fn=>fn());
 }
 private schedule(){
  if(this.scheduled||this.state.loading)return;
  this.scheduled=true;
  window.setTimeout(()=>{
   this.scheduled=false;
   if(!this.state.loading)this.build();
  },60);
 }
 private build(){
  const items=Array.from(this.files.values()).flatMap(item=>item.rows);
  const marks={...this.state.local.marks};
  const owners=new Map<string,Entry[]>();
  for(const item of items){
   const key=keyOf(item);
   if(item.historicalPin||item.historicalArchive){
    marks[key]={pin:item.historicalPin,archive:item.historicalArchive,...marks[key]};
   }
   if(!item.block||item.deleted)continue;
   if(!this.childText.has(item))this.childText.set(item,item.children);
   item.children=this.childText.get(item)!;
   const group=owners.get(item.block)??[];
   group.push(item);
   owners.set(item.block,group);
  }
  const showReplies=settings(this.plugin).showReplies;
  for(const reply of items){
   if(reply.deleted||!reply.commentTo||!showReplies)continue;
   const {path,block}=reply.commentTo;
   const targets=owners.get(block)?.filter(r=>r.path===(path?path.endsWith('.md')?path:path+'.md':reply.path)||
    (!!path&&!path.includes('/')&&r.path.endsWith('/'+path+'.md')));
   if(targets?.length===1&&targets[0]!==reply){
    const parent=targets[0];
    parent.children+=(parent.children?'\n':'')+'  - '+reply.day+' '+reply.time+' '+reply.body;
   }
  }
  items.sort((a,b)=>b.day.localeCompare(a.day)||b.time.localeCompare(a.time)||b.line-a.line);
  this.publish({items,local:{...this.state.local,marks},loading:false,errors:Array.from(this.errors)});
 }
 async preview(){
  const noop=()=>undefined;
  this.listeners.add(noop);
  try{await this.load();return this.snapshot();}
  finally{this.listeners.delete(noop);}
 }
 async load(){
  if(!this.listeners.size)return;
  const version=++this.revision;
  this.publish({loading:true});
  this.files.clear();
  this.errors.clear();
  this.changes.clear();
  this.config=JSON.stringify(settings(this.plugin));
  const files=this.plugin.app.vault.getFiles();
  const config=settings(this.plugin),resolved=paths(this.plugin);
  for(let i=0;i<files.length;i+=16){
   if(this.revision!==version)return;
   await Promise.all(files.slice(i,i+16).map(f=>this.refresh(f,config,resolved)));
  }
  if(this.revision===version)this.build();
 }
 private async refresh(file:TFile,s=settings(this.plugin),d=paths(this.plugin)){
  const path=file.path;
  const source=scanSource(file,d,s);
  if(!source)return;
  const stamp=(this.changes.get(path)??0)+1,version=this.revision;
  this.changes.set(path,stamp);
  const stale=()=>this.revision!==version||this.changes.get(path)!==stamp||file.path!==path;
  try{
   const text=await this.plugin.app.vault.cachedRead(file);
   if(stale())return;
   const read=(heading:string)=>entries(text,path,source.day,heading,source.legacy,this.plugin.settings.globalTaskFilter,s.composition);
   if(source.custom&&s.customTag&&!tagsOf(text).includes(s.customTag)){
    this.errors.delete(path);
    this.files.delete(path);
    this.schedule();
    return;
   }
   const rows=source.source==='canvas'?parseCanvas(text,path,source.day,s.composition):read(source.legacy||source.custom?'':s.readHeading);
   for(const heading of new Set([s.heading,s.taskHeading])){
    if(!heading||source.custom||source.legacy||source.source==='canvas'||!s.readHeading||s.readHeading===heading)continue;
    const seen=new Set(rows.map(r=>r.line));
    rows.push(...read(heading).filter(r=>!seen.has(r.line)));
   }
   const seenIds=new Map<string,number>();
   for(const row of rows.sort((a,b)=>a.line-b.line)){
    row.occurrence=0;
    const id=keyOf(row);
    row.occurrence=seenIds.get(id)??0;
    seenIds.set(id,row.occurrence+1);
    if(source.custom)row.readOnly=true;
   }
   this.errors.delete(path);
   if(source.legacy&&rows.length<text.split(R.memoBreaks).filter(l=>l.trim()).length)this.errors.add(path);
   if(rows.length)this.files.set(path,{rows:rows.map(item=>({...item,source:source.source})),text,file});
   else this.files.delete(path);
  }catch{
   if(stale())return;
   this.files.delete(path);
   this.errors.add(path);
  }
  this.schedule();
 }
 local(change:Partial<State>){
  const local={...this.state.local,...change};
  this.plugin.app.saveLocalStorage(storageKey,local);
  if('draft' in change){
   this.state={...this.state,local};
   this.draftListeners.forEach(fn=>fn());
  }else this.publish({local});
 }
 mark(rows:Entry[],change:Mark){
  const marks={...this.state.local.marks};
  for(const row of rows)marks[keyOf(row)]={...marks[keyOf(row)],...change};
  this.local({marks});
 }
 async exportNote(rows:Entry[],path:string){
  return (await this.prepareExport(rows,path,'quote',false)).write();
 }
 async prepareExport(rows:Entry[],path:string,format:SendFormat,allowAppend=true){
  const vault=this.plugin.app.vault;
  verifyPath(path,'md');
  const file=vault.getAbstractFileByPath(path);
  if(!rows.length||rows.some(row=>row.path===path)||reservedJournal(path,this.plugin.settings)||(file&&(!allowAppend||!(file instanceof TFile))))
   throw Error(tr('请选择其他 Markdown 笔记','Choose a different Markdown note'));
  const previous=file?await vault.read(file):'';
  const content=rows.map(row=>{
   const lines=(row.body+'\n'+row.children).trimEnd().split(R.memoBreaks);
   const title=row.day+' '+row.time+' · [['+(row.path.endsWith('.md')?row.path.slice(0,-3):row.path)+']]';
   if(format==='list')return '- '+title+'\n'+lines.map(line=>'  '+line).join('\n');
   if(format==='text')return title+'\n'+lines.join('\n');
   return (format==='callout'?'> [!note] '+title+'\n':title+'\n\n')+lines.map(line=>'> '+line).join('\n');
  }).join('\n\n')+'\n';
  return {append:!!file,content,write:async()=>{
   if(!file)return vault.create(path,content);
   await vault.process(file,current=>{
    if(file.path!==path||current!==previous)throw Error(tr('目标已变化，请重新确认','Destination changed. Preview again.'));
    return current+(current?'\n\n':'')+content;
   });
   return file;
  }};
 }
 async prepareMove(rows:Entry[],path:string,format:SendFormat){
  const vault=this.plugin.app.vault;
  const plans=new Map<string,{file:TFile;before:string;after:string}>();
  for(const row of [...rows].sort((a,b)=>b.line-a.line)){
   const record=this.files.get(row.path);
   if(!record?.rows.includes(row)||row.node||row.commentTo||row.readOnly||row.legacy)
    throw Error(tr('只支持移动普通 Markdown 随想','Only plain Markdown memos can be moved'));
   const plan=plans.get(row.path)??{file:record.file,before:record.text,after:record.text};
   plan.after=removeEntry(plan.after,row);
   plans.set(row.path,plan);
  }
  const copy=await this.prepareExport(rows,path,format);
  const stale=()=>this.config!==JSON.stringify(settings(this.plugin));
  const changed=()=>Error(tr('原文已变化，请重新预览','Source changed. Preview again.'));
  let attempted=false;
  return {...copy,write:async()=>{
   if(attempted||stale())throw changed();
   for(const [name,plan] of plans){
    if(vault.getFileByPath(name)!==plan.file||await vault.read(plan.file)!==plan.before)throw changed();
   }
   attempted=true;
   const target=await copy.write();
   let completed=0;
   try{
    for(const [name,plan] of plans){
     if(target.path!==path||!(await vault.read(target)).endsWith(copy.content))throw changed();
     await vault.process(plan.file,text=>{
      if(stale()||plan.file.path!==name||text!==plan.before)throw changed();
      return plan.after;
     });
     completed++;
     await this.refresh(plan.file);
    }
   }catch{
    throw Error(tr('已复制到 ','Copied to ')+path+' · '+tr('已回收原文文件数 ','Sources recycled ')+completed+'/'+plans.size+
     tr('。请检查剩余原文，勿重复发送。','. Check remaining originals before sending again.'));
   }finally{this.build();}
   return target;
  }};
 }
 async renameTags(rows:Entry[],from:string,to:string){
  if(!from||!to||from===to||tagsOf(from)[0]!==from||tagsOf(to)[0]!==to)
   throw Error(tr('请输入两个不同的完整标签','Enter two different full tags'));
  const files=new Map<string,Entry[]>();
  for(const row of rows){
   if(!row.tags.includes(from))continue;
   if(row.node||row.deleted||row.legacy||row.checkbox!==undefined||row.body.includes('`'))
    throw Error(tr('请只选择普通 Markdown 随想，排除代码和任务','Select plain Markdown memos without code or tasks'));
   const list=files.get(row.path)??[];
   list.push(row);
   files.set(row.path,list);
  }
  if(!files.size)throw Error(tr('未找到标签','Tag not found'));
  let saved=0;
  for(const group of files.values()){
   try{
    await this.modify(group[0],text=>{
     for(const row of group){
      if(!this.files.get(row.path)?.rows.includes(row))throw Error(tr('记录已变更','Entry changed'));
      text=renameEntryTag(text,row,from,to);
     }
     return text;
    });
    saved++;
   }catch{
    throw Error(tr('已完成文件数 ','Files updated ')+saved+'/'+files.size+' · '+tr('请核对','Check')+' '+group[0].path);
   }
  }
 }
 async createReference(row:Entry,id:string){
  const block='^'+id;
  const siblings=this.files.get(row.path)?.rows.filter(other=>!other.block&&row.day===other.day&&row.time===other.time);
  if(siblings?.length!==1)throw Error(tr('同一时间有多条记录，请先在原文设置块 ID','Several entries have the same time. Set a block ID in the source.'));
  const source=keyOf(row),target=keyOf({...row,block,occurrence:0});
  const transfer=(from:string,to:string)=>{
   const marks={...this.state.local.marks};
   if(!marks[from])return;
   marks[to]=marks[from];
   delete marks[from];
   this.local({marks});
  };
  if(this.state.local.marks[target])throw Error(tr('块 ID 已占用','Block ID in use'));
  let original='',written='';
  await this.modify(row,text=>{
   original=text;
   written=addBlock(text,row,block);
   return written;
  });
  transfer(source,target);
  const link=memoLink({...row,block});
  return {link,undo:async()=>{
   const current=this.files.get(row.path)?.rows.find(r=>keyOf(r)===target);
   if(!current||this.state.local.marks[source])throw Error(tr('原文已变更','Source changed'));
   await this.modify(current,text=>{
    if(text!==written)throw Error(tr('原文已变更','Source changed'));
    return original;
   });
   transfer(target,source);
  }};
 }
 async modify(row:Entry,change:(text:string)=>string){
  const {vault}=this.plugin.app,record=this.files.get(row.path);
  if(!record?.rows.includes(row)||record.file!==vault.getFileByPath(row.path)||row.readOnly||row.legacy||this.config!==JSON.stringify(settings(this.plugin)))
   throw Error(tr('记录已变更，请刷新','Entry changed. Refresh.'));
  await vault.process(record.file,current=>{
   if(current!==record.text||record.file.path!==row.path)throw Error(tr('笔记已变更','Note changed'));
   return row.node?updateCanvas(current,row,change):change(current);
  });
  await this.refresh(record.file);
  this.build();
 }
 async capture(body:string,day:string,time:string,source:Source,task:boolean,expected:string){
  const p=this.plugin,v=p.app.vault,s=settings(p);
  const path=destination(p,source,day,time);
  if(reservedJournal(path,p.settings))throw Error(tr('目标是专注历史文件','Reserved focus journal'));
  if(s.legacyTrash||s.legacyQuery){
   const d=paths(p);
   for(const name of [s.legacyTrash,s.legacyQuery]){
    if(!name)continue;
    const legacy=name.endsWith('.md')?name:name+'.md';
    if(path===legacy||path===d.base+legacy)throw Error(tr('目标是旧版辅助文件','Destination is a protected legacy file'));
   }
  }
  if(expected!==path||!s.enabled.includes(source)||this.pending.has(path)||!body.trim())throw Error(tr('保存目标变化或内容为空','Destination changed or empty entry'));
  const filter=p.settings.globalTaskFilter?.trim();
  const prefix=task?'- [ ] '+(filter?filter+' ':''):'- ';
  const plain=s.fixedPrefix+body.trim().replace(R.memoBreaks,'<br>')+s.fixedSuffix;
  const content=!s.tag?plain:(s.tagFirst?[s.tag,plain]:[plain,s.tag]).join(s.tagNewLine?'<br>':' ');
  const pattern=s.composition;
  if(!validComposition(pattern)||!R.memoClock.test(time)||time.match(R.memoClock)?.[0]!==time)throw Error(tr('时间或组合格式无效','Invalid time or composition'));
  const line=prefix+(source==='daily'?'':day+' ')+pattern.slice(0,-9).split('{TIME}').join(time)+content;
  if((task&&source==='canvas')||line.includes('\n')||line.includes('\r')||!entries(line,path,day,'',false,filter,s.composition).length)
   throw Error(tr('请检查时间、保存位置与文本格式','Check time, destination and text format'));
  this.pending.add(path);
  try{
   let file=v.getFileByPath(path);
   if(source==='notes'&&file)throw Error(tr('同一时间已有记录，请修改时间','A note already exists. Choose another time.'));
   const independent=source==='daily'||source==='week'||source==='month'||source==='year'?s.journal?.[source]:undefined;
   if(!file&&source==='daily'&&!independent&&p.settings.followObsidianDailyNote){
    file=await createDailyNote(validateDay(day));
    if(file?.path!==path)throw Error(tr('日记路径变化，请重试','Daily path changed. Retry.'));
   }
   const insert=(text:string)=>source==='canvas'?appendCanvas(text,line):appendEntry(text,task&&s.taskHeading?s.taskHeading:s.heading,line);
   if(file){
    await v.process(file,text=>{
     if(file?.path!==path)throw Error(tr('笔记路径变化','Note moved'));
     return insert(text);
    });
   }else{
    const parent=path.slice(0,path.lastIndexOf('/')+1).slice(0,-1);
    if(parent&&!v.getAbstractFileByPath(parent))await v.createFolder(parent);
    let initial=source==='canvas'?'{"nodes":[],"edges":[]}':'';
    const template=independent?.template??(source==='daily'?p.settings.dailyNoteTemplatePath:'');
    if(template){
     verifyPath(template.endsWith('.md')?template:template+'.md','md');
     const note=v.getFileByPath(template)??v.getFileByPath(template+'.md');
     if(!note)throw Error(tr('日记模板缺失','Missing daily template'));
     initial=(await v.read(note)).split('{{date}}').join(day).split('{{time}}').join(time).split('{{title}}').join(path.split('/').pop()!.slice(0,-3));
    }
    file=await v.create(path,insert(initial));
   }
   if(this.listeners.size)await this.refresh(file);
  }finally{this.pending.delete(path);}
 }
}
const stores=new WeakMap<IPluginContext,MemoStore>();
export function storeFor(plugin:IPluginContext){
 let store=stores.get(plugin);
 if(!store){store=new MemoStore(plugin);stores.set(plugin,store);}
 return store;
}
