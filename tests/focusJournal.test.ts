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
