import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

// Main view, Home editor and sidebar may all be mounted in one window.
const openInspector = new WeakMap<Document, () => void>();

/** Keep a non-modal inspector in the owning Obsidian window. Nested pickers own their first Escape. */
export function useQueryPopup(trigger:HTMLButtonElement, close:(escape:boolean)=>void) {
	const ref=useRef<HTMLDivElement>(null);
	const [position,place]=useState<CSSProperties>();
	const latest=useRef(close);
	useLayoutEffect(()=>{latest.current=close;});
	useLayoutEffect(()=>{
		const el=ref.current;
		const doc=trigger.ownerDocument;
		const win=doc.defaultView;
		if (!el || !win) return;
		openInspector.get(doc)?.();
		const dismiss=()=>latest.current(false);
		openInspector.set(doc,dismiss);
		const viewport=win.visualViewport;
		const update=()=>{
			const bounds=trigger.getBoundingClientRect();
			const x=(viewport?.offsetLeft??0)+8,y=(viewport?.offsetTop??0)+8;
			const width=Math.max(0,(viewport?.width??win.innerWidth)-16);
			const height=Math.max(0,(viewport?.height??win.innerHeight)-16);
			const top=Math.max(y,Math.min(bounds.bottom+6,y+height*0.43));
			const left=Math.max(x,Math.min(bounds.left,x+width-el.offsetWidth));
			place({left,top,maxWidth:width,maxHeight:Math.min(height*.8,y+height-top)});
		};
		update();
		const observer=win.ResizeObserver ? new win.ResizeObserver(update):null;
		observer?.observe(el);
		observer?.observe(trigger);
		win.addEventListener('resize',update);
		viewport?.addEventListener('resize',update);
		viewport?.addEventListener('scroll',update);
		el.querySelector<HTMLInputElement>('[data-query-search]')?.focus({preventScroll:true});
		if (!el.contains(doc.activeElement)) el.focus({preventScroll:true});
		return ()=>{
			if (openInspector.get(doc)===dismiss) openInspector.delete(doc);
			observer?.disconnect();
			win.removeEventListener('resize',update);
			viewport?.removeEventListener('resize',update);
			viewport?.removeEventListener('scroll',update);
		};
	},[trigger]);
	useEffect(()=>{
		const doc=trigger.ownerDocument;
		const outside=(event:PointerEvent)=>{
			const target=event.target as Element;
			if (ref.current?.contains(target) || target.closest?.('[data-query-panel-toggle],[data-choice-menu],[data-gc-date-popup],[data-query-header],[data-menu-key]')) return;
			latest.current(false);
		};
		const key=(event:KeyboardEvent)=>{
			if (event.key!=='Escape' || event.isComposing) return;
			// The host can prevent the first Escape at startup before a focused popup sees it.
			if (event.defaultPrevented && !ref.current?.contains(event.target as Node)) return;
			if (ref.current?.querySelector('[aria-expanded=true]') || doc.querySelector('[data-gc-date-popup]')) return;
			event.preventDefault();
			event.stopPropagation();
			latest.current(true);
		};
		doc.addEventListener('pointerdown',outside,true);
		doc.addEventListener('keydown',key,true);
		return ()=>{
			doc.removeEventListener('pointerdown',outside,true);
			doc.removeEventListener('keydown',key,true);
		};
	},[trigger]);
	return {ref,position};
}
