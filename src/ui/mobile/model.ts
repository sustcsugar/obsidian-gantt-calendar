import type { GCTask, SortField, SortOrder } from '../../types';
import { RegularExpressions } from '../../utils/RegularExpressions';
import { compareDescription, comparePriority } from '../../tasks/taskSorter';

export type Unit = 'day' | 'week' | 'month';
export const priorities = ['highest','high','medium','normal','low','lowest'];
/** 手机任务库可排序字段；顺序即“新增规则”字段的默认选择顺序。 */
export const MOBILE_SORT_FIELDS = ['dueDate','priority','createdDate','description','startDate','scheduledDate','completionDate'] as const satisfies readonly SortField[];
export type MobileSortRule = { field: SortField; order: SortOrder };
export const MAX_MOBILE_SORT_RULES = 3;
type DateSortField = 'createdDate' | 'startDate' | 'scheduledDate' | 'dueDate' | 'completionDate';
const DATE_SORT_FIELDS: ReadonlySet<DateSortField> = new Set(['createdDate','startDate','scheduledDate','dueDate','completionDate']);
const isDateSortField = (field: SortField): field is DateSortField => (DATE_SORT_FIELDS as ReadonlySet<string>).has(field);

/** 新增规则时按字段给常用方向：优先级/创建/完成时间默认降序，其余默认升序。 */
export function defaultOrderForField(field: SortField): SortOrder {
 return field === 'priority' || field === 'createdDate' || field === 'completionDate' ? 'desc' : 'asc';
}

/** 规范化持久化规则：忽略无效字段/方向、同字段去重、最多保留前 3 条。 */
export function normalizeSortRules(input: unknown): MobileSortRule[] {
 if (!Array.isArray(input)) return [];
 const seen = new Set<SortField>();
 const result: MobileSortRule[] = [];
 for (const item of input) {
  if (!item || typeof item !== 'object') continue;
  const { field, order } = item as { field?: unknown; order?: unknown };
  if (typeof field !== 'string' || !(MOBILE_SORT_FIELDS as readonly string[]).includes(field)) continue;
  if (order !== 'asc' && order !== 'desc') continue;
  const sortField = field as SortField;
  if (seen.has(sortField)) continue;
  seen.add(sortField);
  result.push({ field: sortField, order });
  if (result.length >= MAX_MOBILE_SORT_RULES) break;
 }
 return result;
}

/** 旧 `listPrefs.mobile.sort` 数字索引到规则的迁移映射；TSK-200 复用。 */
export function legacySortRules(sort: number): MobileSortRule[] {
 if (sort === 1) return [{ field: 'priority', order: 'desc' }];
 if (sort === 2) return [{ field: 'createdDate', order: 'desc' }];
 return [];
}

/** 读取移动端排序偏好：仅当 sortRules 为 undefined 时迁移旧 sort 索引。 */
export function resolveMobileSortRules(prefs: { sort?: string; sortRules?: unknown } | undefined): MobileSortRule[] {
 if (prefs?.sortRules !== undefined) return normalizeSortRules(prefs.sortRules);
 return normalizeSortRules(legacySortRules(Number(prefs?.sort ?? 0)));
}

/** 旧单选菜单仍需要数字索引；自定义多规则返回 -1。 */
export function legacySortIndexFromRules(rules: MobileSortRule[]): number {
 if (rules.length === 0) return 0;
 if (rules.length === 1 && rules[0].field === 'priority' && rules[0].order === 'desc') return 1;
 if (rules.length === 1 && rules[0].field === 'createdDate' && rules[0].order === 'desc') return 2;
 return -1;
}

function compareBySortRules(a: GCTask, b: GCTask, rules: MobileSortRule[]): number {
 for (const rule of rules) {
  if (isDateSortField(rule.field)) {
   const av = a[rule.field];
   const bv = b[rule.field];
   if (!av && !bv) continue;
   if (!av) return 1;
   if (!bv) return -1;
   const result = av.getTime() - bv.getTime();
   if (result !== 0) return rule.order === 'desc' ? -result : result;
   continue;
  }
  const result = rule.field === 'priority' ? comparePriority(a, b) : compareDescription(a, b);
  if (result !== 0) return rule.order === 'desc' ? -result : result;
 }
 return 0;
}

function compareDefaultDate(a: GCTask, b: GCTask): number {
 const av = a.dueDate ?? a.scheduledDate ?? a.startDate;
 const bv = b.dueDate ?? b.scheduledDate ?? b.startDate;
 if (!av && !bv) return 0;
 if (!av) return 1;
 if (!bv) return -1;
 return av.getTime() - bv.getTime();
}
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
/** 任务库状态下拉的固定顺序；新增分类必须同步更新筛选入口和图标映射。 */
export const LIBRARY_STATUSES = ['all','incomplete','unscheduled','late','done','cancelled'] as const;
export type LibraryStatus = (typeof LIBRARY_STATUSES)[number];
/** 这些视图只保留未结束任务，完成后行需要退场而不是留在列表里。 */
export const EXIT_ON_COMPLETE_STATUSES: ReadonlySet<string> = new Set(['incomplete','unscheduled','late']);
const overdue = (t:GCTask, today:string) => !t.cancelled && !t.completed && !!t.dueDate && dateId(t.dueDate)<today;
// Count local calendar days, unaffected by DST or the time component.
const ordinal=(d:Date)=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
function covers(t:GCTask,day:number){
 return dateFields.some(f=>t[f]&&ordinal(t[f])===day) ||
  !!(t.startDate&&t.dueDate&&ordinal(t.startDate)<day&&day<ordinal(t.dueDate));
}
export function marks(tasks:GCTask[],anchor:Date) {
 const map=new Map<string,boolean>();
 // Bound interval processing to the current grid and its swipe neighbours.
 const start=new Date(anchor.getFullYear(),anchor.getMonth()-1,-6);
 const base=ordinal(start);
 const length=ordinal(new Date(anchor.getFullYear(),anchor.getMonth()+2,14))-base;
 const active=new Int32Array(length+1),finished=new Int32Array(length+1);
 for(const t of tasks){
  if(t.cancelled)continue;
  for(const f of dateFields){
   const d=t[f];
   if(d){const key=dateId(d);map.set(key,!!map.get(key)||!t.completed);}
  }
  if(!t.startDate||!t.dueDate)continue;
  const from=Math.max(0,ordinal(t.startDate)-base+1),to=Math.min(length,ordinal(t.dueDate)-base);
  if(from>=to)continue;
  const delta=t.completed?finished:active;
  delta[from]++;delta[to]--;
 }
 let open=0,done=0;
 for(let i=0;i<length;i++){
  open+=active[i];done+=finished[i];
  if(open||done){
   const key=dateId(move(start,i,'day'));
   map.set(key,!!map.get(key)||open>0);
  }
 }
 return map;
}
export function daily(tasks:GCTask[],date:Date,today:Date) {
 const id=dateId(date), now=dateId(today),day=ordinal(date);
 const open:GCTask[]=[],done:GCTask[]=[],late:GCTask[]=[];
 for(const t of tasks){
  if(t.cancelled) continue;
  if(covers(t,day)) (t.completed?done:open).push(t);
  else if(id===now && overdue(t,now)) late.push(t);
 }
 const time=(t:GCTask)=>dateFields.find(f=>t[f] && dateId(t[f])===id && t.datePrecision?.[f]==='time');
 const stamp=(t:GCTask)=>{const f=time(t);return f?t[f]!.getTime():0;};
 open.sort((a,b)=>stamp(a)-stamp(b));
 return {open,done,late};
}

export function library(tasks:GCTask[],today:Date,status:string,query:string,tag:string,priority:string,rules:MobileSortRule[]){
 const q=query.toLowerCase().trim(), now=dateId(today);
 const items=tasks.filter(t=>{
  if(status==='incomplete' && (t.completed||t.cancelled))return false;
  if(status==='unscheduled' && (t.completed||t.cancelled||!unscheduled(t)))return false;
  if(status==='late' && !overdue(t,now))return false;
  if(status==='done' && (!t.completed||t.cancelled))return false;
  if(status==='cancelled' && !t.cancelled)return false;
  return (!priority||t.priority===priority)&&(!tag||t.tags?.includes(tag))&&
   (!q||[t.description,t.filePath,...(t.tags??[]).map(s=>'#'+s)].join(' ').toLowerCase().includes(q));
 });
 const sortRules = normalizeSortRules(rules);
 items.sort((a,b)=>{
  const result = compareBySortRules(a,b,sortRules);
  if (result !== 0) return result;
  return sortRules.length ? 0 : compareDefaultDate(a,b);
 });
 return items.map(task=>({task}));
}
export function inlineTags(input:string) {
 const tags=new Set<string>();
 const text=input.replace(RegularExpressions.mobileTag,(_,space:string,tag:string)=>{tags.add(tag);return '';}).trim();
 return {text,tags:[...tags]};
}
