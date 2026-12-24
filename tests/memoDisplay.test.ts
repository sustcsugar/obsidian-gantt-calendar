/** @jest-environment jsdom */
import { displayDefaults, migrateDisplay } from '../src/memo/displayOptions';
import { dragText, linkedNotes, timelineGroups, pastToday, tagCounts, chatBreaks, dayGroups } from '../src/memo/display';
import { defaults,entries } from '../src/memo/model';
import { shareFooter } from '../src/memo/share';

const rows=entries('- 10:00 Reading #book/novel [[Library|books]] [[Library]] ^read\n- 11:00 Walk #book','Daily.md','2026-01-01','');
test('display migration validates enums and dimensions without copying secrets',()=>{
 expect(migrateDisplay({doubleClickBehavior:'open',DraggingBehavior:'other',ThinoMaxHeight:300,
   ThinoCollapsedHeight:-1,ZoomImageWhenViewing:false,password:'a',showDayMark:true})).toEqual({
   doubleClick:'source',maxHeight:300,zoomImage:false,dayMark:true});
});
test('dragging references existing blocks only, and footer uses shared items',()=>{
 const config={...defaults,...displayDefaults};
 expect(dragText(rows[0],config)).toBe('[[Daily#^read]]');
 expect(dragText(rows[1],config)).toBe('[[Daily]]');
 expect(dragText(rows[1],{...config,drag:'embed'})).toBe('![[Daily]]');
 expect(shareFooter('{MemosNum}/{ThinoNum} · {UsedDay} · {UserName}',rows,'Ana')).toBe('2/2 · 1 · Ana');
});
test('history, nested tags and first-reference grouping stay within the selection',()=>{
 expect(linkedNotes(rows[0])).toEqual(['Library']);
 expect(tagCounts(rows)).toEqual([['#book',2],['#book/novel',1]]);
 expect(pastToday(rows[0],'2027-01-01')).toBe(true);
 expect(pastToday(rows[0],'2026-01-01')).toBe(false);
 expect(timelineGroups(rows,'day').map(g=>g.label)).toEqual(['2026-01-01','']);
 expect(timelineGroups(rows,'link')[0].label).toBe('Library');
});

const row=(day:string,time:string,body:string,extra:object={})=>({...entries('- '+time+' '+body,'Daily.md',day,'')[0],day,time,...extra});

test('chat sessions break when the day changes or at least 30 minutes pass',()=>{
  const rows=[
    row('2026-12-20','09:00','First'),
    row('2026-12-20','09:20','Same session'),
    row('2026-12-20','09:50','Exactly 30 minutes later'),
    row('2026-12-20','10:19','29 minutes later'),
    row('2026-12-21','10:30','Next day'),
  ];
  // A break is marked on the record that starts a new session.
  expect(chatBreaks(rows).map(item=>item.break)).toEqual([true,false,true,false,true]);
  expect(chatBreaks(rows).map(item=>item.row.body)).toEqual(rows.map(r=>r.body));
  // Records are read oldest first regardless of the input order.
  expect(chatBreaks([...rows].reverse()).map(item=>item.row.time)).toEqual(['09:00','09:20','09:50','10:19','10:30']);
  // The same minute and an empty list are handled.
  expect(chatBreaks([])).toEqual([]);
  expect(chatBreaks([rows[0],{...rows[0],body:'Twin'}]).map(item=>item.break)).toEqual([true,false]);
});

test('timeline day groups carry visible counts and keep the record order inside a day',()=>{
  const rows=[
    row('2026-12-21','08:00','B day late'),
    {...row('2026-12-21','07:00','B pinned'),historicalPin:true},
    row('2026-12-20','23:00','A late'),
    row('2026-12-20','07:00','A early'),
  ];
  const groups=dayGroups(rows);
  expect(groups.map(group=>group.day)).toEqual(['2026-12-21','2026-12-20']);
  expect(groups.map(group=>group.rows.length)).toEqual([2,2]);
  // Order inside a day is the caller's order, so review scheduling is respected.
  expect(groups[0].rows.map(r=>r.body)).toEqual(['B day late','B pinned']);
  expect(groups[1].rows.map(r=>r.body)).toEqual(['A late','A early']);
  expect(dayGroups([])).toEqual([]);
});
