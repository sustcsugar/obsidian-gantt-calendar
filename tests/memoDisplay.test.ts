/** @jest-environment jsdom */
import { displayDefaults, migrateDisplay } from '../src/memo/displayOptions';
import { dragText, linkedNotes, timelineGroups, pastToday, tagCounts } from '../src/memo/display';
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
