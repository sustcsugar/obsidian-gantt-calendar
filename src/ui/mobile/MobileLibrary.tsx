import { useEffect, useMemo, useState } from 'react';
import { useCalendarStore } from '../store/calendarStore';
import { dateId } from './model';
import type { GCTask } from '../../types';
import { i18n } from '../../i18n/i18n';
import { Icon } from '../components/Icon';
import { label,mobile, priorityName, MobileRow } from './TaskRows';
import { TreeList } from '../components/TreeList';
import { library,priorities } from './model';

export function MobileLibrary({tasks,today,active}:{tasks:GCTask[];today:Date;active:boolean}){
 const [tab,setTab]=useState(0),[search,setSearch]=useState(''),[tag,setTag]=useState(''),[priority,setPriority]=useState('');
 const sort=useCalendarStore(s=>Number(s.listPrefs.mobile?.sort??0));
 const setSort=(value:number)=>useCalendarStore.getState().updateListPrefs('mobile',{sort:String(value)});
 const [filters,setFilters]=useState(false),[count,setCount]=useState(0);
 const [scheduled,setScheduled]=useState<Date|null>(null);
 useEffect(()=>{
  if(!scheduled)return;
  const timer=window.setTimeout(()=>setScheduled(null),5500);
  return ()=>window.clearTimeout(timer);
 },[scheduled]);
 const tags=useMemo(()=>active?[...new Set(tasks.flatMap(t=>t.tags??[]))].sort():[],[tasks,active]);
 const result=useMemo(()=>active?library(tasks,today,tab,'',tag,priority,sort).map(row=>row.task):[],
  [tasks,today,tab,tag,priority,sort,active]);
 if(!active)return null;
 return <>
  {scheduled&&<button data-scheduled onClick={()=>{useCalendarStore.setState({currentDate:scheduled,viewType:'day'});setScheduled(null);}}>{label('show')} · {dateId(scheduled)}</button>}
  <div className={mobile('tools')}>
   <input type="search" placeholder={label('search')} aria-label={label('search')} value={search} onChange={e=>setSearch(e.target.value)}/>
   <button aria-expanded={filters} aria-label={label('filter')} onClick={()=>setFilters(!filters)}><Icon icon="list-filter"/></button>
  </div>
  <div className={mobile('tabs')}>{['all','unscheduled','late','done','cancelled'].map((k,j)=>
   <button key={k} aria-pressed={tab===j} onClick={()=>{setTab(j);}}>{label(k)}</button>)}</div>

   {filters&&<div className={mobile('filters')}>
    <select value={priority} aria-label={label('byPriority')} onChange={e=>setPriority(e.target.value)}>
     <option value="">{label('all')}</option>
     {priorities.map(p=><option key={p} value={p}>{priorityName(p)}</option>)}
    </select>
    <select value={tag} aria-label={i18n.t('taskForm.tags')} onChange={e=>setTag(e.target.value)}>
     <option value="">{i18n.t('taskForm.tags')}</option>
     {tags.map(t=><option key={t} value={t}>#{t}</option>)}
    </select>

    <button onClick={()=>{setPriority('');setTag('');setSearch('');setSort(0);}}>{label('reset')}</button>
   </div>}
   <div className={mobile('progress')}><small>{count} {tag&&'#'+tag} {priority&&priorityName(priority)}</small>
    <select value={sort} aria-label={label('filter')} onChange={e=>setSort(Number(e.target.value))}>
     {['byDate','byPriority','byCreated'].map((k,j)=><option key={k} value={j}>{label(k)}</option>)}
    </select>
   </div>
   <TreeList view="mobile" tasks={tasks} filtered={result} query={search} className={mobile('scroll')}
     empty={<p>{label('empty')}</p>} onCount={setCount} renderTask={(task, _index, row, meta) =>
       <MobileRow task={task} onScheduled={setScheduled} progress={row.stats} relationWarning={row.warning}
         searchHit={meta.searchHit} hiddenCount={row.hidden} onRevealHidden={meta.onRevealHidden}/>}/>
 </>;
}
