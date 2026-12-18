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
