import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { TaskTableField } from '../../../types';
import { clampWidth, moveColumn, patchColumn, type Column, type Layout } from './layout';

interface Drag {
	id: TaskTableField;
	pointer: number;
	start: number;
	initialWidth: number;
	width: number;
	kind: 'resize' | 'move';
	active: boolean;
	before?: TaskTableField;
	x: number;
	win: Window;
	frame?: number;
	stop: () => void;
}

type Preview = {width: number; id: TaskTableField} | {line: number; height: number; id: TaskTableField};

/** Drag state is local to one window. Only pointerup writes preferences. */
export function useColumns(scrollRef: RefObject<HTMLDivElement | null>, layout: Layout, change: (layout: Layout)=>void) {
	const current = useRef<Drag | null>(null);
	const suppress = useRef(false);
	const [preview, show] = useState<Preview>();
	function finish(commit: boolean) {
		const drag = current.current;
		if (!drag) return;
		current.current = null;
		drag.stop();
		show(undefined);
		if (commit && drag.active) {
			change(drag.kind === 'resize' ? patchColumn(layout,drag.id,{width:drag.width}) : moveColumn(layout,drag.id,drag.before));
		}
	}
	useEffect(()=>()=>{current.current?.stop(); current.current = null;},[]);
	function start(event: ReactPointerEvent<HTMLElement>, column: Column, kind: Drag['kind']) {
		if (current.current) { finish(false); return; }
		if (event.button !== 0 || !event.isPrimary) return;
		suppress.current = false;
		if (kind === 'move' && column.id === 'description') return;
		const owner = event.currentTarget;
		const win = owner.ownerDocument.defaultView!;
		owner.setPointerCapture(event.pointerId);
		const cancel = () => finish(false);
		const escape = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				cancel();
			}
		};
		const drag: Drag = {
			id:column.id, pointer:event.pointerId, start:event.clientX, x:event.clientX,
			width:column.width, initialWidth:column.width, kind, active:false, win,
			stop:()=>{
				win.removeEventListener('keydown',escape,true);
				win.removeEventListener('blur',cancel);
				if (drag.frame !== undefined) win.cancelAnimationFrame(drag.frame);
			},
		};
		win.addEventListener('keydown',escape,true);
		win.addEventListener('blur',cancel);
		current.current = drag;
	}
	function target(drag: Drag) {
		const el = scrollRef.current;
		const head = el?.querySelector<HTMLElement>('[data-table-head]');
		if (!el || !head) return;
		const rect = el.getBoundingClientRect();
		const columns = [...head.querySelectorAll<HTMLElement>('[role=columnheader]')];
		const frozen = columns[1].getBoundingClientRect().right;
		const edge = Math.min(36, (rect.right - frozen)/3);
		const dx = drag.x < frozen + edge ? -10 : drag.x > rect.right-edge ? 10 : 0;
		if (dx && drag.frame === undefined) {
			drag.frame = drag.win.requestAnimationFrame(()=>{
				drag.frame = undefined;
				const left = el.scrollLeft;
				el.scrollLeft += dx;
				if (left !== el.scrollLeft) target(drag);
			});
		}
		const next = columns.slice(2).find(element => {
			const r = element.getBoundingClientRect();
			return drag.x < r.left + r.width/2;
		});
		drag.before = next?.dataset.field as TaskTableField | undefined;
		const position = next?.getBoundingClientRect().left ?? columns.at(-1)!.getBoundingClientRect().right;
		const line = Math.max(frozen,position) - head.getBoundingClientRect().left;
		show({id:drag.id, line, height:el.clientHeight});
	}
	function handlers(column: Column, kind: Drag['kind']) {
		return {
			onPointerDown: (e: ReactPointerEvent<HTMLElement>)=>start(e,column,kind),
			onPointerMove: (e: ReactPointerEvent<HTMLElement>)=>{
				const drag = current.current;
				if (!drag || drag.pointer !== e.pointerId) return;
				const delta = e.clientX - drag.start;
				if (!drag.active && Math.abs(delta) < (kind === 'resize' ? 2 : 6)) return;
				drag.active = true;
				suppress.current = true;
				drag.x = e.clientX;
				if (kind === 'resize') {
					drag.width = clampWidth(column.id,drag.initialWidth + delta);
					show({id:column.id,width:drag.width});
				} else target(drag);
			},
			onPointerUp: (e: ReactPointerEvent<HTMLElement>)=>{if(current.current?.pointer === e.pointerId) finish(true);},
			onPointerCancel: (e: ReactPointerEvent<HTMLElement>)=>{if(current.current?.pointer === e.pointerId) finish(false);},
			onLostPointerCapture: (e: ReactPointerEvent<HTMLElement>)=>{if(current.current?.pointer === e.pointerId) finish(false);},
		};
	}
	return {handlers, preview, suppress};
}
