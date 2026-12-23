import { useLayoutEffect, useState, type CSSProperties, type MouseEvent, type RefObject } from 'react';

// Keep the tap relative to the control as the sheet moves or resizes. Keyboard activation uses its center.
export function choiceAlignment(event: MouseEvent<HTMLElement>, { left, width } = event.currentTarget.getBoundingClientRect()) {
	return (event.detail || event.clientX) && width ? Math.min(1, Math.max(0, (event.clientX - left) / width)) : 0.5;
}

export function useChoicePosition(ref: RefObject<HTMLElement | null>, trigger: HTMLElement | null, alignment: number | 'left' | 'right' = 0.5, shortcutBounds?: DOMRect) {
	const [position, setPosition] = useState<CSSProperties>();
	const doc = trigger?.ownerDocument;
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || !doc || !trigger) return;
		const win = doc.defaultView!;
		const vv = win.visualViewport;
		const update = () => {
			// A command suggestion disappears as soon as its token is consumed.
			const r = shortcutBounds ?? trigger.getBoundingClientRect();
			const x = (vv?.offsetLeft ?? 0) + 8;
			const y = (vv?.offsetTop ?? 0) + 8;
			const width = Math.max(0, (vv?.width ?? win.innerWidth) - 16);
			const height = Math.max(0, (vv?.height ?? win.innerHeight) - 16);
			const gap = 5;
			const above = r.top - gap - y;
			const below = y + height - r.bottom - gap;
			const desired = Math.min(el.scrollHeight + 2, height, win.innerHeight * 0.6);
			const openAbove = below < desired && above > below;
			const h = Math.max(0, Math.min(desired, openAbove ? above : below));
			const left = alignment === 'left' ? r.left : alignment === 'right' ? r.right - el.offsetWidth : r.left + r.width * alignment - el.offsetWidth / 2;
			setPosition({
				top: Math.max(y, Math.min(openAbove ? r.top - gap - h : r.bottom + gap, y + height - h)),
				left: Math.max(x, Math.min(left, x + width - el.offsetWidth)),
				maxWidth: width, maxHeight: h,
			});
		};
		update();
		const selected = el.querySelector<HTMLButtonElement>('button[aria-checked=true]:enabled') ?? el.querySelector<HTMLButtonElement>('button:enabled');
		if (el.getAttribute('role') === 'menu') selected?.focus({preventScroll:true});

		const afterSlide = (event: TransitionEvent) => {
			if (event.propertyName === 'translate' && event.target instanceof win.Element && event.target.contains(trigger)) update();
		};
		const observer = win.ResizeObserver ? new win.ResizeObserver(update) : null;
		observer?.observe(el);
		observer?.observe(trigger);
		doc.addEventListener('transitionend', afterSlide);
		win.addEventListener('resize', update);
		doc.addEventListener('scroll', update, true);
		vv?.addEventListener('resize', update);
		vv?.addEventListener('scroll', update);
		return () => {
			observer?.disconnect();
			doc.removeEventListener('transitionend', afterSlide);
			win.removeEventListener('resize', update);
			doc.removeEventListener('scroll', update, true);
			vv?.removeEventListener('resize', update);
			vv?.removeEventListener('scroll', update);
			if (!doc.activeElement || doc.activeElement === doc.body || el.contains(doc.activeElement)) trigger.focus({ preventScroll: true });
		};
	}, [trigger, doc, alignment, shortcutBounds]);

	// The final available height can be shorter than the natural menu, especially above the keyboard.
	useLayoutEffect(() => {
		const el = ref.current;
		const focused = el?.querySelector<HTMLButtonElement>('button:focus');
		if (el && focused) {
			el.scrollTop = Math.max(0, focused.offsetTop - (el.clientHeight - focused.offsetHeight) / 2);
		}
	}, [position?.maxHeight]);
	return position;
}
