import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {TaskView} from './src/ui/views/TaskView';
import {useCalendarStore} from './src/ui/store/calendarStore';
import {PluginContext} from './src/ui/pluginContext';
import {TooltipProvider} from './src/ui/components/TooltipProvider';
import {ModalProvider} from './src/ui/components/ModalProvider';
import {DEFAULT_SETTINGS} from './src/settings/constants';
import {initializeI18n} from './src/i18n/i18n';
import {buildMonthTimelineModel} from './src/ui/views/week/timelineModel';
import {buildTaskHierarchy} from './src/tasks/hierarchy/taskHierarchy';
import {applySort} from './src/ui/utils/taskFilters';
initializeI18n('zh');
window.activeDocument=document;
HTMLElement.prototype.hasClass=function(c){return this.classList.contains(c)};
const host=document.getElementById('root');
const plugin={settings:{...DEFAULT_SETTINGS,taskViewDateRangeMode:'all'},app:{workspace:{}}};
const weeks=Array.from({length:6},(_,i)=>({days:Array.from({length:7},(_,j)=>({date:new Date(2026,11,1+7*i+j)}))}));
const make=(_,i)=>({tid:'t'+i,stableId:'t'+i,parentTid:i&&i<52?'t'+(i-1):i%10?'t'+(i-i%10):undefined,
 filePath:'lab.md',fileName:'lab',lineNumber:i+1,tags:[],content:'task '+i,description:'task '+i,priority:'normal',status:'todo',completed:false,
 startDate:new Date(2026,11,12+i%7),dueDate:new Date(2026,11,19)});
const dense=Array.from({length:1000},make);
const single=dense.slice(0,500).map(t=>({...t,startDate:undefined}));
function stats(fn){
 fn();const times=[];
 for(let i=0;i<10;i++){const start=performance.now();fn();times.push(performance.now()-start)}
 times.sort((a,b)=>a-b);return [(times[4]+times[5])/2,times[9]];
}
window.measureCalendar=async n=>{
 const tasks=Array.from({length:n},make);
 const store=useCalendarStore.getState();
 store.setTasks(tasks);
 const root=createRoot(host);
 const start=performance.now();
 flushSync(()=>root.render(h(PluginContext.Provider,{value:plugin},h(ModalProvider,null,h(TooltipProvider,null,h(TaskView))))));
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const mount=performance.now()-start;
 const result={mount,cards:host.querySelectorAll('[data-table-row], .gc-task-card').length,dom:host.querySelectorAll('*').length,
 hierarchy:stats(()=>buildTaskHierarchy(tasks)),sort:stats(()=>applySort(tasks.slice(),{field:'dueDate',order:'asc'})),
 search:stats(()=>tasks.filter(t=>t.description.includes('99'))),
 month:stats(()=>buildMonthTimelineModel(dense,weeks,'startDate','dueDate',3)),
 day:stats(()=>buildMonthTimelineModel(single,weeks,'startDate','dueDate',3)),
 heap:performance.memory?.usedJSHeapSize};
 const list=host.querySelector('[data-task-table], .gc-tree-scroll');
 if(list && n===10000){
  // The comparison run may use a source snapshot from before the controls were merged.
  const mode=host.querySelector('[data-task-list-mode]');
  const frame=()=>new Promise(r=>requestAnimationFrame(r));
  for(const op of ['single','batch','order']){
   const times=[];
   for(let i=0;i<12;i++){
    const t=performance.now();
    if(op==='single') host.querySelector('.gc-tree-arrow').click();
    if(op==='batch'){
     (mode ?? host.querySelector('[data-choice=levels]')).click();
     await Promise.resolve();
     const key=mode?'[data-menu-key=list-'+(i%2?'expand':'collapse')+']':'[data-choice-menu=levels] [data-value='+(i%2?'all':'collapse')+']';
     document.querySelector(key).click();
    }
    if(op==='order')store.setSort('task',{field:'dueDate',order:i%2?'asc':'desc'});
    await frame();
    if(i>=2)times.push(performance.now()-t);
   }
   times.sort((a,b)=>a-b);
   result[op]=[(times[4]+times[5])/2,times[9]];
  }
  const startScroll=performance.now();
  for(let i=1;i<=30;i++){
   list.scrollTop=list.scrollHeight*i/30;
   await frame();
  }
  result.fps=30000/(performance.now()-startScroll);
  for(let i=0;i<5;i++){list.scrollTop=list.scrollHeight;await frame()}
  result.total=list.scrollHeight;result.top=list.scrollTop;result.tail=list.lastElementChild.lastElementChild.dataset.windowRow;
  result.last=!!list.querySelector('[data-window-row="9999"]');
  result.lastDOM=host.querySelectorAll('*').length;
 }
 root.unmount();return result;
};
