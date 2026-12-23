import { useRef, useState } from 'react';
import { Button } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import type { IPluginContext } from '../types';
import { useCalendarStore } from '../ui/store/calendarStore';
import { quickMemo } from './Composer';
import { tr } from './model';

export function FloatingMemo({plugin}:{plugin:IPluginContext}) {
	useCalendarStore(s=>s.settingsVersion);
	const [position,move]=useState<{left:string;top:string}>();
	const start=useRef<{x:number;y:number;drag:boolean}|null>(null);
	if(!plugin.settings.memo?.floatingMemo || plugin.settings.disabledViews?.includes('memo'))return null;
	return <Button data-floating-memo style={position} aria-label={tr('速记随想','Quick memo')}
		onPointerDown={e=>{
			e.currentTarget.setPointerCapture(e.pointerId);
			start.current={x:e.clientX,y:e.clientY,drag:false};
		}}
		onPointerMove={e=>{
			const anchor=start.current;
			if(!anchor || !e.currentTarget.hasPointerCapture(e.pointerId))return;
			if(Math.hypot(e.clientX-anchor.x,e.clientY-anchor.y)<6&&!anchor.drag)return;
			anchor.drag=true;
			move({left:'clamp(4px, '+(e.clientX-21)+'px, 100vw - 48px)',top:'clamp(40px, '+(e.clientY-21)+'px, 100dvh - 56px)'});
		}}
		onPointerCancel={()=>{start.current=null;}}
		onClick={e=>{if(!e.detail||!start.current?.drag)quickMemo(plugin);start.current=null;}}>
		<Icon icon="notebook-pen"/>
	</Button>;
}
