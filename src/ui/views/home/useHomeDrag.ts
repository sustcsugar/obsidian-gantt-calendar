import { useRef, useLayoutEffect, type PointerEvent as ReactPointerEvent } from 'react';
import { gridPatch, pixel, wholeWidth } from './geometry';
import { minimumWidth, place, type Card } from './layout';

export function useHomeDrag(
	editing: boolean,
	mobile: boolean,
	cards: Card[],
	visible: Card[],
	rendered: Card[],
	set: (cards: Card[]) => void,
	measuredWidth: number,
	source: Card[],
) {
	const stopDrag = useRef<(() => void) | undefined>(undefined);
	useLayoutEffect(() => () => stopDrag.current?.(), [editing]);
	function drag(e: ReactPointerEvent<HTMLButtonElement>, card: Card, resize?: 'corner' | 'right' | 'bottom') {
		if (stopDrag.current || e.button !== 0) return;
		const handle = e.currentTarget,
			grid = handle.closest<HTMLElement>('[data-layout-grid]')!;
		const x = e.clientX,
			y = e.clientY;
		const owner = grid.ownerDocument.defaultView;
		if (!owner) return;
		const win = owner;
		const single = mobile || win.getComputedStyle(grid).display === 'flex';
		// A handle sits at the top. Use the moving edge so even a task list
		// taller than the viewport can swap with the next card in one gesture.
		const index = visible.indexOf(card);
		const origin = grid.getBoundingClientRect();
		const width = measuredWidth || grid.clientWidth || origin.width || 1440;
		const extent = wholeWidth(width);
		const zoom = origin.width ? origin.width / width : 1;
		const bounds = Array.from(grid.children, (el) => el.getBoundingClientRect());

		const positions = bounds.map((b) => ({
			top: pixel((b.top - origin.top) / zoom),
			height: pixel(b.height / zoom),
		}));
		const thresholds = bounds.map((rect, i) => {
			const inset = Math.min(rect.height / 2, 180);
			return i < index ? rect.bottom - inset - bounds[index].top : rect.top + inset - bounds[index].bottom;
		});
		// Grid identity survives sorting. Moving the handle itself can lose pointer capture.
		const pointer = e.pointerId;
		grid.setPointerCapture(pointer);
		let frame = 0,
			clientX = x,
			patch: Partial<Card> = {},
			target = index,
			clientY = y;
		const scroll = grid.closest('.calendar-content');
		const initialScroll = scroll?.scrollTop ?? 0;
		let scrolled = 0;
		function onScroll() {
			scrolled = (scroll?.scrollTop ?? 0) - initialScroll;
			schedule();
		}
		let last = single ? String(index) : '{}',
			slot = last;
		function apply() {
			frame = 0;
			if (last === slot) return;
			last = slot;
			if (single ? target === index : slot === '{}') {
				set(source);
				return;
			}
			if (single) {
				const rows = visible.filter((c) => c !== card);
				rows.splice(target, 0, card);
				if (mobile) set([...rows, ...cards.filter((c) => c.off)]);
				else {
					// Keep the desktop slots when reordering a collapsed preview.
					if (rows.some((row, i) => visible[i].w < minimumWidth(row))) {
						let y = 0;
						set([
							...rows.map((row) => {
								const next = { ...row, y };
								y += row.h;
								return next;
							}),
							...cards.filter((c) => c.off),
						]);
						return;
					}
					set([
						...rows.map((row, i) => ({
							...row,
							x: visible[i].x,
							y: visible[i].y,
							w: visible[i].w,
							h: visible[i].h,
						})),
						...cards.filter((c) => c.off),
					]);
				}
			} else {
				set(place(cards, card.id, patch));
			}
		}
		function schedule() {
			const delta = (clientY - y) / zoom + scrolled;
			if (single) {
				target = thresholds.filter((offset, i) => i !== index && offset < delta * zoom).length;
				slot = String(target);
			} else {
				patch = gridPatch(
					rendered,
					positions,
					index,
					resize === 'bottom' ? 0 : (clientX - x) / zoom,
					resize === 'right' ? 0 : delta,
					extent,
					!!resize,
				);
				slot = JSON.stringify(patch);
			}
			if (!frame && last !== slot) frame = win.requestAnimationFrame(apply);
		}
		function sample(ev: PointerEvent) {
			if (ev.pointerId !== pointer) return;
			clientX = ev.clientX;
			clientY = ev.clientY;
			schedule();
		}
		function stop() {
			win.cancelAnimationFrame(frame);
			grid.onpointermove = grid.onpointerup = grid.onpointercancel = grid.onlostpointercapture = null;
			scroll?.removeEventListener('scroll', onScroll);
			win.removeEventListener('keydown', key, true);
			win.removeEventListener('blur', cancel);
			win.removeEventListener('pagehide', cancel);
			stopDrag.current = undefined;
			if (grid.hasPointerCapture?.(pointer)) grid.releasePointerCapture(pointer);
		}
		function cancel() {
			stop();
			set(source);
		}
		function key(event: KeyboardEvent) {
			if (event.key === 'Escape') {
				event.stopPropagation();
				cancel();
			}
		}
		stopDrag.current = stop;
		grid.onpointermove = sample;
		grid.onpointerup = (ev) => {
			if (ev.pointerId === pointer) {
				sample(ev);
				stop();
				apply();
			}
		};
		grid.onpointercancel = grid.onlostpointercapture = (ev) => {
			if (ev.pointerId === pointer) cancel();
		};
		scroll?.addEventListener('scroll', onScroll);
		win.addEventListener('keydown', key, true);
		win.addEventListener('blur', cancel);
		win.addEventListener('pagehide', cancel);
	}
	return drag;
}
