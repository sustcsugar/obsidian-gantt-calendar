import { rollback,importPlan,mergeSelected } from '../src/memo/importPlan';
import { defaults, layouts, migrate, validLayout } from '../src/memo/model';

test('only list, chat and timeline are layouts; retired, unknown and empty values fall back to list',()=>{
  expect(layouts).toEqual(['list','chat','timeline']);
  for(const value of layouts)expect(validLayout(value)).toBe(value);
  for(const value of ['gallery','calendar','table','',null,undefined,'LIST',' list ','<script>'])expect(validLayout(value)).toBe('list');
});
test('local settings, import preview and restore paths all normalize the layout without writing notes',()=>{
  // Local settings after defaults are merged.
  for(const [raw,expected] of [['gallery','list'],['calendar','list'],['table','list'],['timeline','timeline'],['chat','chat'],[undefined,'list']] as const)
    expect({...defaults,...migrate({MemoListView:raw}).settings}.layout).toBe(expected);
  // Thino MemoListView import preview.
  expect(importPlan({MemoListView:'gallery'}).values.layout).toBeUndefined();
  expect(importPlan({MemoListView:'chat'}).values.layout).toBe('chat');
  expect(importPlan({MemoListView:'bogus'}).values.layout).toBeUndefined();
  // A backup restored over a retired value lands on list, and a valid value is kept.
  const previous={...defaults,layout:'timeline' as const};
  const applied={...previous,layout:'chat' as const};
  expect(rollback({...applied,layout:'gallery' as never},previous,applied).restored.layout).toBe('list');
  expect(rollback(applied,previous,applied).restored.layout).toBe('timeline');
});

test('migration reports every field without persisting secrets or implicitly activating receivers',()=>{
 const plan=importPlan({ShowDate:false,InsertAfter:'### Log',MemoSaveLocation:'DAILY',saveThinoType:'FILE',startSync:true,EnabledHttpApi:true,password:'hidden value',customOther:'private value'});
 expect(plan.total).toBe(8);
 expect(plan.excluded).toHaveLength(3);
 expect(plan.remaining).toContain('customOther');
 expect(plan.conflict).toBe(true);
 expect(JSON.stringify(plan)).not.toMatch(/hidden value|private value/);
 const next=mergeSelected(defaults,plan.values,['heading'],'canvas');
 expect(next.heading).toBe('### Log');
 expect(next.showDate).toBe(true);
 expect(next.enabled).toEqual(['daily','canvas']);
 expect(defaults.enabled).toEqual(['daily']);
});
test('invalid input and empty source lists do not write incomplete preferences',()=>{
 expect(()=>importPlan(null)).toThrow();
 expect(()=>importPlan([])).toThrow();
 expect(mergeSelected(defaults,{enabled:[]},['enabled'],'week').enabled).toEqual(['week']);
});
test('rollback only reverses imported values that are still unchanged',()=>{
 const previous={...defaults,goal:9,heading:'## Ideas'};
 const applied={...previous,goal:3,heading:'## Imported'};
 const {restored,conflicts}=rollback({...applied,goal:6,mask:true},previous,applied);
 expect(restored).toMatchObject({goal:6,heading:'## Ideas',mask:true});
 expect(conflicts).toEqual(['goal']);
});
test('3.0.10 display and weekly preferences preserve zero and CSS units',()=>{
 const {values}=importPlan({ThinoMaxHeight:0,MinHeightForShare:'200px',StartDate:'Sunday',doubleClickBehavior:'edit-thino',DraggingBehavior:'block-link',HeatmapColorScheme:'default'});
 expect(values).toMatchObject({maxHeight:0,shareMin:200,weekStart:'sunday',doubleClick:'edit',drag:'link',heatColor:'default'});
});

import {hotkeyPlan} from '../src/memo/importPlan';
test('legacy custom shortcuts keep mapping, conflict and matching targets distinct',()=>{
 const key={key:'M',modifiers:['Mod','Shift']};
 const shortcuts={'obsidian-memos:open-memos':[key],'another:command':[{key:'m',modifiers:['Shift','Mod']}],
  'gantt-calendar:open-memo-view':[key],'obsidian-memos:missing':[key]};
 const plan=hotkeyPlan(shortcuts);
 expect(plan.find(row=>row.target==='open-memo-view')).toMatchObject({assigned:true,conflicts:['another:command','obsidian-memos:missing']});
 expect(plan.find(row=>row.target==='quick-memo')?.source).toBe('show-memos-in-popover');
 expect(key.modifiers).toEqual(['Mod','Shift']);
});
