import { rollback,importPlan,mergeSelected } from '../src/memo/importPlan';
import { defaults } from '../src/memo/model';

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
