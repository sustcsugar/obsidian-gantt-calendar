import { useEffect, useRef, type RefObject } from 'react';

/** 分窗移动、缩放与滚动时关闭子面板，避免残留或错位（TSK-233） */
export function useWindowDismiss(active: boolean, panel: RefObject<HTMLElement | null>, onDismiss: () => void) {
	useEffect(() => {
		const el = panel.current;
		const win = el?.ownerDocument.defaultView;
		if (!active || !el || !win) return;
		const scroll = (e: Event) => {
			if (e.target === win || !el.contains(e.target as Node)) onDismiss();
		};
		win.addEventListener('resize', onDismiss);
		win.addEventListener('scroll', scroll, true);
		return () => {
			win.removeEventListener('resize', onDismiss);
			win.removeEventListener('scroll', scroll, true);
		};
	}, [active, panel, onDismiss]);
}

/** 主菜单的 Esc 处理在 document 捕获阶段：有子面板打开时委托给触发项，先关子层并归还焦点 */
export function useEscapeDelegate(triggerRef: RefObject<HTMLElement | null>, onDelegate: () => void) {
	const latest = useRef(onDelegate);
	latest.current = onDelegate;
	useEffect(() => {
		const el = triggerRef.current;
		if (!el) return;
		const handler = () => { latest.current(); };
		el.addEventListener('submenuescape', handler);
		return () => { el.removeEventListener('submenuescape', handler); };
	}, []);
}
