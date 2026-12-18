import type { GCTask } from '../../types';
import { RegularExpressions } from '../../utils/RegularExpressions';

export type Unit = 'day' | 'week' | 'month';
export const priorities = ['highest','high','medium','normal','low','lowest'];
export function dateId(d: Date): string {
 return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-');
}
export function move(d: Date, n: number, unit: Unit, anchor = d.getDate()): Date {
 const y = d.getFullYear(), m = d.getMonth();
 if (unit !== 'month') return new Date(y,m,d.getDate()+n*(unit==='week'?7:1));
 return new Date(y,m+n,Math.min(anchor,new Date(y,m+n+1,0).getDate()));
}
export function grid(d: Date, monday: boolean): Date[] {
 const first = new Date(d.getFullYear(),d.getMonth(),1);
 const offset = (first.getDay()+(monday?6:0))%7;
 return Array.from({length:42},(_,i)=>move(first,i-offset,'day'));
}
export const swipeUnit = (calendar: boolean, expanded: boolean): Unit => calendar ? expanded?'month':'week' : 'day';
export const sidebarExpired = (hidden: number, now: number, previous: string, current: string) =>
 previous!==current || now-hidden>=300000;

export const dateFields = ['dueDate','scheduledDate','startDate'] as const;
export const unscheduled = (t: GCTask) => !dateFields.some(k=>t[k]);
const overdue = (t:GCTask, today:string) => !t.cancelled && !t.completed && !!t.dueDate && dateId(t.dueDate)<today;
export function marks(tasks:GCTask[]) {
 const map = new Map<string,boolean>();
 for (const t of tasks) if(!t.cancelled) for(const f of dateFields){
  const d=t[f];
  if(d){const key=dateId(d);map.set(key,!!map.get(key)||!t.completed);}
 }
 return map;
}
export function daily(tasks:GCTask[],date:Date,today:Date) {
 const id=dateId(date), now=dateId(today);
 const open:GCTask[]=[],done:GCTask[]=[],late:GCTask[]=[];
 for(const t of tasks){
  if(t.cancelled) continue;
  if(dateFields.some(k=>t[k] && dateId(t[k])===id)) (t.completed?done:open).push(t);
  else if(id===now && overdue(t,now)) late.push(t);
 }
 const time=(t:GCTask)=>dateFields.find(f=>t[f] && dateId(t[f])===id && t.datePrecision?.[f]==='time');
 const stamp=(t:GCTask)=>{const f=time(t);return f?t[f]!.getTime():0;};
 open.sort((a,b)=>stamp(a)-stamp(b));
 return {open,done,late};
}

export function library(tasks:GCTask[],today:Date,tab:number,query:string,tag:string,priority:string,sort:number,tree:boolean){
 const q=query.toLowerCase().trim(), now=dateId(today);
 const items=tasks.filter(t=>{
  if(tab===1 && (t.completed||t.cancelled||!unscheduled(t)))return false;
  if(tab===2 && !overdue(t,now))return false;
  if(tab===3 && (!t.completed||t.cancelled))return false;
  if(tab===4 && !t.cancelled)return false;
  return (!priority||t.priority===priority)&&(!tag||t.tags?.includes(tag))&&
   (!q||[t.description,t.filePath,...(t.tags??[]).map(s=>'#'+s)].join(' ').toLowerCase().includes(q));
 });
 const value=(t:GCTask)=>sort===1?priorities.indexOf(t.priority):sort===2?-(t.createdDate?.getTime()??0):
  (t.dueDate??t.scheduledDate??t.startDate)?.getTime()??Infinity;
 items.sort((a,b)=>value(a)-value(b));
 if(!tree||tab!==0)return items.map(task=>({task,depth:0}));
 const ids=new Set(items.map(t=>t.tid).filter(Boolean)),children=new Map<string,GCTask[]>();
 for(const t of items)if(t.parentTid){
  if(!children.has(t.parentTid))children.set(t.parentTid,[]);
  children.get(t.parentTid)!.push(t);
 }
 const seen=new Set<GCTask>(),result:{task:GCTask;depth:number}[]=[];
 const visit=(task:GCTask,depth:number)=>{
  if(seen.has(task))return;
  seen.add(task);result.push({task,depth});
  if(task.tid && depth<64)children.get(task.tid)?.forEach(c=>visit(c,depth+1));
 };
 items.filter(t=>!t.parentTid||!ids.has(t.parentTid)).forEach(t=>visit(t,0));
 items.forEach(t=>visit(t,0));
 return result;
}
export function inlineTags(input:string) {
 const tags=new Set<string>();
 const text=input.replace(RegularExpressions.mobileTag,(_,space:string,tag:string)=>{tags.add(tag);return '';}).trim();
 return {text,tags:[...tags]};
}
