import type {ReviewState} from './review';
import { TFile, type TAbstractFile } from 'obsidian';
import { createDailyNote } from 'obsidian-daily-notes-interface';
import { getResolvedDailyNoteSettings } from '../utils/dailyNoteSettingsBridge';
import { RegularExpressions as R } from '../utils/RegularExpressions';
import type { IPluginContext } from '../types';
import {
 appendCanvas,appendEntry,defaults,entries,keyOf,parseCanvas,tr,updateCanvas,renameEntryTag,tagsOf,
 type Entry,type MemoSettings,type Source
} from './model';

export const today=()=>window.moment().format('YYYY-MM-DD');
export const now=()=>window.moment().format('HH:mm:ss');
export const settings=(p:IPluginContext)=>({...defaults,...p.settings.memo});
const journal={week:'GGGG-[W]WW',month:'YYYY-MM',year:'YYYY'};
function paths(p:IPluginContext) {
 const d=getResolvedDailyNoteSettings(p.settings);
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
 if(!when.isValid())throw Error(tr('日期无效','Invalid date'));
 return when;
}
export function destination(p:IPluginContext,source:Source,day:string,time:string){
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
 const base=s.folder?s.folder+'/':'';
 return verifyPath(base+(source==='notes'?day+' '+time.split(':').join('-'):when.format(journal[source]))+'.md','md');
}

export function scanSource(file:TFile,d:ReturnType<typeof paths>,s:MemoSettings):{source:Source;day:string;legacy?:boolean}|undefined{
 const fallback=()=>window.moment(file.stat.ctime).format('YYYY-MM-DD');
 const {path,basename}=file;
 if(s.legacyTrash && file.extension==='md' && (path===s.legacyTrash||path===s.legacyTrash+'.md'||path===d.base+s.legacyTrash+'.md'))return {source:'daily',day:fallback(),legacy:true};
 if(s.enabled.includes('canvas')&&path===s.canvas&&file.extension==='canvas')return {source:'canvas',day:fallback()};
 if(file.extension!=='md')return;
 if(s.enabled.includes('single')&&path===s.single)return {source:'single',day:fallback()};
 if(s.enabled.includes('daily')&&path.startsWith(d.base)){
  const part=d.momentFormat.includes('/')?path.slice(d.base.length,-3):basename;
  const date=window.moment(part,d.momentFormat,true);
  if(date.isValid())return {source:'daily',day:date.format('YYYY-MM-DD')};
 }
 if(s.folder&&!path.startsWith(s.folder+'/'))return;
 for(const source of ['week','month','year'] as const){
  if(s.enabled.includes(source)&&window.moment(basename,journal[source],true).isValid())return {source,day:fallback()};
 }
 if(s.enabled.includes('notes'))return {source:'notes',day:fallback()};
}

type Mark=ReviewState & {pin?:boolean;archive?:boolean};
interface State { pinnedTags?:string[]; marks:Record<string,Mark>; queries:string[]; draft:string }
const storageKey='gantt-calendar:memo:local:v1';
export class MemoStore {
 private files=new Map<string,{rows:Entry[];text:string;file:TFile}>();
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
 constructor(private plugin:IPluginContext){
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
  items.sort((a,b)=>b.day.localeCompare(a.day)||b.time.localeCompare(a.time)||b.line-a.line);
  this.publish({items,loading:false,errors:Array.from(this.errors)});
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
   const read=(heading:string)=>entries(text,path,source.day,heading,source.legacy,this.plugin.settings.globalTaskFilter);
   const rows=source.source==='canvas'?parseCanvas(text,path,source.day):read(source.legacy?'':s.readHeading);
   for(const heading of new Set([s.heading,s.taskHeading])){
    if(!heading||source.legacy||source.source==='canvas'||!s.readHeading||s.readHeading===heading)continue;
    const seen=new Set(rows.map(r=>r.line));
    rows.push(...read(heading).filter(r=>!seen.has(r.line)));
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
  const vault=this.plugin.app.vault;
  verifyPath(path,'md');
  if(!rows.length||vault.getAbstractFileByPath(path))throw Error(tr('请选择新笔记路径','Choose a new note path'));
  const content=rows.map(row=>{
   const body=(row.body+'\n'+row.children).trimEnd().split(R.memoBreaks).map(line=>'> '+line).join('\n');
   return row.day+' '+row.time+' · [['+(row.path.endsWith('.md')?row.path.slice(0,-3):row.path)+']]\n\n'+body;
  });
  return vault.create(path,content.join('\n\n')+'\n');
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
 async modify(row:Entry,change:(text:string)=>string){
  const {vault}=this.plugin.app,record=this.files.get(row.path);
  if(!record?.rows.includes(row)||record.file!==vault.getFileByPath(row.path)||row.legacy||this.config!==JSON.stringify(settings(this.plugin)))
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
  if(expected!==path||!s.enabled.includes(source)||this.pending.has(path)||!body.trim())throw Error(tr('保存目标变化或内容为空','Destination changed or empty entry'));
  const filter=p.settings.globalTaskFilter?.trim();
  const prefix=task?'- [ ] '+(filter?filter+' ':''):'- ';
  const line=prefix+(source==='daily'?'':day+' ')+time+' '+s.fixedPrefix+body.trim().replace(R.memoBreaks,'<br>')+s.fixedSuffix+(s.tag?' '+s.tag:'');
  if((task&&source==='canvas')||line.includes('\n')||line.includes('\r')||!entries(line,path,day,'',false,filter).length)
   throw Error(tr('请检查时间、保存位置与文本格式','Check time, destination and text format'));
  this.pending.add(path);
  try{
   let file=v.getFileByPath(path);
   if(source==='notes'&&file)throw Error(tr('同一时间已有记录，请修改时间','A note already exists. Choose another time.'));
   if(!file&&source==='daily'&&p.settings.followObsidianDailyNote){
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
    const template=p.settings.dailyNoteTemplatePath;
    if(source==='daily'&&template){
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
