import { useSettingEscape } from './useSettingEscape';
import { isMobileWorkspace } from '../utils/platform';
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { DateTimePickerClasses, setCssProps } from '../../utils/bem';

export function usePickerPortal(rootRef: RefObject<HTMLElement | null>) {
	// portal 挂载容器：带 block 类，使 `.gc-date-time-picker .gc-date-time-picker__xxx`
	// 后代选择器在 body 下继续匹配（否则面板布局整体失效）；零尺寸不占布局
	const [containerEl] = useState(() => {
		const el = createDiv(DateTimePickerClasses.block);
		setCssProps(el, { width: '0', height: '0', overflow: 'visible' });
		return el;
	});
	useLayoutEffect(() => {
		const root = rootRef.current!;
		// A nested recurrence editor is in the dialog top layer, above body portals.
		(root.closest('dialog') ?? root.ownerDocument.body).appendChild(containerEl);
		return () => containerEl.remove();
	}, [containerEl]);
	return containerEl;
}

export function usePickerDismiss(open: boolean, containerEl: HTMLElement, rootRef: RefObject<HTMLElement | null>,
	popoverRef: RefObject<HTMLElement | null>, dismiss: () => void, setOpen: (open: boolean) => void) {
	useSettingEscape(open && rootRef.current?.closest('[data-gc-settings]') ? containerEl.ownerDocument : undefined, dismiss);
	// 弹层外点击 / Esc 关闭（未确定的草稿直接丢弃）
	useEffect(() => {
		if (!open) return;
		const doc = containerEl.ownerDocument;
		const onDocMouseDown = (e: MouseEvent) => {
			const target = e.target as Node;
			if (isMobileWorkspace() || rootRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
			setOpen(false);
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape' || e.key === 'BrowserBack') {
				e.preventDefault();
				if (isMobileWorkspace()) e.stopImmediatePropagation(); else e.stopPropagation();
				dismiss();
			}
		};
		doc.addEventListener('mousedown', onDocMouseDown);
		doc.addEventListener('keydown', onKeyDown, true);
		return () => {
			doc.removeEventListener('mousedown', onDocMouseDown);
			doc.removeEventListener('keydown', onKeyDown, true);
		};
	}, [open]);

}
