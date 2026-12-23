/** @jest-environment jsdom */
import {declaration,projectIndex} from '../src/projects/model';
import {projectText} from '../src/projects/lifecycle';
import {projectStats,sessionDays,tagActivity} from '../src/projects/insights';
import {Pomodoro} from '../src/tasks/pomodoro';
import {parseSingleTaskLine} from '../src/tasks/taskParser/main';
import {initializeI18n} from '../src/i18n/i18n';
beforeAll(()=>initializeI18n('zh'));
const dates={start:'2028-02-28',due:'2028-02-29'};
const project=declaration('Alpha.md',{'gc-project-id':'alpha','gc-project-start':dates.start,'gc-project-due':dates.due})!;
const registry=projectIndex([project]);
test('calendar dates use the dedicated project keys and reject impossible or reversed ranges',()=>{
 expect(project).toMatchObject(dates);
 const text=projectText('Alpha','alpha','---\ncategory: Work\n---\n# {{title}}','Tasks',dates);
 expect(text).toContain('gc-project-start: 2028-02-28');
 expect(text).toContain('gc-project-due: 2028-02-29');
 expect(text).toContain('category: Work');
 expect(()=>projectText('A','alpha','','Tasks',{start:'2028-03-01',due:'2028-02-29'})).toThrow();
 expect(()=>projectText('A','alpha','','Tasks',{due:'2027-02-29'})).toThrow();
});
test('project progress excludes parents with children elsewhere, canceled tasks and unassigned lines',()=>{
 const tasks=[
  '- [ ] Parent %%[tid:: abcd1234]%%',
  '- [ ] Outside %%[parent:: abcd1234]%% %%[gc-project:: none]%%',
  '- [x] Done #code ✅ 2028-02-29',
  '- [ ] Late 📅 2028-03-01',
  '- [-] Cancelled',
 ].map((s,i)=>parseSingleTaskLine(s,project.path,'Alpha',i+1)!);
 const stats=projectStats(tasks,registry,'2028-03-02',true);
 expect(stats.get('alpha')).toMatchObject({total:2,done:1,overdue:1,beyond:1});
 expect(tagActivity(tasks,2028)[0]).toMatchObject({tag:'code',count:1});
 expect(tagActivity(tasks,2028)[0].months[1]).toBe(1);
});
test('daily focus counts actual completed minutes, zero days and older unassigned sessions',()=>{
 const items=[{label:'a',day:'2028-02-29',minutes:25,end:1},{label:'b',day:'2028-02-29',minutes:42,end:2,projectId:'alpha'}];
 const days=sessionDays(items,['2028-02-28','2028-02-29'],'');
 expect(days.map(d=>d.minutes)).toEqual([0,67]);
 expect(sessionDays(items,['2028-02-29'],'none')[0].minutes).toBe(25);
 expect(sessionDays(items,['2028-02-29'],'alpha')[0].items[0].label).toBe('b');
});
test('a custom focus length survives a restart and counts only the completed round',()=>{
 jest.useFakeTimers();
 let state:unknown=null;
 const store={loadLocalStorage:()=>state,saveLocalStorage:(_:string,s:unknown)=>{state=s;}};
 let timer=new Pomodoro(store,jest.fn());
 try{
  timer.configure('focus',42);
  timer.start('Study','alpha');
  timer.configure('focus',1);
  jest.advanceTimersByTime(41000);
  timer.dispose();timer=new Pomodoro(store,jest.fn());
  expect(timer.remaining()).toBe(42*60000-41000);
  jest.advanceTimersByTime(timer.remaining());
  expect(timer.snapshot().sessions[0].minutes).toBe(42);
 }finally{timer.dispose();jest.useRealTimers();}
});

test('report includes the last day of a leap month and compares the previous period',async()=>{
 const {projectTrends}=await import('../src/projects/insights');
 const item=parseSingleTaskLine('- [x] Done ✅ 2028-02-29',project.path,'Alpha',1)!;
 const entries=['2028-01-30','2028-02-29','2028-03-01'].map((day,i)=>({day,label:'a',minutes:i+1,end:1,projectId:'alpha'}));
 expect(projectTrends([item],registry,entries,'2028-02-01','2028-03-01','2028-01-01','2028-02-01').get('alpha'))
 .toEqual({count:1,minutes:2,priorCount:0,priorMinutes:1});
});
