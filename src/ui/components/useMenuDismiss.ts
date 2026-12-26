import { useEffect, type RefObject } from 'react';
import { isPhoneNow } from '../utils/platform';

export function navigateMenu(event: KeyboardEvent, root: HTMLElement | null) {
	if (!root || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
	const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button:enabled'));
	if (!buttons.length) return;
	event.preventDefault();
	event.stopPropagation();
	const index = buttons.findIndex(button => button === root.ownerDocument.activeElement);
	const n = buttons.length;
	const next = event.key === 'Home' ? 0 : event.key === 'End' ? n - 1 :
		(index + (event.key === 'ArrowUp' ? -1 : 1) + n) % n;
	buttons[next].focus();
}

export function useMenuDismiss(
	active: boolean,
	ref: RefObject<HTMLElement | null>,
	close: () => void,
	trigger?: HTMLElement | null,
	customContent = false,
) {
	useEffect(() => {
		const el = ref.current;
		if (!active || !el) return;
		const doc = el.ownerDocument;
		const prior = trigger ?? doc.activeElement as HTMLElement | null;
		if (!trigger && !isPhoneNow()) el.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
		const outside = (e: MouseEvent) => {
			const target = e.target as Node;
			// 子菜单面板通过 portal 挂在 body 下，仍属于本菜单
			const inSubmenu = target instanceof Element && target.closest('[data-gc-submenu-popup]') !== null;
			if (!el.contains(target) && !trigger?.contains(target) && !inSubmenu) close();
		};
		const key = (e: KeyboardEvent) => {
			if (e.isComposing) return;
			// Esc 逐层（TSK-233）：有子面板打开时先交给触发项关闭子面板并取回焦点
			if (e.key === 'Escape') {
				const sub = el.querySelector<HTMLElement>('[data-submenu-open="true"]');
				if (sub) { e.preventDefault(); e.stopPropagation(); sub.dispatchEvent(new Event('submenuescape')); return; }
			}
			if (e.key === 'Escape' || (!customContent && e.key === 'Tab')) {
				e.preventDefault();
				e.stopPropagation();
				prior?.focus?.({ preventScroll: true });
				close();
			} else if (!customContent) navigateMenu(e, el);
		};
		const event = trigger ? 'click' : 'mousedown';
		doc.addEventListener(event, outside, true);
		doc.addEventListener('keydown', key, true);
		return () => {
			doc.removeEventListener(event, outside, true);
			doc.removeEventListener('keydown', key, true);
			if (!trigger && (doc.activeElement === doc.body || el.contains(doc.activeElement))) prior?.focus?.({ preventScroll: true });
		};
	}, [active, trigger, customContent, close, ref]);
}
