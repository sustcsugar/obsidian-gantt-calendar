import { Button } from './Controls';
import { Icon } from './Icon';
import { ContextMenuClasses } from '../../utils/bem';
import { placeSubmenu, type RectLike, type Side } from './submenuGeometry';
import { useWindowDismiss, useEscapeDelegate } from './useSubmenuDom';
import {
	useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import type { MenuItemDef } from './DropdownMenu';
import { isPhoneNow } from '../utils/platform';
import type { SubmenuController } from './useSubmenuController';

export type { Pt } from './submenuGeometry';

export type SubmenuHost = SubmenuController;

const GAP = 4;

const rectOf = (el: Element): RectLike => {
	const r = el.getBoundingClientRect();
	return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
};

/**
 * 带子面板的菜单项（TSK-231/232/233）：桌面悬停由 useSubmenuController 统一判定，
 * 子面板经 portal 定位；触屏点击内联展开。enter/leave 只登记候选，键盘与点击立即生效。
 */
export function SubmenuItem({ item, host }: { item: MenuItemDef; host: SubmenuHost }) {
	const { openKey, registerTrigger, hoverSub, open, dismiss, unsuppress, close } = host;
	const key = item.key;
	const openNow = openKey === key;
	const triggerRef = useRef<HTMLButtonElement | null>(null);
	const panelRef = useRef<HTMLDivElement | null>(null);
	const focusChildRef = useRef(false);
	const [placement, setPlacement] = useState<{ side: Side; x: number; y: number } | null>(null);
	const phone = isPhoneNow();

	const refCallback = (el: HTMLButtonElement | null) => { triggerRef.current = el; registerTrigger(key, el); };
	const doc = triggerRef.current?.ownerDocument;
	useWindowDismiss(openNow && !phone, panelRef, () => dismiss(key));
	useEscapeDelegate(triggerRef, () => { dismiss(key); triggerRef.current?.focus({ preventScroll: true }); });

	// 打开后按测量尺寸定位：右开 → 右缘翻转 → 上下偏移
	useLayoutEffect(() => {
		if (!openNow || phone || !triggerRef.current || !panelRef.current) { setPlacement(null); return; }
		const win = triggerRef.current.ownerDocument.defaultView;
		if (!win) return;
		const t = rectOf(triggerRef.current), p = rectOf(panelRef.current);
		setPlacement(placeSubmenu(t, { width: p.width, height: p.height }, { width: win.innerWidth, height: win.innerHeight }, GAP));
	}, [openNow, phone]);

	// 键盘打开后聚焦子面板首项
	useEffect(() => {
		if (!openNow || !focusChildRef.current) return;
		panelRef.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true });
		focusChildRef.current = false;
	}, [openNow]);

	const openWithFocus = (focusChild: boolean) => {
		focusChildRef.current = focusChild;
		open(key);
	};

	const onTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
		if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
			e.preventDefault(); e.stopPropagation();
			if (openNow) { panelRef.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus(); return; }
			openWithFocus(true);
		} else if (e.key === 'ArrowLeft' && openNow) { e.preventDefault(); e.stopPropagation(); dismiss(key); }
	};
	const onPanelKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
		if (e.key === 'Escape' || e.key === 'ArrowLeft') {
			e.preventDefault(); e.stopPropagation();
			dismiss(key);
			triggerRef.current?.focus({ preventScroll: true });
		}
	};

	const children = item.children ?? [];
	const run = (child: MenuItemDef) => () => {
		dismiss(key);
		if (!child.keepOpen) close();
		child.onClick?.();
	};
	const panel = (
		<div ref={panelRef} role="menu" data-gc-submenu-popup onKeyDown={onPanelKeyDown}
			className={`${ContextMenuClasses.container} ${ContextMenuClasses.submenu}`}
			style={phone ? undefined : { position: 'fixed', left: placement?.x ?? -9999, top: placement?.y ?? -9999 }}>
			{children.map(child => child.header !== undefined
				? <div key={child.key} className={ContextMenuClasses.submenuHeader}>{child.header}</div>
				: <Button key={child.key} role="menuitem" disabled={child.disabled} aria-checked={child.checked}
					className={[ContextMenuClasses.item, child.disabled && ContextMenuClasses.itemDisabled].filter(Boolean).join(' ')}
					onClick={run(child)}>
					{child.icon && <Icon icon={child.icon} className={ContextMenuClasses.itemIcon}/>}
					<span className={ContextMenuClasses.itemLabel}>{child.title}</span>
					{child.checked && <Icon icon="check" className={ContextMenuClasses.itemEnd}/>}
				</Button>)}
		</div>
	);

	return (
		<>
			<Button ref={refCallback} role="menuitem" aria-haspopup="menu" aria-expanded={openNow} data-submenu-open={openNow}
				data-menu-key={key} disabled={item.disabled}
				className={[ContextMenuClasses.item, item.disabled && ContextMenuClasses.itemDisabled].filter(Boolean).join(' ')}
				onMouseEnter={() => hoverSub(key)}
				onMouseLeave={() => unsuppress(key)}
				onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.preventDefault(); e.stopPropagation(); openNow ? dismiss(key) : openWithFocus(true); }}
				onKeyDown={onTriggerKeyDown}>
				{item.icon && <Icon icon={item.icon} className={ContextMenuClasses.itemIcon}/>}
				<span className={ContextMenuClasses.itemLabel}>{item.title}</span>
				<Icon icon="chevron-right" className={ContextMenuClasses.itemEnd}/>
			</Button>
			{openNow && doc && (phone ? panel : createPortal(panel, doc.body))}
		</>
	);
}
