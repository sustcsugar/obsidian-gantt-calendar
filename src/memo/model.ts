import { editorDefaults,type EditorSettings } from './editorOptions';
import { displayDefaults,type DisplaySettings } from './displayOptions';
import { compositionPrefix,validMemoDay } from './format';
import { localDefaults,type LocalPreferences } from './preferences';
import type {ReviewOptions} from './review';
import { isChineseLanguage } from '../i18n/i18n';
import { taskBodyLines } from '../tasks/taskParser/step1';
import { RegularExpressions as R } from '../utils/RegularExpressions';

export const tr=(zh:string,en:string)=>isChineseLanguage()?zh:en;
export const sources=['daily','week','month','year','single','notes','canvas'] as const;
export type Source=typeof sources[number];
// Memo 2.0 keeps three reading layouts. Retired values (gallery, calendar,
// table), unknown and empty values all resolve to list.
export const layouts=['list','chat','timeline'] as const;
export type Layout=typeof layouts[number];
export const validLayout=(value:unknown):Layout=>layouts.find(key=>key===value)??'list';
export interface MemoSettings extends Omit<ReviewOptions,keyof LocalPreferences>, LocalPreferences, EditorSettings, DisplaySettings {
 composition:string;
 customFolder:string;
 customTag:string;
 journal?:Partial<Record<'daily'|'week'|'month'|'year',{folder:string;format:string;template:string}>>;
 taskHeading:string;
 fixedPrefix:string;
 fixedSuffix:string;
 saveLabel:string;
 showDate:boolean;
 showTime:boolean;
 blankLine:boolean;
 collapsedEditor:boolean;
 autoFocus:boolean;
 heading:string;
 readHeading:string;
 goal:number;
 destination:Source;
 enabled:Source[];
 folder:string;
 single:string;
 canvas:string;
 sourcePath:boolean;
 hideDone:boolean;
 seconds:boolean;
 checkbox:boolean;
 bottom:boolean;
 layout:Layout;
 signature:string;
 tag:string;
 mask:boolean;
}
export const defaults:MemoSettings={
 ...localDefaults,...editorDefaults,...displayDefaults,composition:'{TIME} {CONTENT}',customFolder:'',customTag:'',
 taskHeading:'',fixedPrefix:'',fixedSuffix:'',saveLabel:'',showDate:true,showTime:true,blankLine:false,collapsedEditor:false,autoFocus:false,
 heading:'## memos',readHeading:'## memos',goal:5,destination:'daily',enabled:['daily'],
 folder:'Memos',single:'Memos.md',canvas:'Memos.canvas',sourcePath:false,hideDone:false,seconds:false,
 checkbox:false,bottom:false,layout:'list',signature:'',tag:'',mask:false
};
export interface Entry {
 path:string;
 line:number;
 day:string;
 time:string;
 body:string;
 prefix:string;
 checkbox?:string;
 block?:string;
 raw:string;
 deleted:boolean;
 node?:string;
 occurrence?:number;
 readOnly?:boolean;
 source?:Source;
 children:string;
 tags:string[];
}
export function memoLink(row:Entry){
 const path=row.path.endsWith('.md')?row.path.slice(0,-3):row.path;
 return '[['+path+(row.block&&!row.node?'#'+row.block:'')+']]';
}
export function copyMemos(rows:Entry[],config:MemoSettings){
 const content=rows.map(row=>{
  const stamp=[config.showDate?row.day:'',config.showTime?row.time:''].filter(Boolean).join(' ');
  return (stamp?stamp+(config.blankLine?'\n\n':' '):'')+row.body+(row.children?'\n'+row.children:'');
 }).join('\n\n');
 return content+(config.signature?'\n'+config.signature:'');
}
export const keyOf=(row:Entry)=>JSON.stringify([row.path,row.node,row.block||row.day,row.block?'':row.time,row.occurrence??0]);
export const tagsOf=(text:string)=>Array.from(new Set((text.match(R.memoTag)??[]).map(s=>s.trim())));
function conflict():never{throw Error(tr('源记录已变更或存在歧义，请重新打开。','Source changed or ambiguous. Reopen this entry.'));}
function checkDocument(lines:string[]){
 if(lines[0]?.trim()==='---'&&!lines.slice(1).some(l=>['---','...'].includes(l.trimEnd())))conflict();
}
function boundaries(lines:string[],heading:string){
 checkDocument(lines);
 if(!heading)return [0,lines.length];
 if(!R.memoHeading.test(heading)||heading.includes('\n')||heading.includes('\r'))conflict();
 let start=-1,end=lines.length;
 for(const i of taskBodyLines(lines)){
  const name=lines[i].trimEnd();
  if(name===heading){
   if(start!==-1)conflict();
   start=i+1;
  }else if(start!==-1 && end===lines.length && (name.match(R.memoHeading)?.[1].length??Infinity)<=heading.indexOf(' '))end=i;
 }
 return [start,end];
}
function newline(text:string){return text.includes('\r\n')?'\r\n':'\n';}
export function entries(text:string,path:string,day:string,heading:string,taskFilter='',composition='{TIME} {CONTENT}'):Entry[]{
 const eol=newline(text), lines=text.split(eol);
 const [start,end]=boundaries(lines,heading);
 if(start<0)return [];
 const result:Entry[]=[];
 const counts=new Map<string,number>();
 for(const line of taskBodyLines(lines)){
  if(line<start || line>=end)continue;
  const first=lines[line];
  const deleted=first.match(R.memoTrash);
  let after=line+1;
  while(after<end && lines[after].trim() && lines[after]!==lines[after].trimStart())after++;
  const raw=lines.slice(line,after).join(eol);
  let content=raw;
  if(deleted){
   try{content=decodeURIComponent(deleted[1]);}catch{continue;}
  }
  const [head,...children]=content.split(R.memoBreaks);
  let clean=head;
  if(taskFilter && R.memoTask.test(clean)){
   const offset=clean.indexOf('] ')+2;
   if(clean.slice(offset).startsWith(taskFilter.trim()+' '))clean=clean.slice(0,offset)+clean.slice(offset+taskFilter.trim().length+1);
  }
  const matched=(composition!=='{TIME} {CONTENT}'?compositionPrefix(clean,composition):undefined)??clean.match(R.memoLine);
  if(!matched)continue;
  const [,prefix,checkbox,date,clock,rest]=matched;
  if(!validMemoDay(date||day)||!rest.trim())continue;
  const time=clock.indexOf(':')===1?'0'+clock:clock;
  const block=rest.match(R.memoBlock)?.[1];
  const body=rest.replace(R.memoBlock,'').split('<br>').join('\n');
  const id=block||[date||day,time].join(' ');
  const occurrence=counts.get(id)??0;
  counts.set(id,occurrence+1);
  result.push({path,line,day:date||day,time,occurrence,body,prefix,checkbox,block,raw,deleted:!!deleted,
   children:children.join('\n'),tags:tagsOf(body)});
 }
 return result;
}
export function appendEntry(text:string,heading:string,line:string){
 const eol=newline(text), lines=text?text.split(eol):[];
 const [start,end]=boundaries(lines,heading);
 let pos=end;
 if(start===-1){
  if(lines.length&&lines[lines.length-1].trim())lines.push('');
  lines.push(heading);
  pos=lines.length;
 }else if(pos>start && !lines[pos-1].trim())pos--;
 lines.splice(pos,0,line);
 if(!Array.from(taskBodyLines(lines)).includes(pos))conflict();
 return lines.join(eol);
}
function change(text:string,row:Entry,replace:string|null){
 if(row.readOnly)conflict();
 const eol=newline(text),lines=text.split(eol);
 const count=row.raw.split(eol).length;
 if(lines.slice(row.line,row.line+count).join(eol)!==row.raw || !Array.from(taskBodyLines(lines)).includes(row.line))conflict();
 if(replace===null)lines.splice(row.line,count);
 else lines.splice(row.line,count,replace);
 return lines.join(eol);
}
export function renameEntryTag(text:string,row:Entry,from:string,to:string){
 if(row.deleted||row.checkbox!==undefined||!row.tags.includes(from))conflict();
 const before=row.body.split('\n').join('<br>');
 if(!row.raw.startsWith(row.prefix+before))conflict();
 const after=row.body.replace(R.memoTag,(tag:string)=>tag.trim()===from?tag.slice(0,-from.length)+to:tag);
 return change(text,row,row.prefix+after.split('\n').join('<br>')+row.raw.slice(row.prefix.length+before.length));
}
export function addBlock(text:string,row:Entry,block:string){
 if(row.node||row.deleted||row.checkbox!==undefined||row.block||(' '+block).match(R.memoBlock)?.[1]!==block||text.includes(block))conflict();
 const head=row.raw.split(newline(text))[0];
 return change(text,row,head+' '+block+row.raw.slice(head.length));
}
export function replaceEntry(text:string,row:Entry,body:string){
 if(row.deleted||row.checkbox!==undefined||!body.trim())conflict();
 const head=row.raw.split(newline(text))[0];
 const next=row.prefix+body.trim().replace(R.memoBreaks,'<br>')+(row.block?' '+row.block:'');
 return change(text,row,next+row.raw.slice(head.length));
}
export function removeEntry(text:string,row:Entry){
 if(row.deleted||row.checkbox!==undefined||row.block||row.children.split('\n').some(s=>R.memoProtectedChild.test(s)||R.memoBlock.test(s)))conflict();
 return change(text,row,'<!--gc-memo-trash:'+encodeURIComponent(row.raw).split('-').join('%2D')+'-->');
}
function trashContent(row:Entry){
 const payload=row.raw.match(R.memoTrash)?.[1];
 if(!row.deleted||row.readOnly||!payload||payload.includes('-->'))conflict();
 const restored=decodeURIComponent(payload);
 if(!restored.startsWith(row.prefix)||restored.split(R.memoBreaks).slice(1).some(line=>line===line.trimStart()||R.memoProtectedChild.test(line)))conflict();
 return restored;
}
export function restoreEntry(text:string,row:Entry){
 return change(text,row,trashContent(row));
}
export function purgeEntry(text:string,row:Entry){
 // Only the exact encoded marker may disappear. change checks the current source line.
 trashContent(row);
 if(row.checkbox!==undefined||row.block)conflict();
 return change(text,row,null);
}
export function commentEntry(text:string,row:Entry,body:string){
 if(row.deleted||row.checkbox!==undefined||!body.trim())conflict();
 return change(text,row,row.raw+newline(text)+'  - '+body.trim().replace(R.memoBreaks,'<br>'));
}
export function matches(row:Entry,query:string){
 const text=(row.body+' '+row.children+' '+row.path).toLowerCase();
 return query.toLowerCase().split('|').some(group=>group.trim().split(R.memoWords).every(term=>{
  const negative=term.startsWith('-'),word=negative?term.slice(1):term;
  let hit:boolean;
  if(word.startsWith('from:'))hit=validMemoDay(word.slice(5))&&row.day>=word.slice(5);
  else if(word.startsWith('to:'))hit=validMemoDay(word.slice(3))&&row.day<=word.slice(3);
  else if(word.startsWith('source:'))hit=row.source===word.slice(7);
  else if(word.startsWith('prop:')){
   const [key,value]=word.slice(5).split('=');
   hit=!!key && row.body.toLowerCase().split('[').slice(1).some(part=>{
    const [name,v]=part.split(']')[0].split('::');
    return name.trim()===key&&v!==undefined&&(value===undefined||value===v.trim());
   });
  }else if(word.startsWith('type:')){
   const types:Record<string,boolean>={task:row.checkbox!==undefined,note:row.checkbox===undefined,
    untagged:!row.tags.length,reference:row.body.includes('[[')&&row.body.includes('#^'),
    done:row.checkbox?.toLowerCase()==='x',media:R.memoMedia.test(row.body),link:row.body.includes('[[')||row.body.includes('://')};
   hit=types[word.slice(5)]===true;
  }else hit=word.startsWith('#')?row.tags.some(t=>t.toLowerCase()===word||t.toLowerCase().startsWith(word+'/')):text.includes(word);
  return negative?!hit:hit;
 }));
}

interface CanvasNode {id:string; type:string; text?:string; y?:number; height?:number}
function canvas(text:string){
 const value=JSON.parse(text) as {nodes:CanvasNode[];edges:unknown[]};
 if(!Array.isArray(value.nodes)||!Array.isArray(value.edges)||new Set(value.nodes.map(n=>n.id)).size!==value.nodes.length)conflict();
 return value;
}
export function parseCanvas(text:string,path:string,day:string,composition?:string){
 return canvas(text).nodes.flatMap(n=>n.type==='text'&&typeof n.text==='string'?
  entries(n.text,path,day,'','',composition).map(r=>({...r,node:n.id})):[]);
}
export function editCanvas(text:string,row:Entry,body:string){
 return updateCanvas(text,row,original=>replaceEntry(original,row,body));
}
export function updateCanvas(text:string,row:Entry,mutate:(node:string)=>string){
 const value=canvas(text);
 const node=value.nodes.find(n=>n.id===row.node);
 if(!node||node.type!=='text'||typeof node.text!=='string')conflict();
 node.text=mutate(node.text);
 return JSON.stringify(value,null,2);
}
export function appendCanvas(text:string,line:string){
 const value=canvas(text);
 const y=value.nodes.reduce((max,n)=>Math.max(max,(n.y??0)+(n.height??0)+32),0);
 value.nodes.push({id:crypto.randomUUID(),type:'text',text:line,y,height:220,x:0,width:380} as CanvasNode);
 return JSON.stringify(value,null,2);
}
