/** @jest-environment jsdom */
const moment=jest.requireActual<typeof import('moment')>('moment');
import {TFile} from 'obsidian';
import type {IPluginContext} from '../src/types';
import {keyOf,replaceEntry,removeEntry,restoreEntry,purgeEntry} from '../src/memo/model';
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

test('append previews are guarded against stale destinations and preserve existing Markdown',async()=>{
 const {store,plugin,file,text}=fixture();
 const target=Object.assign(new TFile(),{path:'Digest.md',extension:'md'});
 let content='# Digest';
 Object.assign(plugin.app.vault,{
  getAbstractFileByPath:(path:string)=>path===target.path?target:file,
  read:async()=>content, process:async(f:TFile,fn:(s:string)=>string)=>{expect(f).toBe(target);content=fn(content);}
 });
 const {items}=await store.preview();
 const send=await store.prepareExport(items,target.path,'callout');
 expect(send.content).toContain('> [!note]');
 content+=' changed';
 await expect(send.write()).rejects.toThrow();
 expect(content).toBe('# Digest changed');
 await (await store.prepareExport(items,target.path,'list')).write();
 expect(content).toContain('# Digest changed\n\n- 2026-12-23 06:55');
 expect(text()).toContain('06:55 Morning');
});

test('preview scans 1047 synthetic journals with separate read and write scopes without writes',async()=>{
 const {plugin}=fixture();
 const files=Array.from({length:1047},(_,i)=>{
  const day=moment('2023-01-01').add(i,'days').format('YYYY-MM-DD');
  return {path:'Daily/'+day+'.md',name:day+'.md',basename:day,extension:'md',i};
 });
 const process=jest.fn(), create=jest.fn(), save=jest.fn();
 Object.assign(plugin.app,{saveLocalStorage:save});
 Object.assign(plugin.app.vault,{getFiles:()=>files,process,create,cachedRead:async({i}:{i:number})=>[
  '---','status: active','---',...(i<688?['## memos','~~~','- 09:00 code','~~~']:[]),
  ...(i<87?['- 09:15 First #work']:[]),...(i<39?['- 09:15 Second #ideas']:[]),
  '## Tasks','- [ ] unrelated','- 11:00 Other'
 ].join('\n')});
 const {defaults,migrate}=await import('../src/memo/model');
 for(const config of [defaults,{...defaults,...migrate({InsertAfter:'## memos',ProcessEntriesBelow:''}).settings}]){
  plugin.settings.memo=config;
  const {items,errors}=await new MemoStore(plugin).preview();
  expect(items).toHaveLength(config.readHeading?126:1173);
  expect(new Set(items.map(row=>row.day)).size).toBe(config.readHeading?87:1047);
  expect(items.some(row=>row.body.includes('code')||row.body.includes('unrelated'))).toBe(false);
  expect(errors).toEqual([]);
 }
 expect(process).not.toHaveBeenCalled();
 expect(create).not.toHaveBeenCalled();
 expect(save).not.toHaveBeenCalled();
});

test('block reference creation preserves child comments and local marks and refuses a stale undo',async()=>{
 const {store,text,overwrite}=fixture();
 overwrite('## memos\n- 06:55 Morning\n  - comment\n## Tasks');
 const release=store.subscribe(()=>{});
 await store.load();
 const row=store.snapshot().items[0];
 store.mark([row],{pin:true});
 const {link,undo}=await store.createReference(row,'gc-test');
 expect(link).toBe('[[Daily/2026-12-23#^gc-test]]');
 expect(text()).toContain('Morning ^gc-test\n  - comment');
 expect(store.snapshot().local.marks[keyOf(store.snapshot().items[0])]?.pin).toBe(true);
 await undo();
 expect(text()).toContain('Morning\n  - comment');
 const again=await store.createReference(store.snapshot().items[0],'gc-next');
 overwrite(text()+' changed');
 await expect(again.undo()).rejects.toThrow();
 release();
});

test('move writes and verifies a copy before recycling source, rejects tasks and leaves originals on conflict',async()=>{
 const {store,plugin,overwrite,text,file}=fixture();
 const release=store.subscribe(()=>{});
 await store.load();
 const target=Object.assign(new TFile(),{path:'Summary.md',extension:'md'});
 let saved='';
 const create=jest.fn(async(_path:string,body:string)=>{saved=body;return target;});
 Object.assign(plugin.app.vault,{create,read:async(f:TFile)=>f===file?text():saved,getAbstractFileByPath:()=>null});
 const first=store.snapshot().items[0];
 const plan=await store.prepareMove([first],target.path,'quote');
 const original=text();
 overwrite(text()+' edit');
 await expect(plan.write()).rejects.toThrow();
 expect(create).not.toHaveBeenCalled();
 overwrite(original);
 await plan.write();
 expect(saved).toContain('> Morning');
 expect(text()).toContain('gc-memo-trash');
 expect(text()).toContain('Other');
 overwrite('## memos\n- [ ] 07:00 task');
 await store.load();
 await expect(store.prepareMove(store.snapshot().items,target.path,'quote')).rejects.toThrow();
 release();
});

test('purge rechecks the trash marker at write time and preserves neighboring text on reload',async()=>{
 const {store,text,overwrite}=fixture();
 const release=store.subscribe(()=>{});
 try{
  const original='## memos\r\n- 06:55 Morning\r\n    details\r\n- 09:00 Keep\r\n## Tasks\r\n- [ ] Other\r\n';
  overwrite(original);
  await store.load();
  const live=store.snapshot().items.find(r=>r.body==='Morning')!;
  await expect(store.modify(live,t=>purgeEntry(t,live))).rejects.toThrow();
  expect(()=>purgeEntry(original,{...live,deleted:true})).toThrow();
  await store.modify(live,t=>removeEntry(t,live));
  const trash=store.snapshot().items.find(r=>r.deleted)!;
  const saved=text();
  for(const guard of [{readOnly:true},{legacy:true},{deleted:false}]){
   expect(()=>purgeEntry(saved,{...trash,...guard})).toThrow();
  }
  overwrite(original);
  await expect(store.modify(trash,t=>purgeEntry(t,trash))).rejects.toThrow();
  expect(text()).toBe(original);
  overwrite(saved);
  await store.modify(trash,t=>restoreEntry(t,trash));
  expect(text()).toBe(original);
  await expect(store.modify(trash,t=>purgeEntry(t,trash))).rejects.toThrow();
  const restored=store.snapshot().items.find(r=>r.body==='Morning')!;
  await store.modify(restored,t=>removeEntry(t,restored));
  const current=store.snapshot().items.find(r=>r.deleted)!;
  await store.modify(current,t=>purgeEntry(t,current));
  await store.load();
  expect(text()).toBe('## memos\r\n- 09:00 Keep\r\n## Tasks\r\n- [ ] Other\r\n');
  expect(store.snapshot().items.map(r=>r.body)).toEqual(['Keep']);
 }finally{release();}
});
