/** @jest-environment jsdom */
import {act,createElement as h,Fragment} from 'react';
import {createRoot} from 'react-dom/client';
import {App,Platform} from 'obsidian';
import {installObsidianDom} from './harness/obsidianDom';
import {initializeI18n} from '../src/i18n/i18n';
import {PluginContext} from '../src/ui/pluginContext';
import {useCalendarStore} from '../src/ui/store/calendarStore';
import {MobileWorkspace} from '../src/ui/mobile/MobileWorkspace';
import {TooltipProvider} from '../src/ui/components/TooltipProvider';
import {ToolbarBar} from '../src/ui/components/Toolbar';
import {SettingsManager} from '../src/managers/SettingsManager';
import {defaults, readLayout, toggleModule} from '../src/ui/views/home/layout';
import {Pomodoro} from '../src/tasks/pomodoro';
import * as review from '../src/ui/views/home/review';
import {HomeView} from '../src/ui/views/home/HomeView';
import {getTodayInTimezone} from '../src/dateUtils/timezone';
import {openFileInExistingLeaf} from '../src/utils/fileOpener';
import type {IPluginContext} from '../src/types';
jest.mock('../src/utils/fileOpener',()=>({openFileInExistingLeaf:jest.fn()}));
// This flow mounts the dashboard repeatedly and edits every widget on both platforms.
test.each([true,false])('open Home, drill into records, open source, return (mobile=%s)',async mobile=>{
 installObsidianDom();
 await initializeI18n('zh');
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}})});
 Object.assign(Platform,{isMobile:mobile,isPhone:mobile});
 let persisted:unknown;
 const app=Object.assign(new App(),{loadLocalStorage:()=>null,saveLocalStorage:(_key:string,value:unknown)=>{persisted=value}});
 const alarm=jest.fn();
 const plugin={app,pomodoro:new Pomodoro(app,alarm),settings:{startOnMonday:true}} as unknown as IPluginContext;
 const saveHomeLayouts=jest.fn(async(value:unknown)=>{plugin.settings.homeLayouts=value;useCalendarStore.getState().bumpSettings();});
 plugin.saveHomeLayouts=saveHomeLayouts;
 const today=getTodayInTimezone();
 const task={filePath:'demo.md',fileName:'demo',description:'Ship',lineNumber:4,completed:true,priority:'normal',content:'- [x] Ship',tags:['launch']};
 useCalendarStore.setState({tasksReady:true,tasks:[{...task,completionDate:today,dueDate:new Date(today.getFullYear(),11,31,23,30)},{...task,description:'Legacy',lineNumber:5}],viewType:'task',listPrefs:{}});
 const host=document.body.createDiv(),root=createRoot(host);
 const click=async(s:string)=>act(async()=>host.querySelector<HTMLButtonElement>(s)!.click());
 function Dashboard(){
  const view=useCalendarStore(s=>s.viewType);
  return mobile?h(MobileWorkspace,{}):h(Fragment,null,h(ToolbarBar),view==='home'&&h(HomeView));
 }
 try {
  await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(TooltipProvider,null,h(Dashboard)))));
  if(mobile)await click('[data-title-action=more]');
  await click('[data-view="home"]');
  expect(useCalendarStore.getState().viewType).toBe('home');
  await act(async()=>useCalendarStore.setState({tasksReady:false}));
  expect(host.querySelector('[data-review]')).toBeNull();
  await act(async()=>useCalendarStore.setState({tasksReady:true}));
  await click('[data-home-edit]');
  expect(host.querySelectorAll('[data-home-dots]')).toHaveLength(mobile?0:1);
  if(!mobile){
   const pattern=host.querySelector('[data-home-dots] pattern')!;
   expect(pattern.getAttribute('width')).toBe('24');
   expect(pattern.getAttribute('height')).toBe('24');
  }
  const options=host.querySelectorAll('[data-add-card]');
  expect(options).toHaveLength(7);
  for(const option of options){
   expect(option.querySelectorAll('[data-gc-icon]')).toHaveLength(2);
   expect(option.querySelector('[data-gc-icon=plus]')?.getAttribute('aria-hidden')).toBe('true');
  }
  expect(document.activeElement).toBe(options[0]);
  act(()=>{options[0].dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))});
  expect(host.querySelector('[data-layout-panel]')).toBeNull();
  expect(document.activeElement).toBe(host.querySelector('[data-panel-toggle]'));
  await click('[data-panel-toggle]');
  await click('[data-panel-close]');
  expect(document.activeElement).toBe(host.querySelector('[data-panel-toggle]'));
  expect(host.querySelector('[data-layout-panel]')).toBeNull();
  await click('[data-panel-toggle]');
  expect(host.querySelector('[data-layout-panel]')).toBeTruthy();
  if(!mobile){
   const grip=host.querySelector<HTMLElement>('[data-resize]')!;
   expect(grip.textContent).toBe('');
   const card=grip.closest<HTMLElement>('[data-widget]')!;
   const height=Number(card.style.getPropertyValue('--widget-h'));
   act(()=>{grip.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}))});
   expect(Number(card.style.getPropertyValue('--widget-h'))).toBe(height+0.375);
   const grid=host.querySelector<HTMLElement>('[data-layout-grid]')!;
   Object.defineProperty(grid,'clientWidth',{value:1188});
   grid.setPointerCapture=jest.fn();
   const move=grid.querySelector<HTMLElement>('[data-move]')!;
   const pointer=(type:string,x:number)=>Object.assign(new MouseEvent(type,{bubbles:true,clientX:x}),{pointerId:1}) as PointerEvent;
   move.dispatchEvent(pointer('pointerdown',0));
   const frame=jest.spyOn(window,'requestAnimationFrame').mockImplementation(()=>123);
   try{
    for(let x=1;x<7;x++)grid.onpointermove!.call(grid,pointer('pointermove',x));
    expect(frame).not.toHaveBeenCalled();
    for(let x=7;x<19;x++)grid.onpointermove!.call(grid,pointer('pointermove',x));
    expect(frame).toHaveBeenCalledTimes(1);
    act(()=>{grid.onlostpointercapture!.call(grid,pointer('lostpointercapture',90))});
    const original=card.style.getPropertyValue('--widget-x');
    move.dispatchEvent(pointer('pointerdown',0));
    act(()=>{grid.onpointerup!.call(grid,pointer('pointerup',13))});
    expect(Number(card.style.getPropertyValue('--widget-x'))).toBeCloseTo(Number(original)+24*12/1176,5);
    move.dispatchEvent(pointer('pointerdown',0));
    act(()=>{grid.onpointermove!.call(grid,pointer('pointermove',50))});
    act(()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))});
    expect(grid.onpointermove).toBeNull();
    expect(Number(card.style.getPropertyValue('--widget-x'))).toBeCloseTo(Number(original)+24*12/1176,5);
    expect(saveHomeLayouts).not.toHaveBeenCalled();
   }finally{frame.mockRestore()}
  }
  await click('[data-widget=projects] [data-layout-controls] button:nth-child(2)');
  expect(host.querySelectorAll('[data-layout-options] [data-columns]')).toHaveLength(mobile?0:3);
  if(!mobile){
   await click('[data-columns="2"]');
   expect(host.querySelector('[data-widget=projects]')?.getAttribute('data-project-columns')).toBe('2');
   await click('[data-columns=auto]');
   expect(host.querySelector('[data-widget=projects]')?.hasAttribute('data-project-columns')).toBe(false);
  }
  await click('[data-panel-back]');
  const calls=jest.spyOn(review,'buildReview');
  await click('[data-add-card=review]');
  expect(host.querySelectorAll('[data-review]')).toHaveLength(2);
  expect(calls).not.toHaveBeenCalled();
  while(host.querySelector('[data-widget]'))await click('[data-widget] [data-layout-controls] button:nth-child(3)');
  await act(async()=>useCalendarStore.setState(state=>({tasks:[...state.tasks]})));
  expect(calls).not.toHaveBeenCalled();
  calls.mockRestore();
  await click('[data-layout-cancel]');
  await click('[data-home-edit]');
  await click('[data-add-card=focus]');
  expect(host.querySelectorAll('[data-timer]')).toHaveLength(2);
  jest.useFakeTimers();
  try {
  await click('[data-clock-action=start]');
  expect(host.querySelectorAll('[data-clock-action=pause]')).toHaveLength(2);
  await click('[data-widget=focus] [data-layout-controls] button:nth-child(3)');
  await click('[data-widget=focus] [data-layout-controls] button:nth-child(3)');
  expect(host.querySelector('[data-timer]')).toBeNull();
  expect(plugin.pomodoro?.snapshot().active).toBeTruthy();
  act(()=>{jest.advanceTimersByTime(25*60000+1000)});
  expect(alarm).toHaveBeenCalledTimes(1);
  expect(alarm).toHaveBeenCalledWith('focus');
  expect(plugin.pomodoro?.snapshot().sessions).toHaveLength(1);
  expect(plugin.pomodoro?.snapshot().sessions[0].trace?.events.at(-1)?.action).toBe('complete');
  const restored=new Pomodoro({loadLocalStorage:()=>persisted,saveLocalStorage:jest.fn()},alarm);
  expect(restored.snapshot().sessions).toHaveLength(1);
  expect(restored.snapshot().active).toBeUndefined();
  act(()=>plugin.pomodoro!.select('focus'));
  }finally{jest.useRealTimers()}
  await click('[data-layout-cancel]');
  expect(host.querySelectorAll('[data-timer]')).toHaveLength(1);
  expect(host.querySelector('[data-timer]')?.textContent).toContain('25:00');
  expect(host.querySelectorAll('[data-mode-choice]')).toHaveLength(4);
  expect(host.querySelector('[data-focus-history]')).toBeNull();
  await click('[data-clock-action=start]');
  await click('[data-mode-choice=stats]');
  expect(host.querySelectorAll('[data-timer] [data-focus-day]')).toHaveLength(7);
  expect(host.querySelector('[role=timer]')).toBeNull();
  await click('[data-all-focus]');
  expect(host.querySelectorAll('[data-focus-trace] li')).toHaveLength(3);
  await click('[data-mode-choice=focus]');
  expect(host.querySelector('[data-clock-action=pause]')).toBeTruthy();
  act(()=>plugin.pomodoro!.reset());
  await click('[data-review] .gc-home__metrics button:first-child');
  expect(host.querySelector('[data-details]')).toBeTruthy();
  await click('[data-details] button');
  await click('[data-home-filters] button:last-child');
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
  expect(host.querySelector('[data-tag-timeline]')?.textContent).toContain('#launch · 1');
  await click('[data-mode=planned]');
  expect(host.querySelector('[data-tag-timeline]')?.textContent).toContain('#launch · 1');
  expect(host.querySelectorAll('[data-portrait] [aria-pressed]')).toHaveLength(2);
  await click('[data-tag-timeline] button:not([disabled])');
  expect(host.querySelector('[data-plan-list]')?.textContent).toContain('Ship');
  expect(host.querySelector('[data-plan-list]')?.textContent).toContain('#launch');
  await click('[data-plan-list] [data-clear-tag]');
  expect(host.querySelector('[data-date$="-12-31"]')?.getAttribute('data-count')).toBe('1');
  await click('[data-date$="-12-31"]');
  expect(useCalendarStore.getState().currentDate).toEqual(new Date(today.getFullYear(),11,31));
  expect(useCalendarStore.getState().viewType).toBe('day');
  if(mobile)await click('[data-title-action=more]');
  await click('[data-view="home"]');
  expect(saveHomeLayouts).toHaveBeenCalledTimes(mobile?1:0);
  saveHomeLayouts.mockClear();
  await click('[data-home-edit]');
  let rejectSave!: (reason: Error) => void;
  saveHomeLayouts.mockImplementationOnce(()=>new Promise<void>((_,reject)=>{rejectSave=reject}));
  await click('[data-layout-save]');
  expect(host.querySelectorAll('[data-add-card]:disabled')).toHaveLength(7);
  await act(async()=>{rejectSave(Error('disk'))});
  expect(host.querySelector('[data-layout-panel] [role=alert]')?.textContent).toContain('保存失败');
  expect(host.querySelectorAll('[data-add-card]:disabled')).toHaveLength(0);
  saveHomeLayouts.mockClear();
  await click('[data-add-card=history]');
  expect(saveHomeLayouts).not.toHaveBeenCalled();
  await click('[data-layout-save]');
  expect(saveHomeLayouts).toHaveBeenCalledTimes(1);
  expect(host.querySelectorAll('[data-history]')).toHaveLength(2);
  await act(async()=>useCalendarStore.setState({homeFilters:{date:'2026-12-29'}}));
  await click('[data-home-edit]');
  while(host.querySelector('[data-widget]'))await click('[data-widget] [data-layout-controls] button:nth-child(3)');
  await click('[data-layout-save]');
  expect(host.querySelector('[data-home-filters]')).toBeNull();
  expect(host.querySelector('[data-home-edit]')?.textContent).toBe('添加模块');
  expect(host.querySelector('[data-widget]')).toBeNull();
  await act(async()=>useCalendarStore.setState({homeFilters:undefined}));
  await click('[data-view="task"]');
  expect(useCalendarStore.getState().viewType).toBe('task');
 } finally { act(()=>root.unmount());host.remove();Object.assign(Platform,{isMobile:false,isPhone:false}); }
},15_000);

test('desktop and phone survive independent settings saves, restore and abandoned drafts',async()=>{
 installObsidianDom();
 Object.assign(window,{activeDocument:document});
 let disk:string|undefined;
 const storage={loadData:async():Promise<unknown>=>disk?JSON.parse(disk) as unknown:null,saveData:async(value:unknown)=>{disk=JSON.stringify(value)}};
 const load=async()=>new SettingsManager(storage as never).loadSettings();
 const save=async(settings:Awaited<ReturnType<typeof load>>)=>new SettingsManager(storage as never).saveSettings(settings);
 const fresh=await load();
 expect(readLayout(fresh,false).cards).toEqual(defaults(null));
 const phone=readLayout(fresh,true);
 fresh.homeLayouts=phone.save([...phone.cards].reverse().map(c=>({...c,title:'Phone '+c.id})));
 await save(fresh);
 const desktop=await load();
 desktop.homeLayouts=toggleModule(desktop,false,'tasks',false);
 await save(desktop);
 const mobile=await load();
 expect(readLayout(mobile,false).cards[0].off).toBe(true);
 expect(readLayout(mobile,true).cards[0].title).toBe('Phone history');
 mobile.homeLayouts=toggleModule(mobile,true,'history',false);
 await save(mobile);
 const hidden=await load();
 hidden.homeLayouts=toggleModule(hidden,true,'history',true);
 await save(hidden);
 const restored=await load();
 expect(readLayout(restored,true).cards[0]).toMatchObject({title:'Phone history',off:false});
 expect(readLayout(restored,false).cards[0].off).toBe(true);
 const before=disk;
 restored.homeLayouts=readLayout(restored,true).save(defaults(null));
 expect(readLayout(await load(),true).cards[0].title).toBe('Phone history');
 expect(disk).toBe(before);
 disk=JSON.stringify({defaultView:'week',homeHideAnnual:true});
 const legacy=await load();
 expect(legacy.defaultView).toBe('week');
 expect(readLayout(legacy,false).cards.find(c=>c.kind==='annual')?.off).toBe(true);
});

test('project board cards summarize all dates and display only short names and actions',async()=>{
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
 installObsidianDom();
 await initializeI18n('zh');
 const {projectIndex}=await import('../src/projects/model');
 const {ProjectBoard}=await import('../src/ui/views/home/Insights');
 const projects=projectIndex([{id:'alpha',status:'active',path:'Portfolio/Alpha.md',goal:'Private goal'}]);
 const tasks=[true,false].map((completed,i)=>({filePath:'Portfolio/Alpha.md',lineNumber:i+1,fileName:'Alpha',description:'Work',content:'Work',priority:'normal' as const,completed,completionDate:completed?new Date(2001,2,1):undefined}));
 const host=document.body.createDiv(),root=createRoot(host);
 const plugin={settings:{enableTaskHierarchy:false}} as IPluginContext;
 try {
  await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(ProjectBoard,{
   tasks,projects,scope:'',today:new Date(2026,11,22)
  }))));
  const card=host.querySelector('[data-project-row=alpha]')!;
  expect(card.textContent).toContain('Alpha');
  expect(card.textContent).not.toMatch(/Portfolio|Private goal|本期/);
  expect(card.querySelectorAll('button')).toHaveLength(3);
  expect(card.querySelector('progress')?.position).toBe(.5);
  expect(host.querySelector('[data-portfolio]')?.textContent).toContain('待完成1');
 }finally{act(()=>root.unmount());host.remove();}
});
