import { useLayoutEffect, useRef, type RefObject } from 'react';
import { ContextMenuClasses, ModalClasses } from '../../utils/bem';

/** Attach to the owning Obsidian window, including detached tabs. */
export function useMonthPanelHost(ref: RefObject<HTMLDivElement | null>, anchor: HTMLElement, close: () => void) {
	const doc = anchor.ownerDocument;
	const overlay =
		'.modal-container,.menu,[role="menu"],.' + ContextMenuClasses.container + ',.' + ModalClasses.overlay;
	const cell = useRef(anchor.closest<HTMLElement>('[data-date]'));
	useLayoutEffect(() => {
		const el = ref.current;
		const win = doc.defaultView;
		if (!el || !win) return;
		const parent = cell.current;
		const position = () => {
			const rect = (anchor.isConnected ? anchor : parent)?.getBoundingClientRect();
			if (!rect) return;
			const x = Math.max(8, Math.min(rect.right - el.offsetWidth, win.innerWidth - el.offsetWidth - 8));
			const top =
				rect.bottom + 4 + el.offsetHeight <= win.innerHeight - 8
					? rect.bottom + 4
					: rect.top - el.offsetHeight - 4;
			el.style.setProperty('left', x + 'px');
			el.style.setProperty('top', Math.max(8, top) + 'px');
		};
		const outside = (event: PointerEvent) => {
			const target = event.target as HTMLElement;
			if (!el.contains(target) && !anchor.contains(target) && !target.closest(overlay)) close();
		};
		const escape = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			if (Array.from(doc.querySelectorAll(overlay)).some(node => node.getClientRects().length > 0)) return;
			event.preventDefault();
			event.stopPropagation();
			close();
		};
		position();
		const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
		observer?.observe(el);
		if (parent) observer?.observe(parent);
		win.addEventListener('resize', position);
		doc.addEventListener('pointerdown', outside);
		win.addEventListener('keydown', escape, true);
		el.focus();
		return () => {
			observer?.disconnect();
			win.removeEventListener('resize', position);
			doc.removeEventListener('pointerdown', outside);
			win.removeEventListener('keydown', escape, true);
			(anchor.isConnected ? anchor : parent)?.focus({ preventScroll: true });
		};
	}, [anchor, close, doc, ref]);
}
