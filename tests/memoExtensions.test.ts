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

test('review backup restores cards with or without the deprecated elapsed_days field',()=>{
 const row={day:'2026-12-23',time:'10:00',path:'Daily.md',body:'Example'} as Entry;
 const key=keyOf(row), mark=review({},'good',row.day);
 const build=()=>JSON.parse(JSON.stringify(historyBackup([row],{[key]:mark}))) as ReturnType<typeof historyBackup>;
 // ts-fsrs 5 writes elapsed_days; keep restoring it unchanged.
 const legacy=build();
 expect(legacy.records[0].card).toHaveProperty('elapsed_days');
 expect(restoreHistory(legacy,[row],{}).updates[key].history).toEqual(mark.history);
 expect(restoreHistory(legacy,[row],{}).updates[key].card).toHaveProperty('elapsed_days',legacy.records[0].card!.elapsed_days);
 // ts-fsrs 6 drops the field; such a card must still restore rather than be skipped.
 const modern=build();
 delete (modern.records[0].card! as Partial<NonNullable<typeof modern.records[0]['card']>>).elapsed_days;
 const restored=restoreHistory(modern,[row],{}).updates[key];
 expect(restored.history).toEqual(mark.history);
 expect(restored.card!.scheduled_days).toBe(legacy.records[0].card!.scheduled_days);
 // A malformed value is still rejected.
 const broken=build();
 broken.records[0].card!.elapsed_days=Number.NaN;
 expect(restoreHistory(broken,[row],{}).updates).toEqual({});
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
