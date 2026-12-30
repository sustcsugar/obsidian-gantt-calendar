import { useId, useLayoutEffect, useRef, type JSX, type ReactNode } from 'react';
import { EditTaskModalClasses, setCssProps } from '../../utils/bem';

interface Props {
	title: string;
	anchor: DOMRect | null;
	children: ReactNode;
	actions: ReactNode;
	onClose: () => void;
}

export function AttributeDialog({ title, anchor, children, actions, onClose }: Props): JSX.Element {
	const ref = useRef<HTMLDialogElement>(null);
	useLayoutEffect(() => {
		const el = ref.current!;
		el.showModal();
		const position = () => {
			if (!anchor) return;
			const { innerWidth, innerHeight } = el.ownerDocument.defaultView!;
			const left = Math.max(8, Math.min(anchor.left, innerWidth - el.offsetWidth - 8));
			const top = Math.max(8, Math.min(anchor.bottom + 6, innerHeight - el.offsetHeight - 8));
			setCssProps(el, { '--gc-menu-x': left + 'px', '--gc-menu-y': top + 'px' });
		};
		const observer = new ResizeObserver(position);
		observer.observe(el.ownerDocument.documentElement);
		observer.observe(el);
		position();
		return () => { observer.disconnect(); el.close(); };
	}, [anchor]);
	const ui = EditTaskModalClasses.elements;
	const labelId = useId();
	return <dialog ref={ref} className={ui.popup} aria-labelledby={labelId}
		onKeyDown={e => {
			if (e.key === 'Escape') {
				e.stopPropagation();
				e.preventDefault();
				onClose();
			}
		}}
		onCancel={e => { e.preventDefault(); onClose(); }}
		onClick={e => {
			if (e.target !== e.currentTarget) return;
			const r = e.currentTarget.getBoundingClientRect();
			if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
		}}>
		<div className={ui.popupBar}><strong id={labelId}>{title}</strong>{actions}</div>
		<div className={ui.scrollContainer}>{children}</div>
	</dialog>;
}
