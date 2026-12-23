/** @jest-environment jsdom */
import {act,createElement as h,Fragment} from 'react';
import {createRoot} from 'react-dom/client';
import {App,Platform} from 'obsidian';
import {installObsidianDom} from './harness/obsidianDom';
import {initializeI18n} from '../src/i18n/i18n';
import {PluginContext} from '../src/ui/pluginContext';
import {useCalendarStore} from '../src/ui/store/calendarStore';
import {MobileWorkspace} from '../src/ui/mobile/MobileWorkspace';
import {ToolbarBar} from '../src/ui/components/Toolbar';
import {Pomodoro} from '../src/tasks/pomodoro';
import {HomeView} from '../src/ui/views/home/HomeView';
import {getTodayInTimezone} from '../src/dateUtils/timezone';
import {openFileInExistingLeaf} from '../src/utils/fileOpener';
import type {IPluginContext} from '../src/types';
jest.mock('../src/utils/fileOpener',()=>({openFileInExistingLeaf:jest.fn()}));
test.each([true,false])('open Home, drill into records, open source, return (mobile=%s)',async mobile=>{
 installObsidianDom();
 await initializeI18n('zh');
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}})});
 Object.assign(Platform,{isMobile:mobile,isPhone:mobile});
 const app=Object.assign(new App(),{loadLocalStorage:()=>null,saveLocalStorage:jest.fn()});
 const plugin={app,pomodoro:new Pomodoro(app,jest.fn()),settings:{startOnMonday:true}} as unknown as IPluginContext;
 const today=getTodayInTimezone();
 const task={filePath:'demo.md',fileName:'demo',description:'Ship',lineNumber:4,completed:true,priority:'normal',content:'- [x] Ship'};
 useCalendarStore.setState({tasksReady:true,tasks:[{...task,completionDate:today,dueDate:new Date(today.getFullYear(),11,31,23,30)},{...task,description:'Legacy',lineNumber:5}],viewType:'task',listPrefs:{}});
 const host=document.body.createDiv(),root=createRoot(host);
 const click=async(s:string)=>act(async()=>host.querySelector<HTMLButtonElement>(s)!.click());
 function Dashboard(){
  const view=useCalendarStore(s=>s.viewType);
  return mobile?h(MobileWorkspace,{}):h(Fragment,null,h(ToolbarBar),view==='home'&&h(HomeView));
 }
 try {
  await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(Dashboard))));
  if(mobile)await click('[data-title-action=more]');
  await click('[data-view="home"]');
  expect(useCalendarStore.getState().viewType).toBe('home');
  expect(host.querySelector('[data-timer]')?.textContent).toContain('25:00');
  await click('[data-day]:not([disabled])');
  expect(host.querySelector('[data-history]')?.textContent).toContain('Ship');
  expect(host.querySelector('[data-history]')?.textContent).not.toContain('Legacy');
  await click('[data-record]');
  expect(openFileInExistingLeaf).toHaveBeenCalledWith(app,'demo.md',4);
  await click('[data-scope="unknown"]');
  expect(host.querySelector('[data-history]')?.textContent).toContain('Legacy');
  expect(host.querySelectorAll('[data-month]')).toHaveLength(12);
  expect(host.querySelector('[data-view=year]')).toBeNull();
  await click('[data-year-next]');
  expect(host.querySelector('[data-month]')?.getAttribute('data-month')).toBe((today.getFullYear()+1)+'-01');
  expect(host.querySelector('[data-portrait]')?.textContent).toContain('暂无带完成日期');
  await click('[data-year-reset]');
  const month=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0');
  await click('[data-month="'+month+'"]');
  await click('[data-date="'+month+'-'+String(today.getDate()).padStart(2,'0')+'"]');
  expect(host.querySelector('[data-history]')?.textContent).toContain('Ship');
  await click('[data-mode=planned]');
  if(today.getMonth()!==11)await click('[data-month="'+today.getFullYear()+'-12"]');
  expect(host.querySelector('[data-date$="-12-31"]')?.getAttribute('data-count')).toBe('1');
  await click('[data-date$="-12-31"]');
  expect(useCalendarStore.getState().currentDate).toEqual(new Date(today.getFullYear(),11,31));
  expect(useCalendarStore.getState().viewType).toBe('day');
  if(mobile)await click('[data-title-action=more]');
  await click('[data-view="home"]');
  await click('[data-view="task"]');
  expect(useCalendarStore.getState().viewType).toBe('task');
 } finally { act(()=>root.unmount());host.remove();Object.assign(Platform,{isMobile:false,isPhone:false}); }
});
