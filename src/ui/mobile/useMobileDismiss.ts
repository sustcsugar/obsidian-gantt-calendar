import { useEffect, useRef, type RefObject } from 'react';

interface MobileDismissHandlers {
	captureKeys?: boolean;
	outside(): void;
	keyDown(event: KeyboardEvent): void;
	/** 判断一次点击是否仍属于当前临时层；缺省时保留标题行与弹层内部点击。 */
	inside?(target: Element): boolean;
}

/**
 * 为移动端标题行的弹层与搜索框挂载外部点击和键盘监听。
 * 宿主监听集中在工具模块里，保持 React 组件不直接操作 DOM。
 */
export function useMobileDismiss(
	active: boolean,
	root: RefObject<HTMLElement | null>,
	handlers: MobileDismissHandlers,
) {
	const capture = handlers.captureKeys ?? false;
	const latest = useRef(handlers);
	useEffect(() => {
		latest.current = handlers;
	});
	useEffect(() => {
		if (!active) return;
		const doc = root.current?.ownerDocument
			?? (typeof activeDocument !== 'undefined' ? activeDocument : document);
		const win = doc.defaultView ?? window;
		const click = (event: MouseEvent) => {
			const target = event.target as Element | null;
			if (!target) return;
			const inside = latest.current.inside?.(target) ??
				!!(target.closest('[data-main-top]') || target.closest('[data-popover]'));
			if (inside) return;
			latest.current.outside();
			event.preventDefault();
			event.stopPropagation();
		};
		const keyDown = (event: KeyboardEvent) => latest.current.keyDown(event);
		doc.addEventListener('click', click, true);
		win.addEventListener('keydown', keyDown, capture);
		return () => {
			doc.removeEventListener('click', click, true);
			win.removeEventListener('keydown', keyDown, capture);
		};
	}, [active, root, capture]);
}
