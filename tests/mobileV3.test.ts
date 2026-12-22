import { dateId, marks, move, grid, daily, library, sidebarExpired, swipeUnit, inlineTags } from '../src/ui/mobile/model';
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
 expect(library(data,today,'unscheduled','','','',0).map(x=>x.task.description)).toEqual(['A']);
 expect(library(data,today,'unscheduled','daily/','design','high',0).map(x=>x.task)).toEqual([a]);
 expect(library(data,today,'done','','','',0)[0].task.description).toBe('C');
 expect(library(data,today,'cancelled','','','',0)[0].task.description).toBe('D');
 expect(library(data,today,'incomplete','','','',0).map(x=>x.task.description)).toEqual(['B','A']);
 expect(library(data,today,'all','','','',0)).toHaveLength(4);
});
test('incomplete library status keeps open tasks only',()=>{
 const open=task('A');
 const overdue=task('B',{dueDate:new Date(2026,11,31)});
 const done=task('C',{completed:true});
 const cancelled=task('D',{cancelled:true});
 expect(library([open,overdue,done,cancelled],today,'incomplete','','','',0).map(x=>x.task.description)).toEqual(['B','A']);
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
