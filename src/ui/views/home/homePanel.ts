import type { RefObject } from 'react';

export type PanelPoint = { x: number; y: number };
const inset = 8;
const limit = (value: number, max: number) => Math.max(0, Math.min(value, max));

// The popover escapes clipping, but its coordinates belong to the current
// calendar viewport. Keep the manual offset relative to that leaf.
export function attachHomePanel(node: HTMLElement, position: RefObject<PanelPoint | undefined>) {
	const view = node.closest<HTMLElement>('.calendar-content');
	const dashboard = node.closest<HTMLElement>('[data-dashboard]');
	const grip = node.querySelector<HTMLElement>('[data-panel-actions]');
	if (!view || !dashboard || !grip || typeof node.showPopover !== 'function' || typeof ResizeObserver === 'undefined')
		return;
	node.popover = 'manual';
	let owner = node.ownerDocument;
	let left = 0,
		top = 0,
		maxX = 0,
		maxY = 0;
	let drag: { id: number; dx: number; dy: number } | undefined;
	const paint = (x: number, y: number) => {
		node.setCssProps({
			'--home-panel-left': left + limit(x, maxX) + 'px',
			'--home-panel-top': top + limit(y, maxY) + 'px',
		});
	};
	const stop = () => {
		if (!drag) return;
		const { id } = drag;
		drag = undefined;
		grip.removeAttribute('data-dragging');
		if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
	};
	const observer = new ResizeObserver(() => fit());
	const changes = new MutationObserver(() => fit());
	const bind = () => {
		observer.disconnect();
		changes.disconnect();
		owner.defaultView?.removeEventListener('blur', stop);
		owner = node.ownerDocument;
		owner.defaultView?.addEventListener('blur', stop);
		observer.observe(owner.body);
		observer.observe(node);
		observer.observe(view);
		// A neighbouring splitter may move the leaf without changing its width.
		for (let parent = view.parentElement; parent && parent !== owner.body; parent = parent.parentElement) {
			observer.observe(parent);
			changes.observe(parent, { attributes: true, attributeFilter: ['class', 'style'] });
		}
	};
	const fit = () => {
		if (!node.isConnected || !node.ownerDocument.defaultView) return;
		if (owner !== node.ownerDocument) {
			stop();
			bind();
		}
		const bounds = dashboard.getBoundingClientRect();
		if (!bounds.width) {
			stop();
			if (node.matches(':popover-open')) node.hidePopover();
			return;
		}
		if (!node.matches(':popover-open')) node.showPopover();
		const rect = view.getBoundingClientRect();
		// The stacked layout reserves space above the scroller. Recover the
		// unreserved frame so subsequent observer deliveries cannot shift it.
		const reserved = view.hasAttribute('data-home-reserved')
			? parseFloat(node.ownerDocument.defaultView.getComputedStyle(view).marginTop)
			: 0;
		left = rect.left + view.clientLeft + inset;
		top = rect.top - reserved + inset;
		const available = Math.max(0, view.clientWidth - 2 * inset);
		const width = Math.min(node.dataset.picker === 'true' ? 248 : 288, available);
		const height = Math.max(0, rect.bottom - inset - top);
		const overlap = Math.max(0, bounds.right + 12 - (left + available - width));
		const stack = overlap > 0 && bounds.width - overlap < 400;
		const room = stack ? Math.min(height, Math.max(64, Math.min(240, Math.floor(height * 0.44)))) : height;
		view.toggleAttribute('data-home-reserved', stack);
		view.setCssProps({ '--home-reserved': (stack ? room + 2 * inset : 0) + 'px' });
		dashboard.setCssProps({ '--home-inset': (stack ? 0 : overlap) + 'px' });
		node.toggleAttribute('data-short-panel', room < 116);
		node.setCssProps({ '--home-panel-room': room + 'px', '--home-panel-width': width + 'px' });
		const size = node.getBoundingClientRect();
		maxX = Math.max(0, available - size.width);
		maxY = Math.max(0, height - size.height);
		paint(position.current?.x ?? maxX, position.current?.y ?? 0);
	};
	const start = (event: PointerEvent) => {
		if (drag || !event.isPrimary || event.button !== 0 || (event.target as Element).closest('button')) return;
		event.preventDefault();
		event.stopPropagation();
		const rect = node.getBoundingClientRect();
		grip.setPointerCapture(event.pointerId);
		drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
		grip.setAttribute('data-dragging', '');
	};
	const move = (event: PointerEvent) => {
		if (!drag || event.pointerId !== drag.id) return;
		const x = limit(event.clientX - left - drag.dx, maxX),
			y = limit(event.clientY - top - drag.dy, maxY);
		position.current = { x, y };
		paint(x, y);
	};
	const end = (event: PointerEvent) => {
		if (event.pointerId !== drag?.id) return;
		if (event.type === 'pointerup') move(event);
		stop();
	};
	bind();
	fit();
	grip.addEventListener('pointerdown', start);
	grip.addEventListener('pointermove', move);
	const endings = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
	for (const name of endings) grip.addEventListener(name, end);
	return () => {
		stop();
		observer.disconnect();
		changes.disconnect();
		owner.defaultView?.removeEventListener('blur', stop);
		grip.removeEventListener('pointerdown', start);
		grip.removeEventListener('pointermove', move);
		for (const name of endings) grip.removeEventListener(name, end);
		view.removeAttribute('data-home-reserved');
		view.style.removeProperty('--home-reserved');
		dashboard.style.removeProperty('--home-inset');
	};
}
