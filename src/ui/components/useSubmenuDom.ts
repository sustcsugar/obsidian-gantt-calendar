import { useEffect, useRef, type RefObject } from 'react';

/** 分窗移动、缩放与滚动时关闭子面板，避免残留或错位（TSK-233） */
export function useWindowDismiss(active: boolean, onDismiss: () => void) {
	useEffect(() => {
		if (!active) return;
		window.addEventListener('resize', onDismiss);
		window.addEventListener('scroll', onDismiss, true);
		return () => { window.removeEventListener('resize', onDismiss); window.removeEventListener('scroll', onDismiss, true); };
	}, [active]);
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
