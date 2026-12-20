/** @jest-environment jsdom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { App, Platform } from 'obsidian';
import { TaskFormModal } from '../src/ui/modals/TaskFormModal';
import { installObsidianDom } from './harness/obsidianDom';
import type { IPluginContext, GCTask } from '../src/types';
import { createTaskInDailyNote } from '../src/utils/dailyNoteHelper';
import { isMobileWorkspace } from '../src/ui/utils/platform';
import { MobileWorkspace } from '../src/ui/mobile/MobileWorkspace';
import { PluginContext } from '../src/ui/pluginContext';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { initializeI18n } from '../src/i18n/i18n';
import { getTodayInTimezone } from '../src/dateUtils/timezone';

jest.mock('../src/utils/dailyNoteHelper', () => ({ createTaskInDailyNote: jest.fn() }));
jest.mock('../src/tasks/taskUpdater', () => ({ ...jest.requireActual<typeof import('../src/tasks/taskUpdater')>('../src/tasks/taskUpdater'), refreshTaskView: jest.fn() }));

const plugin={app:new App(),settings:{enableTaskHierarchy:false,startOnMonday:true}} as IPluginContext;
const submit=jest.mocked(createTaskInDailyNote);
beforeEach(async()=>{
 installObsidianDom();
 await initializeI18n('zh');
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
 Object.assign(Platform,{isMobile:true});
 submit.mockReset();
});
afterEach(()=>{Object.assign(Platform,{isMobile:false});});
test('desktop width never opts into the mobile application',()=>{
 Object.assign(Platform,{isMobile:false});
 Object.defineProperty(window,'innerWidth',{configurable:true,value:320});
 expect(isMobileWorkspace()).toBe(false);
});
test('mobile agenda and sidebar do not share navigation state',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const now=getTodayInTimezone();
 const t={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,dueDate:now,priority:'normal'};
 useCalendarStore.setState({tasksReady:true,currentDate:now,tasks:[t],viewType:'gantt'});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},
   createElement(MobileWorkspace),createElement(MobileWorkspace,{sidebar:true}))));
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  const panels=host.querySelectorAll('.gc-mobile__top');
  await act(async()=>panels[1].querySelectorAll('button')[1].click());
  expect(useCalendarStore.getState().currentDate).toEqual(now);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__handle')!.click());
  expect(host.querySelectorAll('.gc-mobile__grid button[tabindex="0"]')).toHaveLength(42);
  await act(async()=>host.querySelectorAll<HTMLButtonElement>('nav button')[2].click());
  expect(host.querySelectorAll('.gc-mobile__tabs button')).toHaveLength(5);
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile unscheduled batch retains only the failed tail, tags stay per line',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 submit.mockResolvedValue({filePath:'today.md'} as GCTask).mockResolvedValueOnce({filePath:'today.md'} as GCTask).mockResolvedValueOnce(null);
 const click=async(selector:string)=>act(async()=>document.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin,mode:'create',unscheduled:true,onSuccess:jest.fn(),onClose:jest.fn()})));
  const title=document.querySelector('textarea')!;
  expect(document.activeElement).not.toBe(title);
  await click('[data-action=expand]');
  const batch=Array.from(document.querySelectorAll('button')).find(x=>x.textContent==='批量创建')!;
  await act(async()=>batch.click());
  act(()=>{
   Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(title,'First #test\n\nSecond #work');
   title.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await click('[data-action=save]');
  expect(submit.mock.calls[0][1]).toMatchObject({description:'First',tags:['test'],dueDate:null});
  expect(title.value).toBe('Second #work');
  await click('[data-action=save]');
  expect(submit.mock.calls.map(c=>c[1].description)).toEqual(['First','Second','Second']);
  expect(submit.mock.calls[2][1].tags).toEqual(['work']);
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile library keeps siblings under their cross-file parent and remembers separate sort mode',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const parent:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal',tid:'parent'};
 const child:GCTask={...parent,description:'Research',filePath:'R.md',tid:'child',parentTid:'parent'};
 useCalendarStore.setState({tasksReady:true,viewType:'task'});
 useCalendarStore.getState().setTasks([child,parent]);
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  const rows=()=>Array.from(host.querySelectorAll('.gc-mobile__text span'),s=>s.textContent);
  const arrow=()=>host.querySelector<HTMLButtonElement>('button.gc-tree-arrow[aria-expanded]');
  expect(rows()).toEqual(['Plan','Research']);
  expect(arrow()).toBeTruthy();
  const down=Object.assign(new Event('pointerdown',{bubbles:true}),{pointerType:'touch',clientX:8,clientY:9});
  jest.useFakeTimers();
  try{
   act(()=>{arrow()!.dispatchEvent(down);jest.advanceTimersByTime(600);});
   expect(host.querySelector('.gc-tree-actions')?.textContent).toContain('demo.md');
   act(()=>arrow()!.click());
   expect(rows()).toEqual(['Plan','Research']);
  }finally{jest.useRealTimers();}
  await act(async()=>arrow()!.click());
  expect(rows()).toEqual(['Plan']);
  await act(async()=>arrow()!.click());
  expect(rows()).toEqual(['Plan','Research']);
  const sort=host.querySelector<HTMLSelectElement>('.gc-mobile__progress select')!;
  await act(async()=>{sort.value='1';sort.dispatchEvent(new Event('change',{bubbles:true}));});
  expect(useCalendarStore.getState().listPrefs.mobile.sort).toBe('1');
  await act(async()=>host.querySelectorAll<HTMLButtonElement>('nav button')[0].click());
  await act(async()=>host.querySelectorAll<HTMLButtonElement>('nav button')[2].click());
  expect(host.querySelector<HTMLSelectElement>('.gc-mobile__progress select')!.value).toBe('1');
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile tree rows show relation warnings and hidden children inside the row',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const parent:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal',tid:'parent'};
 const child:GCTask={...parent,description:'Research',filePath:'R.md',lineNumber:2,content:'- [ ] Research',tid:'child',parentTid:'parent'};
 const orphan:GCTask={...parent,description:'Lost',filePath:'L.md',lineNumber:1,content:'- [ ] Lost',tid:'lost',parentTid:'gone'};
 useCalendarStore.setState({tasksReady:true,viewType:'task'});
 useCalendarStore.getState().setTasks([child,parent,orphan]);
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  const rows=()=>Array.from(host.querySelectorAll('.gc-mobile__row'));
  const rowFor=(name:string)=>rows().find(row=>row.textContent?.includes(name))!;
  // 关系异常提示在孤儿任务行内，不再出现任务下方的信息行，也不显示来源文件名
  expect(rowFor('Lost').querySelector('.gc-mobile__status .gc-mobile__warning')).toBeTruthy();
  expect(host.querySelector('.gc-tree-info')).toBeNull();
  expect(host.textContent).not.toContain('demo.md');
  // 搜索父项时，隐藏子项按钮在父项行内，点击只展开分支
  const search=host.querySelector<HTMLInputElement>('input[type=search]')!;
  await act(async()=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,'Plan');
   search.dispatchEvent(new Event('input',{bubbles:true}));
  });
  expect(rows()).toHaveLength(1);
  const reveal=rowFor('Plan').querySelector<HTMLButtonElement>('.gc-mobile__status .gc-mobile__reveal')!;
  expect(reveal).toBeTruthy();
  expect(reveal.textContent).toBe('+1');
  await act(async()=>reveal.click());
  expect(rowFor('Research')).toBeTruthy();
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile calendar marker, agenda and day sidebar agree on an interior day',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const now=getTodayInTimezone();
 const startDate=new Date(now),dueDate=new Date(now);
 startDate.setDate(now.getDate()-1);dueDate.setDate(now.getDate()+1);
 const task:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Study',description:'Study',completed:false,startDate,dueDate,priority:'normal'};
 useCalendarStore.setState({tasksReady:true,currentDate:now,tasks:[task],viewType:'day'});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},
   createElement(MobileWorkspace),createElement(MobileWorkspace,{sidebar:true}))));
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__handle')!.click());
  const marker=host.querySelector<HTMLButtonElement>('.gc-mobile__grid button[data-current=true]')!;
  expect(marker.getAttribute('data-mark')).toBe('true');
  await act(async()=>marker.click());
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
 }finally{act(()=>root.unmount());host.remove();}
});
