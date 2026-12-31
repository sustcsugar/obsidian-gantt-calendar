/** @jest-environment jsdom */
import en from '../src/i18n/locales/en.json';
import zh from '../src/i18n/locales/zh.json';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { virtualTaskMetadata } from '../src/tasks/virtualTaskGenerator';
import { plannedYear, buildReview, periodStart, summarize, portrait } from '../src/ui/views/home/review';
import { Pomodoro } from '../src/tasks/pomodoro';

const tasks = [
 '- [x] On time #work #code 📅 2028-02-29 ✅ 2028-02-29 23:59',
 '- [x] Late #work 📅 2028-02-28 12:00 ✅ 2028-02-28 12:10',
 '- [x] No deadline ✅ 2028-02-28',
 '- [x] Legacy 📅 2028-02-28',
 '- [-] Cancelled ✅ 2028-02-29',
 '- [ ] Still open ➕ 2028-02-28 ✅ 2028-02-29',
 '- [x] Earlier [completion:: 2027-12-31]',
 '- [x] Day only 📅 2028-02-28 12:00 ✅ 2028-02-28',
].map((line,i) => parseSingleTaskLine(line,'demo.md','demo',i+1)!);

test('completion history respects precision, leap days, checkbox state and actual occurrences', () => {
 const preview = {...tasks[0]};
 virtualTaskMetadata.set(preview,{sourceTaskId:'demo.md:1',sourceTask:tasks[0],occurrenceDate:new Date(2028,1,29)});
 const index = buildReview([...tasks,preview]);
 expect(index.unknown).toEqual([tasks[3]]);
 expect(index.done.map(t=>t.lineNumber)).toEqual([1,2,3,8,7]);
 const month = summarize(index, new Date(2028,1,1),'month');
 expect(month).toMatchObject({created:1,eligible:2,onTime:1});
 expect(month.tasks).toHaveLength(4);
 expect(month.days).toHaveLength(29);
 expect(month.days.slice(-2).map(d=>d.count)).toEqual([3,1]);
 expect(summarize(index,new Date(2028,2,1),'month').eligible).toBe(0);
 expect(periodStart(new Date(2028,0,1),'week',true)).toEqual(new Date(2027,11,27));
 expect(periodStart(new Date(2028,0,1),'week',false)).toEqual(new Date(2027,11,26));
 const year = portrait(index,2028);
 expect(year).toMatchObject({total:4,active:2,streak:2});
 expect(year.months[1]).toBe(4);
 expect(year.tags).toEqual([['work',2],['code',1]]);
 expect(portrait(index,2027).total).toBe(1);
});
test('month buckets include both endpoints and keep completion separate from scheduling',()=>{
 const rows=[
  '- [x] First #work 📅 2028-02-29 23:59 ✅ 2028-02-01',
  '- [x] Last #work 📅 2028-03-01 ✅ 2028-02-29 23:59',
  '- [x] Next 📅 2028-02-01 ✅ 2028-03-01',
 ].map((line,i)=>parseSingleTaskLine(line,'demo.md','demo',i+1)!);
 expect(portrait(buildReview(rows),2028).byMonth[1]).toEqual([rows[1],rows[0]]);
 expect(plannedYear(rows,2028,2).byMonth[1]).toEqual([rows[0],rows[2]]);
});
test('annual plans anchor once, include Dec 31 times and previews, and skip cancelled rows',()=>{
 const rows=[
  '- [x] Cross year #release 🛫 2027-12-29 ⏳ 2027-12-30 📅 2027-12-31 23:59 ✅ 2028-01-01',
  '- [ ] Plan ⏳ 2027-12-31',
  '- [ ] Start 🛫 2027-12-30',
  '- [-] Cancelled 📅 2027-12-31',
  '- [ ] Repeat 🔁 every day 📅 2027-01-01',
 ].map((line,i)=>parseSingleTaskLine(line,'demo.md','demo',i+1)!);
 const plan=plannedYear(rows,2027,2);
 expect(plan.months[11]).toBe(3);
 expect(plan.activity.slice(-2)).toEqual([1,2]);
 expect(plan.activity.slice(0,4)).toEqual([1,1,1,0]);
 expect(plan).toMatchObject({total:6,active:5,streak:3,best:{date:'2027-12-31',count:2}});
 expect(portrait(buildReview(rows),2028).activity[0]).toBe(1);
 expect(portrait(buildReview(rows),2028).activity).toHaveLength(366);
});
test('timer uses wall time, restores pause and finishes once even after a suspended host',()=>{
 jest.useFakeTimers();
 jest.setSystemTime(new Date(2028,1,29,9));
 let data:unknown=null;
 const storage={loadLocalStorage:()=>data,saveLocalStorage:(_key:string,value:unknown)=>{data=value;}};
 const notify=jest.fn();
 const timer=new Pomodoro(storage,notify);
 try {
  timer.start('Write');
  jest.advanceTimersByTime(61000);
  timer.pause();
  jest.advanceTimersByTime(90000);
  expect(timer.remaining()).toBe(1439000);
  timer.dispose();
  const resumed=new Pomodoro(storage,notify);
  expect(resumed.remaining()).toBe(1439000);
  resumed.resume();
  resumed.dispose();
  jest.advanceTimersByTime(86400000);
  const restored=new Pomodoro(storage,notify);
  expect(restored.snapshot().sessions).toEqual([expect.objectContaining({label:'Write',minutes:25,day:'2028-02-29'})]);
  expect(restored.snapshot().mode).toBe('break');
  restored.start('');
  jest.advanceTimersByTime(300000);
  expect(restored.snapshot().mode).toBe('focus');
  expect(restored.snapshot().sessions).toHaveLength(1);
  restored.start('');
  jest.advanceTimersByTime(62000);
  restored.reset();
  jest.advanceTimersByTime(1800000);
  expect(restored.snapshot().sessions).toHaveLength(1);
  restored.dispose();
 } finally {timer.dispose();jest.useRealTimers();}
});
test('annual activity and prior-period counts share the same dated completions',()=>{
 const index=buildReview(tasks);
 const year=portrait(index,2028);
 expect(year.activity).toHaveLength(366);
 expect(year.activity.slice(58,60)).toEqual([3,1]);
 expect(year.best).toEqual({date:'2028-02-28',day:new Date(2028,1,28),count:3});
 expect(portrait(index,2027).activity).toHaveLength(365);
 const march=summarize(index,new Date(2028,2,1),'month',new Date(2028,2,28));
 expect(march.previous).toBe(3);
 expect(summarize(index,new Date(2028,2,1),'month',new Date(2028,2,31)).previous).toBe(4);
});
test('only full focus intervals count, including across four rounds and a long break',()=>{
 jest.useFakeTimers();
 jest.setSystemTime(new Date(2028,1,29,9));
 const clock=new Pomodoro({loadLocalStorage:()=>null,saveLocalStorage:jest.fn()},jest.fn());
 try {
  for(let i=0;i<4;i++){
   clock.select('focus');
   clock.start('Write');
   jest.advanceTimersByTime(25*60000);
  }
  expect(clock.snapshot().mode).toBe('longBreak');
  clock.start('');
  jest.advanceTimersByTime(15*60000);
  expect(clock.snapshot().sessions).toHaveLength(4);
  expect(clock.snapshot().mode).toBe('focus');
 }finally{clock.dispose();jest.useRealTimers();}
});

test('Home has matching dynamic labels in both languages',()=>{
 expect(Object.keys(en.home).sort()).toEqual(Object.keys(zh.home).sort());
});
