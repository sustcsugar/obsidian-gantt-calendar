import { layouts,validLayout,memoLink,copyMemos,defaults,appendEntry, entries, replaceEntry, removeEntry, restoreEntry, purgeEntry, matches, parseCanvas, editCanvas } from '../src/memo/model';

const file='2026-01-01.md';
const day='2026-01-01';
const section='## memos';
const sample=['---','title: abc','---','## memos','- 09:00 First #books/dev ^ok','  - Keep child','* [ ] 12:30:10 Task','- 25:60 Bad','~~~','- 10:00 fake','~~~','## Tasks','- 11:20 unrelated',''].join('\r\n');
const rows=entries(sample,file,day,section);

test('reads tasks, timestamps, tags and references without treating examples as entries',()=>{
 expect(rows.map(x=>x.body)).toEqual(['First #books/dev','Task']);
 expect(rows[0].block).toBe('^ok');
 expect(rows[1].checkbox).toBe(' ');
 expect(matches(rows[0],'#books first -other')).toBe(true);
 expect(matches(rows[1],'#books')).toBe(false);
});
test('conservative edits preserve sibling records and markdown structure',()=>{
 expect(replaceEntry(sample,rows[0],'New')).toBe(sample.replace('First #books/dev','New'));
 expect(()=>replaceEntry(sample.replace('First','Changed'),rows[0],'New')).toThrow();
 expect(()=>replaceEntry(sample,rows[1],'New')).toThrow();
 expect(()=>replaceEntry(sample,rows[0],'')).toThrow();
 expect(()=>removeEntry(sample,rows[0])).toThrow();
});
test('insertions use heading hierarchy and protect against ambiguous sections',()=>{
 const text=appendEntry(sample,section,'- 14:00 insert');
 expect(text).toBe(sample.replace('## Tasks','- 14:00 insert\r\n## Tasks'));
 expect(()=>appendEntry(sample+section,section,'- 14:00 test')).toThrow();
 expect(()=>appendEntry('~~~\n',section,'- 14:00 test')).toThrow();
});
test('soft deletion is reversible in place without exposing fake list items',()=>{
 const text='## memos\n- 09:30 Hello #abc\n  - comment\n## Tail';
 const first=entries(text,file,day,section)[0];
 const removed=removeEntry(text,first);
 const deleted=entries(removed,file,day,section)[0];
 expect(deleted.deleted).toBe(true);
 expect(restoreEntry(removed,deleted)).toBe(text);
});
test('canvas captures preserve unrelated nodes, edges and fields',()=>{
 const text=JSON.stringify({nodes:[{id:'a',type:'text',text:'- 2026-01-01 12:30 Subject',color:'1'},{id:'b',type:'file'}],edges:[{fromNode:'a',toNode:'b'}]});
 const row=parseCanvas(text,'Example.canvas',day)[0];
 expect(row.body).toBe('Subject');
 const changed=editCanvas(text,row,'Next');
 expect(JSON.parse(changed)).toEqual(JSON.parse(text.replace('Subject','Next')));
 expect(()=>editCanvas(changed,row,'Another')).toThrow();
});
test('memo queries combine dates, content type, source and exact properties',()=>{
 const row={...rows[0],source:'daily' as const,body:'[topic:: books] #books/dev'};
 expect(matches(row,'from:2026-01-01 to:2026-01-01 type:note source:daily prop:topic=books')).toBe(true);
 expect(matches(row,'from:2026-01-02 | type:task')).toBe(false);
 expect(matches(row,'-source:daily')).toBe(false);
 expect(matches(rows[1],'type:task -type:done')).toBe(true);
});
test('memo links and sharing preserve canvas names, Markdown anchors and custom date preferences',()=>{
 expect(memoLink(rows[0])).toBe('[[2026-01-01#^ok]]');
 expect(memoLink({...rows[0],node:'one',path:'Sketch.canvas'})).toBe('[[Sketch.canvas]]');
 const text=copyMemos(rows,{...defaults,showTime:false,blankLine:true,signature:'Me'});
 expect(text).toContain('2026-01-01\n\nFirst');
 expect(text).not.toContain('09:00');
 expect(text.endsWith('Task\nMe')).toBe(true);
});

test('permanent deletion targets only the selected marker and refuses attached text',()=>{
 const marker='<!--gc-memo-trash:%2D%2009%3A00%20Same-->';
 const text=[section,marker,'- 09:30 Between',marker,'## Other','Unrelated'].join('\n');
 const [first,,second]=entries(text,file,day,section);
 expect(purgeEntry(text,second)).toBe([section,marker,'- 09:30 Between','## Other','Unrelated'].join('\n'));
 expect(purgeEntry(text,first)).toBe([section,'- 09:30 Between',marker,'## Other','Unrelated'].join('\n'));
 const extra=text.replace(marker,marker+'\n  unrelated detail');
 expect(()=>purgeEntry(extra,entries(extra,file,day,section)[0])).toThrow();
 expect(()=>purgeEntry(restoreEntry(text,first),first)).toThrow();
});

test('inline metadata stays ordinary Markdown and does not override local marks',()=>{
 const [row]=entries('- 08:00 Note [pinned:: true] #book',file,day,'');
 expect(row.body).toBe('Note [pinned:: true] #book');
 expect(matches(row,'#book')).toBe(true);
 expect(row).not.toHaveProperty('historicalPin');
});
test('only list, chat and timeline are layouts; retired, unknown and empty values fall back to list',()=>{
  expect(layouts).toEqual(['list','chat','timeline']);
  for(const value of layouts)expect(validLayout(value)).toBe(value);
  for(const value of ['gallery','calendar','table','',null,undefined,'LIST',' list ','<script>'])expect(validLayout(value)).toBe('list');
});
