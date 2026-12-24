/** @jest-environment jsdom */
import {TFile} from 'obsidian';
import type {IPluginContext} from '../src/types';
import {defaults,keyOf,replaceEntry} from '../src/memo/model';
import {MemoStore,destination} from '../src/memo/service';
Object.assign(window,{moment:jest.requireActual<typeof import('moment')>('moment')});
function sample(sources:Record<string,string>){
 const files=Object.keys(sources).map(path=>Object.assign(new TFile(),{path,basename:path.split('/').pop()!.slice(0,-3),stat:{ctime:Date.now()},name:path.split('/').pop(),extension:'md'}));
 const vault={getFiles:()=>files,getMarkdownFiles:()=>files,getFileByPath:(p:string)=>files.find(f=>f.path===p),on:jest.fn(),offref:jest.fn(),
  cachedRead:async(f:TFile)=>sources[f.path],process:async(f:TFile,fn:(s:string)=>string)=>{sources[f.path]=fn(sources[f.path]);}};
 const settings={dailyNotePath:'Daily',dailyNoteNameFormat:'yyyy-MM-dd',memo:{...defaults,customTag:'#memo',composition:'[{TIME}] {CONTENT}',taskHeading:'## Tasks',enabled:['week','daily'],journal:{week:{folder:'Weekly',format:'GGGG-[W]WW',template:''}}}};
 const plugin={app:{vault,loadLocalStorage:jest.fn(),saveLocalStorage:jest.fn()},settings} as unknown as IPluginContext;
 const store=new MemoStore(plugin);
 return {store,plugin,release:store.subscribe(()=>{})};
}
test('weekly captures round-trip through literal composition; no duplicate sections or dangling marks',async()=>{
 const path='Weekly/2026-W52.md';
 const docs={[path]:'## memos\n- 2026-12-23 11:00 Start [pinned:: true]\n## Tasks\n- [ ] 2026-12-23 11:00 Meeting'};
 const {store,plugin,release}=sample(docs);
 await store.load();
 expect(destination(plugin,'week','2026-12-23','11:00')).toBe(path);
 const {items,local}=store.snapshot();
 expect(new Set(items.map(keyOf)).size).toBe(2);
 expect(local.marks[keyOf(items.find(row=>row.body.startsWith('Start'))!)]?.pin).toBe(true);
 await store.capture('Hello','2026-12-23','11:15','week',false,path);
 await store.load();
 expect(store.snapshot().items.map(row=>row.body)).toContain('Hello');
 expect(docs[path]).toContain('- 2026-12-23 [11:15] Hello');
 release();
});
test('marked files are read-only, linked comments attach only to unambiguous targets',async()=>{
 const {store,release}=sample({'Extra.md':'- 07:00 Test #memo ^original','Daily/2026-12-23.md':'## memos\n- 08:00 Reply comment: [[Extra#^original]]'});
 await store.load();
 const row=store.snapshot().items.find(r=>r.block==='^original')!;
 expect(row.readOnly).toBe(true);
 expect(row.children).toContain('Reply');
 await expect(store.modify(row,t=>replaceEntry(t,row,'Edited'))).rejects.toThrow();
 release();
});
test('an ordinary capture cannot silently turn into a task via a custom prefix',async()=>{
 const path='Weekly/2026-W52.md';
 const docs={[path]:'## memos'};
 const {store,plugin,release}=sample(docs);
 plugin.settings.memo!.composition='[ ] {TIME} {CONTENT}';
 await expect(store.capture('Hello','2026-12-23','11:15','week',false,path)).rejects.toThrow();
 expect(docs[path]).toBe('## memos');
 release();
});
test('preview neither writes settings nor listens to vault events; legacy file conflicts block capture',async()=>{
 const path='Weekly/2026-W52.md';
 const docs={[path]:'- 202402290815001 First deletedAt: 202403011215001'};
 const {plugin,release}=sample(docs);
 release();
 plugin.settings.memo!.legacyTrash=path;
 const store=new MemoStore({app:plugin.app,settings:plugin.settings});
 const count=(plugin.app.vault.on as jest.Mock).mock.calls.length;
 expect((await store.preview()).items[0].deleted).toBe(true);
 expect((plugin.app.vault.on as jest.Mock).mock.calls).toHaveLength(count);
 expect((plugin.app.saveLocalStorage as jest.Mock).mock.calls).toHaveLength(0);
 await expect(store.capture('Hello','2026-12-23','11:15','week',false,path)).rejects.toThrow();
});
