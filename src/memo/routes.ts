import { useEffect, useSyncExternalStore } from 'react';
import type GanttCalendarPlugin from '../../main';
import { useCalendarStore } from '../ui/store/calendarStore';
import { usePlugin } from '../ui/pluginContext';
import type { IPluginContext } from '../types';
import { today } from './service';

type Route={page:string;date:string;query:string};
const pending=new WeakMap<IPluginContext,Route>();
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn);};}
export async function openMemos(plugin:GanttCalendarPlugin,route:Partial<Route>={}){
 if(plugin.settings.disabledViews?.includes('memo'))return;
 await plugin.activateView();
 pending.set(plugin,{page:'all',date:'',query:'',...route});
 useCalendarStore.getState().setViewType('memo');
 listeners.forEach(fn=>fn());
}
export function useMemoRoute(sidebar:boolean,navigate:(route:Route)=>void){
 const plugin=usePlugin();
 const route=useSyncExternalStore(subscribe,()=>sidebar?undefined:pending.get(plugin));
 useEffect(()=>{
  if(!route)return;
  pending.delete(plugin);
  navigate({...route,date:route.date==='today'?today():route.date});
 },[route,plugin,navigate]);
}
