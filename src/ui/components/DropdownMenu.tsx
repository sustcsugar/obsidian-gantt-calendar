import { useMenuDismiss } from './useMenuDismiss';
import { MenuSections } from './MenuSections';
import { useChoicePosition } from '../mobile/useChoicePosition';
import { i18n } from '../../i18n/i18n';
import {
	useCallback,
	useRef,
	useState,
	type CSSProperties,
	type JSX,
	type MouseEvent as ReactMouseEvent,
	type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { DropdownMenuClasses } from '../../utils/bem';
import { MOTION, panelVariants, easeOutTransition } from '../motion';

export { DropdownMenuClasses } from '../../utils/bem';

export interface MenuItemDef {
	key: string;
	/** 普通项必填；分组标题行（header）可省略 */
	title?: ReactNode;
	checked?: boolean;
	disabled?: boolean;
	icon?: string;
	/** 点击后是否关闭菜单（多选场景设为 true，默认 false） */
	keepOpen?: boolean;
	onClick?: () => void;
	/** 子菜单（TSK-231）：悬停/点击打开二级面板；仅支持一层 */
	children?: MenuItemDef[];
	/** 子面板内的分组标题行（非按钮） */
	header?: ReactNode;
}

export interface DropdownMenuSection {
	items: MenuItemDef[];
}

export interface DropdownMenuProps {
	/** 触发器渲染函数：接收 open 开关事件与 aria 属性 */
	children: (props: { onClick: (e: ReactMouseEvent) => void; 'aria-expanded': boolean }) => ReactNode;
	/** 菜单内容：数组内每项为一段，段之间显示分隔线（与 content 二选一） */
	sections?: DropdownMenuSection[];
	/** 自定义菜单内容渲染（优先级高于 sections，如树形结构） */
	content?: (close: () => void) => ReactNode;
	header?: ReactNode;
	/** 打开前回调（可用于动态计算 sections） */
	onOpen?: () => void;
	onClose?: () => void;
	className?: string;
	/** 菜单面板对齐方向 */
	align?: 'left' | 'right';
	/** 覆盖菜单面板内联样式（如宽度） */
	panelStyle?: CSSProperties;
}

/**
 * 声明式下拉菜单：替换 Obsidian 原生 new Menu()
 * 通过 portal 渲染到 body，点击外部 / Escape 关闭
 */
export function DropdownMenu({
	children,
	sections = [],
	content,
	header,
	onOpen,
	onClose,
	className,
	align = 'right',
	panelStyle,
}: DropdownMenuProps): JSX.Element {
	const [open, setOpen] = useState(false);
	const [trigger, setTrigger] = useState<HTMLElement | null>(null);
	const menuRef = useRef<HTMLDivElement | null>(null);

	const openMenu = useCallback((e: ReactMouseEvent) => {
		e.stopPropagation();
		e.preventDefault();
		setTrigger(e.currentTarget as HTMLElement);
		onOpen?.();
		setOpen(true);
	}, [onOpen]);

	const closeMenu = useCallback(() => {
		setOpen(false);
		setTrigger(null);
		onClose?.();
	}, [onClose]);

	useMenuDismiss(open, menuRef, closeMenu, trigger, !!content);

	const allItems = sections.flatMap((s) => s.items);

	const position = useChoicePosition(menuRef, trigger, align);
	const style: CSSProperties = { position: 'fixed', boxSizing: 'border-box', minWidth: 'min(180px, 100vw - 16px)', ...panelStyle, ...position };

	return (
		<div className={className}>
			{children({ onClick: open ? closeMenu : openMenu, 'aria-expanded': open })}
			{createPortal(
				<AnimatePresence>
					{open && trigger ? (
						<motion.div
							key="dropdown-menu"
							ref={menuRef}
							role={content ? undefined : 'menu'}
							className={DropdownMenuClasses.container}
							style={style}
							variants={panelVariants}
							initial="initial"
							animate="animate"
							exit="exit"
							transition={easeOutTransition(MOTION.dur.fast)}
						>
							{header ? <div className={DropdownMenuClasses.header}>{header}</div> : null}
							{content ? (
								content(closeMenu)
							) : (
								<>
									{allItems.length === 0 ? (
										<div className={DropdownMenuClasses.empty}>{i18n.t('common.noOptions')}</div>
									) : (
										<MenuSections sections={sections} close={closeMenu}/>
									)}
								</>
							)}
						</motion.div>
					) : null}
				</AnimatePresence>,
				trigger?.ownerDocument.body ?? document.body
			)}
		</div>
	);
}
