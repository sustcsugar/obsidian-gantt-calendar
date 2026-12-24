import {entries,matches,legacyQuery,migrate,keyOf,replaceEntry,removeEntry} from '../src/memo/model';
const read=(line:string)=>entries(line,'test.md','2024-02-29','');
test('v1 query conditions preserve ordering, literal text, dates and types',()=>{
 const row=read('- 8:00 Hello there #tag/child ![[abc.jpg]]')[0];
 const query=(clauses:string[][])=>legacyQuery('202412311121001 name '+JSON.stringify(clauses.map(([type,operator,value,relation='AND'])=>({type,value:{operator,value},relation}))))!;
 const a=['TEXT','CONTAIN','Hello there'],b=['TYPE','IS','IMAGED','OR'],c=['DATE','CONTAIN','2024-02-29'];
 expect(matches(row,query([a,b,c]).query)).toBe(false);
 expect(matches(row,query([a,b,['DATE','NOT_CONTAIN','2024-02-29']]).query)).toBe(true);
 expect(matches(row,query([['TAG','CONTAIN','tag'],['TYPE','IS_NOT','NOT_TAGGED']]).query)).toBe(true);
 expect(query([['DATE','CONTAIN','2024-02-30']])).toBeUndefined();
});
test('dates, time wrappers and duplicate IDs are strict',()=>{
 expect(read('- 2024-02-30 08:00 Invalid\n- <time>12:00 No close')).toHaveLength(0);
 const rows=read('- 8:00 First\n- 08:00 Second');
 expect(rows[0].time).toBe('08:00');
 expect(keyOf(rows[0])).not.toEqual(keyOf(rows[1]));
 expect(keyOf(read('- 08:00 Hello ^abc')[0])).toEqual(keyOf(read('- 11:00 Changed ^abc')[0]));
});
test('migration supports custom formats, independent journals and marked notes',()=>{
 const cfg=migrate({EnabledLocationList:['DAILY','FILE','JOURNAL','CANVAS'],JournalSettings:{granularity:'week',useIndependentSettings:true,weekly:{folder:'Weekly',format:'GGGG-[W]WW',template:'Templates/week'}},FetchMemosFromNote:true,FetchMemosMark:'#memo',DefaultMemoComposition:'[{TIME}] {CONTENT}',MemoOtherSaveLocation:{file:'Logs.md'}}).settings;
 expect(cfg).toMatchObject({enabled:['daily','single','week','canvas'],customTag:'#memo',journal:{week:{folder:'Weekly'}},single:'Logs.md'});
 const line='- [08:15] hello ^foo';
 const row=entries(line,'test.md','2024-02-29','',false,'',cfg.composition)[0];
 expect(replaceEntry(line,row,'world')).toBe('- [08:15] world ^foo');
});
test('protected task children and comments remain intact',()=>{
 const text='- 14:00 Hello\n  - 20240101090000 Child\n  1. [ ] Important';
 const row=read(text)[0];
 expect(()=>removeEntry(text,row)).toThrow();
 expect(replaceEntry(text,row,'Changed')).toBe(text.replace('Hello','Changed'));
});
test('v3 source descriptors and custom default locations import without unrelated fields',()=>{
 const {settings}=migrate({EnabledLocationList:[{value:'DAILY',target:'ProcessEntriesBelow',insert:'InsertAfter'},{value:'MULTI'}],MemoOtherSaveLocation:{MemoDefaultCanvasPath:'White.canvas',MemoDefaultMultiFilePath:'Cards',MemoDefaultSingleFilePath:'Journal.md',token:'private'}});
 expect(settings).toMatchObject({enabled:['daily','notes'],canvas:'White.canvas',single:'Journal.md',folder:'Cards'});
 expect(JSON.stringify(settings)).not.toContain('private');
});
test('literal separators are preserved on edits without interpreting user regex',()=>{
 const line='- 08:30 .* Original';
 const row=entries(line,'sample.md','2024-02-29','',false,'','{TIME} .* {CONTENT}')[0];
 expect(row.body).toBe('Original');
 expect(replaceEntry(line,row,'Edited')).toBe('- 08:30 .* Edited');
});
test('injected trash cannot restore additional top-level records',()=>{
 const line='<!--gc-memo-trash:'+encodeURIComponent('- 08:30 Hello\n- [ ] unrelated')+'-->';
 const row=read(line)[0];
 expect(row.deleted).toBe(true);
 const {restoreEntry}=jest.requireActual<typeof import('../src/memo/model')>('../src/memo/model');
 expect(()=>restoreEntry(line,row)).toThrow();
});
test('legacy trash validates both dates and requires deletion evidence',()=>{
 const raw=['- 202402290815001 First deletedAt: 202403011215001','- 202402290815002 Second deletedAt: 202402301200000','- 08:45 Not deleted'].join('\n');
 const rows=entries(raw,'delete.md','2024-02-29','',true);
 expect(rows).toHaveLength(1);
 expect(rows[0].deletedAt).toBe('2024-03-01 12:15:00');
});

test('relative dates resolve on the local calendar and retain the old strict after comparison',()=>{
 jest.useFakeTimers().setSystemTime(new Date(2024,2,1,1));
 try{
  for(const value of ['yesterday','昨天','1 day ago','1 天前']){
   const query=legacyQuery('202412311121001 recent '+JSON.stringify([{type:'DATE',relation:'AND',value:{operator:'CONTAIN',value}}]))!;
   expect(matches(read('- 08:00 Hello')[0],query.query)).toBe(false);
   expect(matches(read('- 2024-03-01 08:00 Hello')[0],query.query)).toBe(true);
  }
 }finally{jest.useRealTimers();}
});
