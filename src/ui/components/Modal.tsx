import { useSettingEscape } from './useSettingEscape';
import { Button } from './Controls';
import { i18n } from '../../i18n/i18n';
import { useEffect, useId, useRef, type JSX, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ModalClasses } from '../../utils/bem';
import { Icon } from './Icon';
import { MOTION, modalVariants, overlayVariants, easeOutTransition } from '../motion';

export interface ModalProps {
	ownerDocument?: Document;
	open: boolean;
	onClose: () => void;
	title?: ReactNode;
	headerActions?: ReactNode;
	expandableHeader?: boolean;
	children: ReactNode;
	className?: string;
	/** 手机任务抽屉需要同时响应宿主键盘高度和 WebKit 可视区域。 */
	mobileSheet?: boolean;
	/** 面板宽度（px），默认自适应 */
	width?: number;
	/** 点击遮罩关闭，默认 true */
	closeOnClickOutside?: boolean;
	/** Esc 关闭，默认 true */
	closeOnEsc?: boolean;
	/** 退出动画完成后触发（用于从宿主安全移除） */
	onExited?: () => void;
}

/**
 * 声明式模态框：portal 渲染到 body
 * 受控组件：open 由父组件状态控制，onClose 负责关闭
 */
export function Modal({
	ownerDocument,
	open,
	onClose,
	title,
	headerActions,
	expandableHeader,
	children,
	className,
	mobileSheet = false,
	width,
	closeOnClickOutside = true,
	closeOnEsc = true,
	onExited,
}: ModalProps): JSX.Element | null {
	const panelRef = useRef<HTMLDivElement | null>(null);
	const overlayRef = useRef<HTMLDivElement | null>(null);
	const titleId = useId();
	const doc = ownerDocument ?? document;
	useSettingEscape(open && closeOnEsc ? ownerDocument : undefined, onClose);
	const escape = useRef({onClose,closeOnEsc});
	escape.current={onClose,closeOnEsc};

	useEffect(() => {
		if (!open) return;
		// 焦点管理：打开时记录来源并聚焦面板（键盘用户可直接 Tab 操作），
		// 关闭后把焦点归还触发元素
		const previouslyFocused = doc.activeElement as HTMLElement | null;
		const panel = panelRef.current;
		(panel?.querySelector<HTMLElement>('[data-gc-initial-focus]') ?? panel)?.focus();
		const handleKeydown = (e: KeyboardEvent) => {
			if (!panel || e.defaultPrevented || e.isComposing) return;
			if (Array.from(doc.querySelectorAll('[data-gc-dialog]')).at(-1) !== panel) return;
			if (doc.querySelector('dialog[open], [data-choice-menu], [data-gc-date-popup]')) return;
			if (e.key === 'Tab') {
				const selector = 'button:enabled,input:enabled:not([type=hidden]),textarea:enabled,select:enabled,a[href],[tabindex]';
				const nodes = Array.from(panel.querySelectorAll<HTMLElement>(selector)).filter(node =>
					node.tabIndex >= 0 && !node.closest('[inert],[hidden],[aria-hidden=true]') &&
					(!panel.getClientRects().length || node.getClientRects().length));
				if (!nodes.length) {
					e.preventDefault();
					panel.focus();
				} else if (!panel.contains(doc.activeElement) || doc.activeElement === panel ||
					doc.activeElement === (e.shiftKey ? nodes[0] : nodes.at(-1))) {
					e.preventDefault();
					(e.shiftKey ? nodes[nodes.length - 1] : nodes[0]).focus();
				}
				return;
			}
			if (e.key !== 'Escape' || !escape.current.closeOnEsc) return;
			e.preventDefault();
			e.stopPropagation();
			escape.current.onClose();
		};
		const capture = !!ownerDocument;
		doc.addEventListener('keydown', handleKeydown, capture);
		const dismissWindow = () => escape.current.onClose();
		if (ownerDocument) doc.defaultView?.addEventListener('pagehide', dismissWindow);
		return () => {
			doc.removeEventListener('keydown', handleKeydown, capture);
			if (ownerDocument) doc.defaultView?.removeEventListener('pagehide', dismissWindow);
			previouslyFocused?.focus?.();
		};
	}, [open, doc, ownerDocument]);

	useEffect(() => {
		if (!open) return;
		const overlay = overlayRef.current;
		const win = overlay?.ownerDocument.defaultView;
		const vv = win?.visualViewport;
		if (!overlay || !win || (!mobileSheet && !vv)) return;
		const KEYBOARD_THRESHOLD_PX = 120;
		let layoutWidth = win.innerWidth;
		let layoutHeight = win.innerHeight;
		// 宿主可能把键盘算进底部安全区。面板内只保留打开时的留白，
		// 键盘高度只用于面板外部的位移，不能在每次视口事件中重读内边距。
		const captureSafeBottom = () => {
			const panel = panelRef.current;
			if (!mobileSheet || !panel) return;
			overlay.style.removeProperty('--gc-sheet-safe-bottom');
			overlay.style.setProperty('--gc-sheet-safe-bottom', win.getComputedStyle(panel).paddingBottom);
		};
		captureSafeBottom();
		const clear = () => {
			overlay.classList.remove(ModalClasses.keyboardOpen);
			overlay.style.removeProperty('--gc-kb-vvh');
			overlay.style.removeProperty('--gc-kb-bottom');
			overlay.style.removeProperty('--gc-vv-top');
			overlay.style.removeProperty('--gc-layout-shrink');
			overlay.style.removeProperty('--gc-sheet-duration');
		};
		const update = () => {
			// 部分 WebView 已为键盘缩短布局视口。旋转后重新建立同宽基准。
			if (win.innerWidth !== layoutWidth) {
				layoutWidth = win.innerWidth;
				layoutHeight = win.innerHeight;
				captureSafeBottom();
			}
			layoutHeight = Math.max(layoutHeight, win.innerHeight);
			const shrink = mobileSheet ? layoutHeight - win.innerHeight : 0;
			// iOS 聚焦后可能平移可视窗口。上下遮挡分别计算，底边差值不能代表键盘高度。
			const top = Math.max(0, vv?.offsetTop ?? 0);
			const height = vv?.height ?? win.innerHeight;
			const bottom = Math.max(0, win.innerHeight - height - top);
			if (mobileSheet ? !top && !bottom && !shrink : bottom <= KEYBOARD_THRESHOLD_PX) {
				clear();
				return;
			}
			overlay.classList.add(ModalClasses.keyboardOpen);
			overlay.style.setProperty('--gc-kb-vvh', `${Math.max(mobileSheet ? 0 : 240, Math.floor(height - 16))}px`);
			overlay.style.setProperty('--gc-kb-bottom', `${Math.ceil(bottom)}px`);
			overlay.style.setProperty('--gc-vv-top', `${Math.ceil(top)}px`);
			if (mobileSheet) {
				overlay.style.setProperty('--gc-layout-shrink', `${shrink}px`);
				// 系统正在移动窗口时直接跟随，避免对已完成的位移再次插值。
				overlay.style.setProperty('--gc-sheet-duration', shrink || top ? '0s' : '');
			}
		};
		update();
		win.addEventListener('resize', update);
		vv?.addEventListener('resize', update);
		vv?.addEventListener('scroll', update);
		return () => {
			vv?.removeEventListener('resize', update);
			vv?.removeEventListener('scroll', update);
			win.removeEventListener('resize', update);
			overlay.style.removeProperty('--gc-sheet-safe-bottom');
			clear();
		};
	}, [open, mobileSheet]);

	const classes = [ModalClasses.overlay, className].filter(Boolean).join(' ');

	return createPortal(
		<AnimatePresence onExitComplete={onExited}>
			{open ? (
				<motion.div
					ref={overlayRef}
					data-mobile-sheet={mobileSheet || undefined}
					className={classes}
					variants={overlayVariants}
					initial={ownerDocument ? false : 'initial'}
					animate="animate"
					exit={ownerDocument ? undefined : 'exit'}
					transition={easeOutTransition(MOTION.dur.normal)}
					onMouseDown={(e) => {
						if (e.currentTarget.ownerDocument.querySelector('[data-choice-menu], [data-gc-date-popup]')) return;
						if (closeOnClickOutside && e.target === e.currentTarget) onClose();
					}}
				>
					<motion.div
						ref={panelRef}
						data-gc-dialog role="dialog" aria-modal="true" aria-labelledby={title!==undefined?titleId:undefined}
						tabIndex={-1}
						className={ModalClasses.panel}
						style={width && !mobileSheet ? { width: `${width}px`, maxWidth: '90vw' } : undefined}
						variants={modalVariants}
						transition={easeOutTransition(MOTION.dur.normal)}
					>
						{title !== undefined ? (
							<div className={ModalClasses.header} data-actions={headerActions ? true : undefined} data-expandable={expandableHeader || undefined}>
								<h2 id={titleId} className={ModalClasses.title}>{title}</h2>
								{headerActions ?? <Button intent="icon" className={ModalClasses.closeBtn} aria-label={i18n.t('common.close')} onClick={onClose}>
									<Icon icon="x" />
								</Button>}
							</div>
						) : null}
						<div className={ModalClasses.content}>{children}</div>
					</motion.div>
				</motion.div>
			) : null}
		</AnimatePresence>,
		doc.body
	);
}
