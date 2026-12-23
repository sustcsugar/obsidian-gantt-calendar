import { Button } from '../components/Controls';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { GCTask } from '../../types';
import { usePlugin } from '../pluginContext';
import { AgendaList, label, mobile } from './TaskRows';
import { dateId, grid, marks, move, swipeUnit, type Unit } from './model';
import { attachAgendaTouchGuard } from './agendaTouchGuard';

type Axis='x'|'y'|'native';
interface Drag {
 id:number; x:number; y:number; calendar:boolean; scroll:number; started:number;
 axis?:Axis; offset:number; delta:number;
}
interface Props {
 tasks:GCTask[]; date:Date; today:Date; expanded:boolean;
 onFold:(expanded:boolean)=>void;
 navigate:(date:Date,unit?:Unit)=>void;
 anchor:number;
 positions:Map<string,number>;
 compact?:boolean;
}

export function MobileAgenda({tasks,date,today,expanded,onFold,navigate,anchor,positions,compact=false}:Props){
 const monday=!!usePlugin().settings.startOnMonday;
 const drag=useRef<Drag|null>(null),block=useRef(0);
 const [settling,setSettling]=useState(false);
 const animation=useRef<number | null>(null);
 useLayoutEffect(()=>()=>{if(animation.current!==null)window.clearTimeout(animation.current);},[]);
 const list=useRef<HTMLDivElement>(null),track=useRef<HTMLDivElement>(null);
 const expandedRef=useRef(expanded),settlingRef=useRef(settling);
 expandedRef.current=expanded;settlingRef.current=settling;
 const [shift,setShift]=useState(0),[amount,setAmount]=useState<number|null>(null);
 const [calendar,setCalendar]=useState(false);
 const dots=useMemo(()=>marks(tasks,date),[tasks,date]);
 const key=dateId(date);
 const ratio=amount??Number(expanded);
 const unit=swipeUnit(calendar,expanded);
 const adjacent=move(date,shift<0?1:-1,unit,anchor);

 useLayoutEffect(()=>{
  const el=list.current;
  if(!el)return;
  el.scrollTop=positions.get(key)??0;
  return ()=>{positions.set(key,el.scrollTop);};
 },[key,positions]);
 useEffect(()=>{
  const el=track.current;
  if(!el)return;
  const guard=attachAgendaTouchGuard(el,{
   isSettling:()=>settlingRef.current,
   scrollTop:()=>list.current?.scrollTop??0,
   expanded:()=>expandedRef.current,
  });
  return ()=>guard.dispose();
 },[]);

 function finish(e:PointerEvent,cancel=false){
  const d=drag.current;
  if(!d||(!cancel&&e.pointerId!==d.id))return;
  drag.current=null;
  if(d.axis==='x'||d.axis==='y')block.current=performance.now()+250;
  if(!cancel&&d.axis==='x'){
   const pass=Math.abs(d.delta)>0.23||Math.abs(d.delta)>0.09&&performance.now()-d.started<250;
   const settle=()=>{
    setShift(0);setSettling(false);
    if(pass){
     const by=swipeUnit(d.calendar,expanded);
     navigate(move(date,d.delta<0?1:-1,by,anchor),by);
    }
   };
   if(pass&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    setSettling(true);setShift(Math.sign(d.delta));
    animation.current=window.setTimeout(settle,155);
   }else settle();
   return;
  }
  if(!cancel&&d.axis==='y')onFold(d.offset>(expanded?0.65:0.35));
  setAmount(null);setShift(0);
 }
 function handlers(isCalendar:boolean){
  return {
   onPointerDown:(e:PointerEvent<HTMLDivElement>)=>{
    if(settling)return;
    if(!e.isPrimary||drag.current){finish(e,true);return;}
    if(e.button!==0||e.clientX<20||e.clientX>window.innerWidth-20)return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,calendar:isCalendar,scroll:list.current?.scrollTop??0,
     started:performance.now(),offset:Number(expanded),delta:0};
    setCalendar(isCalendar);
   },
   onPointerMove:(e:PointerEvent<HTMLDivElement>)=>{
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.axis){
     if(Math.max(Math.abs(dx),Math.abs(dy))<=10)return;
     if(Math.abs(dx)>Math.abs(dy)*1.15){
      d.axis='x';
      e.currentTarget.setPointerCapture(e.pointerId);
     }else{
      const atTop=(list.current?.scrollTop??0)<=0;
      if(!d.calendar&&!(atTop&&(expanded?dy<0:dy>0))){d.axis='native';return;}
      d.axis='y';
     }
    }
    if(d.axis==='x'){
     d.delta=Math.max(-1,Math.min(1,dx/e.currentTarget.clientWidth));
     setShift(d.delta);
    }else if(d.axis==='y'){
     const distance=Number(expanded)*210+dy-(d.calendar?0:d.scroll);
     d.offset=Math.max(0,Math.min(1,distance/210));
     setAmount(d.offset);
     if(!d.calendar&&list.current)list.current.scrollTop=Math.max(0,-distance);
    }
   },
   onPointerUp:(e:PointerEvent)=>finish(e),
   onPointerCancel:(e:PointerEvent)=>finish(e,true),
   onLostPointerCapture:(e:PointerEvent)=>{if(e.target===e.currentTarget&&drag.current?.axis)finish(e,true);},
   onClickCapture:(e:MouseEvent)=>{if(performance.now()<block.current){e.preventDefault();e.stopPropagation();}}
  };
 }
 const transform=(x:number)=>'translate3d('+x*100+'%,0,0)';
 const neighbor=shift-Math.sign(shift);
 function month(value:Date,x:number,preview=false){
  const days=grid(value,monday);
  const row=Math.floor(days.findIndex(v=>dateId(v)===dateId(value))/7);
  return <div className={mobile('grid')} inert={preview} style={{transform:transform(x),top:-row*42*(1-ratio)}}>
   {days.map((v,j)=>{
    const id=dateId(v);
    return <Button key={id} aria-label={id} tabIndex={expanded||Math.floor(j/7)===row?0:-1}
     aria-pressed={id===dateId(value)} data-current={id===dateId(today)} data-muted={expanded&&v.getMonth()!==value.getMonth()}
     data-mark={dots.get(id)} onClick={()=>navigate(v)}><span>{v.getDate()}</span></Button>;
   })}
  </div>;
 }
 return <>
  <div className={mobile('calendar')} data-ignore-swipe="true" data-moving={amount!==null} data-settling={settling} {...handlers(true)}>
   <div className={mobile('week')}>{grid(date,monday).slice(0,7).map(d=><span key={d.getDay()}>{d.toLocaleDateString(undefined,{weekday:'narrow'})}</span>)}</div>
   <div className={mobile('clip')} style={{height:42+210*ratio}}>
    {month(date,calendar?shift:0)}
    {calendar&&shift!==0&&month(adjacent,neighbor,true)}
   </div>
   <Button className={mobile('handle')} aria-label={label('fold')} aria-expanded={expanded} onClick={()=>onFold(!expanded)}/>
  </div>
  <div ref={track} className={mobile('track')} data-ignore-swipe="true" data-settling={settling} {...handlers(false)}>
   <div className={mobile('page')} ref={list} style={{transform:transform(calendar?0:shift)}}>
    <AgendaList tasks={tasks} date={date} today={today} compact={compact}/>
   </div>
   {!calendar&&shift!==0&&<div className={mobile('page')} inert style={{transform:transform(neighbor)}}>
    <AgendaList tasks={tasks} date={adjacent} today={today} compact={compact}/>
   </div>}
  </div>
 </>;
}
