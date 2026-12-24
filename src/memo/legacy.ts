import { RegularExpressions as R } from '../utils/RegularExpressions';
import type { Entry,MemoSettings,Source } from './model';

export function validMemoDay(day:string){
 if(!R.memoDate.test(day))return false;
 const d=new Date(day+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===day;
}
function queryDate(value:string){
 const literal=value.trim().split('/').join('-').toLowerCase();
 if(validMemoDay(literal))return literal;
 const offset=literal.match(R.memoDaysAgo);
 const days=offset?Number(offset[1]):['today','今天','今日'].includes(literal)?0:
  ['yesterday','昨天','昨日'].includes(literal)?1:['前天','day before yesterday'].includes(literal)?2:undefined;
 if(days===undefined)return;
 const date=new Date();
 return new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()-days)).toISOString().slice(0,10);
}
interface Clause {type:string;value:{value:string;operator:string};relation:string}
function clauses(raw:string){
 const list=JSON.parse(raw) as Clause[];
 if(!Array.isArray(list)||!list.length||list.length>128)return;
 const output:Clause[]=[];
 for(const {type,relation,value:{operator,value}} of list){
  if(typeof value!=='string'||!value||!['AND','OR'].includes(relation))return;
  if(type==='TYPE'){
   if(!['IS','IS_NOT'].includes(operator)||!['CONNECTED','NOT_TAGGED','LINKED','IMAGED'].includes(value))return;
  }else if(!['TAG','TEXT','DATE'].includes(type)||!['CONTAIN','NOT_CONTAIN'].includes(operator))return;
  if(type==='DATE'&&!queryDate(value))return;
  output.push({type,relation,value:{value,operator}});
 }
 return output;
}
export function legacyQuery(line:string){
 const parts=line.match(R.memoQueryID);
 if(!parts)return;
 try{
  const list=clauses(parts[2]);
  if(!list)return;
  const first=list[0];
  const literal=first.value.value;
  const simple=list.length===1&&first.type==='TAG'&&first.relation==='AND'&&!R.memoWords.test(literal)&&!literal.includes('|');
  const query=simple?(first.value.operator==='CONTAIN'?'':'-')+(literal.startsWith('#')?'':'#')+literal:
   'v1:'+parts[1]+' · '+JSON.stringify(list);
  return {name:parts[1],query,pinned:!!parts[3]};
 }catch{return;}
}
// v1 evaluates relations left to right, with a true initial accumulator.
export function legacyMatches(row:Entry,query:string){
 try{
  const list=clauses(query.slice(query.indexOf(' · ')+3));
  if(!list||row.commentTo)return false;
  let result=true;
  for(const {type,value:{value,operator},relation} of list){
   let hit=false;
   if(type==='TAG'){
    const tag=value.startsWith('#')?value:'#'+value;
    hit=row.tags.some(t=>t===tag||t.startsWith(tag+'/'));
   }else if(type==='TEXT')hit=row.body.includes(value);
   else if(type==='DATE')hit=row.day>queryDate(value)!;
   else if(value==='CONNECTED')hit=R.memoConnected.test(row.body);
   else if(value==='LINKED')hit=R.memoLinked.test(row.body);
   else if(value==='NOT_TAGGED')hit=!row.tags.length;
   else if(value==='IMAGED')hit=R.memoImage.test(row.body);
   if(operator==='NOT_CONTAIN'||operator==='IS_NOT')hit=!hit;
   result=relation==='OR'?result||hit:result&&hit;
  }
  return result;
 }catch{return false;}
}
export function validComposition(value:string){
 return !R.memoTask.test('- '+value)&&!value.endsWith('{TIME}{CONTENT}')&&value.endsWith('{CONTENT}')&&value.split('{CONTENT}').length===2&&value.split('{TIME}').length===2&&
  !value.includes('\n')&&!value.includes('\r')&&value.length<=256;
}
export function legacyPrefix(head:string,composition:string){
 if(!validComposition(composition))return;
 const pre=head.match(R.memoList)?.[0];
 if(!pre)return;
 const [left,right]=composition.slice(0,-9).split('{TIME}');
 if(!head.startsWith(pre+left))return;
 const rest=head.slice(pre.length+left.length);
 const time=rest.match(R.memoClock)?.[0];
 if(!time||!rest.startsWith(time+right)||!right)return;
 const prefix=pre+left+time+right;
 const matched=(pre+time+' '+head.slice(prefix.length)).match(R.memoLine);
 if(matched)matched[1]=prefix;
 return matched;
}
function field(value:unknown){
 return typeof value==='object'&&value!==null?value as Record<string,unknown>:{};
}
function string(value:unknown){return typeof value==='string'?value:'';}
const journalKinds=['daily','week','month','year'] as const;
export function migrateStorage(raw:Record<string,unknown>){
 const result:Partial<MemoSettings>={};
 const journal=field(raw.JournalSettings);
 const period=journalKinds.find(k=>k===journal.granularity||k+'ly'===journal.granularity)??'daily';
 const map:Record<string,Source>={DAILY:'daily',JOURNAL:period,FILE:'single',MULTI:'notes',CANVAS:'canvas',WEEK:'week',MONTH:'month',YEAR:'year'};
 if(Array.isArray(raw.EnabledLocationList)){
  const enabled=raw.EnabledLocationList.map(item=>map[string(field(item).value??item).toUpperCase()]).filter(Boolean);
  if(enabled.length)result.enabled=Array.from(new Set(enabled));
 }
 if(raw.MemoSaveLocation==='JOURNAL')result.destination=period;
 if(journal.useIndependentSettings===true){
  result.journal={};
  for(const k of journalKinds){
   const key=k==='daily'?k:k+'ly';
   const opt=field(journal[key]??journal[k]??journal[key+'Settings']);
   const format=string(opt.format??journal[key+'Format']);
   const folder=string(opt.folder??journal[key+'Folder']);
   const template=string(opt.template??journal[key+'Template']);
   if(format||folder||template)result.journal[k]={format,folder,template};
  }
 }
 const paths=field(raw.MemoOtherSaveLocation);
 const single=string(paths.MemoDefaultSingleFilePath??paths.file??paths.FILE??paths.filePath??paths.defaultFilePath);
 const canvas=string(paths.MemoDefaultCanvasPath??paths.canvas??paths.CANVAS??paths.canvasPath??paths.defaultCanvasPath);
 const folder=string(paths.MemoDefaultMultiFilePath??paths.multi??paths.MULTI??paths.folderPath??paths.defaultFolderPath);
 if(single.endsWith('.md'))result.single=single;
 if(canvas.endsWith('.canvas'))result.canvas=canvas;
 if(folder)result.folder=folder;
 if(raw.FetchMemosFromNote===true&&string(raw.FetchMemosMark).startsWith('#'))result.customTag=string(raw.FetchMemosMark);
 if(validComposition(string(raw.DefaultMemoComposition)))result.composition=string(raw.DefaultMemoComposition);
 return result;
}
