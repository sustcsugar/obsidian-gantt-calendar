import { useMenuDismiss } from './useMenuDismiss';
import { MenuSections } from './MenuSections';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ContextMenuClasses, TaskCardClasses } from '../../utils/bem';
import { MOTION, panelVariants, easeOutTransition } from '../motion';
import { isPhoneNow } from '../utils/platform';
import type { MenuItemDef, DropdownMenuSection } from './DropdownMenu';

/** 右键菜单项与下拉菜单共用定义（含 children 子菜单，TSK-230/231） */
export type ContextMenuItemDef = MenuItemDef;
export type ContextMenuSection = DropdownMenuSection;

export interface ContextMenuTriggerProps {
	/** 触发右键菜单的目标内容 */
	children: ReactNode;
	/** 菜单内容：数组内每个元素为一段（段之间显示分隔线） */
	sections: ContextMenuSection[];
	/** 打开前回调 */
	onOpen?: () => void;
	/** 菜单类名 */
	className?: string;
	/** 禁用内置触屏长按（容器自管长按手势时使用，如时间画布的拖动/菜单复用手势） */
	longPressDisabled?: boolean;
}

interface MenuState {
	x: number;
	y: number;
}

/**
 * 声明式右键菜单：替换 registerTaskContextMenu + new Menu()
 * 在 contextmenu 事件位置弹出，点击外部 / Escape 关闭
 */
export function ContextMenuTrigger({
	children,
	sections,
	onOpen,
	className,
	longPressDisabled,
}: ContextMenuTriggerProps): JSX.Element {
	const [state, setState] = useState<MenuState | null>(null);
	const menuRef = useRef<HTMLDivElement | null>(null);
	// 退场动画期间仍挂在触发卡片所属窗口。
	const [card, setCard] = useState<HTMLElement | null>(null);
	const open = useCallback((target: HTMLElement, x: number, y: number) => {
		if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
		setCard(target);
		onOpen?.();
		setState({ x, y });
	}, [onOpen]);

	const handleContextMenu = useCallback((e: ReactMouseEvent<HTMLElement>) => {
		e.preventDefault();
		e.stopPropagation();
		open((e.target as Element).closest<HTMLElement>(`.${TaskCardClasses.block}`) ?? e.currentTarget, e.clientX, e.clientY);
	}, [open]);

	// ===== 触屏长按（500ms）唤出菜单；桌面右键不受影响 =====
	const longPressRef = useRef<{ win: Window; timer: number; x: number; y: number } | null>(null);
	// 只抑制本次长按松手补发的 click，不按时间猜测下一次点按。
	const suppressClickRef = useRef(false);

	const clearLongPress = useCallback(() => {
		const lp = longPressRef.current;
		if (lp) {
			lp.win.clearTimeout(lp.timer);
			longPressRef.current = null;
		}
	}, []);

	useEffect(() => clearLongPress, [clearLongPress]);

	const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
		suppressClickRef.current = false;
		// 子菜单 portal 也会沿 React 树冒泡，点菜单不能启动卡片的长按手势。
		if (!e.currentTarget.contains(e.target as Node)) return;
		if (e.pointerType === 'mouse' || longPressDisabled) return; // 桌面走右键 / 左键点击；容器自管长按
		const x = e.clientX;
		const y = e.clientY;
		const target = (e.target as Element).closest<HTMLElement>(`.${TaskCardClasses.block}`) ?? e.currentTarget;
		const win = target.ownerDocument.defaultView;
		if (!win) return;
		clearLongPress();
		const timer = win.setTimeout(() => {
			longPressRef.current = null;
			suppressClickRef.current = true;
			navigator.vibrate?.(10);
			open(target, x, y);
		}, 500);
		longPressRef.current = { win, timer, x, y };
	}, [open, longPressDisabled, clearLongPress]);

	const handlePointerMove = useCallback((e: ReactPointerEvent) => {
		const lp = longPressRef.current;
		if (!lp) return;
		// 位移超阈值视为滚动/滑动，取消长按
		if (Math.abs(e.clientX - lp.x) > 10 || Math.abs(e.clientY - lp.y) > 10) clearLongPress();
	}, [clearLongPress]);

	const handleClickCapture = useCallback((e: ReactMouseEvent) => {
		if (suppressClickRef.current && e.detail !== 0) {
			suppressClickRef.current = false;
			e.preventDefault();
			e.stopPropagation();
		}
	}, []);

	const close = useCallback(() => setState(null), []);
	useMenuDismiss(!!state, menuRef, close, null, false, card);

	// Keep the menu inside the viewport: flip above / left of the cursor when
	// opening near the bottom / right edge would push the panel off-screen.
	useLayoutEffect(() => {
		if (!state || !menuRef.current) return;
		const win = menuRef.current.ownerDocument.defaultView;
		if (!win) return;
		const rect = menuRef.current.getBoundingClientRect();
		const margin = 8;
		let x = state.x;
		let y = state.y;

		if (y + rect.height > win.innerHeight - margin) {
			y = Math.max(margin, state.y - rect.height);
		}
		if (x + rect.width > win.innerWidth - margin) {
			x = Math.max(margin, state.x - rect.width);
		}

		if (x !== state.x || y !== state.y) {
			setState({ x, y });
		}
	}, [state]);

	// 菜单项渲染（浮动菜单与手机底部面板共用）
	const renderSections = () => <MenuSections context sections={sections} close={close}/>;

	const openAsSheet = state !== null && isPhoneNow();
	const floatingProps = {
		ref: menuRef, role: 'menu',
		className: ContextMenuClasses.container,
		style: { position: 'fixed' as const, left: state?.x, top: state?.y },
	};
	// Motion 的动画起点取自主窗时间轴。在稍后创建的分窗里可能长时间透明或退场不卸载。
	const detached = card?.ownerDocument.defaultView !== window;

	return (
		<div
			className={className}
			style={{ display: 'contents' }}
			onContextMenu={handleContextMenu}
			onPointerDown={handlePointerDown}
			onPointerMove={handlePointerMove}
			onPointerUp={clearLongPress}
			onPointerCancel={clearLongPress}
			onClickCapture={handleClickCapture}
		>
			{children}
			{card && createPortal(
				detached && !openAsSheet ? state && <div {...floatingProps}>{renderSections()}</div> :
				<AnimatePresence>
					{state ? (
						openAsSheet ? (
							// 手机端：底部操作面板（拇指可达，符合移动习惯）
							<Fragment key="context-sheet">
								<motion.div
									className={ContextMenuClasses.sheetOverlay}
									initial={{ opacity: 0 }}
									animate={{ opacity: 1 }}
									exit={{ opacity: 0 }}
									transition={easeOutTransition(MOTION.dur.fast)}
									onClick={close}
								/>
								<motion.div
									key="context-sheet"
									ref={menuRef} role="menu"
									className={`${ContextMenuClasses.container} ${ContextMenuClasses.sheet}`}
									initial={{ y: '100%' }}
									animate={{ y: 0 }}
									exit={{ y: '100%' }}
									transition={easeOutTransition(MOTION.dur.normal)}
								>
									<div className={ContextMenuClasses.sheetGrabber} />
									{renderSections()}
								</motion.div>
							</Fragment>
						) : (
							<motion.div
								key="context-menu"
								{...floatingProps}
								variants={panelVariants}
								initial="initial"
								animate="animate"
								exit="exit"
								transition={easeOutTransition(MOTION.dur.fast)}
							>
								{renderSections()}
							</motion.div>
						)
					) : null}
				</AnimatePresence>,
				card.ownerDocument.body
			)}
		</div>
	);
}
