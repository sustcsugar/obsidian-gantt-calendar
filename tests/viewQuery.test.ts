import { cardState, selectHomeProject, singleProject } from '../src/ui/views/home/cardQuery';
import { plannedYear } from '../src/ui/views/home/review';
import { generateVirtualInstances } from '../src/tasks/virtualTaskGenerator';
import { projectIndex } from '../src/projects/model';
import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import { DEFAULT_SORT_STATE, type GCTask } from '../src/types';
import { mergeViewFilters } from '../src/ui/store/calendarStore';
import { emptyExpression, withTaskSort } from '../src/ui/views/taskTable/query/preferences';
import { projectView, viewState } from '../src/ui/views/viewQuery';

const projects = projectIndex(['a','b'].map(id=>({id,path:id+'/Plan.md',status:'active'})));
const tasks = ['Alpha','Beta','Gamma'].map((description,i):GCTask=>({
 description, priority:'normal', fileName:'Plan', filePath:(i?'b':'a')+'/Plan.md', lineNumber:i+1, content:'- [ ] '+description,
 completed:i===1, tags:i===1?['team/work']:[], dueDate:i===2?undefined:new Date(2026,11,30),
 tid:String(i+1), parentTid:i===1?'1':undefined,
}));
const filters=mergeViewFilters();
const hierarchy=buildTaskHierarchy(tasks);
const run=(state:ReturnType<typeof viewState>,gantt=false)=>projectView(tasks,projects,hierarchy,state,gantt).rows;
test('legacy status and tag are editable, cross-project OR and explicit clear survive reload',()=>{
 const filter={...filters.month,tag:{selectedTags:['team'],operator:'NOT' as const}};
 const state=viewState('month',{},filter);
 expect(run(state)).toEqual([tasks[0],tasks[2]]);
 const prefs={query:{...state.preferences,expression:{join:'or' as const,children:[
  {field:'project' as const,operator:'oneOf' as const,values:['a']},
  {field:'tags' as const,operator:'oneOf' as const,values:['team']},
 ]}}};
 expect(run(viewState('month',prefs,filter))).toEqual(tasks.slice(0,2));
 prefs.query.expression.children=[];
 expect(run(viewState('month',JSON.parse(JSON.stringify(prefs)) as typeof prefs,filter))).toEqual(tasks);
 expect(run(viewState('week',{},filters.week))).toEqual([tasks[0],tasks[2]]);
});
test('Gantt completion follows root inside a status clause only',()=>{
 expect(run(viewState('gantt',{},filters.gantt),true)).toEqual(tasks);
 expect(run(viewState('gantt',{},filters.gantt))).toEqual([tasks[0],tasks[2]]);
});
test('conditional, secondary keys and empty placement are independent of timelines',()=>{
 const state=viewState('month',{},filters.month);
 const next=withTaskSort({...state.preferences,emptyFirst:true,expression:emptyExpression()},DEFAULT_SORT_STATE,[
  {field:'expression',order:'asc',expression:{join:'and',children:[{field:'status',operator:'equals',value:'done'}]}},
  DEFAULT_SORT_STATE,{field:'description',order:'desc'},
 ]);
 const saved={query:next.preferences,querySort:next.sort};
 expect(run(viewState('month',saved,filters.month))).toEqual([tasks[1],tasks[2],tasks[0]]);
 expect(run(viewState('day',saved,filters.day))).toEqual(tasks);
 expect(run(viewState('week',saved,filters.week))).toEqual(tasks);
});
test('mobile and sidebar migrate their own sort, including explicit empty',()=>{
 expect(viewState('mobile',{sort:'1'}).rules).toEqual([{field:'priority',order:'desc'}]);
 expect(viewState('mobile',{sort:'1',sortRules:[]}).rules).toEqual([]);
 expect(viewState('sidebar',{sort:'startDate:desc'},filters.sidebar).rules).toEqual([{field:'startDate',order:'desc'}]);
});

test('Home imports the card anchor, checkbox, project, exact tag and order without changing the draft',()=>{
 const card={id:'tasks',kind:'tasks' as const,follow:false,x:0,y:0,w:8,h:6,
  day:'today',status:'open',project:'a',tag:'#release',sort:'priority'};
 const state=cardState(card);
 expect(singleProject(state.expression)).toBe('a');
 expect(state.rules).toEqual([{field:'priority',order:'asc'}]);
 const rows=[{...tasks[0],dueDate:undefined,scheduledDate:new Date(2026,11,30),tags:['release']},
  {...tasks[0],tags:['release/sub']}, {...tasks[0],tags:['release'],completed:true}];
 expect(projectView(rows,projects,null,state,false,new Date(2026,11,30)).rows).toEqual([rows[0]]);
 const clear=cardState({...card,query:{...state.preferences,expression:emptyExpression()}});
 expect(run(clear)).toHaveLength(3);
 expect(singleProject(clear.expression)).toBeUndefined();
 const or={...state.expression,join:'or' as const};
 expect(singleProject(or)).toBeUndefined();
 expect(selectHomeProject(or,'b').children[0]).toEqual(or);
});
test('repeat previews are evaluated on their own dates in calendar windows and Home plans',()=>{
 const source={...tasks[0],repeat:'every day',dueDate:new Date(2026,11,27)};
 const expression={join:'and' as const,children:[{field:'dueDate' as const,operator:'equals' as const,value:'2026-12-29'}]};
 const previews=generateVirtualInstances([source],new Date(2026,11,28),new Date(2026,11,31),undefined,5);
 expect(previews.length).toBeGreaterThan(1);
 for(const scope of ['day','week','month','gantt','home'] as const) {
  const state=viewState(scope,{query:{...viewState(scope).preferences,expression}});
  const {rows,predicate}=projectView([source,...previews],projects,null,state);
  expect(rows.map(t=>t.dueDate?.getDate())).toEqual([29]);
  expect(plannedYear([source],2026,5,predicate).byMonth[11].map(t=>t.dueDate?.getDate())).toEqual([29]);
 }
});
test('Gantt applies root status to the matching partition without losing nonmatches',()=>{
 const state=viewState('gantt',{},filters.gantt);
 const next=withTaskSort({...state.preferences,expression:emptyExpression()},DEFAULT_SORT_STATE,[
  {field:'expression',order:'asc',expression:state.expression},{field:'description',order:'asc'},
 ]);
 const saved={query:next.preferences,querySort:next.sort};
 expect(run(viewState('gantt',saved,filters.gantt),true)).toEqual(tasks);
 expect(run(viewState('month',saved,filters.month))).toEqual([tasks[0],tasks[2],tasks[1]]);
});
