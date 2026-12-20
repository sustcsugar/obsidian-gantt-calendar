import { useEffect, useRef, type RefObject } from 'react';

interface TreeListHostOptions {
	menu: string;
	menuRef: RefObject<HTMLDivElement | null>;
	onReset: () => void;
	onOutside: () => void;
	onEscape: () => void;
}

/**
 * Host bridge for TreeList window/document events.
 * Keeping DOM listeners outside the React component lets detached-window hosts
 * stay compatible while the component owns menu and pointer state.
 */
export function useTreeListHost({ menu, menuRef, onReset, onOutside, onEscape }: TreeListHostOptions) {
	const handlers = useRef({ onReset, onOutside, onEscape });
	handlers.current = { onReset, onOutside, onEscape };

	useEffect(() => {
		const win = menuRef.current?.ownerDocument.defaultView
			?? (typeof activeWindow !== 'undefined' ? activeWindow : window);
		const reset = () => handlers.current.onReset();
		win.addEventListener('resize', reset);
		win.addEventListener('orientationchange', reset);
		return () => {
			win.removeEventListener('resize', reset);
			win.removeEventListener('orientationchange', reset);
		};
	}, []);

	useEffect(() => {
		if (!menu) return;
		const doc = menuRef.current?.ownerDocument
			?? (typeof activeDocument !== 'undefined' ? activeDocument : document);
		const outside = (event: Event) => {
			if (menuRef.current?.contains(event.target as Node)) return;
			handlers.current.onOutside();
		};
		const keydown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			handlers.current.onEscape();
		};
		doc.addEventListener('pointerdown', outside);
		doc.addEventListener('mousedown', outside);
		doc.addEventListener('keydown', keydown);
		return () => {
			doc.removeEventListener('pointerdown', outside);
			doc.removeEventListener('mousedown', outside);
			doc.removeEventListener('keydown', keydown);
		};
	}, [menu, menuRef]);
}
