import { useState, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { placeSubmenu } from '../components/submenuGeometry';
import { navigateMenu } from '../components/useMenuDismiss';
import { useSubmenuController } from '../components/useSubmenuController';

export function useChoiceCascade(root:RefObject<HTMLDivElement|null>, trigger:HTMLElement, position:CSSProperties|undefined, close:()=>void) {
	const host = useSubmenuController(close);
	const child = useRef<HTMLDivElement>(null);
	const focus = useRef<string|null>(null);
	const key = host.openKey;
	const doc = trigger.ownerDocument;
	const win = doc.defaultView!;
	const width = win.visualViewport?.width ?? win.innerWidth;
	const [inline,setInline] = useState(width<500);
	const [placement,place] = useState<CSSProperties>({left:-9999,top:-9999});
	useLayoutEffect(()=>{
		const anchor = root.current?.getBoundingClientRect();
		if (!anchor || !position) return;
		const narrow = width<500 || Math.max(anchor.left,width-anchor.right)<244;
		setInline(narrow);
		const row = key && host.triggers.get(key);
		if (inline || narrow || !row || !child.current) return;
		const {top,bottom,height} = row.getBoundingClientRect();
		const point = placeSubmenu({top,bottom,height,left:anchor.left,right:anchor.right,width:anchor.width},
			child.current.getBoundingClientRect(), {width,height:win.innerHeight});
		place({left:point.x,top:point.y});
	},[position,key,inline,width,win,root,host.triggers]);
	const focusField = () => {
		const panel = child.current;
		const selected = panel?.querySelector<HTMLButtonElement>('button[aria-checked=true]') ??
			panel?.querySelector<HTMLButtonElement>('button[data-value]:enabled');
		selected?.focus();
	};
	useLayoutEffect(()=>{
		if (!focus.current) return;
		if (key) focusField();
		else host.triggers.get(focus.current)?.focus();
		focus.current = null;
	},[key,host.triggers]);
	const enter = (group:string)=>{
		if (key===group) { focusField(); return; }
		focus.current = group;
		host.open(group);
	};
	const back = ()=>{
		if (!key) return;
		focus.current = key;
		host.dismiss(key);
	};
	const keyDown = (event:KeyboardEvent)=>{
		const group = (doc.activeElement as HTMLElement)?.dataset?.menuKey;
		if (key && ['Escape','ArrowLeft','BrowserBack'].includes(event.key)) back();
		else if (group && ['ArrowRight','Enter',' '].includes(event.key)) enter(group);
		else if (['ArrowUp','ArrowDown','Home','End'].includes(event.key)) {
			host.hoverOut();
			const inChild = child.current?.contains(doc.activeElement);
			navigateMenu(event,inChild ? child.current : root.current);
			if (!inChild && key) host.focusMoved(doc.activeElement);
			return true;
		} else return false;
		event.preventDefault();
		event.stopPropagation();
		return true;
	};
	return {host,child,inline,back,enter,placement,keyDown};
}
