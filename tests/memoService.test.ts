/** @jest-environment jsdom */
const moment=jest.requireActual<typeof import('moment')>('moment');
import {TFile} from 'obsidian';
import type {IPluginContext} from '../src/types';
import {keyOf,replaceEntry} from '../src/memo/model';
import {MemoStore,destination} from '../src/memo/service';

function fixture(){
 Object.assign(window,{moment});
 const file=Object.assign(new TFile(),{path:'Daily/2026-12-23.md',extension:'md',basename:'2026-12-23',name:'2026-12-23.md'});
 let text='## memos\n- 06:55 Morning\n## Tasks\n- [ ] Other';
 const vault={getFiles:()=>[file],getMarkdownFiles:()=>[file],getFileByPath:()=>file,on:jest.fn(),offref:jest.fn(),
  cachedRead:async()=>text,process:async(f:TFile,fn:(s:string)=>string)=>{expect(f).toBe(file);text=fn(text);}};
 const app={vault,loadLocalStorage:jest.fn(),saveLocalStorage:jest.fn()};
 const plugin={app,settings:{dailyNotePath:'Daily',globalTaskFilter:'🎯 ',dailyNoteNameFormat:'yyyy-MM-dd'}} as unknown as IPluginContext;
 const store=new MemoStore(plugin);
 return {store,file,plugin,text:()=>text,overwrite:(s:string)=>{text=s;}};
}
test('memo capture reuses the daily destination, validates the heading and task filter and avoids stale edits',async()=>{
 const {store,file,plugin,text,overwrite}=fixture();
 const release=store.subscribe(()=>{});
 await store.load();
 expect(store.snapshot().items).toHaveLength(1);
 const day='2026-12-23';
 expect(destination(plugin,'daily',day,'08:09')).toBe(file.path);
 await store.capture('Task\nsecond line',day,'08:09','daily',true,file.path);
 expect(text()).toContain('- [ ] 🎯 08:09 Task<br>second line\n## Tasks');
 await store.load();
 expect(store.snapshot().items[0]).toMatchObject({body:'Task\nsecond line',checkbox:' '});
 const row=store.snapshot().items[1];
 await store.modify(row,t=>replaceEntry(t,row,'New'));
 expect(text()).toContain('06:55 New');
 const current=store.snapshot().items[1];
 overwrite(text()+'\nExternal change');
 await expect(store.modify(current,t=>replaceEntry(t,current,'Again'))).rejects.toThrow();
 expect(text()).toContain('External change');
 release();
});
test('pin and review flags survive inline edits',async()=>{
 const {store}=fixture(),release=store.subscribe(()=>{});
 await store.load();
 const row=store.snapshot().items[0];
 store.mark([row],{pin:true,due:'2026-12-23'});
 await store.modify(row,t=>replaceEntry(t,row,'Edited'));
 expect(store.snapshot().local.marks[keyOf(store.snapshot().items[0])]).toMatchObject({pin:true,due:'2026-12-23'});
 release();
});

test('bulk rename changes only exact tags and preserves unrelated Markdown',async()=>{
 const {store,overwrite,text}=fixture();
 overwrite('## memos\n- 06:55 Morning #abc #abc/dev\n- 07:00 More #abc\n## Tasks\n- [ ] Other #abc');
 const release=store.subscribe(()=>{});
 await store.load();
 await store.renameTags(store.snapshot().items,'#abc','#new');
 expect(text()).toBe('## memos\n- 06:55 Morning #new #abc/dev\n- 07:00 More #new\n## Tasks\n- [ ] Other #abc');
 await expect(store.renameTags(store.snapshot().items,'#new','#bad name')).rejects.toThrow();
 release();
});
test('export to a new note retains a source link and refuses existing files',async()=>{
 const {store,plugin}=fixture(),release=store.subscribe(()=>{});
 await store.load();
 const create=jest.fn();
 Object.assign(plugin.app.vault,{create,getAbstractFileByPath:(p:string)=>p==='existing.md'?{}:null});
 await expect(store.exportNote(store.snapshot().items,'existing.md')).rejects.toThrow();
 await expect(store.exportNote(store.snapshot().items,'../oops.md')).rejects.toThrow();
 await store.exportNote(store.snapshot().items,'Selected.md');
 expect(create).toHaveBeenCalledTimes(1);
 expect(create).toHaveBeenCalledWith('Selected.md','2026-12-23 06:55 · [[Daily/2026-12-23]]\n\n> Morning\n');
 release();
});
test('memo tasks can have a separate section without hiding normal entries',async()=>{
 const {store,file,plugin,text}=fixture();
 const {defaults}=await import('../src/memo/model');
 plugin.settings.memo={...defaults,taskHeading:'## Tasks',fixedPrefix:'→ ',fixedSuffix:' #work'};
 const release=store.subscribe(()=>{});
 await store.load();
 await store.capture('Call','2026-12-23','12:30','daily',true,file.path);
 expect(text()).toContain('## Tasks\n- [ ] Other\n- [ ] 🎯 12:30 → Call #work');
 await store.load();
 expect(store.snapshot().items.map(row=>row.body)).toEqual(['→ Call #work','Morning']);
 release();
});
