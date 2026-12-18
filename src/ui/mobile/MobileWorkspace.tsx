import { useEffect, useRef, useState } from 'react';
import { i18n } from '../../i18n/i18n';
import type GanttCalendarPlugin from '../../../main';
import { getTodayInTimezone } from '../../dateUtils/timezone';
import { useCalendarStore } from '../store/calendarStore';
import { usePlugin } from '../pluginContext';
import { openCreateTaskModal } from '../modals/TaskFormModal';
import { CalendarSkeleton } from '../components/CalendarSkeleton';
import { Icon } from '../components/Icon';
import { DailyTimelinePanel } from '../sidebar/DailyTimelinePanel';
import { syncFeishuTasks } from '../../commands/feishuCommands';
import { dateId, move, sidebarExpired, type Unit } from './model';
import { label,mobile,AgendaList } from './TaskRows';
import { MobileAgenda } from './MobileAgenda';
import { MobileLibrary } from './MobileLibrary';

export function MobileWorkspace({sidebar=false}:{sidebar?:boolean}){
 const plugin=usePlugin(),store=useCalendarStore;
 const tasks=store(s=>s.tasks),ready=store(s=>s.tasksReady);
 const current=store(s=>s.currentDate),kind=store(s=>s.viewType);
 const [today,setToday]=useState(getTodayInTimezone);
 const [sideDate,setSideDate]=useState(today);
 const [expanded,setExpanded]=useState(false);
 const [more,setMore]=useState(false),[timeline,setTimeline]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 const positions=useRef(new Map<string,number>());
 const date=sidebar?sideDate:current;
 const anchor=useRef({key:dateId(date),value:date.getDate()});
 const library=!sidebar&&kind==='task';
 const navigate=(next:Date,unit?:Unit)=>{
  if(unit!=='month')anchor.current.value=next.getDate();
  anchor.current.key=dateId(next);
  if(sidebar)setSideDate(next);else store.getState().setCurrentDate(next);
 };
 useEffect(()=>{
  let previous=dateId(getTodayInTimezone()),hidden=0;
  const check=()=>{
   const now=getTodayInTimezone(),id=dateId(now);
   if(id!==previous)setToday(now);
   if(sidebar&&(id!==previous||hidden&&sidebarExpired(hidden,Date.now(),previous,id)))setSideDate(now);
   previous=id;
  };
  const interval=window.setInterval(check,30000);
  const observer=sidebar&&typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
   if(entries[0]?.isIntersecting){check();hidden=0;}
   else if(!hidden)hidden=Date.now();
  }):null;
  if(root.current)observer?.observe(root.current);
  return ()=>{window.clearInterval(interval);observer?.disconnect();};
 },[sidebar]);
 const create=()=>openCreateTaskModal({app:plugin.app,plugin,targetDate:library?undefined:date,unscheduled:library,onSuccess:()=>{}});
 const reveal=async()=>{
  if(sidebar){
   await (plugin as GanttCalendarPlugin).activateView();
   store.setState({currentDate:new Date(date),viewType:'day'});
   plugin.app.workspace.rightSplit.collapse();
  }else{
   const {activateSidebarView}=await import('../../managers/ViewManager');
   await activateSidebarView(plugin.app);
  }
 };
 const switchSpace=(task:boolean)=>{setMore(false);store.getState().setViewType(task?'task':'day');};
 const unit=expanded&&!sidebar?'month':'day';
 const preferred=anchor.current.key===dateId(date)?anchor.current.value:date.getDate();
 const step=(n:number)=>navigate(move(date,n,unit,preferred),unit);
 const refresh=async()=>{
  await plugin.taskCache.initialize(plugin.settings.globalTaskFilter,plugin.settings.enabledTaskFormats);
  store.getState().setTasks(plugin.taskCache.getAllTasks());
 };
 const settings=()=>{
  const host=plugin.app as typeof plugin.app & {setting?:{open():void;openTabById(id:string):void}};
  host.setting?.open();host.setting?.openTabById('gantt-calendar');
 };
 return <div ref={root} className={mobile('root')} data-sidebar={sidebar}>
  <div className={mobile('top')}>
   {library||timeline?<strong>{label(library?'library':'timeline')}</strong>:<>
    <button aria-label={label('prev')} onClick={()=>step(-1)}><Icon icon="chevron-left"/></button>
    <label className={mobile('title')}>
     {date.toLocaleDateString(undefined,sidebar?{month:'short',day:'numeric'}:{year:'numeric',month:'short'})}
     <input type="date" aria-label={label('dates')} value={dateId(date)} onChange={e=>{
      const val=e.target.value;if(val)navigate(new Date(val+'T00:00:00'));
     }}/>
    </label>
    <button aria-label={label('next')} onClick={()=>step(1)}><Icon icon="chevron-right"/></button>
    {(!sidebar||dateId(date)!==dateId(today))&&<button data-today onClick={()=>navigate(today)}>{label('today')}</button>}
   </>}
   <button aria-label={label(sidebar?'main':'side')} onClick={()=>void reveal()}><Icon icon={sidebar?'expand':'panel-right'}/></button>
   <button aria-label={label('menu')} aria-expanded={more} onClick={()=>setMore(!more)}><Icon icon="ellipsis"/></button>
  </div>
  {more&&<div className={mobile('menu')} onClick={()=>setMore(false)}>
   {sidebar&&<button onClick={()=>setTimeline(!timeline)}>{label(timeline?'agenda':'timeline')}</button>}
   <button onClick={()=>void refresh()}>{label('refresh')}</button>
   <button onClick={()=>void syncFeishuTasks(plugin as GanttCalendarPlugin)}>{i18n.t('toolbar.syncButton.defaultTitle')}</button>
   <button onClick={settings}>{label('settings')}</button>
  </div>}
  {!ready?<CalendarSkeleton/>:sidebar?<>
   {timeline?<DailyTimelinePanel/>:<div key={dateId(date)} className={mobile('scroll')}><AgendaList tasks={tasks} date={date} today={today}/></div>}
   <button className={mobile('fab')} aria-label={label('new')} onClick={create}><Icon icon="plus"/></button>
  </>:<>
   {!library&&<MobileAgenda date={date} today={today} tasks={tasks} expanded={expanded} onFold={setExpanded}
    navigate={navigate} anchor={preferred} positions={positions.current}/>}
   <MobileLibrary tasks={tasks} today={today} active={library}/>
   <nav className={mobile('dock')}>
    <button aria-pressed={!library} onClick={()=>switchSpace(false)}><Icon icon="calendar-days"/>{label('agenda')}</button>
    <button aria-label={label('new')} onClick={create}><Icon icon="plus"/></button>
    <button aria-pressed={library} onClick={()=>switchSpace(true)}><Icon icon="list-checks"/>{label('library')}</button>
   </nav>
  </>}
 </div>;
}
