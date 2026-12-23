import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

export function useChoicePosition(ref: RefObject<HTMLElement | null>, trigger: HTMLElement) {
	const [position, setPosition] = useState<CSSProperties>();
	const doc = trigger.ownerDocument;
	useLayoutEffect(() => {
		const el = ref.current!;
		const win = doc.defaultView!;
		const vv = win.visualViewport;
		const update = () => {
			const r = trigger.getBoundingClientRect();
			const x = (vv?.offsetLeft ?? 0) + 8;
			const y = (vv?.offsetTop ?? 0) + 8;
			const width = (vv?.width ?? win.innerWidth) - 16;
			const height = (vv?.height ?? win.innerHeight) - 16;
			const h = Math.min(el.scrollHeight + 2, height, win.innerHeight * 0.6);
			const below = r.bottom + 5;
			const top = below + h <= y + height || r.top - h - 5 < y ? below : r.top - h - 5;
			setPosition({
				top: Math.max(y, Math.min(top, y + height - h)),
				left: Math.max(x, Math.min(r.left, x + width - el.offsetWidth)),
				maxWidth: width, maxHeight: h,
			});
		};
		update();
		const selected = el.querySelector<HTMLButtonElement>('button[aria-checked=true]:enabled') ?? el.querySelector<HTMLButtonElement>('button:enabled');
		selected?.focus({preventScroll:true});
		if (selected) el.scrollTop = Math.max(0, selected.offsetTop - el.clientHeight / 2);
		win.addEventListener('resize', update);
		doc.addEventListener('scroll', update, true);
		vv?.addEventListener('resize', update);
		vv?.addEventListener('scroll', update);
		return () => {
			win.removeEventListener('resize', update);
			doc.removeEventListener('scroll', update, true);
			vv?.removeEventListener('resize', update);
			vv?.removeEventListener('scroll', update);
			trigger.focus({ preventScroll: true });
		};
	}, [trigger, doc]);
	return position;
}
