import { dateId, marks, move, grid, daily, library, sidebarExpired, swipeUnit, inlineTags, MOBILE_SORT_FIELDS, normalizeSortRules, defaultOrderForField, legacySortRules, resolveMobileSortRules, legacySortIndexFromRules } from '../src/ui/mobile/model';
import type { GCTask } from '../src/types';

const today = new Date(2027, 0, 31);
const task = (description: string, extras: Partial<GCTask> = {}): GCTask => ({
 fileName: 'Inbox', filePath: 'Daily/Inbox.md', description, content: '- [ ] '+description, lineNumber: 1, priority: 'normal', completed: false, ...extras,
});
test('side panel keeps a date only within the same day and five minutes', () => {
 expect(sidebarExpired(100,299999,'a','a')).toBe(false);
 expect(sidebarExpired(100,300100,'a','a')).toBe(true);
 expect(sidebarExpired(100,101,'a','b')).toBe(true);
});
test('month anchor, leap day, Sunday and Monday week starts', () => {
 const feb = move(today,1,'month',31);
 expect(dateId(feb)).toBe('2027-02-28');
 expect(dateId(move(feb,1,'month',31))).toBe('2027-03-31');
 expect(dateId(move(new Date(2028,0,31),1,'month',31))).toBe('2028-02-29');
 expect(grid(today,true)).toHaveLength(42);
 expect(grid(today,true)[0].getDay()).toBe(1);
 expect(grid(today,false)[0].getDay()).toBe(0);
 expect(move(today,1,'week').getDay()).toBe(today.getDay());
 expect(dateId(move(new Date(2026,11,31),1,'day'))).toBe('2027-01-01');
});
test('zone determines navigation granularity',()=>{
 expect([swipeUnit(false,false),swipeUnit(false,true),swipeUnit(true,false),swipeUnit(true,true)]).toEqual(['day','day','week','month']);
});
test('agenda excludes cancelled, avoids double counting late and ignores creation date',()=>{
 const t=task('a',{scheduledDate:today,startDate:today,dueDate:new Date(2027,0,1)});
 const late=task('b',{dueDate:new Date(2026,11,31)});
 const all=[t,late,task('c',{cancelled:true,dueDate:today}),task('d',{createdDate:today})];
 expect(daily(all,today,today)).toEqual({open:[t],done:[],late:[late]});
 expect(daily(all,move(today,1,'day'),today).late).toEqual([]);
});
test('combine library scope, path, tag and priority without losing orphan rows',()=>{
 const a=task('A',{priority:'high',tags:['design'],parentTid:'missing'});
 const data=[a,task('B',{dueDate:today}),task('C',{completed:true}),task('D',{cancelled:true})];
 expect(library(data,today,'unscheduled','','','',[]).map(x=>x.task.description)).toEqual(['A']);
 expect(library(data,today,'unscheduled','daily/','design','high',[]).map(x=>x.task)).toEqual([a]);
 expect(library(data,today,'done','','','',[])[0].task.description).toBe('C');
 expect(library(data,today,'cancelled','','','',[])[0].task.description).toBe('D');
 expect(library(data,today,'incomplete','','','',[]).map(x=>x.task.description)).toEqual(['B','A']);
 expect(library(data,today,'all','','','',[])).toHaveLength(4);
});
test('incomplete library status keeps open tasks only',()=>{
 const open=task('A');
 const overdue=task('B',{dueDate:new Date(2026,11,31)});
 const done=task('C',{completed:true});
 const cancelled=task('D',{cancelled:true});
 expect(library([open,overdue,done,cancelled],today,'incomplete','','','',[]).map(x=>x.task.description)).toEqual(['B','A']);
});
test('inline tags are scoped per line and leave link fragments alone',()=>{
 expect(inlineTags('Review #test #项目/设计 #test')).toEqual({text:'Review',tags:['test','项目/设计']});
 expect(inlineTags('See [[note#Heading]] #123').tags).toEqual([]);
});

test('mobile agenda includes interior days of intervals once, including swipe previews',()=>{
 const startDate=move(today,-2,'day'),dueDate=move(today,2,'day');
 const span=task('span',{startDate,dueDate});
 const overlap=task('explicit',{startDate,dueDate,scheduledDate:today,completed:true});
 const rows=[span,overlap,task('cancelled',{startDate,dueDate,cancelled:true})];
 expect(daily(rows,today,today)).toEqual({open:[span],done:[overlap],late:[]});
 expect(daily(rows,move(today,3,'day'),today).open).toEqual([]);
 expect(marks(rows,today).get(dateId(today))).toBe(true);
 expect(marks([overlap],today).get(dateId(move(today,1,'day')))).toBe(false);
});

test('sort rules compare all seven fields in both directions',()=>{
 const a=task('A',{priority:'low',description:'A',createdDate:new Date(2027,0,1),startDate:new Date(2027,0,1),scheduledDate:new Date(2027,0,1),dueDate:new Date(2027,0,1),completionDate:new Date(2027,0,1)});
 const b=task('B',{priority:'high',description:'B',createdDate:new Date(2027,0,2),startDate:new Date(2027,0,2),scheduledDate:new Date(2027,0,2),dueDate:new Date(2027,0,2),completionDate:new Date(2027,0,2)});
 for(const field of MOBILE_SORT_FIELDS){
  expect(library([b,a],today,'all','','','',[{field,order:'asc'}]).map(x=>x.task.description)).toEqual(['A','B']);
  expect(library([b,a],today,'all','','','',[{field,order:'desc'}]).map(x=>x.task.description)).toEqual(['B','A']);
 }
});
test('missing sort values stay last in both directions',()=>{
 const dated=task('Dated',{dueDate:new Date(2027,0,2),completionDate:new Date(2027,0,2)});
 const undated=task('Undated');
 for(const field of ['dueDate','completionDate'] as const){
  expect(library([undated,dated],today,'all','','','',[{field,order:'asc'}]).map(x=>x.task.description)).toEqual(['Dated','Undated']);
  expect(library([undated,dated],today,'all','','','',[{field,order:'desc'}]).map(x=>x.task.description)).toEqual(['Dated','Undated']);
 }
});
test('equal rules keep the original order and earlier rules win',()=>{
 const a=task('A');
 const b=task('B');
 expect(library([b,a],today,'all','','','',[{field:'priority',order:'asc'}]).map(x=>x.task.description)).toEqual(['B','A']);
 const first=task('First',{dueDate:new Date(2027,0,2),priority:'low'});
 const second=task('Second',{dueDate:new Date(2027,0,1),priority:'high'});
 const third=task('Third',{dueDate:new Date(2027,0,1),priority:'low'});
 expect(library([first,second,third],today,'all','','','',[{field:'dueDate',order:'asc'},{field:'priority',order:'desc'}]).map(x=>x.task.description)).toEqual(['Second','Third','First']);
});
test('sort rules normalize invalid, duplicate and excess entries',()=>{
 expect(normalizeSortRules([
  {field:'dueDate',order:'asc'},
  {field:'dueDate',order:'desc'},
  {field:'unknown',order:'asc'},
  {field:'priority',order:'desc'},
  {field:'createdDate',order:'desc'},
  {field:'startDate',order:'asc'},
 ])).toEqual([
  {field:'dueDate',order:'asc'},
  {field:'priority',order:'desc'},
  {field:'createdDate',order:'desc'},
 ]);
 expect(normalizeSortRules(null)).toEqual([]);
 expect(normalizeSortRules([{field:'dueDate',order:'sideways'}])).toEqual([]);
});
test('default direction and legacy sort mapping match the spec',()=>{
 expect(MOBILE_SORT_FIELDS.map(defaultOrderForField)).toEqual(['asc','desc','desc','asc','asc','asc','desc']);
 expect(legacySortRules(0)).toEqual([]);
 expect(legacySortRules(1)).toEqual([{field:'priority',order:'desc'}]);
 expect(legacySortRules(2)).toEqual([{field:'createdDate',order:'desc'}]);
});

test('mobile sort prefs migrate the legacy index only when sortRules is undefined',()=>{
 expect(resolveMobileSortRules(undefined)).toEqual([]);
 expect(resolveMobileSortRules({sort:'0'})).toEqual([]);
 expect(resolveMobileSortRules({sort:'1'})).toEqual([{field:'priority',order:'desc'}]);
 expect(resolveMobileSortRules({sort:'2'})).toEqual([{field:'createdDate',order:'desc'}]);
 expect(resolveMobileSortRules({sort:'1',sortRules:[]})).toEqual([]);
 expect(resolveMobileSortRules({sort:'1',sortRules:'corrupt'})).toEqual([]);
 expect(resolveMobileSortRules({sortRules:[
  {field:'dueDate',order:'asc'},
  {field:'dueDate',order:'desc'},
  {field:'bad',order:'asc'},
  {field:'priority',order:'desc'},
  {field:'createdDate',order:'desc'},
  {field:'startDate',order:'asc'},
 ]})).toEqual([{field:'dueDate',order:'asc'},{field:'priority',order:'desc'},{field:'createdDate',order:'desc'}]);
});
test('legacy sort index mirrors the three old menu options',()=>{
 expect(legacySortIndexFromRules([])).toBe(0);
 expect(legacySortIndexFromRules([{field:'priority',order:'desc'}])).toBe(1);
 expect(legacySortIndexFromRules([{field:'createdDate',order:'desc'}])).toBe(2);
 expect(legacySortIndexFromRules([{field:'dueDate',order:'asc'}])).toBe(-1);
});
