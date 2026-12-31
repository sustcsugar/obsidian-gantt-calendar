import { useRef, useLayoutEffect, type PointerEvent as ReactPointerEvent } from 'react';
import { columns, gap, step, resizePatch, movePatch } from './geometry';
import { minimumWidth, place, type Card } from './layout';

export function useHomeDrag(
	editing: boolean,
	mobile: boolean,
	cards: Card[],
	visible: Card[],
	rendered: Card[],
	set: (cards: Card[]) => void,
) {
	const stopDrag = useRef<(() => void) | undefined>(undefined);
	useLayoutEffect(() => () => stopDrag.current?.(), [editing]);
	function drag(e: ReactPointerEvent<HTMLButtonElement>, card: Card, resize = false) {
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
		const unit = (origin.width || grid.clientWidth + gap) / columns;
		const bounds = Array.from(grid.children, (el) => el.getBoundingClientRect());
		const active = rendered[index];
		const positions = bounds.map((b) => ({ top: b.top - origin.top, height: b.height }));
		const thresholds = bounds.map((rect, i) => {
			const inset = Math.min(rect.height / 2, 180);
			return i < index ? rect.bottom - inset - bounds[index].top : rect.top + inset - bounds[index].bottom;
		});
		// Grid identity survives sorting. Moving the handle itself can lose pointer capture.
		const pointer = e.pointerId;
		grid.setPointerCapture(pointer);
		let frame = 0,
			dx = 0,
			dy = 0,
			target = index,
			clientY = y;
		const scroll = grid.closest('.calendar-content');
		const initialScroll = scroll?.scrollTop ?? 0;
		let scrolled = 0;
		function onScroll() {
			scrolled = (scroll?.scrollTop ?? 0) - initialScroll;
			schedule();
		}
		let last = single ? String(index) : '0/0';
		function apply() {
			frame = 0;
			const slot = single ? String(target) : dx + '/' + dy;
			if (last === slot) return;
			last = slot;
			if (single ? target === index : !dx && !dy) {
				set(cards);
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
				set(
					place(
						cards,
						card.id,
						resize
							? resizePatch(active, positions[index].height, dx, dy, origin.width)
							: movePatch(rendered, positions, index, dx, dy),
					),
				);
			}
		}
		function schedule() {
			const delta = clientY - y + scrolled;
			dy = Math.round(delta / step);
			if (single) target = thresholds.filter((offset, i) => i !== index && offset < delta).length;
			if (!frame && last !== (single ? String(target) : dx + '/' + dy)) frame = win.requestAnimationFrame(apply);
		}
		function sample(ev: PointerEvent) {
			if (ev.pointerId !== pointer) return;
			dx = Math.round((ev.clientX - x) / unit);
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
			set(cards);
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
