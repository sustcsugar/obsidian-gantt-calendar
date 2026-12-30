/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { App, Notice, Platform } from 'obsidian';
import { TaskFormModal, openCreateTaskModal } from '../src/ui/modals/TaskFormModal';
import { installObsidianDom } from './harness/obsidianDom';
import type { IPluginContext, GCTask } from '../src/types';
import { createTaskInDailyNote } from '../src/utils/dailyNoteHelper';
import { isMobileWorkspace } from '../src/ui/utils/platform';
import { MobileWorkspace } from '../src/ui/mobile/MobileWorkspace';
import { MobileRow, priorityName } from '../src/ui/mobile/TaskRows';
import { PluginContext } from '../src/ui/pluginContext';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { initializeI18n } from '../src/i18n/i18n';
import { getTodayInTimezone } from '../src/dateUtils/timezone';
import * as taskUpdater from '../src/tasks/taskUpdater';
import * as recurringTaskCompleter from '../src/tasks/recurringTaskCompleter';

jest.mock('obsidian', () => ({
 ...jest.requireActual<typeof import('obsidian')>('obsidian'),
 Notice: jest.fn(),
 setIcon: (element: HTMLElement, icon: string) => { element.dataset.icon = icon; },
}));
jest.mock('../src/utils/dailyNoteHelper', () => ({ createTaskInDailyNote: jest.fn() }));
jest.mock('../src/tasks/taskUpdater', () => ({
 ...jest.requireActual<typeof import('../src/tasks/taskUpdater')>('../src/tasks/taskUpdater'),
 refreshTaskView: jest.fn(),
 updateTaskCompletion: jest.fn(),
}));
jest.mock('../src/tasks/recurringTaskCompleter', () => ({ completeRecurringTask: jest.fn() }));
jest.mock('../src/ui/modals/TaskFormModal', () => ({
 ...jest.requireActual<typeof import('../src/ui/modals/TaskFormModal')>('../src/ui/modals/TaskFormModal'),
 openCreateTaskModal: jest.fn(),
}));

const plugin={app:new App(),settings:{enableTaskHierarchy:false,startOnMonday:true}} as IPluginContext;
const submit=jest.mocked(createTaskInDailyNote);
const openCreate=jest.mocked(openCreateTaskModal);
const updateCompletion=jest.mocked(taskUpdater.updateTaskCompletion);
const completeRecurring=jest.mocked(recurringTaskCompleter.completeRecurringTask);
const notice=jest.mocked(Notice);
beforeEach(async()=>{
 installObsidianDom();
 await initializeI18n('zh');
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
 Object.assign(Platform,{isMobile:true,isPhone:true});
 submit.mockReset();
 openCreate.mockReset();
 updateCompletion.mockReset();
 completeRecurring.mockReset();
 notice.mockClear();
});
afterEach(()=>{Object.assign(Platform,{isMobile:false,isPhone:false});useCalendarStore.setState({listPrefs:{}});});
function mobilePointer(type:string,props:Record<string,unknown>={}){
 return Object.assign(new Event(type,{bubbles:true,cancelable:true}),{
  pointerId:1,pointerType:'touch',isPrimary:true,button:0,clientX:160,clientY:220,...props,
 });
}
function mobileTouch(type:string,touches:Array<{identifier:number;clientX:number;clientY:number}>){
 return Object.assign(new Event(type,{bubbles:true,cancelable:true}),{
  touches,targetTouches:touches,changedTouches:touches,
 });
}
async function renderMobileAgenda(tasks:GCTask[],date:Date){
 const host=document.body.createDiv(),root=createRoot(host);
 await act(async()=>{useCalendarStore.setState({tasksReady:true,currentDate:date,tasks,viewType:'day'});});
 await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
 const track=host.querySelector<HTMLElement>('.gc-mobile__track')!;
 const page=host.querySelector<HTMLElement>('.gc-mobile__page')!;
 Object.defineProperty(track,'clientWidth',{configurable:true,value:390});
 const capture=jest.fn();
 Object.assign(track,{setPointerCapture:capture,releasePointerCapture:jest.fn(),hasPointerCapture:()=>false});
 return {host,root,track,page,capture};
}
function mobileTreeTasks(): GCTask[] {
 const parent: GCTask = { fileName: 'demo', filePath: 'demo.md', lineNumber: 1, content: '- [ ] Plan', description: 'Plan', completed: false, priority: 'normal', tid: 'parent' };
 const child: GCTask = { ...parent, fileName: 'research', filePath: 'research.md', description: 'Research', tid: 'child', parentTid: 'parent' };
 const grandchild: GCTask = { ...parent, fileName: 'report', filePath: 'research/report.md', description: 'Report', tid: 'grandchild', parentTid: 'child' };
 return [grandchild, child, parent];
}

function touchPointer(type: string, pointerId: number, x = 10, y = 10): Event {
 return Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerType: 'touch', pointerId, clientX: x, clientY: y });
}

async function renderMobileTree() {
 const host = document.body.createDiv(), root = createRoot(host);
 const treePlugin = { ...plugin, settings: { ...plugin.settings, enableTaskHierarchy: true } };
 useCalendarStore.setState({ tasksReady: true, viewType: 'task', listPrefs: {} });
 useCalendarStore.getState().setTasks(mobileTreeTasks());
 Object.assign(Platform, { isMobile: true, isPhone: true });
 await act(async () => root.render(createElement(PluginContext.Provider, { value: treePlugin }, createElement(MobileWorkspace))));
 return {
  host,
  root,
  rows: () => Array.from(host.querySelectorAll('.gc-mobile__text > span'), s => s.textContent),
  arrow: () => host.querySelector<HTMLButtonElement>('.gc-tree-arrow'),
 };
}
test('desktop width never opts into the mobile application',()=>{
 Object.assign(Platform,{isMobile:false,isPhone:false});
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
  for(const panel of panels){
   await act(async()=>panel.querySelector<HTMLButtonElement>('[data-title-action=more]')!.click());
   expect(panel.parentElement!.querySelector('[data-popover=more]')).toBeTruthy();
   await act(async()=>panel.querySelector<HTMLButtonElement>('[data-title-action=more]')!.click());
  }
  await act(async()=>panels[1].querySelector<HTMLButtonElement>('.gc-mobile__title + button')!.click());
  expect(useCalendarStore.getState().currentDate).toEqual(now);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__handle')!.click());
  expect(host.querySelectorAll('.gc-mobile__grid button[tabindex="0"]')).toHaveLength(42);
  const mainRoot=host.querySelector<HTMLElement>('.gc-mobile__top[data-main-top]')!.closest<HTMLElement>('.gc-mobile__root')!;
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__top [role=switch]')!.click());
  expect(mainRoot.querySelectorAll('.gc-mobile__tabs,.gc-mobile__tools,.gc-mobile__progress,.gc-mobile__filters')).toHaveLength(0);
  expect(Array.from(mainRoot.querySelectorAll<HTMLElement>('[data-title-action]'),node=>node.dataset.titleAction)).toEqual([
   'mode','create','filter','sort','list-mode','more','search','side',
  ]);
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile main title row replaces the dock with an icon mode toggle, month stepper and contextual create action',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const now=getTodayInTimezone();
 const date=new Date(now.getFullYear(),0,15);
 useCalendarStore.setState({
  tasksReady:true,currentDate:date,tasks:[],viewType:'day',
  listPrefs:{mobile:{sort:'1',flat:true}},
 });
 const click=async(selector:string)=>act(async()=>host.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  const top=host.querySelector<HTMLElement>('.gc-mobile__top[data-main-top]')!;
  const left=top.querySelector<HTMLElement>('.gc-mobile__top-left')!;
  expect(host.querySelector('.gc-mobile__dock')).toBeNull();
  expect(Array.from(left.querySelectorAll<HTMLElement>('[data-title-action]'),node=>node.dataset.titleAction)).toEqual([
   'mode','create','prev','date','next','more',
  ]);
  expect(Array.from(top.querySelectorAll<HTMLElement>('.gc-mobile__top-right [data-title-action]'),node=>node.dataset.titleAction)).toEqual([
   'today','side',
  ]);
  const mode=top.querySelector<HTMLButtonElement>('[role=switch]')!;
  expect(mode.getAttribute('aria-label')).toBe('任务模式');
  expect(mode.getAttribute('aria-checked')).toBe('false');
  expect(Array.from(mode.querySelectorAll<HTMLElement>('[data-mode-icon]'),node=>node.dataset.modeIcon)).toEqual([
   'calendar','list',
  ]);
  expect(mode.querySelector('.gc-mobile__mode-track,.gc-mobile__mode-thumb')).toBeNull();
  const title=top.querySelector<HTMLElement>('.gc-mobile__title')!;
  expect(title.querySelector('input[type=date]')).toBeNull();
  const dateInput=title.querySelector<HTMLButtonElement>('button[aria-haspopup=dialog]')!;
  expect(title.textContent?.trim()).toBe(`${date.getFullYear()}-01`);
  expect(dateInput.value).toBe(`${date.getFullYear()}-01-15`);
  expect(left.querySelector('[data-title-action=prev]')!.nextElementSibling).toBe(title);
  expect(title.nextElementSibling).toBe(left.querySelector('[data-title-action=next]'));

  openCreate.mockClear();
  await click('[data-title-action=create]');
  expect(openCreate).toHaveBeenCalledWith(expect.objectContaining({targetDate:date,unscheduled:false}));

  await click('[data-title-action=next]');
  const moved=useCalendarStore.getState().currentDate;
  expect(moved.getTime()).not.toBe(now.getTime());
  await click('[data-title-action=mode]');
  expect(useCalendarStore.getState().viewType).toBe('task');
  expect(useCalendarStore.getState().currentDate).toEqual(moved);
  expect(useCalendarStore.getState().listPrefs.mobile).toEqual({sort:'1',flat:true});
  expect(top.querySelector('[role=switch]')?.getAttribute('aria-checked')).toBe('true');

  openCreate.mockClear();
  await click('[data-title-action=create]');
  expect(openCreate).toHaveBeenCalledWith(expect.objectContaining({targetDate:undefined,unscheduled:true}));

  await click('[data-title-action=mode]');
  expect(useCalendarStore.getState().viewType).toBe('day');
  expect(useCalendarStore.getState().currentDate).toEqual(moved);
  expect(useCalendarStore.getState().listPrefs.mobile).toEqual({sort:'1',flat:true});
 }finally{
  act(()=>root.unmount());
  host.remove();
  useCalendarStore.setState({listPrefs:{}});
 }
});
test('mobile title row uses a recessed mode group, compact non-stretching controls and single-line month stepper',()=>{
 const css=readFileSync('src/styles/components/mobile.css','utf8');
 expect(css).not.toMatch(/\.gc-mobile__dock\s*\{/);
 expect(css).not.toMatch(/\.gc-mobile__mode-(track|thumb)\s*\{/);
 expect(css).toMatch(/\.gc-mobile__mode-icon\s*\{/);
 expect(css).toMatch(/\.gc-mobile__top\[data-main-top\] \.gc-mobile__mode-switch\s*\{[^}]*box-sizing:border-box[^}]*background-color:color-mix\(in srgb,var\(--background-secondary\) 35%,var\(--text-muted,#888888\) 5%\)[^}]*box-shadow:inset 0 1px 2px rgba\(0,0,0,\.1\)/s);
 expect(css).toMatch(/\.gc-mobile__mode-switch\[aria-checked=false\][^{]*\[data-mode-icon=calendar\][^{]*\{[^}]*background:var\(--accent\)/s);
 expect(css).toMatch(/\.gc-mobile__mode-switch\[aria-checked=false\][^{]*\[data-mode-icon=calendar\][^{]*\{[^}]*color:var\(--text-on-accent\)/s);
 expect(css).toMatch(/\.gc-mobile__mode-switch\[aria-checked=true\][^{]*\[data-mode-icon=list\][^{]*\{[^}]*background:var\(--accent\)/s);
 expect(css).toMatch(/\.gc-mobile__mode-switch\[aria-checked=true\][^{]*\[data-mode-icon=list\][^{]*\{[^}]*color:var\(--text-on-accent\)/s);
 expect(css).toMatch(/\.gc-mobile__top\[data-main-top\] button\s*\{[^}]*width:36px[^}]*height:44px/s);
 expect(css).toMatch(/\.gc-mobile__top\[data-main-top\] \.gc-mobile__mode-switch\s*\{[^}]*width:46px/s);
 expect(css).toMatch(/@container \(max-width:350px\)[\s\S]*?\.gc-mobile__top\[data-main-top\] button\s*\{[^}]*width:30px[^}]*height:44px/s);
 expect(css).toMatch(/@container \(max-width:350px\)[\s\S]*?\.gc-mobile__top\[data-main-top\] \.gc-mobile__mode-switch\s*\{[^}]*width:42px/s);
 expect(css).toMatch(/\.gc-mobile__top-left\s*\{[^}]*flex:0 1 auto/s);
 expect(css).toMatch(/\.gc-mobile__top\[data-main-top\] \.gc-mobile__title\s*\{[^}]*flex:0 1 auto[^}]*min-width:0[^}]*max-width:none[^}]*padding:0 6px/s);
 expect(css).not.toMatch(/\.gc-mobile__top\[data-main-top\] \.gc-mobile__title\s*\{[^}]*max-width:120px/s);
 expect(css).toMatch(/@container \(max-width:350px\)[\s\S]*?\.gc-mobile__top\[data-main-top\] \.gc-mobile__title\s*\{[^}]*min-width:0[^}]*padding:0 5px[^}]*font-size:12px/s);
});
test('mobile library filters, sorts, changes hierarchy and keeps temporary layers exclusive',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Work',description:'Work',completed:false,priority:'high',tags:['design']},
  {fileName:'demo',filePath:'archive.md',lineNumber:2,content:'- [ ] Done',description:'Done',completed:true,priority:'normal',tags:['ops']},
  {fileName:'demo',filePath:'loose.md',lineNumber:3,content:'- [ ] Loose',description:'Loose',completed:false,priority:'low'},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const menu=()=>host.querySelector<HTMLElement>('[data-filter-menu]');
 const option=(name:string,value:string)=>`[data-filter-option="${name}"][data-value="${value}"]`;
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  expect(host.querySelector('.gc-tree-controls')).toBeNull();
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('false');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-label')).toBe('排序');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-pressed')).toBe('false');

  await click('[data-title-action=filter]');
  const popover=()=>host.querySelector<HTMLElement>('[data-popover=filter]');
  expect(popover()?.textContent).toContain('3 项');
  const triggers=Array.from(popover()?.querySelectorAll<HTMLElement>('[data-filter-trigger]')??[]);
  expect(triggers.map(el=>el.textContent)).toEqual(['状态','优先级','标签']);
  expect(popover()?.querySelectorAll('select')).toHaveLength(0);
  expect(popover()?.querySelectorAll('[role=radio]')).toHaveLength(0);
  expect(triggers.every(el=>el.getAttribute('aria-haspopup')==='menu')).toBe(true);

  await click('[data-filter-trigger=status]');
  expect(host.querySelectorAll('[data-filter-option=status]')).toHaveLength(6);
  expect(Array.from(host.querySelectorAll('[data-filter-option=status]'),el=>el.getAttribute('data-value'))).toEqual(['all','incomplete','unscheduled','late','done','cancelled']);
  expect(host.querySelectorAll('[data-filter-option=status] .gc-mobile__filter-option-icon')).toHaveLength(6);
  expect(menu()?.getAttribute('role')).toBe('menu');
  expect(host.querySelector<HTMLElement>('[data-filter-option=status][data-value=all]')?.getAttribute('aria-checked')).toBe('true');
  await click(option('status','unscheduled'));
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  expect(popover()?.textContent).toContain('2 项');
  expect(menu()).toBeNull();
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('aria-expanded')).toBe('false');
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('aria-label')).toContain('未排期');
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('data-active')).toBe('true');

  await click('[data-filter-trigger=priority]');
  expect(host.querySelectorAll('[data-filter-option=priority]')).toHaveLength(7);
  expect(host.querySelectorAll('[data-filter-option=priority] .gc-mobile__filter-option-icon')).toHaveLength(7);
  await click(option('priority','high'));
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('true');
  await click('[data-filter-trigger=tag]');
  expect(host.querySelectorAll('[data-filter-option=tag]')).toHaveLength(3);
  await click(option('tag','design'));
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);

  await click('[data-filter-trigger=status]');
  await click('[data-filter-trigger=priority]');
  expect(host.querySelectorAll('[data-filter-menu]')).toHaveLength(1);
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('aria-expanded')).toBe('false');
  expect(host.querySelector('[data-filter-trigger=priority]')?.getAttribute('aria-expanded')).toBe('true');

  await click('[data-filter-reset]');
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(3);
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('false');
  expect(menu()).toBeNull();
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('data-active')).toBeNull();
  expect(host.querySelector('[data-filter-trigger=priority]')?.getAttribute('data-active')).toBeNull();
  expect(host.querySelector('[data-filter-trigger=tag]')?.getAttribute('data-active')).toBeNull();
  await click('[data-filter-trigger=status]');
  await click(option('status','incomplete'));
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('aria-label')).toContain('未完成');
  expect(host.querySelector('[data-filter-trigger=status]')?.getAttribute('data-active')).toBe('true');
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('true');
  await click('[data-filter-trigger=status]');
  await click(option('status','all'));
  await click('[data-filter-trigger=status]');
  expect(host.querySelector<HTMLElement>('[data-filter-option=status][data-value=all]')?.getAttribute('aria-checked')).toBe('true');
  await click('[data-filter-trigger=status]');
  expect(menu()).toBeNull();

  await click('[data-filter-trigger=priority]');
  await click(option('priority','high'));
  const row=host.querySelector<HTMLElement>('.gc-mobile__row')!;
  const spy=jest.fn(); row.addEventListener('click',spy);
  await act(async()=>row.click());
  expect(popover()).toBeNull();
  expect(spy).not.toHaveBeenCalled();
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('true');
  await click('[data-title-action=filter]');
  expect(popover()?.textContent).toContain('1 项');
  await click('[data-title-action=filter]');
  expect(popover()).toBeNull();

  await click('[data-title-action=filter]');
  await click('[data-filter-trigger=status]');
  expect(menu()).toBeTruthy();
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  expect(popover()).toBeTruthy();
  expect(menu()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('[data-filter-trigger=status]'));
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  expect(popover()).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('[data-title-action=filter]'));
  await click('[data-title-action=filter]');
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'BrowserBack',bubbles:true}));});
  expect(popover()).toBeNull();
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('true');

  await click('[data-title-action=sort]');
  expect(host.querySelector('[data-popover=filter]')).toBeNull();
  const sortPanel=()=>host.querySelector<HTMLElement>('[data-popover=sort]');
  expect(sortPanel()).toBeTruthy();
  expect(sortPanel()?.querySelectorAll('[data-sort-rule]')).toHaveLength(0);
  expect(sortPanel()?.textContent).toContain('未设置排序，按日期排列');
  expect(sortPanel()?.querySelector('select')).toBeNull();
  await click('[data-sort-add]');
  expect(host.querySelectorAll('[data-sort-rule]')).toHaveLength(1);
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'dueDate',order:'asc'}]);
  await click('[data-sort-field-trigger="0"]');
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-menu-key=description]')!.click());
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-sort-field-option="priority"]')!.click());
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'priority',order:'asc'}]);
  await click('[data-sort-direction="0"]');
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'priority',order:'desc'}]);
  expect(host.querySelector('[data-sort-live]')?.textContent).toContain('已改为降序');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-pressed')).toBe('true');
  await click('[data-title-action=sort]');
  expect(sortPanel()).toBeNull();
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-label')).toBe('排序');

  const mode=host.querySelector<HTMLButtonElement>('[data-title-action=list-mode]')!;
  expect(mode.getAttribute('aria-pressed')).toBe('true');
  await click('[data-title-action=list-mode]');
  expect(useCalendarStore.getState().listPrefs.mobile.flat).toBe(true);
  expect(mode.getAttribute('aria-pressed')).toBe('false');
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});

test('mobile sort prefs migrate the legacy index and write sortRules lazily',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] High',description:'High',completed:false,priority:'high'},
  {fileName:'demo',filePath:'loose.md',lineNumber:2,content:'- [ ] Low',description:'Low',completed:false,priority:'low'},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{mobile:{sort:'1'}}});
 const rows=()=>Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent);
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(rows()).toEqual(['High','Low']);
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-label')).toBe('排序');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-pressed')).toBe('true');
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toBeUndefined();
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-title-action=sort]')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-sort-add]')!.click());
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'priority',order:'desc'},{field:'dueDate',order:'asc'}]);
  expect(useCalendarStore.getState().listPrefs.mobile.sort).toBe('1');
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('empty sortRules is a cleared state and is not overwritten by the legacy index',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Low',description:'Low',completed:false,priority:'low'},
  {fileName:'demo',filePath:'loose.md',lineNumber:2,content:'- [ ] High',description:'High',completed:false,priority:'high'},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{mobile:{sort:'1',sortRules:[]}}});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Low','High']);
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([]);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile sort rules survive unmount and remount',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const host2=document.body.createDiv(),root2=createRoot(host2);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Low',description:'Low',completed:false,priority:'low'},
  {fileName:'demo',filePath:'loose.md',lineNumber:2,content:'- [ ] High',description:'High',completed:false,priority:'high'},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{mobile:{sortRules:[{field:'priority',order:'desc'}]}}});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['High','Low']);
  act(()=>root.unmount());
  await act(async()=>root2.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(Array.from(host2.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['High','Low']);
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'priority',order:'desc'}]);
 }finally{act(()=>root2.unmount());host.remove();host2.remove();useCalendarStore.setState({listPrefs:{}});}
});
async function openSortRules(){
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Early',description:'Early',completed:false,priority:'low',dueDate:new Date(2027,0,1)},
  {fileName:'demo',filePath:'demo.md',lineNumber:2,content:'- [ ] Late',description:'Late',completed:false,priority:'high',dueDate:new Date(2027,0,2)},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{mobile:{sortRules:[{field:'dueDate',order:'asc'},{field:'priority',order:'desc'}]}}});
 await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
 act(()=>host.querySelector<HTMLButtonElement>('[data-title-action=sort]')!.click());
 return {
  host, handles:()=>host.querySelectorAll<HTMLButtonElement>('[data-sort-drag]'),
  live:()=>host.querySelector('[data-sort-live]')?.textContent,
  fields:()=>useCalendarStore.getState().listPrefs.mobile.sortRules?.map(rule=>rule.field),
  rows:()=>Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent),
  close:()=>{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});},
 };
}
test.each([' ','Enter'])('mobile sort rule keyboard pickup, cancel and drop with %p',async(key)=>{
 const {handles,fields,live,rows,close}=await openSortRules();
 try{
  const handle=handles()[0];
  handle.focus();
  const press=(key:string)=>act(()=>{handle.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));});
  expect(handle.getAttribute('aria-label')).toContain('截止日期');
  press(key);
  expect(live()).toContain('已拾起');
  press('ArrowDown');
  expect(live()).toContain('已移到第 2 位');
  press('Escape');
  expect(live()).toContain('已取消');
  expect(fields()).toEqual(['dueDate','priority']);
  expect(handles()[0]).toBe(handle);
  press(key);
  press('ArrowDown');
  press('ArrowDown');
  press('ArrowUp');
  expect(live()).toContain('已移到第 1 位');
  press('ArrowDown');
  press(key);
  expect(live()).toContain('已放下');
  expect(fields()).toEqual(['priority','dueDate']);
  expect(rows()).toEqual(['Late','Early']);
  expect(handles()[1]).toBe(handle);
  expect(document.activeElement).toBe(handle);
 }finally{close();}
});
test('mobile sort rule pointer capture, cancel and drop across rows',async()=>{
 const {host,handles,live,fields,rows,close}=await openSortRules();
 try{
  const handle=handles()[1];
  const capture=jest.fn();
  handle.setPointerCapture=capture;
  host.querySelectorAll<HTMLElement>('[data-sort-rule]').forEach((row,i)=>{
   row.getBoundingClientRect=()=>({top:i*56,bottom:(i+1)*56,height:56} as DOMRect);
  });
  const send=(type:string,clientY:number,pointerId=4)=>act(()=>{
   handle.dispatchEvent(mobilePointer(type,{pointerId,clientY}));
  });
  send('pointerdown',84);
  expect(capture).toHaveBeenCalledWith(4);
  expect(handle.closest('[data-dragging]')).toBeTruthy();
  send('pointermove',20,9);
  expect(live()).toContain('已拾起');
  send('pointermove',20);
  expect(live()).toContain('已移到第 1 位');
  expect(fields()).toEqual(['dueDate','priority']);
  send('pointercancel',20);
  expect(handle.closest('[data-dragging]')).toBeNull();
  expect(fields()).toEqual(['dueDate','priority']);
  send('pointerdown',84);
  send('pointermove',20);
  send('pointerup',20);
  expect(live()).toContain('已移到第 1 位');
  expect(fields()).toEqual(['priority','dueDate']);
  expect(rows()).toEqual(['Late','Early']);
 }finally{close();}
});
test('mobile sort rule handle isolates touch and only animates with motion enabled',()=>{
 const css=readFileSync('src/styles/components/mobile.css','utf8');
 expect(css).toMatch(/\.gc-mobile__sort-drag\s*\{[^}]*24px[^}]*height:44px[^}]*touch-action:none/);
 expect(css).toMatch(/@media\s*\(prefers-reduced-motion:no-preference\)\s*\{\s*\.gc-mobile__sort-rule\[data-dragging\][^{]*\{[^}]*scale/);
});
test('mobile sort rules order branches by parent, then siblings, independently of desktop preferences',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const note=(name:string,priority:string,parentTid?:string):GCTask=>({
  fileName:name,filePath:name+'.md',lineNumber:1,content:'- [ ] '+name,description:name,
  completed:false,tid:name,priority,parentTid,
 });
 const sidebar={sort:'startDate:desc'};
 const rules=[{field:'priority',order:'desc'},{field:'description',order:'asc'}] as const;
 useCalendarStore.setState({tasksReady:true,viewType:'task',listPrefs:{mobile:{sortRules:[...rules]},sidebar}});
 useCalendarStore.getState().setTasks([note('Beta','high','Root'),note('Root','low'),note('Other','normal'),note('Alpha','high','Root')]);
 const rows=()=>Array.from(host.querySelectorAll('.gc-mobile__text > span'),s=>s.textContent);
 const click=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  expect(rows()).toEqual(['Other','Root','Alpha','Beta']);
  click('[data-title-action=list-mode]');
  expect(rows()).toEqual(['Alpha','Beta','Other','Root']);
  click('[data-title-action=filter]');
  click('[data-filter-reset]');
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual(rules);
  expect(useCalendarStore.getState().listPrefs.sidebar).toEqual(sidebar);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile sort rule panel adds, edits, limits and clears rules with live sorting',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] SoonLow',description:'SoonLow',completed:false,priority:'low',dueDate:new Date(2027,0,1)},
  {fileName:'demo',filePath:'soon.md',lineNumber:2,content:'- [ ] SoonHigh',description:'SoonHigh',completed:false,priority:'high',dueDate:new Date(2027,0,1)},
  {fileName:'demo',filePath:'late.md',lineNumber:3,content:'- [ ] Late',description:'Late',completed:false,priority:'normal',dueDate:new Date(2027,0,3)},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const rows=()=>Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent);
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(rows()).toEqual(['SoonLow','SoonHigh','Late']);
  await click('[data-title-action=sort]');
  expect(host.querySelector('[data-popover=sort]')).toBeTruthy();
  expect(host.querySelector('[data-popover=sort]')?.textContent).toContain('未设置排序，按日期排列');
  await click('[data-sort-add]');
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'dueDate',order:'asc'}]);
  await click('[data-sort-add]');
  expect(document.activeElement).toBe(host.querySelector('[data-sort-field-trigger="1"]'));
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'dueDate',order:'asc'},{field:'priority',order:'desc'}]);
  expect(rows()).toEqual(['SoonHigh','SoonLow','Late']);
  await click('[data-sort-field-trigger="0"]');
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-menu-key=createdDate]')!.click());
  const due=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sort-field-option]')).find(o=>o.dataset.sortFieldOption==='dueDate')!;
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-choice-back]')!.click());
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-menu-key=description]')!.click());
  const priority=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sort-field-option]')).find(o=>o.dataset.sortFieldOption==='priority')!;
  expect(due.disabled).toBe(false);
  expect(due.getAttribute('aria-checked')).toBe('true');
  expect(priority.disabled).toBe(true);
  expect(priority.textContent).toContain('已使用');
  await click('[data-sort-field-trigger="0"]');
  await click('[data-sort-add]');
  expect(host.querySelectorAll('[data-sort-rule]')).toHaveLength(3);
  expect(host.querySelector<HTMLButtonElement>('[data-sort-add]')?.disabled).toBe(true);
  expect(host.querySelector('[data-popover=sort]')?.textContent).toContain('最多 3 条规则');
  await click('[data-sort-delete="0"]');
  expect(document.activeElement).toBe(host.querySelector('[data-sort-add]'));
  expect(host.querySelectorAll('[data-sort-rule]')).toHaveLength(2);
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'priority',order:'desc'},{field:'createdDate',order:'desc'}]);
  await click('[data-sort-clear]');
  expect(document.activeElement).toBe(host.querySelector('[data-sort-add]'));
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([]);
  expect(host.querySelector('[data-popover=sort]')?.textContent).toContain('未设置排序');
  expect(rows()).toEqual(['SoonLow','SoonHigh','Late']);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile sort rule panel uses compact rows, custom controls and 44px targets',()=>{
 const css=readFileSync('src/styles/components/mobile.css','utf8');
 expect(css).toMatch(/\.gc-mobile__sort-rule\s*\{[^}]*min-height:56px/s);
 expect(css).toMatch(/\.gc-mobile__sort-direction,\.gc-mobile__sort-delete\s*\{[^}]*width:44px[^}]*height:44px/s);
 expect(css).toMatch(/\.gc-mobile__sort-field-trigger\s*\{[^}]*height:44px/s);
 expect(css).toMatch(/\.gc-mobile__sort-field-menu\s*\{[^}]*z-index:calc\(var\(--layer-modal, 50\) \+ 1\)/s);
 expect(css).not.toMatch(/\.gc-mobile__sort-menu/);
});
test('mobile filter popover uses one row of three dropdown triggers',()=>{
 const css=readFileSync('src/styles/components/mobile.css','utf8');
 expect(css).toMatch(/\.gc-mobile__filter-selects\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/s);
 expect(css).toMatch(/\.gc-mobile__filter-trigger\s*\{[^}]*min-height:44px/s);
 expect(css).toMatch(/\.gc-mobile__filter-trigger\[aria-expanded=true\]/);
 expect(css).not.toMatch(/\.gc-mobile__filter-tabs/);
 expect(css).not.toMatch(/\.gc-mobile__filters/);
});

test('mobile task search expands, filters, preserves the query outside and clears only on explicit cancel',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Alpha',description:'Alpha',completed:false,priority:'normal',tags:['design']},
  {fileName:'demo',filePath:'archive.md',lineNumber:2,content:'- [ ] Beta',description:'Beta',completed:false,priority:'normal',tags:['ops']},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{mobile:{sort:'2'}}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const type=async(value:string)=>{const input=host.querySelector<HTMLInputElement>('.gc-mobile__search-input')!; await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true}));});};
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  await click('[data-title-action=search]');
  const input=host.querySelector<HTMLInputElement>('.gc-mobile__search-input')!;
  expect(document.activeElement).toBe(input);
  expect(host.querySelectorAll('[data-title-action]')).toHaveLength(0);
  await type('alpha');
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Alpha']);
  expect(host.querySelector('mark')?.textContent?.toLowerCase()).toBe('alpha');
  await click('[data-search-clear]');
  expect(host.querySelector('.gc-mobile__search-input')).toBeTruthy();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  await type('ops');
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Beta']);

  const row=host.querySelector<HTMLElement>('.gc-mobile__row')!;
  const spy=jest.fn(); row.addEventListener('click',spy);
  await act(async()=>row.click());
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(spy).not.toHaveBeenCalled();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.querySelector('[data-title-action=search]')?.getAttribute('aria-pressed')).toBe('true');
  expect(host.querySelector('[data-title-action=search]')?.getAttribute('aria-label')).toContain('已筛选');

  await click('[data-title-action=search]');
  expect(host.querySelector<HTMLInputElement>('.gc-mobile__search-input')?.value).toBe('ops');
  expect(document.activeElement).toBe(host.querySelector('.gc-mobile__search-input'));
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  expect(host.querySelector('[data-title-action=search]')?.getAttribute('aria-pressed')).toBe('false');

  await click('[data-title-action=search]');
  await type('ops');
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'BrowserBack',bubbles:true}));});
  expect(host.querySelector('.gc-mobile__search-input')).toBeTruthy();
  expect(document.activeElement).not.toBe(host.querySelector('.gc-mobile__search-input'));
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'BrowserBack',bubbles:true}));});
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile task search collapses with an animation, returns focus and reopens cleanly',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[{fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Alpha',description:'Alpha',completed:false,priority:'normal'}];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  await click('[data-title-action=search]');
  jest.useFakeTimers();
  await act(async()=>host.querySelector<HTMLElement>('.gc-mobile__row')!.click());
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(host.querySelector('.gc-mobile__search-collapse')).toBeTruthy();
  expect(document.activeElement).toBe(host.querySelector('[data-title-action=search]'));
  await click('[data-title-action=search]');
  expect(host.querySelector('.gc-mobile__search-collapse')).toBeNull();
  expect(host.querySelector('.gc-mobile__search-input')).toBeTruthy();
  await act(async()=>host.querySelector<HTMLElement>('.gc-mobile__row')!.click());
  expect(host.querySelector('.gc-mobile__search-collapse')).toBeTruthy();
  await act(async()=>{jest.advanceTimersByTime(200);});
  expect(host.querySelector('.gc-mobile__search-collapse')).toBeNull();
 }finally{
  jest.useRealTimers();
  act(()=>root.unmount());
  host.remove();
  useCalendarStore.setState({listPrefs:{}});
 }
});
test('mobile hierarchy batch actions live in the task overflow menu',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const parent:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal',tid:'parent'};
 const child:GCTask={...parent,description:'Research',filePath:'R.md',tid:'child',parentTid:'parent'};
 useCalendarStore.setState({tasksReady:true,viewType:'task',listPrefs:{mobile:{flat:false}}});
 useCalendarStore.getState().setTasks([child,parent]);
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-title-action=more]')!.click());
  const menu=host.querySelector<HTMLElement>('[data-popover=more]')!;
  const batch=menu.querySelector<HTMLButtonElement>('button[data-tree-batch]')!;
  expect(batch).toBeTruthy();
  act(()=>batch.click());
  act(()=>document.querySelector<HTMLButtonElement>('[data-choice-menu=levels] [data-value="1"]')!.click());
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Plan']);
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-title-action=more]')!.click());
  const again=host.querySelector<HTMLButtonElement>('button[data-tree-batch]')!;
  act(()=>again.click());
  act(()=>document.querySelector<HTMLButtonElement>('[data-choice-menu=levels] [data-value="4"]')!.click());
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Plan','Research']);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile unscheduled batch retains only the failed tail, tags stay per line',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 submit.mockResolvedValue({filePath:'today.md'} as GCTask).mockResolvedValueOnce({filePath:'today.md'} as GCTask).mockResolvedValueOnce(null);
 const click=async(selector:string)=>act(async()=>document.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin,mode:'create',unscheduled:true,onSuccess:jest.fn(),onClose:jest.fn()})));
  expect(document.querySelector('.gc-modal__header h2')?.textContent).toBe('创建任务');
  expect(document.querySelector('.gc-modal__header [data-action=save]')).toBeTruthy();
  const title=document.querySelector('textarea')!;
  expect(document.activeElement).not.toBe(title);
  expect(document.querySelector('.gc-edit-task-modal__buttons')).toBeNull();
  const arrow=()=>document.querySelector('.gc-modal__header [data-action=expand] [data-icon]')?.getAttribute('data-icon');
  expect(arrow()).toBe('chevrons-up');
  await click('.gc-modal__header [data-action=expand]');
  expect(arrow()).toBe('chevrons-down');
  expect(document.querySelector('.gc-edit-task-modal__buttons [data-action=continue]')).toBeTruthy();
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
test('mobile task sheet stays above the soft keyboard instead of behind the layout viewport',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const viewportDescriptor=Object.getOwnPropertyDescriptor(window,'visualViewport');
 const heightDescriptor=Object.getOwnPropertyDescriptor(window,'innerHeight');
 const widthDescriptor=Object.getOwnPropertyDescriptor(window,'innerWidth');
 const viewport=Object.assign(new EventTarget(),{height:320,offsetTop:0});
 Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});
 Object.defineProperty(window,'innerHeight',{configurable:true,value:800});
 const task:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal'};
 try{
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin,mode:'edit',task,allowEditContent:true,enabledFormats:['tasks'],onSuccess:jest.fn(),onClose:jest.fn()})));
  const overlay=document.querySelector<HTMLElement>('.gc-modal__overlay')!;
  expect(overlay.classList.contains('gc-kb-open')).toBe(true);
  expect(overlay.style.getPropertyValue('--gc-kb-bottom')).toBe('480px');
  expect(overlay.style.getPropertyValue('--gc-kb-vvh')).toBe('304px');
  expect(overlay.querySelector('.gc-edit-task-modal[data-mobile=true]')).toBeTruthy();
  viewport.offsetTop=400;
  viewport.dispatchEvent(new Event('scroll'));
  expect(overlay.style.getPropertyValue('--gc-kb-bottom')).toBe('80px');
  expect(overlay.style.getPropertyValue('--gc-vv-top')).toBe('400px');
  viewport.height=800;
  viewport.offsetTop=0;
  viewport.dispatchEvent(new Event('resize'));
  expect(overlay.style.getPropertyValue('--gc-kb-bottom')).toBe('');
  expect(overlay.style.getPropertyValue('--gc-vv-top')).toBe('');
  // Some hosts resize the layout in addition to publishing a keyboard height.
  viewport.height=480;
  Object.defineProperty(window,'innerHeight',{configurable:true,value:480});
  window.dispatchEvent(new Event('resize'));
  expect(overlay.style.getPropertyValue('--gc-layout-shrink')).toBe('320px');
  expect(overlay.style.getPropertyValue('--gc-sheet-duration')).toBe('0s');
  Object.defineProperty(window,'innerWidth',{configurable:true,value:window.innerWidth+100});
  window.dispatchEvent(new Event('resize'));
  expect(overlay.style.getPropertyValue('--gc-layout-shrink')).toBe('');
  expect(overlay.style.getPropertyValue('--gc-sheet-duration')).toBe('');
 }finally{
  act(()=>root.unmount());host.remove();
  if(viewportDescriptor)Object.defineProperty(window,'visualViewport',viewportDescriptor);
  else delete (window as unknown as {visualViewport?:unknown}).visualViewport;
  if(heightDescriptor)Object.defineProperty(window,'innerHeight',heightDescriptor);
  else delete (window as unknown as {innerHeight?:unknown}).innerHeight;
  if(widthDescriptor)Object.defineProperty(window,'innerWidth',widthDescriptor);
  else delete (window as unknown as {innerWidth?:unknown}).innerWidth;
 }
});
test('mobile attribute sheet keeps the task editor visible instead of graying it out',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const task:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal'};
 const dialogProto=HTMLDialogElement.prototype as unknown as Record<string,unknown>;
 const originalShowModal=dialogProto.showModal,originalClose=dialogProto.close;
 const originalResizeObserver=window.ResizeObserver;
 dialogProto.showModal=function(this:HTMLDialogElement){this.setAttribute('open','');};
 dialogProto.close=function(this:HTMLDialogElement){this.removeAttribute('open');};
 Object.assign(window,{ResizeObserver:class{observe(){}unobserve(){}disconnect(){} }});
 try{
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin,mode:'edit',task,allowEditContent:true,enabledFormats:['tasks'],onSuccess:jest.fn(),onClose:jest.fn()})));
  const tags=document.querySelector<HTMLButtonElement>('.gc-edit-task-modal__attribute[data-action="tags"]');
  expect(tags).toBeTruthy();
  await act(async()=>tags!.click());
  const dialog=document.querySelector<HTMLDialogElement>('dialog.gc-edit-task-modal__popup');
  expect(dialog?.open).toBe(true);
  // 灰色层来自原生 dialog::backdrop；移动端规则必须让编辑面板保持可见。
  const css=readFileSync('src/styles/components/mobile.css','utf8');
  expect(css).toMatch(/\.gc-edit-task-modal\[data-mobile=true\] dialog\[open\]::backdrop\{background:transparent\}/);
 }finally{
  act(()=>root.unmount());host.remove();
  dialogProto.showModal=originalShowModal;dialogProto.close=originalClose;
  if(originalResizeObserver)Object.assign(window,{ResizeObserver:originalResizeObserver});
  else delete (window as unknown as {ResizeObserver?:unknown}).ResizeObserver;
 }
});
test('mobile attribute sheet actions use compact rounded rectangles instead of pill buttons',()=>{
 const css=readFileSync('src/styles/components/mobile.css','utf8');
 const rule=/\.gc-edit-task-modal\[data-mobile=true\] \.gc-edit-task-modal__popup-bar button\s*\{([^}]*)\}/s;
 const body=css.match(rule)?.[1]??'';
 expect(body).toMatch(/border-radius:8px/);
 expect(body).toMatch(/border:1px solid var\(--background-modifier-border\)/);
 expect(body).toMatch(/height:38px/);
 expect(body).toMatch(/box-shadow:none/);
 expect(body).not.toMatch(/999px|50%/);
 expect(css).toMatch(/\.gc-edit-task-modal\[data-mobile=true\] \.gc-edit-task-modal__popup-bar button:focus-visible\s*\{[^}]*box-shadow:0 0 0 2px/s);
});
test('expanded mobile priority follows the tap and stays on one side in a short viewport', async () => {
 const host=document.body.createDiv(), root=createRoot(host);
 const viewport=Object.getOwnPropertyDescriptor(window,'visualViewport');
 const vv=Object.assign(new EventTarget(),{width:390,height:400,offsetLeft:0,offsetTop:40});
 Object.defineProperty(window,'visualViewport',{configurable:true,value:vv});
 try {
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin,mode:'create',unscheduled:true,onSuccess:jest.fn(),onClose:jest.fn()})));
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-action=expand]')!.click());
  const trigger=document.querySelector<HTMLButtonElement>('[data-action=priority]')!;
  let top=240;
  trigger.getBoundingClientRect=()=>({left:20,width:350,top,bottom:top+44} as DOMRect);
  await act(async()=>{trigger.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:350,clientY:260}));});
  const menu=document.querySelector<HTMLElement>('[data-choice-menu=priority]')!;
  Object.defineProperties(menu,{offsetWidth:{value:232},scrollHeight:{value:280}});
  await act(async()=>{vv.dispatchEvent(new Event('resize'));});
  expect(menu.style.left).toBe('150px');
  expect(parseFloat(menu.style.top)).toBeGreaterThanOrEqual(48);
  expect(parseFloat(menu.style.top)+parseFloat(menu.style.maxHeight)).toBeLessThanOrEqual(top);
  top=60;
  await act(async()=>{vv.dispatchEvent(new Event('scroll'));});
  expect(parseFloat(menu.style.top)).toBeGreaterThanOrEqual(top+44);
 } finally {
  act(()=>root.unmount());host.remove();
  if(viewport) Object.defineProperty(window,'visualViewport',viewport);
  else Reflect.deleteProperty(window,'visualViewport');
 }
});

test('mobile priority attribute opens a custom dropdown instead of the attribute panel',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const task:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal'};
 try{
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin,mode:'edit',task,allowEditContent:true,enabledFormats:['tasks'],onSuccess:jest.fn(),onClose:jest.fn()})));
  const trigger=document.querySelector<HTMLButtonElement>('.gc-edit-task-modal__attribute[data-action="priority"]');
  expect(trigger).toBeTruthy();
  expect(trigger!.getAttribute('aria-haspopup')).toBe('menu');
  await act(async()=>trigger!.click());
  const menu=document.querySelector<HTMLElement>('[role="menu"].gc-priority-menu');
  expect(menu).toBeTruthy();
  expect(menu!.querySelectorAll('[role="menuitemradio"]')).toHaveLength(6);
  expect(menu!.querySelector('[role="menuitemradio"][aria-checked="true"]')?.textContent).toContain('普通');
  expect(document.querySelector('dialog.gc-edit-task-modal__popup')).toBeNull();
  const highLabel=priorityName('high');
  const high=Array.from(menu!.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')).find(b=>b.querySelector('.gc-dropdown-menu__item-label')?.textContent===highLabel)!;
  await act(async()=>high.click());
  expect(document.querySelector('[role="menu"].gc-priority-menu')).toBeNull();
  expect(trigger!.getAttribute('aria-expanded')).toBe('false');
  expect(trigger!.textContent).toContain(highLabel);
  const header=document.querySelector('.gc-modal__header')!;
  expect(Array.from(header.querySelectorAll('button'), b=>b.dataset.action)).toEqual(['expand','cancel','save']);
  expect(header.hasAttribute('data-expandable')).toBe(true);
  expect(document.querySelector('[data-mobile-dates] [data-action=mobile-date]')).toBeTruthy();
  const toggle=header.querySelector<HTMLButtonElement>('[data-action=expand]')!;
  expect(document.querySelector('.gc-edit-task-modal__buttons')).toBeNull();
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(toggle.textContent).toContain('更多属性');
  await act(async()=>toggle.click());
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(toggle.textContent).toContain('收起');
  expect(document.querySelector('[data-editor-meta]')).toBeTruthy();
  await act(async()=>toggle.click());
  expect(document.querySelector('[data-editor-meta]')).toBeNull();
  expect(document.querySelectorAll('[data-action=expand]')).toHaveLength(1);
  await act(async()=>header.querySelector<HTMLButtonElement>('[data-action=cancel]')!.click());
  expect(document.querySelector('[data-action=resume]')!.closest('[data-expandable]')).toBeNull();
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-action=resume]')!.click());
  expect(trigger!.textContent).toContain(highLabel);
  expect(header.querySelector<HTMLButtonElement>('[data-action=save]')!.disabled).toBe(false);
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile sidebar shows a compact year-month but keeps its exact day and navigation',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 useCalendarStore.setState({tasksReady:true,tasks:[],viewType:'day'});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace,{sidebar:true}))));
  const top=host.querySelector<HTMLElement>('[data-sidebar-top]')!;
  const picker=top.querySelector<HTMLButtonElement>('button[aria-haspopup=dialog]')!;
  const month=new Date(picker.value+'T00:00:00');
  const last=new Date(month.getFullYear(),month.getMonth()+1,0);
  const next=new Date(month.getFullYear(),month.getMonth()+1,1);
  const iso=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  act(()=>picker.click());
  const panel=document.querySelector<HTMLElement>('[data-day-only]')!;
  expect(panel.querySelector('[data-time]')).toBeNull();
  act(()=>panel.querySelector<HTMLButtonElement>('button[aria-label="'+iso(last)+'"]')!.click());
  expect(picker.value).toBe(iso(last));
  expect(document.querySelector('[data-day-only]')).toBeNull();
  act(()=>top.querySelectorAll('button')[2].click());
  expect(picker.value).toBe(iso(next));
  expect(picker.textContent).toBe(iso(next).slice(0,7));
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile library keeps siblings under their cross-file parent and remembers separate sort mode',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const parent:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal',tid:'parent'};
 const child:GCTask={...parent,description:'Research',filePath:'R.md',tid:'child',parentTid:'parent'};
 useCalendarStore.setState({tasksReady:true,viewType:'task',listPrefs:{}});
 useCalendarStore.getState().setTasks([child,parent]);
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  const rows=()=>Array.from(host.querySelectorAll('.gc-mobile__text > span'),s=>s.textContent);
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
  expect(host.querySelector('.gc-tree-controls')).toBeNull();
  expect(host.querySelector('.gc-mobile__progress select')).toBeNull();
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-title-action=sort]')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-sort-add]')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-sort-field-trigger="0"]')!.click());
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-menu-key=description]')!.click());
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-sort-field-option="priority"]')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-sort-direction="0"]')!.click());
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toEqual([{field:'priority',order:'desc'}]);
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-title-action=sort]')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__top [role=switch]')!.click());
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__top [role=switch]')!.click());
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-label')).toBe('排序');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-pressed')).toBe('true');
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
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


test('mobile search closes when tapping title-row space outside the search bar and preserves the query',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[{fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Alpha',description:'Alpha',completed:false,priority:'normal'}];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const type=async(value:string)=>{const input=host.querySelector<HTMLInputElement>('.gc-mobile__search-input')!; await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true}));});};
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  await click('[data-title-action=search]');
  await type('alpha');
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  const top=host.querySelector<HTMLElement>('.gc-mobile__top')!;
  await act(async()=>{top.click();});
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.querySelector('[data-title-action=search]')?.getAttribute('aria-pressed')).toBe('true');
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});


test('mobile search and filters combine counts while reset keeps search and sort',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[
  {fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Alpha',description:'Alpha',completed:false,priority:'high',tags:['design']},
  {fileName:'demo',filePath:'archive.md',lineNumber:2,content:'- [ ] AlphaTwo',description:'AlphaTwo',completed:false,priority:'high',tags:['ops']},
  {fileName:'demo',filePath:'loose.md',lineNumber:3,content:'- [ ] Beta',description:'Beta',completed:false,priority:'normal'},
 ];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{mobile:{sort:'2'}}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const type=async(value:string)=>{const input=host.querySelector<HTMLInputElement>('.gc-mobile__search-input')!; await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true}));});};
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-label')).toBe('排序');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-pressed')).toBe('true');
  await click('[data-title-action=search]');
  await type('alpha');
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  await act(async()=>host.querySelector<HTMLElement>('.gc-mobile__row')!.click());
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);

  await click('[data-title-action=filter]');
  const popover=()=>host.querySelector<HTMLElement>('[data-popover=filter]')!;
  expect(popover().textContent).toContain('2 项');
  await click('[data-filter-trigger=tag]');
  await click('[data-filter-option="tag"][data-value="design"]');
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(popover().textContent).toContain('1 项');
  await click('[data-filter-reset]');
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  expect(popover().textContent).toContain('2 项');
  expect(host.querySelector('[data-title-action=filter]')?.getAttribute('aria-pressed')).toBe('false');
  expect(useCalendarStore.getState().listPrefs.mobile.sort).toBe('2');
  expect(useCalendarStore.getState().listPrefs.mobile.sortRules).toBeUndefined();
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-label')).toBe('排序');
  expect(host.querySelector('[data-title-action=sort]')?.getAttribute('aria-pressed')).toBe('true');
  expect(host.querySelector('[data-title-action=search]')?.getAttribute('aria-pressed')).toBe('true');
  await click('[data-title-action=search]');
  expect(host.querySelector<HTMLInputElement>('.gc-mobile__search-input')?.value).toBe('alpha');
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile tree search temporarily reveals ancestors and shows an empty state without changing collapse prefs',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const parent:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal',tid:'parent'};
 const child:GCTask={...parent,description:'Research',filePath:'R.md',tid:'child',parentTid:'parent'};
 const rootTask:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:3,content:'- [ ] Root',description:'Root',completed:false,priority:'normal',tid:'root'};
 useCalendarStore.setState({tasksReady:true,viewType:'task',listPrefs:{mobile:{flat:false,collapsed:[]}}});
 useCalendarStore.getState().setTasks([parent,child,rootTask]);
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const type=async(value:string)=>{const input=host.querySelector<HTMLInputElement>('.gc-mobile__search-input')!; await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true}));});};
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Plan','Research','Root']);
  await click('[data-title-action=search]');
  await type('research');
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Plan','Research']);
  expect(host.querySelector('.gc-tree-mobile__compact-context')).toBeTruthy();
  expect(host.querySelector('mark')?.textContent?.toLowerCase()).toBe('research');
  expect(useCalendarStore.getState().listPrefs.mobile?.collapsed).toEqual([]);
  await type('missing');
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(0);
  expect(host.textContent).toContain('没有匹配的任务');
  await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  expect(Array.from(host.querySelectorAll('.gc-mobile__text > span'),n=>n.textContent)).toEqual(['Plan','Research','Root']);
  expect(useCalendarStore.getState().listPrefs.mobile?.collapsed).toEqual([]);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});


test('mobile title-row list mode toggle closes an open filter layer',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const treePlugin={...plugin,settings:{...plugin.settings,enableTaskHierarchy:true}};
 const task:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Alpha',description:'Alpha',completed:false,priority:'normal'};
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks:[task],listPrefs:{mobile:{flat:false}}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:treePlugin},createElement(MobileWorkspace))));
  await click('[data-title-action=filter]');
  expect(host.querySelector('[data-popover=filter]')).toBeTruthy();
  await click('[data-title-action=list-mode]');
  expect(host.querySelector('[data-popover=filter]')).toBeNull();
  expect(useCalendarStore.getState().listPrefs.mobile.flat).toBe(true);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});
test('mobile search respects reduced motion by skipping the collapse ring',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const tasks:GCTask[]=[{fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Alpha',description:'Alpha',completed:false,priority:'normal'}];
 useCalendarStore.setState({tasksReady:true,viewType:'task',tasks,listPrefs:{}});
 const click=async(selector:string)=>act(async()=>{const el=host.querySelector<HTMLElement>(selector); if(!el)throw new Error('missing '+selector); el.click();});
 const type=async(value:string)=>{const input=host.querySelector<HTMLInputElement>('.gc-mobile__search-input')!; await act(async()=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,value); input.dispatchEvent(new Event('input',{bubbles:true}));});};
 Object.assign(window,{matchMedia:()=>({matches:true,addListener(){},removeListener(){}})});
 try{
  await act(async()=>root.render(createElement(PluginContext.Provider,{value:plugin},createElement(MobileWorkspace))));
  await click('[data-title-action=search]');
  await type('alpha');
  await act(async()=>host.querySelector<HTMLElement>('.gc-mobile__row')!.click());
  expect(host.querySelector('.gc-mobile__search-input')).toBeNull();
  expect(host.querySelector('.gc-mobile__search-collapse')).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('[data-title-action=search]'));
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
 }finally{act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});}
});

test('mobile agenda delegates vertical panning and momentum to native scrolling',async()=>{
 const date=getTodayInTimezone();
 const tasks:GCTask[]=Array.from({length:50},(_,i)=>({fileName:'demo',filePath:'demo.md',lineNumber:i+1,content:'- [ ] Task '+i,description:'Task '+i,completed:false,dueDate:date,priority:'normal'}));
 Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
 const {host,root,track,page,capture}=await renderMobileAgenda(tasks,date);
 try{
  page.scrollTop=120;
  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{clientX:160,clientY:260}));
   track.dispatchEvent(mobilePointer('pointermove',{clientX:160,clientY:140}));
   track.dispatchEvent(mobilePointer('pointerup',{clientX:160,clientY:140}));
  });
  expect(page.scrollTop).toBe(120);
  expect(capture).not.toHaveBeenCalled();
  expect(host.querySelector('.gc-mobile__handle')?.getAttribute('aria-expanded')).toBe('false');
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile agenda only intercepts touch panning for edge calendar folding',async()=>{
 const date=getTodayInTimezone();
 const tasks:GCTask[]=Array.from({length:50},(_,i)=>({fileName:'demo',filePath:'demo.md',lineNumber:i+1,content:'- [ ] Task '+i,description:'Task '+i,completed:false,dueDate:date,priority:'normal'}));
 Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
 const {host,root,track,page}=await renderMobileAgenda(tasks,date);
 const swipe=(x1:number,y1:number,x2:number,y2:number)=>{
  track.dispatchEvent(mobileTouch('touchstart',[{identifier:1,clientX:x1,clientY:y1}]));
  const move=mobileTouch('touchmove',[{identifier:1,clientX:x2,clientY:y2}]);
  track.dispatchEvent(move);
  return move;
 };
 try{
  page.scrollTop=0;
  const pullDown=swipe(160,200,160,260);
  expect(pullDown.defaultPrevented).toBe(true);
  expect(swipe(160,260,160,180).defaultPrevented).toBe(false);
  expect(swipe(160,200,60,202).defaultPrevented).toBe(false);
  expect(swipe(8,200,8,260).defaultPrevented).toBe(false);
  const multi=mobileTouch('touchmove',[{identifier:1,clientX:160,clientY:260},{identifier:2,clientX:180,clientY:260}]);
  track.dispatchEvent(mobileTouch('touchstart',[{identifier:1,clientX:160,clientY:200},{identifier:2,clientX:180,clientY:200}]));
  track.dispatchEvent(multi);
  expect(multi.defaultPrevented).toBe(false);
  page.scrollTop=120;
  expect(swipe(160,200,160,260).defaultPrevented).toBe(false);
  page.scrollTop=0;
  await act(async()=>host.querySelector<HTMLButtonElement>('.gc-mobile__handle')!.click());
  page.scrollTop=0;
  expect(swipe(160,260,160,180).defaultPrevented).toBe(true);
  expect(swipe(160,200,160,260).defaultPrevented).toBe(false);
 }finally{act(()=>root.unmount());host.remove();}
});
test('mobile agenda preserves horizontal swipe, cross-day scroll positions and gesture cancellation',async()=>{
 const date=getTodayInTimezone();
 const tasks:GCTask[]=Array.from({length:50},(_,i)=>({fileName:'demo',filePath:'demo.md',lineNumber:i+1,content:'- [ ] Task '+i,description:'Task '+i,completed:false,dueDate:date,priority:'normal'}));
 Object.defineProperty(window,'innerWidth',{configurable:true,value:390});
 const originalMatchMedia=window.matchMedia;
 Object.assign(window,{matchMedia:()=>({matches:true,addListener(){},removeListener(){}})});
 const {host,root,track,page}=await renderMobileAgenda(tasks,date);
 try{
  page.scrollTop=123;
  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{clientX:300,clientY:200}));
   track.dispatchEvent(mobilePointer('pointermove',{clientX:120,clientY:202}));
   track.dispatchEvent(mobilePointer('pointerup',{clientX:120,clientY:202}));
  });
  expect(useCalendarStore.getState().currentDate.toDateString()).not.toBe(date.toDateString());
  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{clientX:100,clientY:200}));
   track.dispatchEvent(mobilePointer('pointermove',{clientX:280,clientY:202}));
   track.dispatchEvent(mobilePointer('pointerup',{clientX:280,clientY:202}));
  });
  expect(useCalendarStore.getState().currentDate.toDateString()).toBe(date.toDateString());
  expect(page.scrollTop).toBe(123);
  page.scrollTop=0;

  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{pointerId:2,clientX:160,clientY:200}));
   track.dispatchEvent(mobilePointer('pointermove',{pointerId:2,clientX:160,clientY:300}));
   track.dispatchEvent(mobilePointer('pointerup',{pointerId:2,clientX:160,clientY:300}));
  });
  expect(host.querySelector('.gc-mobile__handle')?.getAttribute('aria-expanded')).toBe('true');
  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{pointerId:3,clientX:160,clientY:300}));
   track.dispatchEvent(mobilePointer('pointermove',{pointerId:3,clientX:160,clientY:160}));
   track.dispatchEvent(mobilePointer('pointerup',{pointerId:3,clientX:160,clientY:160}));
  });
  expect(host.querySelector('.gc-mobile__handle')?.getAttribute('aria-expanded')).toBe('false');

  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{pointerId:4,clientX:160,clientY:200}));
   track.dispatchEvent(mobilePointer('pointermove',{pointerId:4,clientX:160,clientY:300}));
   track.dispatchEvent(mobilePointer('pointercancel',{pointerId:4,clientX:160,clientY:300}));
  });
  expect(host.querySelector('.gc-mobile__handle')?.getAttribute('aria-expanded')).toBe('false');
  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{pointerId:5,clientX:160,clientY:200}));
   track.dispatchEvent(mobilePointer('pointermove',{pointerId:5,clientX:160,clientY:300}));
   track.dispatchEvent(mobilePointer('pointerdown',{pointerId:6,clientX:180,clientY:250,isPrimary:false}));
   track.dispatchEvent(mobilePointer('pointerup',{pointerId:5,clientX:160,clientY:300}));
  });
  expect(host.querySelector('.gc-mobile__handle')?.getAttribute('aria-expanded')).toBe('false');
  await act(async()=>{
   track.dispatchEvent(mobilePointer('pointerdown',{pointerId:7,clientX:8,clientY:200}));
   track.dispatchEvent(mobilePointer('pointermove',{pointerId:7,clientX:8,clientY:300}));
   track.dispatchEvent(mobilePointer('pointerup',{pointerId:7,clientX:8,clientY:300}));
  });
  expect(host.querySelector('.gc-mobile__handle')?.getAttribute('aria-expanded')).toBe('false');
 }finally{
  Object.assign(window,{matchMedia:originalMatchMedia});
  act(()=>root.unmount());host.remove();
 }
});

test('mobile agenda styles allow native vertical scrolling and momentum',()=>{
 const css=readFileSync('src/styles/components/mobile.css','utf8');
 const rules=(selector:string)=>[...css.matchAll(new RegExp(selector.replace(/\./g,'\\.')+'[^{]*\\{([^}]*)\\}','g'))].map(match=>match[1]).join(';');
 const page=rules('.gc-mobile__page'),track=rules('.gc-mobile__track');
 expect(page).toMatch(/overflow-y:\s*auto/);
 expect(page).toMatch(/overscroll-behavior:\s*contain/);
 expect(page).toMatch(/touch-action:\s*pan-y/);
 expect(page).not.toMatch(/touch-action:\s*none/);
 expect(track).toMatch(/touch-action:\s*pan-y/);
});

test('phone main workspace opts into compact rows while tablet and phone sidebar keep the shared row', async () => {
 const host = document.body.createDiv(), root = createRoot(host);
 const now = getTodayInTimezone();
 const task: GCTask = { fileName: 'demo', filePath: 'demo.md', lineNumber: 1, content: '- [ ] Plan', description: 'Plan', completed: false, dueDate: now, priority: 'normal' };
 useCalendarStore.setState({ tasksReady: true, currentDate: now, tasks: [task], viewType: 'day' });
 try {
  Object.assign(Platform, { isMobile: true, isPhone: true });
  await act(async () => root.render(createElement(PluginContext.Provider, { value: plugin },
   createElement(MobileWorkspace), createElement(MobileWorkspace, { sidebar: true }))));
  const roots = host.querySelectorAll<HTMLElement>('.gc-mobile__root');
  expect(roots[0].dataset.compactRows).toBe('true');
  expect(roots[1].dataset.compactRows).toBe('false');
  const mainRow = roots[0].querySelector<HTMLElement>('.gc-mobile__row')!;
  const sideRow = roots[1].querySelector<HTMLElement>('.gc-mobile__row')!;
  expect(mainRow.dataset.compactRow).toBe('true');
  expect(sideRow.hasAttribute('data-compact-row')).toBe(false);
  act(() => root.unmount());
  const tabletHost = document.body.createDiv();
  const tabletRoot = createRoot(tabletHost);
  Object.assign(Platform, { isMobile: true, isPhone: false });
  try {
   await act(async () => tabletRoot.render(createElement(PluginContext.Provider, { value: plugin }, createElement(MobileWorkspace))));
   const tablet = tabletHost.querySelector<HTMLElement>('.gc-mobile__root')!;
   expect(tablet.dataset.compactRows).toBe('false');
   expect(tabletHost.querySelector('.gc-mobile__row')!.hasAttribute('data-compact-row')).toBe(false);
  } finally { act(() => tabletRoot.unmount()); tabletHost.remove(); }
 } finally { act(() => root.unmount()); host.remove(); }
});
test('phone task library renders compact zero-indent rows with branch controls at the row tail', async () => {
 const host = document.body.createDiv(), root = createRoot(host);
 const treePlugin = { ...plugin, settings: { ...plugin.settings, enableTaskHierarchy: true } };
 const parent: GCTask = { fileName: 'demo', filePath: 'demo.md', lineNumber: 1, content: '- [ ] Plan', description: 'Plan', completed: false, priority: 'normal', tid: 'parent' };
 const child: GCTask = { ...parent, fileName: 'research', filePath: 'research.md', description: 'Research', tid: 'child', parentTid: 'parent' };
 const grandchild: GCTask = { ...parent, fileName: 'report', filePath: 'research/report.md', description: 'Report', tid: 'grandchild', parentTid: 'child' };
 useCalendarStore.setState({ tasksReady: true, viewType: 'task' });
 useCalendarStore.getState().setTasks([grandchild, child, parent]);
 try {
  Object.assign(Platform, { isMobile: true, isPhone: true });
  await act(async () => root.render(createElement(PluginContext.Provider, { value: treePlugin }, createElement(MobileWorkspace))));
  const rows = () => Array.from(host.querySelectorAll('.gc-mobile__text > span'), s => s.textContent);
  const entries = () => Array.from(host.querySelectorAll<HTMLElement>('.gc-tree-entry'));
  expect(rows()).toEqual(['Plan', 'Research', 'Report']);
  expect(entries().every(entry => entry.dataset.compactTree === 'true')).toBe(true);
  for (const entry of entries()) {
   expect(Array.from(entry.children).some(el => el.classList.contains('gc-tree-line'))).toBe(false);
   expect(entry.querySelector('.gc-tree-slot')).toBeNull();
   expect(entry.querySelector('.gc-tree-info')).toBeNull();
  }
  const parentRow = entries()[0].querySelector<HTMLElement>('.gc-mobile__row')!;
  const childRow = entries()[1].querySelector<HTMLElement>('.gc-mobile__row')!;
  const grandchildRow = entries()[2].querySelector<HTMLElement>('.gc-mobile__row')!;
  expect(parentRow.querySelector('.gc-tree-arrow')).toBeTruthy();
  const arrow = parentRow.querySelector<HTMLButtonElement>('.gc-tree-arrow')!;
  expect(parentRow.lastElementChild).toBe(arrow);
  expect(childRow.querySelector('.gc-tree-arrow')).toBeTruthy();
  expect(childRow.lastElementChild).toBe(childRow.querySelector('.gc-tree-arrow'));
  expect(grandchildRow.querySelector('.gc-tree-arrow')).toBeNull();
  expect(parentRow.querySelector('[data-tree-stats]')?.textContent).toBe('0/1');
  expect(parentRow.querySelector('.gc-mobile__text small')?.textContent).toContain('0/1');
  expect(childRow.querySelector('.gc-mobile__text small')?.textContent ?? '').not.toContain('research.md');
  expect(childRow.querySelector('[data-tree-source]')).toBeNull();
  expect(entries()[0].hasAttribute('data-parent')).toBe(true);

  const down = Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'touch', clientX: 8, clientY: 9 });
  jest.useFakeTimers();
  try {
   const currentArrow = () => host.querySelector<HTMLButtonElement>('.gc-tree-arrow')!;
   act(() => { currentArrow().dispatchEvent(down); jest.advanceTimersByTime(600); });
   const menu = host.querySelector('.gc-tree-actions');
   expect(menu?.textContent).toContain('Plan · demo.md');
   expect(menu?.textContent).toContain('展开分支');
   expect(menu?.textContent).toContain('折叠分支');
   expect(document.querySelector('.gc-context-menu')).toBeNull();
   act(() => currentArrow().click());
   expect(rows()).toEqual(['Plan', 'Research', 'Report']);
  } finally { jest.useRealTimers(); }
  await act(async () => host.querySelector<HTMLButtonElement>('.gc-tree-arrow')!.click());
  expect(rows()).toEqual(['Plan']);
  await act(async () => host.querySelector<HTMLButtonElement>('.gc-tree-arrow')!.click());
  expect(rows()).toEqual(['Plan', 'Research', 'Report']);
 } finally { act(() => root.unmount()); host.remove(); }
});
test('mobile tree long press ignores unrelated pointers, cancels on multi-touch, and recovers after pointercancel', async () => {
 const { host, root, rows, arrow } = await renderMobileTree();
 jest.useFakeTimers();
 try {
  const currentArrow = () => arrow()!;
  act(() => {
   currentArrow().dispatchEvent(touchPointer('pointerdown', 1));
   currentArrow().dispatchEvent(touchPointer('pointermove', 2, 100, 100));
   currentArrow().dispatchEvent(touchPointer('pointerup', 2));
   currentArrow().dispatchEvent(touchPointer('pointercancel', 2));
   jest.advanceTimersByTime(600);
  });
  expect(host.querySelector('.gc-tree-actions')).toBeTruthy();
  act(() => { currentArrow().dispatchEvent(touchPointer('pointercancel', 2)); });
  expect(host.querySelector('.gc-tree-actions')).toBeTruthy();
  act(() => currentArrow().click());
  expect(rows()).toEqual(['Plan', 'Research', 'Report']);
  act(() => { document.body.dispatchEvent(touchPointer('pointerdown', 99, 1, 1)); });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();

  act(() => {
   currentArrow().dispatchEvent(touchPointer('pointerdown', 3));
   jest.advanceTimersByTime(600);
  });
  expect(host.querySelector('.gc-tree-actions')).toBeTruthy();
  act(() => { currentArrow().dispatchEvent(touchPointer('pointercancel', 3)); });
  act(() => currentArrow().click());
  expect(rows()).toEqual(['Plan']);
  act(() => currentArrow().click());
  expect(rows()).toEqual(['Plan', 'Research', 'Report']);

  act(() => {
   currentArrow().dispatchEvent(touchPointer('pointerdown', 4));
   currentArrow().dispatchEvent(touchPointer('pointerdown', 5));
   jest.advanceTimersByTime(700);
  });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();
  act(() => { currentArrow().dispatchEvent(touchPointer('pointerup', 4)); });
  act(() => { currentArrow().dispatchEvent(touchPointer('pointerup', 5)); });

  act(() => {
   currentArrow().dispatchEvent(touchPointer('pointerdown', 6));
   currentArrow().dispatchEvent(touchPointer('pointermove', 6, 21, 10));
   jest.advanceTimersByTime(700);
  });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('mobile tree menu resets on resize and orientation change without swallowing the next click', async () => {
 const { host, root, rows, arrow } = await renderMobileTree();
 jest.useFakeTimers();
 try {
  const currentArrow = () => arrow()!;
  act(() => {
   currentArrow().dispatchEvent(touchPointer('pointerdown', 11));
   jest.advanceTimersByTime(600);
  });
  expect(host.querySelector('.gc-tree-actions')).toBeTruthy();
  act(() => { window.dispatchEvent(new Event('resize')); });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();
  act(() => currentArrow().click());
  expect(rows()).toEqual(['Plan']);
  act(() => currentArrow().click());
  expect(rows()).toEqual(['Plan', 'Research', 'Report']);

  act(() => {
   currentArrow().dispatchEvent(touchPointer('pointerdown', 12));
   currentArrow().dispatchEvent(touchPointer('pointerdown', 13));
   currentArrow().dispatchEvent(touchPointer('pointerup', 12));
   currentArrow().dispatchEvent(touchPointer('pointerup', 13));
  });
  act(() => { currentArrow().dispatchEvent(touchPointer('pointerdown', 14)); });
  act(() => { window.dispatchEvent(new Event('orientationchange')); });
  act(() => { jest.advanceTimersByTime(700); });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();
  act(() => currentArrow().click());
  expect(rows()).toEqual(['Plan']);
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('mobile tree menu isolates touch gestures from the row sheet and closes from outside or Escape', async () => {
 const { host, root, rows, arrow } = await renderMobileTree();
 const openMenu = () => { act(() => { arrow()!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 9 })); }); };
 const menuButton = (text: string) => Array.from(host.querySelectorAll<HTMLButtonElement>('.gc-tree-actions button')).find(button => button.textContent?.includes(text))!;
 jest.useFakeTimers();
 try {
  openMenu();
  expect(host.querySelector('.gc-tree-actions')).toBeTruthy();
  act(() => {
   menuButton('折叠分支').dispatchEvent(touchPointer('pointerdown', 21));
   jest.advanceTimersByTime(600);
  });
  expect(document.querySelector('.gc-context-menu')).toBeNull();
  act(() => { menuButton('折叠分支').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); });
  expect(document.querySelector('.gc-context-menu')).toBeNull();

  act(() => menuButton('折叠分支').click());
  expect(rows()).toEqual(['Plan']);
  expect(host.querySelector('.gc-tree-actions')).toBeNull();
  openMenu();
  act(() => menuButton('展开分支').click());
  expect(rows()).toEqual(['Plan', 'Research', 'Report']);
  expect(host.querySelector('.gc-tree-actions')).toBeNull();

  openMenu();
  act(() => { document.body.dispatchEvent(touchPointer('pointerdown', 22, 1, 1)); });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();

  openMenu();
  expect(host.querySelector('.gc-tree-actions')?.textContent).toContain('Plan · demo.md');
  act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(host.querySelector('.gc-tree-actions')).toBeNull();
  expect(document.activeElement).toBe(arrow());
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('compact mobile rows stay single-line without metadata and add a detail line when dated', async () => {
 const host = document.body.createDiv(), root = createRoot(host);
 const now = getTodayInTimezone();
 const plain: GCTask = { fileName: 'demo', filePath: 'demo.md', lineNumber: 1, content: '- [ ] Plain', description: 'Plain', completed: false, priority: 'normal' };
 const timed: GCTask = { ...plain, description: 'Timed', dueDate: now, datePrecision: { dueDate: 'time' } };
 try {
  await act(async () => root.render(createElement(PluginContext.Provider, { value: plugin },
   createElement('div', { className: 'gc-mobile__root', 'data-compact-rows': 'true' },
    createElement(MobileRow, { task: plain, compact: true }),
    createElement(MobileRow, { task: timed, date: now, compact: true })))));
  const rows = host.querySelectorAll<HTMLElement>('.gc-mobile__row');
  expect(rows).toHaveLength(2);
  expect(rows[0].dataset.compactRow).toBe('true');
  expect(rows[0].querySelector('small')).toBeNull();
  expect(rows[1].querySelector('small')?.textContent).toContain('00:00');
 } finally { act(() => root.unmount()); host.remove(); }
});
test('mobile row metadata identifies the displayed date and each timed field in both row layouts', async () => {
 const host = document.body.createDiv(), root = createRoot(host);
 const plain: GCTask = { fileName:'demo', filePath:'demo.md', lineNumber:1, content:'- [ ] Plan', description:'Plan', completed:false, priority:'normal' };
 const startDate = new Date(2026, 11, 20, 9);
 const scheduledDate = new Date(2026, 11, 21, 12);
 const dueDate = new Date(2027, 0, 2, 17);
 const render = async (fields: Partial<GCTask>, date?: Date, compact = true) => {
  await act(async () => root.render(createElement(PluginContext.Provider, { value: plugin },
   createElement(MobileRow, { task: { ...plain, ...fields }, date, compact }))));
  return Array.from(host.querySelectorAll('.gc-mobile__text small time'), item => [
   item.querySelector('[data-icon]')?.getAttribute('data-icon'),
   item.querySelector('[role=img]')?.getAttribute('aria-label'),
   item.textContent,
  ]);
 };
 try {
  expect(await render({ startDate })).toEqual([['play-circle', '开始', '2026-12-20']]);
  expect(await render({ startDate, scheduledDate })).toEqual([['calendar-clock', '计划', '2026-12-21']]);
  expect(await render({ startDate, scheduledDate, dueDate })).toEqual([['calendar-check', '截止', '2027-01-02']]);
  const mixed: Partial<GCTask> = { scheduledDate, dueDate, datePrecision: { scheduledDate: 'time' } };
  expect(await render(mixed, undefined, false)).toEqual([['calendar-check', '截止', '2027-01-02'], ['calendar-clock', '计划', '2026-12-21 12:00']]);
  expect(await render(mixed, scheduledDate, false)).toEqual([['calendar-clock', '计划', '12:00']]);
  expect(await render(mixed, dueDate, false)).toEqual([]);
  expect(host.querySelector('.gc-mobile__text small')).toBeNull();
  await initializeI18n('en');
  expect(await render({ startDate, dueDate: new Date(2026, 11, 20, 17), datePrecision: { startDate:'time', dueDate:'time' } }, startDate))
   .toEqual([['play-circle', 'Start', '09:00'], ['calendar-check', 'Due', '17:00']]);
  expect(host.querySelector('small')?.textContent).toContain('09:00 – 17:00');
  expect(await render({ startDate, dueDate, datePrecision: { startDate:'time', dueDate:'time' } }))
   .toEqual([['calendar-check', 'Due', '2027-01-02 17:00'], ['play-circle', 'Start', '2026-12-20 09:00']]);
  expect(await render({ dueDate, datePrecision:{dueDate:'time'} })).toEqual([['calendar-check','Due','2027-01-02 17:00']]);
  expect(await render({ repeat:'every day' })).toEqual([]);
  expect(host.querySelector('.gc-mobile__text small [data-icon=repeat]')).toBeTruthy();
 } finally { act(() => root.unmount()); host.remove(); }
});

test('compact row CSS is scoped to the phone workspace and overrides legacy height and indentation', () => {
 const css = readFileSync('src/styles/components/mobile.css', 'utf8');
 expect(css).toContain('.gc-mobile__root .gc-mobile__row {\n flex-wrap:wrap;');
 expect(css).toMatch(/\.gc-mobile__root\[data-compact-rows=true\]\s+\.gc-mobile__row\s*\{[^}]*min-height:\s*44px[^}]*flex-wrap:\s*nowrap/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-compact-rows=true\]\s+\.gc-mobile__row\s*>\s*button:not\(\.gc-mobile__text,\s*\.gc-mobile__reveal\)\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px[^}]*padding:\s*0/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-compact-rows=true\]\s+\.gc-tree-mobile--compact\s+\.gc-tree-entry\s*\{[^}]*padding-block:\s*0/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-compact-rows=true\]\s+\.gc-tree-mobile--compact\s+\.gc-tree-entry\s*\{[^}]*--tree-indent:\s*0px/s);
 expect(css).toContain('.gc-mobile__root[data-compact-rows=true] .gc-mobile__row .gc-tree-arrow');
});

function listRow(task: GCTask, overrides: Partial<import('../src/ui/utils/listProjection').ListRow> = {}): import('../src/ui/utils/listProjection').ListRow {
 return {
  task,
  key: task.stableId ?? task.filePath + ':' + task.lineNumber,
  id: task.tid ?? task.filePath + ':' + task.lineNumber,
  depth: 0,
  index: 0,
  context: false,
  warning: false,
  preview: false,
  hidden: 0,
  branch: false,
  last: true,
  ...overrides,
 };
}
test('mobile compact row omits source filenames while preserving inline status and reveal controls', async () => {
 const host = document.body.createDiv(), root = createRoot(host);
 const parentTask: GCTask = { fileName: 'demo', filePath: 'demo.md', lineNumber: 1, content: '- [ ] Parent', description: 'Parent', completed: false, priority: 'normal', tid: 'parent' };
 const childTask: GCTask = { ...parentTask, fileName: 'research', filePath: 'research.md', lineNumber: 2, description: 'Child', tid: 'child', parentTid: 'parent' };
 const parentRow = listRow(parentTask, { branch: true, hidden: 3 });
 const childRow = listRow(childTask, { depth: 1, parent: parentRow });
 const firstClick = jest.fn(), reveal = jest.fn();
 try {
  await act(async () => root.render(createElement(PluginContext.Provider, { value: plugin },
   createElement('div', { className: 'gc-mobile__root', 'data-compact-rows': 'true' },
    createElement(MobileRow, {
     task: childTask,
     row: childRow,
     compact: true,
     query: 'research',
     searchHit: 'Child',
     relationWarning: true,
     progress: { leafDone: 0, leafTotal: 1 },
    }),
    createElement(MobileRow, {
     task: parentTask,
     row: parentRow,
     compact: true,
     hiddenCount: 3,
     onRevealHidden: reveal,
    })))));
  const rows = host.querySelectorAll<HTMLElement>('.gc-mobile__row');
  const small = rows[0].querySelector('small')!;
  expect(small.textContent).toContain('0/1');
  expect(small.textContent).toContain('Child');
  expect(small.textContent).not.toContain('research.md');
  expect(rows[0].querySelector('[data-tree-source]')).toBeNull();
  const warning = rows[0].querySelector<HTMLElement>('[role=img]')!;
  expect(warning.getAttribute('aria-label')).toBeTruthy();
  expect(warning.hasAttribute('title')).toBe(false);
  expect(small.querySelector('mark')?.textContent).toBe('Child');
  rows[0].querySelector<HTMLElement>('.gc-mobile__text')!.addEventListener('click', firstClick);
  const revealButton = rows[1].querySelector<HTMLButtonElement>('.gc-mobile__reveal')!;
  expect(revealButton.textContent).toBe('+3');
  expect(revealButton.closest('.gc-mobile__status')).toBeNull();
  expect(rows[1].querySelector('.gc-mobile__text small')).toBeNull();
  await act(async () => revealButton.click());
  expect(reveal).toHaveBeenCalledTimes(1);
  expect(firstClick).not.toHaveBeenCalled();
 } finally { act(() => root.unmount()); host.remove(); }
});
test('mobile compact row shows only date/time metadata and no source filename for path searches', async () => {
 const host = document.body.createDiv(), root = createRoot(host);
 const now = getTodayInTimezone();
 const task: GCTask = { fileName: 'research', filePath: 'folder/research.md', lineNumber: 1, content: '- [ ] Alpha', description: 'Alpha', completed: false, priority: 'normal', dueDate: now, datePrecision: { dueDate: 'time' } };
 try {
  await act(async () => root.render(createElement(PluginContext.Provider, { value: plugin },
   createElement('div', { className: 'gc-mobile__root', 'data-compact-rows': 'true' },
    createElement(MobileRow, { task, compact: true, query: 'research' })))));
  const row = host.querySelector<HTMLElement>('.gc-mobile__row')!;
  expect(row.querySelector('small')?.textContent).toContain('00:00');
  expect(row.textContent).not.toContain('research.md');
  expect(row.querySelector('mark')).toBeNull();
 } finally { act(() => root.unmount()); host.remove(); }
});

function completionTask(i: number, overrides: Partial<GCTask> = {}): GCTask {
 return {
  fileName: 'demo',
  filePath: 'demo.md',
  lineNumber: i,
  content: '- [ ] Task ' + i,
  description: 'Task ' + i,
  completed: false,
  priority: 'normal',
  ...overrides,
 };
}
function completionPluginFor(current: () => GCTask[]) {
 const taskCache = {
  refreshFile: jest.fn().mockResolvedValue(undefined),
  getAllTasks: () => current(),
  initialize: jest.fn().mockResolvedValue(undefined),
  onUpdate: jest.fn(),
  offUpdate: jest.fn(),
 };
 return { ...plugin, taskCache } as IPluginContext;
}
function completeInCache(current: GCTask[], task: GCTask, completed: boolean): GCTask[] {
 return current.map(candidate =>
  candidate.filePath === task.filePath && candidate.lineNumber === task.lineNumber
   ? { ...candidate, completed }
   : candidate,
 );
}
async function renderCompletionWorkspace(provider: IPluginContext, sidebar = false) {
 const host = document.body.createDiv(), root = createRoot(host);
 await act(async () => root.render(createElement(PluginContext.Provider, { value: provider }, createElement(MobileWorkspace, { sidebar }))));
 return { host, root };
}
function rowContaining(host: HTMLElement, text: string) {
 return Array.from(host.querySelectorAll<HTMLElement>('.gc-mobile__row')).find(row => row.textContent?.includes(text))!;
}
async function clickRowToggle(row: HTMLElement) {
 const button = row.querySelector<HTMLButtonElement>('button')!;
 await act(async () => { button.click(); });
}
async function openLibraryTab(host: HTMLElement, tab: string) {
 await act(async () => host.querySelector<HTMLButtonElement>('[data-title-action=filter]')!.click());
 await act(async () => host.querySelector<HTMLButtonElement>('[data-filter-trigger=status]')!.click());
 await act(async () => host.querySelector<HTMLButtonElement>('[data-filter-option="status"][data-value="' + tab + '"]')!.click());
 await act(async () => host.querySelector<HTMLButtonElement>('[data-title-action=filter]')!.click());
}

test('Done list switches its visible date and order when replacing Due Date with Completion Date', async () => {
 await initializeI18n('en');
 const tasks=[
  completionTask(1,{completed:true,dueDate:new Date(2026,0,1),completionDate:new Date(2026,1,2)}),
  completionTask(2,{completed:true,dueDate:new Date(2026,0,2),completionDate:new Date(2026,1,1)}),
  completionTask(3,{completed:true,dueDate:new Date(2025,11,31)}),
  completionTask(4),
 ];
 useCalendarStore.setState({tasksReady:true,tasks,viewType:'task',listPrefs:{}});
 const {host,root}=await renderCompletionWorkspace(completionPluginFor(()=>tasks));
 const click=async(selector:string)=>act(async()=>host.querySelector<HTMLButtonElement>(selector)!.click());
 const dates=()=>Array.from(host.querySelectorAll('.gc-mobile__row time:first-of-type'),el=>el.textContent);
 try {
  await openLibraryTab(host,'done');
  await click('[data-title-action=sort]');
  await click('[data-sort-add]');
  expect(dates()).toEqual(['2025-12-31','2026-01-01','2026-01-02']);
  await click('[data-sort-field-trigger="0"]');
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-menu-key=createdDate]')!.click());
  expect(Array.from(document.querySelectorAll('[data-sort-field-option]'),el=>el.textContent)).toEqual(
   expect.arrayContaining(['Due date','Start date','Scheduled date','Creation date','Completion date']));
  await act(async()=>document.querySelector<HTMLButtonElement>('[data-sort-field-option="completionDate"]')!.click());
  expect(dates()).toEqual(['2026-02-01','2026-02-02']);
  expect(rowContaining(host,'Task 2').querySelector('time [data-icon="check-circle"]')).toBeTruthy();
  expect(rowContaining(host,'Task 3').textContent).toContain('No completion date');
  await click('[data-sort-direction="0"]');
  expect(dates()).toEqual(['2026-02-02','2026-02-01']);
 } finally { act(()=>root.unmount());host.remove();useCalendarStore.setState({listPrefs:{}});await initializeI18n('zh'); }
});

test.each([false,true])('Today collapses independently of Overdue and Done (sidebar=%s)',async sidebar=>{
 const date=getTodayInTimezone(), yesterday=new Date(date);
 yesterday.setDate(date.getDate()-1);
 const finished=new Date(date);
 finished.setHours(16,25);
 const tasks=[
  completionTask(1,{dueDate:date}),completionTask(2,{dueDate:yesterday}),
  completionTask(3,{completed:true,dueDate:yesterday,completionDate:finished,datePrecision:{completionDate:'time'}}),
  completionTask(4,{completed:true,dueDate:date,completionDate:yesterday}),
 ];
 useCalendarStore.setState({tasksReady:true,currentDate:date,tasks,viewType:'day',listPrefs:{}});
 const {host,root}=await renderCompletionWorkspace(completionPluginFor(()=>tasks),sidebar);
 try {
  const today=host.querySelector<HTMLButtonElement>('button.gc-mobile__progress')!;
  expect(today.textContent).toContain('1 / 2');
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-agenda-group="done"]')!.click());
  await act(async()=>today.click());
  expect(today.getAttribute('aria-expanded')).toBe('false');
  expect(rowContaining(host,'Task 1')).toBeUndefined();
  expect(rowContaining(host,'Task 2')).toBeTruthy();
  expect(rowContaining(host,'Task 3').querySelector('time')?.textContent).toBe('16:25');
  expect(rowContaining(host,'Task 4')).toBeUndefined();
  await act(async()=>today.click());
  expect(today.getAttribute('aria-expanded')).toBe('true');
  expect(rowContaining(host,'Task 1')).toBeTruthy();
 } finally { act(()=>root.unmount());host.remove(); }
});

test('phone calendar shows the check immediately, holds, then collapses the completed row before removal', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const tasks: GCTask[] = [completionTask(1, { description: 'Alpha', dueDate: date }), completionTask(2, { description: 'Beta', dueDate: date })];
 let current = tasks;
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  const alpha = rowContaining(host, 'Alpha');
  const toggle = alpha.querySelector<HTMLButtonElement>('button')!;
  await act(async () => { toggle.click(); });
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(alpha.dataset.done).toBe('true');
  expect(alpha.dataset.leaving).toBeUndefined();
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  expect(toggle.disabled).toBe(true);
  await act(async () => { jest.advanceTimersByTime(179); });
  expect(alpha.dataset.leaving).toBeUndefined();
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(alpha.dataset.leaving).toBe('true');
  // Phone calendar renders AgendaList rows: CSS collapses .gc-mobile__row-shell[data-leaving=true] (was :has()); AgendaList must write it in lockstep.
  expect(alpha.closest<HTMLElement>('.gc-mobile__row-shell')?.dataset.leaving).toBe('true');
  expect(alpha.isConnected).toBe(true);
  await act(async () => { jest.advanceTimersByTime(219); });
  expect(alpha.isConnected).toBe(true);
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(alpha.isConnected).toBe(false);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.querySelector('.gc-mobile__row')?.textContent).toContain('Beta');
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('mobile sidebar shows the check, holds, then collapses and removes the completed row', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const tasks: GCTask[] = [completionTask(1, { description: 'Alpha', dueDate: date }), completionTask(2, { description: 'Beta', dueDate: date })];
 let current = tasks;
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current), true);
 try {
  const workspace = host.querySelector<HTMLElement>('.gc-mobile__root')!;
  expect(workspace.dataset.sidebar).toBe('true');
  expect(workspace.dataset.compactRows).toBe('false');
  const alpha = rowContaining(host, 'Alpha');
  const toggle = alpha.querySelector<HTMLButtonElement>('button')!;
  expect(alpha.dataset.compactRow).toBeUndefined();
  expect(alpha.closest('.gc-mobile__row-shell')).not.toBeNull();
  await act(async () => { toggle.click(); });
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(alpha.dataset.done).toBe('true');
  expect(alpha.dataset.leaving).toBeUndefined();
  expect(toggle.getAttribute('aria-pressed')).toBe('true');
  expect(toggle.disabled).toBe(true);
  await act(async () => { jest.advanceTimersByTime(179); });
  expect(alpha.dataset.leaving).toBeUndefined();
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(alpha.dataset.leaving).toBe('true');
  // Sidebar: CSS collapses .gc-mobile__row-shell[data-leaving=true] (was :has()); AgendaList must write it in lockstep.
  expect(alpha.closest<HTMLElement>('.gc-mobile__row-shell')?.dataset.leaving).toBe('true');
  expect(alpha.isConnected).toBe(true);
  await act(async () => { jest.advanceTimersByTime(219); });
  expect(alpha.isConnected).toBe(true);
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(alpha.isConnected).toBe(false);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(rowContaining(host, 'Beta').dataset.leaving).toBeUndefined();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('mobile sidebar restores the unchecked row and notices once when completion fails', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Alpha', dueDate: date });
 updateCompletion.mockRejectedValueOnce(new Error('disk full'));
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => [task]), true);
 try {
  const row = rowContaining(host, 'Alpha');
  await clickRowToggle(row);
  expect(notice).toHaveBeenCalledTimes(1);
  expect(row.dataset.done).toBe('false');
  expect(row.dataset.leaving).toBeUndefined();
  expect(row.querySelector<HTMLButtonElement>('button')!.disabled).toBe(false);
  await act(async () => { jest.advanceTimersByTime(600); });
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(row.dataset.leaving).toBeUndefined();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('mobile sidebar adopts the completed state immediately under reduced motion', async () => {
 jest.useFakeTimers();
 const originalMatchMedia = window.matchMedia;
 Object.assign(window, { matchMedia: () => ({ matches: true, addListener() {}, removeListener() {} }) });
 const date = getTodayInTimezone();
 const tasks: GCTask[] = [completionTask(1, { description: 'Alpha', dueDate: date }), completionTask(2, { description: 'Beta', dueDate: date })];
 let current = tasks;
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current), true);
 try {
  const alpha = rowContaining(host, 'Alpha');
  await clickRowToggle(alpha);
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(alpha.isConnected).toBe(false);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.textContent).toContain('Beta');
 } finally {
  Object.assign(window, { matchMedia: originalMatchMedia });
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('navigating the mobile sidebar clears a pending completion exit', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const tasks: GCTask[] = [completionTask(1, { description: 'Alpha', dueDate: date }), completionTask(2, { description: 'Beta', dueDate: date })];
 let current = tasks;
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current), true);
 try {
  const alpha = rowContaining(host, 'Alpha');
  await clickRowToggle(alpha);
  expect(alpha.dataset.done).toBe('true');
  const top = host.querySelector<HTMLElement>('[data-sidebar-top]')!;
  await act(async () => top.querySelector<HTMLButtonElement>('button')!.click());
  const today = host.querySelector<HTMLButtonElement>('[data-today]')!;
  expect(today).not.toBeNull();
  await act(async () => today.click());
  expect(rowContaining(host, 'Beta')).toBeTruthy();
  expect(host.textContent).not.toContain('Alpha');
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(host.querySelectorAll('.gc-mobile__row[data-leaving=true]')).toHaveLength(0);
  expect(rowContaining(host, 'Beta').isConnected).toBe(true);
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone completion ignores duplicate taps while the write is in flight', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Alpha', dueDate: date });
 let current = [task];
 updateCompletion.mockImplementation(async (_app, target, completed) => {
  current = completeInCache(current, target, completed);
  return current[0];
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  const toggle = host.querySelector<HTMLButtonElement>('.gc-mobile__row button')!;
  await act(async () => { toggle.click(); toggle.click(); });
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(host.querySelector<HTMLElement>('.gc-mobile__row')!.dataset.done).toBe('true');
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone completion restores the unchecked row and notices once when the write fails', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Alpha', dueDate: date });
 updateCompletion.mockRejectedValueOnce(new Error('disk full'));
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => [task]));
 try {
  const row = host.querySelector<HTMLElement>('.gc-mobile__row')!;
  await clickRowToggle(row);
  expect(notice).toHaveBeenCalledTimes(1);
  expect(row.dataset.done).toBe('false');
  expect(row.dataset.leaving).toBeUndefined();
  expect(row.querySelector<HTMLButtonElement>('button')!.disabled).toBe(false);
  await act(async () => { jest.advanceTimersByTime(600); });
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(row.dataset.leaving).toBeUndefined();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone completion adopts the final state immediately under reduced motion', async () => {
 jest.useFakeTimers();
 const originalMatchMedia = window.matchMedia;
 Object.assign(window, { matchMedia: () => ({ matches: true, addListener() {}, removeListener() {} }) });
 const date = getTodayInTimezone();
 const tasks: GCTask[] = [completionTask(1, { description: 'Alpha', dueDate: date }), completionTask(2, { description: 'Beta', dueDate: date })];
 let current = tasks;
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  const alpha = rowContaining(host, 'Alpha');
  await clickRowToggle(alpha);
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(alpha.isConnected).toBe(false);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.textContent).toContain('Beta');
 } finally {
  Object.assign(window, { matchMedia: originalMatchMedia });
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone library all tab keeps the completed row without an exit animation', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Alpha' });
 let current = [task];
 updateCompletion.mockImplementation(async (_app, target, completed) => {
  current = completeInCache(current, target, completed);
  return current[0];
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'task', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  const row = host.querySelector<HTMLElement>('.gc-mobile__row')!;
  await clickRowToggle(row);
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(row.dataset.done).toBe('true');
  expect(row.dataset.leaving).toBeUndefined();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(row.isConnected).toBe(true);
  expect(row.dataset.done).toBe('true');
  expect(row.dataset.leaving).toBeUndefined();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone library unscheduled and late tabs play the exit animation before removing the row', async () => {
 jest.useFakeTimers();
 const today = getTodayInTimezone();
 const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
 const unscheduled = completionTask(1, { description: 'Unscheduled' });
 const late = completionTask(2, { description: 'Late', dueDate: yesterday });
 let current = [unscheduled, late];
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 for (const [tab, description, remaining] of [['incomplete', 'Unscheduled', 1], ['unscheduled', 'Unscheduled', 0], ['late', 'Late', 0]] as const) {
  current = [unscheduled, late];
  useCalendarStore.setState({ tasksReady: true, currentDate: today, tasks: [unscheduled, late], viewType: 'task', listPrefs: {} });
  const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
  try {
   await openLibraryTab(host, tab);
   const row = rowContaining(host, description);
   await clickRowToggle(row);
   expect(row.dataset.done).toBe('true');
   await act(async () => { jest.advanceTimersByTime(180); });
   expect(row.dataset.leaving).toBe('true');
   await act(async () => { jest.advanceTimersByTime(220); });
   expect(row.isConnected).toBe(false);
   expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(remaining);
  } finally {
   act(() => root.unmount());
   host.remove();
  }
 }
 jest.useRealTimers();
});
test('unchecking a done-tab task removes it immediately without a completion exit animation', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Done task', completed: true });
 let current = [task];
 updateCompletion.mockImplementation(async (_app, target, completed) => {
  current = completeInCache(current, target, completed);
  return current[0];
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'task', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  await openLibraryTab(host, 'done');
  const row = rowContaining(host, 'Done task');
  await clickRowToggle(row);
  expect(updateCompletion).toHaveBeenCalledTimes(1);
  expect(updateCompletion.mock.calls[0][2]).toBe(false);
  expect(row.isConnected).toBe(false);
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(0);
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('switching library tabs clears a pending completion exit so the completed row stays in all tasks', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Unscheduled' });
 let current = [task];
 updateCompletion.mockImplementation(async (_app, target, completed) => {
  current = completeInCache(current, target, completed);
  return current[0];
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'task', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  await openLibraryTab(host, 'unscheduled');
  const row = rowContaining(host, 'Unscheduled');
  await clickRowToggle(row);
  expect(row.dataset.done).toBe('true');
  expect(row.dataset.leaving).toBeUndefined();
  await openLibraryTab(host, 'all');
  const kept = rowContaining(host, 'Unscheduled');
  expect(kept.dataset.done).toBe('true');
  expect(kept.dataset.leaving).toBeUndefined();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(rowContaining(host, 'Unscheduled').isConnected).toBe(true);
  expect(rowContaining(host, 'Unscheduled').dataset.leaving).toBeUndefined();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('switching from calendar to task mode clears a pending completion exit', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Alpha', dueDate: date });
 let current = [task];
 updateCompletion.mockImplementation(async (_app, target, completed) => {
  current = completeInCache(current, target, completed);
  return current[0];
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [task], viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  const calendarRow = rowContaining(host, 'Alpha');
  await clickRowToggle(calendarRow);
  expect(calendarRow.dataset.done).toBe('true');
  expect(calendarRow.dataset.leaving).toBeUndefined();
  await act(async () => host.querySelector<HTMLButtonElement>('[data-title-action=mode]')!.click());
  expect(useCalendarStore.getState().viewType).toBe('task');
  const libraryRow = rowContaining(host, 'Alpha');
  expect(libraryRow.dataset.done).toBe('true');
  expect(libraryRow.dataset.leaving).toBeUndefined();
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(rowContaining(host, 'Alpha').isConnected).toBe(true);
  expect(rowContaining(host, 'Alpha').dataset.leaving).toBeUndefined();
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('a stale completion write completing after navigation does not republish tasks to the store', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
 const tasks: GCTask[] = [completionTask(1, { description: 'Alpha', dueDate: date })];
 let release: ((value: GCTask) => void) | undefined;
 updateCompletion.mockImplementationOnce(() => new Promise<GCTask>(resolve => { release = resolve; }));
 const notify = jest.fn();
 const originalNotify = useCalendarStore.getState().notifyTasksUpdated;
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'day', listPrefs: {}, notifyTasksUpdated: notify });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => [{ ...tasks[0], completed: true }]));
 try {
  const row = host.querySelector<HTMLElement>('.gc-mobile__row')!;
  await clickRowToggle(row);
  expect(row.dataset.done).toBe('true');
  await act(async () => { useCalendarStore.getState().setCurrentDate(next); });
  await act(async () => {
   release?.({ ...tasks[0], completed: true });
   await Promise.resolve();
   await Promise.resolve();
   await Promise.resolve();
  });
  expect(notify).not.toHaveBeenCalled();
  expect(useCalendarStore.getState().tasks).toBe(tasks);
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(0);
 } finally {
  useCalendarStore.setState({ notifyTasksUpdated: originalNotify });
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone recurring completion exits the source row while the next occurrence stays', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const source = completionTask(1, { description: 'Daily', dueDate: date, repeat: 'every day' });
 const next = completionTask(2, { description: 'Daily next', dueDate: date });
 let current = [source];
 completeRecurring.mockImplementation(async () => {
  current = [{ ...source, completed: true }, next];
  return current[0];
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks: [source], viewType: 'day', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  const row = rowContaining(host, 'Daily');
  await clickRowToggle(row);
  expect(completeRecurring).toHaveBeenCalledTimes(1);
  expect(updateCompletion).not.toHaveBeenCalled();
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(2);
  await act(async () => { jest.advanceTimersByTime(399); });
  expect(rowContaining(host, 'Daily').dataset.leaving).toBe('true');
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(host.querySelectorAll('.gc-mobile__row')).toHaveLength(1);
  expect(host.querySelector('.gc-mobile__row')?.textContent).toContain('Daily next');
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});
test('phone calendar opts out of Obsidian host edge swipes while keeping plugin horizontal day swipes', async () => {
 const originalMatchMedia = window.matchMedia;
 Object.assign(window, { matchMedia: () => ({ matches: true, addListener() {}, removeListener() {} }) });
 const date = getTodayInTimezone();
 const task = completionTask(1, { description: 'Alpha', dueDate: date });
 Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
 const { host, root, track } = await renderMobileAgenda([task], date);
 try {
  const calendar = host.querySelector<HTMLElement>('.gc-mobile__calendar')!;
  const page = host.querySelector<HTMLElement>('.gc-mobile__page')!;
  const row = host.querySelector<HTMLElement>('.gc-mobile__row')!;
  expect(calendar.getAttribute('data-ignore-swipe')).toBe('true');
  expect(track.getAttribute('data-ignore-swipe')).toBe('true');
  expect(row.closest('[data-ignore-swipe=true]')).toBe(track);
  expect(page.closest('[data-ignore-swipe=true]')).toBe(track);
  await act(async () => {
   track.dispatchEvent(mobilePointer('pointerdown', { clientX: 300, clientY: 200 }));
   track.dispatchEvent(mobilePointer('pointermove', { clientX: 120, clientY: 202 }));
   track.dispatchEvent(mobilePointer('pointerup', { clientX: 120, clientY: 202 }));
  });
  expect(useCalendarStore.getState().currentDate.toDateString()).not.toBe(date.toDateString());
 } finally {
  Object.assign(window, { matchMedia: originalMatchMedia });
  act(() => root.unmount());
  host.remove();
 }
});
test('completion motion CSS collapses compact rows and tree entries only under reduced-motion-safe transitions', () => {
 const css = readFileSync('src/styles/components/mobile.css', 'utf8');
 expect(css).toMatch(/\.gc-mobile__root\[data-compact-rows=true\] \.gc-mobile__row\[data-leaving=true\] \{[^}]*height:0;[^}]*min-height:0;[^}]*overflow:hidden/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-compact-rows=true\] \.gc-tree-mobile--compact \.gc-tree-entry\[data-leaving=true\] \{[^}]*height:0;[^}]*min-height:0;[^}]*overflow:hidden/s);
 const media = css.match(/@media\(prefers-reduced-motion:no-preference\)\{(?:[^{}]|\{[^{}]*\})*\}/g) ?? [];
 expect(media.some(block => block.includes('.gc-mobile__row') && block.includes('transition:height 220ms'))).toBe(true);
 expect(media.some(block => block.includes('.gc-tree-entry') && block.includes('transition:height 220ms'))).toBe(true);
 const outside = css.replace(/@media\(prefers-reduced-motion:no-preference\)\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
 expect(outside).not.toContain('transition:height 220ms');
});
test('sidebar completion motion collapses variable-height rows with a grid track without compacting them', () => {
 const css = readFileSync('src/styles/components/mobile.css', 'utf8');
 expect(css).toMatch(/\.gc-mobile__row-shell\s*\{[^}]*display:\s*block/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-sidebar=true\] \.gc-mobile__row-shell \{[^}]*display:\s*grid;[^}]*grid-template-rows:\s*1fr;/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-sidebar=true\] \.gc-mobile__row-shell\[data-leaving=true\] \{[^}]*grid-template-rows:\s*0fr;/s);
 expect(css).toMatch(/\.gc-mobile__root\[data-sidebar=true\] \.gc-mobile__row-shell\[data-leaving=true\] \.gc-mobile__row \{[^}]*overflow:\s*hidden;[^}]*pointer-events:\s*none/s);
 const media = css.match(/@media\(prefers-reduced-motion:no-preference\)\{(?:[^{}]|\{[^{}]*\})*\}/g) ?? [];
 const sidebarShellMedia = media.filter(block => block.includes('[data-sidebar=true] .gc-mobile__row-shell'));
 expect(sidebarShellMedia.some(block => /transition:[^;]*grid-template-rows 220ms/.test(block))).toBe(true);
 expect(sidebarShellMedia.some(block => /transition:[^;]*min-height 220ms/.test(block))).toBe(true);
 const outside = css.replace(/@media\(prefers-reduced-motion:no-preference\)\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
 expect(outside).not.toContain('transition:grid-template-rows 220ms');
});
test('virtualized phone library still plays the completion exit before removing the row', async () => {
 jest.useFakeTimers();
 const date = getTodayInTimezone();
 const tasks = Array.from({ length: 205 }, (_, i) => completionTask(i + 1, { description: 'Task ' + i }));
 let current = tasks;
 updateCompletion.mockImplementation(async (_app, task, completed) => {
  current = completeInCache(current, task, completed);
  return current.find(candidate => candidate.lineNumber === task.lineNumber)!;
 });
 useCalendarStore.setState({ tasksReady: true, currentDate: date, tasks, viewType: 'task', listPrefs: {} });
 const { host, root } = await renderCompletionWorkspace(completionPluginFor(() => current));
 try {
  await openLibraryTab(host, 'unscheduled');
  const rendered = host.querySelectorAll('[data-window-row]');
  expect(rendered.length).toBeGreaterThan(0);
  expect(rendered.length).toBeLessThan(205);
  const first = rowContaining(host, 'Task 0');
  await clickRowToggle(first);
  expect(first.dataset.done).toBe('true');
  await act(async () => { jest.advanceTimersByTime(180); });
  expect(first.dataset.leaving).toBe('true');
  await act(async () => { jest.advanceTimersByTime(220); });
  expect(first.isConnected).toBe(false);
  expect(host.querySelectorAll('[data-window-row]').length).toBeGreaterThan(0);
  expect(Array.from(host.querySelectorAll<HTMLElement>('.gc-mobile__row')).some(row => row.textContent?.trim() === 'Task 0')).toBe(false);
 } finally {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
 }
});

test('expanded phone form uses named status icons, selection and keyboard dismissal, including custom states',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 const task:GCTask={fileName:'demo',filePath:'demo.md',lineNumber:1,content:'- [ ] Plan',description:'Plan',completed:false,priority:'normal'};
 const { ALL_BUILTIN_STATUSES }=await import('../src/tasks/taskStatus');
 const statuses=[...ALL_BUILTIN_STATUSES,{...ALL_BUILTIN_STATUSES[0],key:'waiting',symbol:'w',name:'Waiting'}];
 const custom={...plugin,settings:{...plugin.settings,taskStatuses:statuses}};
 const close=jest.fn();
 try{
  await act(async()=>root.render(createElement(TaskFormModal,{app:plugin.app,plugin:custom,mode:'edit',task,allowEditContent:true,enabledFormats:['tasks'],onSuccess:jest.fn(),onClose:close})));
  act(()=>document.querySelector<HTMLButtonElement>('[data-sheet-grip]')!.click());
  expect(document.querySelector('.gc-edit-task-modal select')).toBeNull();
  const dates=document.querySelectorAll<HTMLButtonElement>('.gc-edit-task-modal__schedule button[aria-haspopup=dialog]');
  expect(dates).toHaveLength(3);
  act(()=>dates[0].click());
  expect(document.querySelector('[data-date-mask]')).toBeTruthy();
  act(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
  expect(document.activeElement).toBe(dates[0]);
  const trigger=document.querySelector<HTMLButtonElement>('[data-choice="status"]')!;
  act(()=>trigger.click());
  const options=Array.from(document.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'));
  expect(options.map(o=>o.textContent)).toEqual(statuses.map(s=>s.name));
  expect(new Set(options.map(o=>o.querySelector<HTMLElement>('[data-choice-icon]')?.dataset.choiceIcon)).size).toBe(statuses.length);
  expect(options[0].getAttribute('aria-checked')).toBe('true');
  act(()=>options.at(-1)!.click());
  expect(trigger.textContent).toContain('Waiting');
  expect(document.activeElement).toBe(trigger);
  act(()=>trigger.click());
  act(()=>{ document.activeElement!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})); });
  expect(document.querySelector('[role=menu]')).toBeNull();
  expect(document.querySelector('[data-action=save]')).toBeTruthy();
  expect(close).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());host.remove();}
});

test('phone repeat settings use internal frequency, anchor and end-date choices',async()=>{
 const {RepeatSection}=await import('../src/ui/modals/RepeatSection');
 const host=document.body.createDiv(),root=createRoot(host);
 const change=jest.fn<void,[string|null,boolean]>();
 const click=(q:string)=>act(()=>document.querySelector<HTMLButtonElement>(q)!.click());
 try{
  act(()=>root.render(createElement(RepeatSection,{value:'every day',prefix:'editTask',onChange:change})));
  expect(host.querySelector('select,input[type=radio],input[type=date]')).toBeNull();
  click('[data-choice=frequency]');
  click('[data-choice-menu=frequency] [data-value=weekly]');
  click('[data-choice=anchor]');
  click('[data-choice-menu=anchor] [data-value=done]');
  click('[data-choice=end]');
  click('[data-choice-menu=end] [data-value=until]');
  click('[data-repeat-until] button');
  click('[data-day-only] button[aria-label*="-0"],[data-day-only] button[aria-label*="-1"]');
  expect(change.mock.calls.at(-1)?.[0]).toContain('week');
  expect(change.mock.calls.at(-1)?.[0]).toContain('when done');
  expect(change.mock.calls.at(-1)?.[0]).toContain(' until ');
 }finally{act(()=>root.unmount());host.remove();}
});

test('settings use the same phone choices, release the portal and share the desktop picker', async()=>{
 const {addSettingChoice,releaseSettingChoices}=await import('../src/settings/settingChoice');
 const container=document.body.createDiv();
 const controlEl=container.createDiv();
 const addDropdown=jest.fn();
 const setting={controlEl,nameEl:{textContent:'View'},addDropdown} as unknown as import('obsidian').Setting;
 const changed=jest.fn();
 const render=()=>addSettingChoice(container,setting,choice=>choice.addOptions({day:'Day',week:'Week'}).setValue('week').onChange(changed));
 try{
  act(render);
  const button=controlEl.querySelector<HTMLButtonElement>('[data-choice=setting]')!;
  expect(button.textContent).toBe('Week');
  expect(addDropdown).not.toHaveBeenCalled();
  act(()=>button.click());
  act(()=>document.querySelector<HTMLButtonElement>('[data-choice-menu=setting] [data-value=day]')!.click());
  expect(changed).toHaveBeenCalledWith('day');
  expect(button.textContent).toBe('Day');
  act(()=>button.click());
  act(()=>releaseSettingChoices(container));
  expect(document.querySelector('[data-choice-menu=setting]')).toBeNull();
  Object.assign(Platform,{isMobile:false,isPhone:false});
  act(render);
  expect(addDropdown).not.toHaveBeenCalled();
  act(()=>controlEl.querySelector<HTMLButtonElement>('[data-choice=setting]')!.click());
  const desktop=document.querySelector<HTMLElement>('[data-choice-menu=setting][data-mobile=false]');
  expect(desktop).toBeTruthy();
  act(()=>desktop!.querySelector<HTMLButtonElement>('[data-value=day]')!.click());
  expect(changed).toHaveBeenCalledTimes(2);
 }finally{act(()=>releaseSettingChoices(container));container.remove();}
});

test('phone status color uses presets and validated hex without opening a system picker',async()=>{
 const {createStatusColor}=await import('../src/settings/components/statusColor');
 const host=document.body.createDiv();
 const {input}=createStatusColor(host,'Background','#112233');
 try{
  expect(host.querySelector('input[type=color]')).toBeNull();
  const hex=host.querySelector<HTMLInputElement>('input[type=text]')!;
  const enter=(s:string)=>{hex.value=s;hex.dispatchEvent(new Event('change'));};
  enter('xyz');
  expect(input.value).toBe('#112233');
  enter('aAbB33');
  expect(input.value.toLowerCase()).toBe('#aabb33');
  host.querySelector<HTMLButtonElement>('button[aria-pressed]')!.click();
  expect(input.value.toLowerCase()).toBe('#ff6b6b');
  expect(hex.value).toBe(input.value);
 }finally{host.remove();}
});

test('phone settings share accessible switches, discrete values and the day picker',async()=>{
 const {addSettingSwitch,addSettingRange,addSettingDay,releaseSettingChoices}=await import('../src/settings/settingChoice');
 const host=document.body.createDiv();
 const setting={controlEl:host,nameEl:{textContent:'Choice'}} as unknown as import('obsidian').Setting;
 const change=jest.fn();
 const tap=(selector:string)=>act(()=>document.querySelector<HTMLButtonElement>(selector)!.click());
 try{
  act(()=>{
   addSettingSwitch(host,setting,false,change);
   addSettingRange(host,setting,0,120,5,10,change);
   addSettingDay(host,setting,'2026-12-21',change);
  });
  tap('[role=switch]');
  expect(change).toHaveBeenLastCalledWith(true);
  tap('[data-choice=setting]');
  tap('[data-choice-menu=setting] [data-value="15"]');
  expect(change).toHaveBeenLastCalledWith(15);
  tap('[data-day-trigger]');
  tap('[data-day-only] button[aria-label="2026-12-23"]');
  expect(change).toHaveBeenLastCalledWith('2026-12-23');
  expect(host.querySelector('select,input[type=date],input[type=range]')).toBeNull();
 }finally{act(()=>releaseSettingChoices(host));host.remove();}
});

test('phone custom status forms use the plugin sheet and close without changing settings',async()=>{
 const {initModalHost,destroyModalHost}=await import('../src/ui/modals/modalHost');
 const {AddCustomStatusModal,EditCustomStatusModal}=await import('../src/settings/modals');
 const {ALL_BUILTIN_STATUSES}=await import('../src/tasks/taskStatus');
 const saveSettings=jest.fn();
 const settings={saveSettings,settings:{taskStatuses:ALL_BUILTIN_STATUSES}} as unknown as import('../main').default;
 try{
  await act(async()=>initModalHost());
  for(const form of [new AddCustomStatusModal(plugin.app,settings),new EditCustomStatusModal(plugin.app,settings,ALL_BUILTIN_STATUSES[2])]){
   await act(async()=>form.open());
   const sheet=document.querySelector<HTMLElement>('[data-mobile-sheet]')!;
   expect(sheet.querySelectorAll('[data-status-color]')).toHaveLength(4);
   expect(sheet.querySelector('input[type=color]')).toBeNull();
   await act(async()=>sheet.querySelector<HTMLButtonElement>('.gc-modal__close-btn')!.click());
   expect(document.querySelector('[data-mobile-sheet]')).toBeNull();
  }
  expect(saveSettings).not.toHaveBeenCalled();
 }finally{act(()=>destroyModalHost());}
});

test('phone tag buttons expose their selection and a labelled search field',async()=>{
 const {TagSelector}=await import('../src/ui/modals/TagSelector');
 const host=document.body.createDiv(),root=createRoot(host);
 const change=jest.fn();
 try{
  act(()=>root.render(createElement(TagSelector,{initialTags:['a/b'],allTasks:[],onChange:change})));
  expect(host.querySelector('input[aria-label]')).toBeTruthy();
  const chip=host.querySelector<HTMLButtonElement>('button[data-tag="a/b"][aria-pressed=true]')!;
  act(()=>chip.click());
  expect(change).toHaveBeenCalledWith([]);
 }finally{act(()=>root.unmount());host.remove();}
});
