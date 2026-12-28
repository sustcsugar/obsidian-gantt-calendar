import { parseBlock } from '../src/projects/model';
import { review,isDue } from '../src/memo/review';
import { captureText,localPreferences } from '../src/memo/preferences';

test('embedded memos validate date, source, tag and limit independently of task filters',()=>{
 expect(parseBlock('view: memo\ndate: today\nsource: daily\ntag: "#work"\nlimit: 5')).toMatchObject({view:'memo',limit:5});
 for(const option of ['source: unknown','limit: -1','limit: 5000','date: 2026-02-29','status: done','project: launch','from: 2026-01-10\nto: 2026-01-01'])expect(()=>parseBlock('view: memo\n'+option)).toThrow();
 expect(()=>parseBlock('view: list\nlimit: 5')).toThrow();
});
test('minute review preserves serialized state and prevents retries until due',()=>{
 const now=new Date(2026,11,24,9,15), options={fsrsEnableShortTerm:true};
 const first=review({},'again','2026-12-24',options,now);
 expect(isDue(first,'2026-12-24',+now)).toBe(false);
 expect(review(first,'again','2026-12-24',options,now)).toBe(first);
 const later=new Date(+now+600000);
 expect(isDue(first,'2026-12-24',+later)).toBe(true);
 expect(review(first,'good','2026-12-24',options,later).history).toHaveLength(2);
});
test('capture text preserves input and excludes credentials and remote switches',()=>{
 const config=localPreferences({ShareToThinoWithText:true,ShareToThinoWithTextPrepend:'a',ShareToThinoWithTextAppend:'b',ShareToThinoWithTextNewline:true,password:'secret',startSync:true});
 expect(captureText('text',config)).toBe('a\ntext\nb');
 expect(captureText('text',config,true)).toBe('text');
 expect(JSON.stringify(config)).not.toContain('secret');
 expect(config).not.toHaveProperty('startSync');
});

import { historyBackup,restoreHistory } from '../src/memo/history';
import { keyOf,type Entry } from '../src/memo/model';
test('review backup restores schedules only on exact unique matches without overwriting progress',()=>{
 const row={day:'2026-12-23',time:'10:00',path:'Daily.md',body:'Example'} as Entry;
 const key=keyOf(row), mark=review({},'again',row.day);
 const data=JSON.parse(JSON.stringify(historyBackup([row],{[key]:mark}))) as ReturnType<typeof historyBackup>;
 expect(restoreHistory(data,[row],{}).updates[key].history).toEqual(mark.history);
 for(const result of [restoreHistory(data,[row],{[key]:mark}),restoreHistory(data,[{...row,body:'Edited'}],{}),
  restoreHistory(data,[row,row],{}),restoreHistory({...data,records:[...data.records,...data.records]},[row],{})]){
  expect(Object.keys(result.updates)).toHaveLength(0);
  expect(result.skipped.length).toBeGreaterThan(0);
 }
 data.records[0].card!.stability=-1;
 expect(restoreHistory(data,[row],{}).updates).toEqual({});
});

test('review backup restores ts-fsrs 5 and ts-fsrs 6 card shapes verbatim',()=>{
 const row={day:'2026-12-23',time:'10:00',path:'Daily.md',body:'Example'} as Entry;
 const key=keyOf(row);
 // Explicit persisted fixtures (version gantt-memo/fsrs-5/v1). The 5.x card carries the deprecated
 // elapsed_days; the 6.x card omits it. restoreHistory must accept both and change nothing but the
 // serialized Date strings it revives.
 const card5={due:'2026-12-30T12:00:00.000Z',stability:12.5,difficulty:5.5,elapsed_days:4,scheduled_days:7,learning_steps:0,reps:3,lapses:0,state:2,last_review:'2026-12-23T12:00:00.000Z'};
 const card6={due:'2026-12-30T12:00:00.000Z',stability:12.5,difficulty:5.5,scheduled_days:7,learning_steps:0,reps:3,lapses:0,state:2,last_review:'2026-12-23T12:00:00.000Z'};
 const history=[{day:'2026-12-21',rating:'again',due:'2026-12-21'},{day:'2026-12-22',rating:'good',due:'2026-12-22'},{day:'2026-12-23',rating:'good',due:'2026-12-30'}];
 const backup=(card:Record<string,unknown>)=>({version:'gantt-memo/fsrs-5/v1',records:[{key,body:row.body,card,history,due:'2026-12-30',interval:7}]});
 for(const card of [card5,card6]){
  const restored=restoreHistory(JSON.parse(JSON.stringify(backup(card))),[row],{}).updates[key];
  expect(restored.history).toEqual(history);
  expect(Object.keys(restored.card!).sort()).toEqual(Object.keys(card).sort());
  expect(restored.card!.scheduled_days).toBe(7);
  expect(restored.card!.due).toEqual(new Date('2026-12-30T12:00:00.000Z'));
 }
 // The 5.x card keeps its deprecated value untouched rather than being normalised away.
 const legacy=restoreHistory(JSON.parse(JSON.stringify(backup(card5))),[row],{}).updates[key].card;
 expect(legacy).toHaveProperty('elapsed_days',4);
 // A card missing a required (non-deprecated) field is still rejected.
 expect(restoreHistory(JSON.parse(JSON.stringify(backup({...card6,stability:-1}))),[row],{}).updates).toEqual({});
});

import { matches } from '../src/memo/model';
import { reviewQueue } from '../src/memo/review';
test('review limit counts distinct cards graded today and keeps learning repeats available',()=>{
 const day='2026-12-23';
 const first={history:[{day,rating:'again' as const,due:day}]};
 const rows=[{},first,{}];
 expect(reviewQueue(rows,rows,day,1,m=>m)).toEqual([first]);
 expect(reviewQueue(rows,[first],day,2,m=>m)).toEqual([rows[0],first]);
 expect(reviewQueue(rows,[first],'2026-12-24',1,m=>m)).toEqual([rows[0]]);
});
test('type filters distinguish replies, untagged and block references',()=>{
 const row={body:'[[Books#^a]]',tags:[]} as unknown as Entry;
 expect(matches(row,'type:untagged type:reference -type:reply')).toBe(true);
 expect(matches({...row,tags:['#work']},'type:untagged')).toBe(false);
});
