/** @jest-environment jsdom */
import {mergeSessions, readJournal, writeJournal} from '../src/tasks/focusJournal';
const a={end:1798000000000,minutes:25,day:'2026-12-23',label:'A\n# Heading [[Link]] ```',projectId:'work'};
const b={...a,end:a.end+30000,label:'B'};
test('two devices retain both sessions and retries do not duplicate them',()=>{
 const first=writeJournal('',[a]);
 expect(readJournal(first)).toEqual([a]);
 const merged=writeJournal(first,[b]);
 expect(merged.startsWith(first)).toBe(true);
 expect(writeJournal(merged,[a,b])).toBe(merged);
 expect(mergeSessions([b],readJournal(merged))).toEqual([a,b]);
 expect(()=>writeJournal('# Unrelated',[a])).toThrow();
 expect(()=>readJournal(merged+'broken')).toThrow();
 expect(()=>readJournal(merged.replace('2026-12-23','2026-02-31'))).toThrow();
});

import {watchJournal} from '../src/tasks/focusJournal';
import {Pomodoro} from '../src/tasks/pomodoro';
import type {App} from 'obsidian';
test('journal watcher persists existing sessions, reads remote changes and detaches',async()=>{
 const file={path:'Gantt Focus.md'};
 let body=writeJournal('',[b]);
 const callbacks=new Map<string,(file:{path:string})=>void>();
 const vault={on:(event:string,fn:(f:typeof file)=>void)=>{callbacks.set(event,fn);return event;},offref:(event:string)=>callbacks.delete(event),
  getFileByPath:()=>file,read:async()=>body,process:async(_:unknown,fn:(s:string)=>string)=>{body=fn(body);callbacks.get('modify')!(file);}};
 const clock=new Pomodoro({loadLocalStorage:()=>({mode:'focus',sessions:[a]}),saveLocalStorage:jest.fn()},jest.fn());
 const failed=jest.fn(),off=watchJournal({vault} as unknown as App,clock,failed);
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(clock.snapshot().sessions).toEqual([a,b]);
 expect(readJournal(body)).toEqual([b,a]);
 for(const action of ['start','pause','resume','stop'] as const){
  if(action==='start')clock.start('test');
  else clock[action]();
  await new Promise(resolve=>setTimeout(resolve,0));
  const rows=readJournal(body);
  expect(rows).toHaveLength(3);
  expect(rows[2].trace?.events.at(-1)?.action).toBe(action);
 }
 expect(failed).not.toHaveBeenCalled();
 body='# Other';callbacks.get('modify')!(file);
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(failed).toHaveBeenCalledTimes(1);
 expect(body).toBe('# Other');
 off();expect(callbacks.size).toBe(0);
});

import {resolveJournalPath} from '../src/tasks/focusJournal';
import {DEFAULT_SETTINGS} from '../src/settings/constants';
test('default journal is active and custom paths stay inside the vault',()=>{
 expect(DEFAULT_SETTINGS.focusJournal).toBe(true);
 expect(resolveJournalPath()).toBe('Gantt Focus.md');
 expect(resolveJournalPath(' 记录/番茄 ')).toBe('记录/番茄.md');
 for(const path of ['../a.md','.obsidian/log.md','/log','notes/','x.canvas'])expect(()=>resolveJournalPath(path)).toThrow();
});
test('journal creates missing folders and initializes a chosen note',async()=>{
 const clock=new Pomodoro({loadLocalStorage:()=>({mode:'focus',sessions:[a]}),saveLocalStorage:jest.fn()},jest.fn());
 const createFolder=jest.fn(),create=jest.fn(),failed=jest.fn();
 const vault={getFileByPath:()=>null,getAbstractFileByPath:()=>null,createFolder,create,on:jest.fn(),offref:jest.fn()};
 const stop=watchJournal({vault} as unknown as App,clock,failed,'Focus/Log.md');
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(createFolder).toHaveBeenCalledWith('Focus');
 expect(create).toHaveBeenCalledWith('Focus/Log.md',writeJournal('',[a]));
 expect(failed).not.toHaveBeenCalled();
 stop();
});

test('one journal row follows pause, restart, resume and manual stop without counting paused time',()=>{
 jest.useFakeTimers();
 try{
  let data:unknown;
  const storage={loadLocalStorage:()=>data,saveLocalStorage:(_key:string,value:unknown)=>{data=JSON.parse(JSON.stringify(value)) as unknown;}};
  let clock=new Pomodoro(storage,jest.fn());
  clock.start('Read','books');
  const initial=clock.snapshot().records;
  expect(initial).toHaveLength(1);
  const first=writeJournal('',initial);
  jest.advanceTimersByTime(4000);
  clock.pause();clock.pause();clock.dispose();
  jest.advanceTimersByTime(120000);
  clock=new Pomodoro(storage,jest.fn());
  clock.resume();clock.resume();
  jest.advanceTimersByTime(6000);
  clock.stop();clock.stop();
  const final=writeJournal(first,clock.snapshot().records);
  const rows=readJournal(final);
  expect(rows).toHaveLength(1);
  expect(rows[0].trace?.id).toBe(initial[0].trace?.id);
  expect(rows[0].trace?.events.map(e=>e.action)).toEqual(['start','pause','resume','stop']);
  expect(rows[0].trace?.events.at(-1)?.elapsedMs).toBe(10000);
  expect(clock.snapshot().sessions).toEqual([]);
  expect(writeJournal(final,initial)).toBe(final);
  expect(mergeSessions(initial,rows)).toEqual(rows);
  clock.dispose();
 }finally{jest.useRealTimers();}
});

test('completion, cancelled rounds and breaks remain distinct, with only completed focus in metrics',()=>{
 jest.useFakeTimers();
 try{
  const clock=new Pomodoro({loadLocalStorage:()=>null,saveLocalStorage:jest.fn()},jest.fn());
  clock.start('one');clock.reset();
  clock.start('one');jest.advanceTimersByTime(25*60000);
  clock.start('');jest.advanceTimersByTime(5*60000);
  clock.select('longBreak');clock.start('');clock.pause();clock.reset();
  const records=readJournal(writeJournal('',clock.snapshot().records));
  expect(records.map(row=>[row.trace?.mode,row.trace?.events.at(-1)?.action])).toEqual([
   ['focus','reset'],['focus','complete'],['break','complete'],['longBreak','reset']
  ]);
  expect(new Set(records.map(row=>row.trace?.id)).size).toBe(4);
  expect(clock.snapshot().sessions).toHaveLength(1);
  clock.dispose();
 }finally{jest.useRealTimers();}
});

test('remote events extend history without starting a clock and a conflicting branch is refused',()=>{
 const local=new Pomodoro({loadLocalStorage:()=>null,saveLocalStorage:jest.fn()},jest.fn());
 const remote=new Pomodoro({loadLocalStorage:()=>null,saveLocalStorage:jest.fn()},jest.fn());
 local.start('Shared');
 remote.importSessions(local.snapshot().records);
 expect(remote.snapshot().active).toBeUndefined();
 local.pause();
 const paused=local.snapshot().records;
 remote.importSessions(mergeSessions(remote.snapshot().records,paused));
 expect(remote.snapshot().records).toEqual(paused);
 const conflict=JSON.parse(JSON.stringify(paused)) as typeof paused;
 conflict[0].trace!.events[1].action='reset';
 expect(()=>writeJournal(writeJournal('',paused),conflict)).toThrow('Diverging');
 local.dispose();remote.dispose();
});

test('v1 stopped round upgrades to a readable summary without losing the ID or duplicating it',()=>{
 const row={trace:{id:'example',mode:'focus',events:[
  {action:'start',at:1798078377934,elapsedMs:0},{action:'stop',at:1798078383397,elapsedMs:5463}
 ]},end:1798078383397,minutes:25,day:'2026-12-24',label:''};
 const old='# Gantt Focus\n\n<!-- gantt-calendar:focus-v1 -->\n\n    '+JSON.stringify(row)+'\n    '+JSON.stringify(a)+'\n';
 const upgraded=writeJournal(old,readJournal(old));
 expect(upgraded).toContain('focus-v2');
 const blocks=upgraded.split('```json\n').slice(1).map(block=>JSON.parse(block.split('\n```')[0]) as unknown);
 expect(blocks).toHaveLength(2);
 expect(blocks[0]).toMatchObject({id:'example',mode:'focus',summary:{
  status:'stopped',plannedMinutes:25,actualDurationMs:5463,startedAt:'2026-12-24T02:12:57.934Z',
  updatedAt:'2026-12-24T02:13:03.397Z',endedAt:'2026-12-24T02:13:03.397Z'
 },events:[{action:'start'},{action:'stop'}]});
 expect(blocks[1]).toMatchObject({id:null,summary:{status:'completed',startedAt:null},events:[]});
 expect(readJournal(upgraded)).toEqual(readJournal(old));
 expect(writeJournal(upgraded,readJournal(old))).toBe(upgraded);
 expect(()=>writeJournal(upgraded.replace('5463','5464'),[])).toThrow();
 expect(()=>writeJournal(upgraded.replace('focus-v2','focus-v3'),[])).toThrow();
});

test('local and journal summaries follow one round through pause, resume and reset',()=>{
 jest.useFakeTimers();
 const save=jest.fn();
 const clock=new Pomodoro({loadLocalStorage:()=>null,saveLocalStorage:save},jest.fn());
 try{
  clock.start('Plan');
  const check=(status:string,ms:number)=>{
   const body=writeJournal('',clock.snapshot().records);
   const record:unknown=JSON.parse(body.split('```json\n')[1].split('\n```')[0]);
   expect(record).toMatchObject({summary:{status,actualDurationMs:ms,endedAt:status==='reset'?new Date().toISOString():null}});
   expect(save).toHaveBeenLastCalledWith(expect.any(String),expect.objectContaining({version:2,records:[record]}));
  };
  check('running',0);
  jest.advanceTimersByTime(3000);clock.pause();check('paused',3000);
  jest.advanceTimersByTime(7000);clock.resume();check('running',3000);
  jest.advanceTimersByTime(1000);clock.reset();check('reset',4000);
 }finally{clock.dispose();jest.useRealTimers();}
});
