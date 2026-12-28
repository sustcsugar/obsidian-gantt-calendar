import { useCallback, useEffect, useRef, useState } from 'react';
import { SubmenuIntent } from './submenuIntent';
import { isPhoneNow } from '../utils/platform';

/** 悬停打开延迟（毫秒） */
export const SUBMENU_OPEN_DELAY = 80;

export interface SubmenuController {
	openKey: string | null;
	/** 触发按钮登记表（key → 元素） */
	triggers: Map<string, HTMLElement>;
	registerTrigger: (key: string, el: HTMLElement | null) => void;
	/** 指针进入子菜单触发行：无子菜单时延迟打开；已有子菜单时只作候选，不抢占 */
	hoverSub: (key: string) => void;
	/** 指针进入普通项：清除待打开计时；已有子菜单时只作候选 */
	hoverPlain: () => void;
	/** 指针离开整个菜单：清除待打开计时 */
	hoverOut: () => void;
	/** 显式打开（点击 / 键盘），立即生效 */
	open: (key: string) => void;
	/** 显式关闭某子菜单并抑制悬停重开，直到指针离开该行 */
	dismiss: (key: string) => void;
	unsuppress: (key: string) => void;
	/** 焦点被键盘移到别处：立即关闭子菜单 */
	focusMoved: (target: EventTarget | null) => void;
	close: () => void;
}

const rectOf = (el: Element) => {
	const r = el.getBoundingClientRect();
	return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};
type PendingTimer = { win: Window; id: number };

function cancelTimer(timer: { current: PendingTimer | null }) {
	if (!timer.current) return;
	timer.current.win.clearTimeout(timer.current.id);
	timer.current = null;
}

const placed = (r: { left: number; top: number }) => r.left > -9000 && r.top > -9000;

/**
 * 子菜单悬停控制器（TSK-232 复盘）：唯一真源是 document 捕获阶段的指针轨迹，
 * enter/leave 事件只负责登记候选与待打开计时，不再直接切换，避免事件顺序绕过保护。
 */
export function useSubmenuController(close: () => void): SubmenuController {
	const [openKey, setOpenState] = useState<string | null>(null);
	const openRef = useRef<string | null>(null);
	const intentRef = useRef(new SubmenuIntent());
	const triggers = useRef(new Map<string, HTMLElement>()).current;
	const openTimer = useRef<PendingTimer | null>(null);
	const deadlineTimer = useRef<PendingTimer | null>(null);
	const lastSample = useRef<{ x: number; y: number } | null>(null);
	const suppress = useRef(new Set<string>());

	const clearOpenTimer = useCallback(() => cancelTimer(openTimer), []);
	const clearDeadline = useCallback(() => cancelTimer(deadlineTimer), []);
	const setOpenKey = useCallback((key: string | null) => {
		openRef.current = key;
		intentRef.current.unbind();
		setOpenState(key);
	}, []);

	const registerTrigger = useCallback((key: string, el: HTMLElement | null) => {
		if (el) triggers.set(key, el); else triggers.delete(key);
	}, [triggers]);

	const open = useCallback((key: string) => {
		clearOpenTimer(); clearDeadline();
		suppress.current.delete(key);
		setOpenKey(key);
	}, [clearOpenTimer, clearDeadline, setOpenKey]);

	const hoverSub = useCallback((key: string) => {
		clearOpenTimer();
		if (isPhoneNow() || openRef.current !== null || suppress.current.has(key)) return;
		const win = triggers.get(key)?.ownerDocument.defaultView;
		if (!win) return;
		const id = win.setTimeout(() => { openTimer.current = null; open(key); }, SUBMENU_OPEN_DELAY);
		openTimer.current = { win, id };
	}, [clearOpenTimer, open, triggers]);

	const hoverPlain = useCallback(() => { clearOpenTimer(); }, [clearOpenTimer]);
	const hoverOut = useCallback(() => { clearOpenTimer(); }, [clearOpenTimer]);
	const dismiss = useCallback((key: string) => {
		clearOpenTimer(); clearDeadline();
		if (openRef.current === key) setOpenKey(null);
		suppress.current.add(key);
	}, [clearOpenTimer, clearDeadline, setOpenKey]);
	const unsuppress = useCallback((key: string) => { suppress.current.delete(key); }, []);

	const focusMoved = useCallback((target: EventTarget | null) => {
		if (openRef.current === null) return;
		const el = target as HTMLElement | null;
		if (el?.closest?.('[data-gc-submenu-popup]') || el?.closest?.('[data-submenu-open="true"]')) return;
		clearOpenTimer(); clearDeadline();
		setOpenKey(null);
	}, [clearOpenTimer, clearDeadline, setOpenKey]);

	// 轨迹采样：只在有子菜单打开时监听；单一定时器按最近截止时间驱动有界切换
	const sample = useCallback((x: number, y: number) => {
		const key = openRef.current;
		if (key === null) return;
		const intent = intentRef.current;
		const trigger = triggers.get(key);
		if (!trigger) return;
		const doc = trigger.ownerDocument;
		const win = doc.defaultView;
		if (!win) return;
		const el = doc.elementFromPoint(x, y);
		const inPanel = !!el?.closest('[data-gc-submenu-popup]');
		const inRow = !inPanel && !!el && trigger.contains(el);
		const candidateKey = el?.closest('[data-menu-key]')?.getAttribute('data-menu-key') ?? null;
		const candidate = candidateKey && candidateKey !== key ? candidateKey : null;
		if (!intent.bound) {
			const panel = doc.querySelector('[data-gc-submenu-popup]');
			const pr = panel ? rectOf(panel) : null;
			if (!panel || (pr && placed(pr))) intent.bind(rectOf(trigger), pr);
		}
		lastSample.current = { x, y };
		const t = win.performance.now();
		const { action, deadline } = intent.sample(x, y, t, { row: inRow, panel: inPanel, candidate });
		if (action?.type === 'switch') {
			clearDeadline();
			if (action.key && triggers.has(action.key)) open(action.key); else setOpenKey(null);
			return;
		}
		clearDeadline();
		if (deadline !== null) {
			const id = win.setTimeout(() => {
				deadlineTimer.current = null;
				const s = lastSample.current;
				if (s) sample(s.x, s.y);
			}, Math.max(0, deadline - t));
			deadlineTimer.current = { win, id };
		}
	}, [open, setOpenKey, triggers, clearDeadline]);

	useEffect(() => {
		if (openKey === null || isPhoneNow()) return;
		const doc = triggers.get(openKey)?.ownerDocument;
		if (!doc) return;
		const onMove = (e: PointerEvent) => sample(e.clientX, e.clientY);
		doc.addEventListener('pointermove', onMove, true);
		return () => { doc.removeEventListener('pointermove', onMove, true); clearDeadline(); };
	}, [openKey, sample, clearDeadline, triggers]);

	useEffect(() => clearOpenTimer, [clearOpenTimer]);

	return { openKey, triggers, registerTrigger, hoverSub, hoverPlain, hoverOut, open, dismiss, unsuppress, focusMoved, close };
}
