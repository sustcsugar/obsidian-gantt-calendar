import {entries,keyOf,replaceEntry,removeEntry} from '../src/memo/model';
const read=(line:string)=>entries(line,'test.md','2024-02-29','');
test('dates, time wrappers and duplicate IDs are strict',()=>{
 expect(read('- 2024-02-30 08:00 Invalid\n- <time>12:00 No close')).toHaveLength(0);
 const rows=read('- 8:00 First\n- 08:00 Second');
 expect(rows[0].time).toBe('08:00');
 expect(keyOf(rows[0])).not.toEqual(keyOf(rows[1]));
 expect(keyOf(read('- 08:00 Hello ^abc')[0])).toEqual(keyOf(read('- 11:00 Changed ^abc')[0]));
});
test('protected task children and comments remain intact',()=>{
 const text='- 14:00 Hello\n  - 20240101090000 Child\n  1. [ ] Important';
 const row=read(text)[0];
 expect(()=>removeEntry(text,row)).toThrow();
 expect(replaceEntry(text,row,'Changed')).toBe(text.replace('Hello','Changed'));
});
test('literal separators are preserved on edits without interpreting user regex',()=>{
 const line='- 08:30 .* Original';
 const row=entries(line,'sample.md','2024-02-29','','','{TIME} .* {CONTENT}')[0];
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
