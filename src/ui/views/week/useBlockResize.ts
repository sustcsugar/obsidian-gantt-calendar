import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { TimeBlock, TimeBlockSegment } from './timelineModel';
import { HOUR_PX, MIN_DURATION_MIN, snapMinutes, formatMinutes } from './timelineModel';
import { WeekViewClasses, setCssProps } from '../../../utils/bem';

/**
 * 时间块上下边缘 resize 鼠标状态机（参考甘特 taskDragController 模式）：
 * - mousedown 捕获（stopPropagation，避免触发卡片 HTML5 拖源）
 * - pointermove 以 15 分钟吸附（Alt = 5 分钟），钳制在本列 [00:00, 24:00]
 * - 预览走乐观 DOM 更新（block 的 top/height + 时刻标签 + 悬浮气泡），不触发 React 重渲染
 * - pointerup 提交；未产生时间变化不写回，提交失败时还原预览和时间标签
 *
 * 监听器闭包存于 ref，add/remove 始终匹配同一引用，无泄漏。
 */
export interface BlockResizeCommit {
	(
		block: TimeBlock,
		seg: TimeBlockSegment,
		edge: 'top' | 'bottom',
		newStartMin: number,
		newEndMin: number,
	): Promise<boolean>;
}

interface ActiveResize {
	block: TimeBlock;
	seg: TimeBlockSegment;
	edge: 'top' | 'bottom';
	columnEl: HTMLElement;
	blockEl: HTMLElement;
	newStartMin: number;
	newEndMin: number;
	changed: boolean;
	tipEl: HTMLElement;
}

interface DragHandlers {
	move: (e: PointerEvent) => void;
	end: (e: PointerEvent) => void;
	cancel: (e: PointerEvent) => void;
	restore: () => void;
}

/**
 * resize 手势进行中的模块级标志。
 * 手柄 mousedown 已 stopPropagation，列内 hover 逻辑无法从事件流感知——
 * 直接导出探测函数（与 isContextMenuOpen 同模式），拖边缘期间不出"+ 可添加"ghost
 */
let resizeActive = false;

/** 是否有块边缘 resize 手势正在进行 */
export function isBlockResizing(): boolean {
	return resizeActive;
}

/**
 * 整块拖动的抓取信息（跨视图共享的模块级状态：周视图与侧栏每日时间线）。
 * dragover 阶段 dataTransfer.getData 不可用（只能读 types），落点预览与
 * 边缘锚定所需的偏移/时长存在这里；dragend / drop 清零
 */
export interface BlockDragMeta {
	/** 抓取点相对块顶边的像素偏移（落点 = 指针 - 偏移 = 块上边缘） */
	offsetPx: number;
	/** 任务时长（分钟），落点预览高度与后向点任务锚点计算用 */
	durationMin: number;
}

let blockDragMeta: BlockDragMeta | null = null;

export function setBlockDragMeta(meta: BlockDragMeta): void {
	blockDragMeta = meta;
}

export function getBlockDragMeta(): BlockDragMeta | null {
	return blockDragMeta;
}

export function clearBlockDragMeta(): void {
	blockDragMeta = null;
}

/**
 * @param hourPx 当前时间线每小时的像素数。周视图为常量 50；桌面日视图可缩放（默认 96），
 *   必须传入实际渲染比例，否则像素↔分钟换算按 50 px/h 进行，落点会放大 hourPx / 50 倍（R08-c 宿主缺陷）。
 */
export function useBlockResize(onCommit: BlockResizeCommit, hourPx: number = HOUR_PX) {
	const minutesToPx = useCallback((minutes: number): number => (minutes / 60) * hourPx, [hourPx]);
	const pxToMinutes = useCallback((px: number): number => (px / hourPx) * 60, [hourPx]);
	const activeRef = useRef<ActiveResize | null>(null);
	const handlersRef = useRef<DragHandlers | null>(null);
	const commitRef = useRef(onCommit);
	const pending = useRef(new WeakSet<HTMLElement>());
	commitRef.current = onCommit;

	const detach = useCallback((commit = false) => {
		const handlers = handlersRef.current;
		if (handlers) {
			document.removeEventListener('pointermove', handlers.move);
			document.removeEventListener('pointerup', handlers.end);
			document.removeEventListener('pointercancel', handlers.cancel);
			if (!commit) handlers.restore();
			handlersRef.current = null;
		}
		if (activeRef.current) {
			activeRef.current.tipEl.remove();
			activeRef.current = null;
		}
		resizeActive = false;
		setCssProps(document.body, { cursor: '', userSelect: '' });
	}, []);

	/**
	 * 在块手柄 mousedown 时调用（仅主键）。
	 * 返回 true 表示已接管该手势。
	 */
	const beginResize = useCallback((
		e: ReactPointerEvent,
		block: TimeBlock,
		seg: TimeBlockSegment,
		edge: 'top' | 'bottom',
		columnEl: HTMLElement,
		blockEl: HTMLElement,
	): boolean => {
		if (e.button !== 0 || e.isPrimary === false || pending.current.has(blockEl)) return false;
		e.preventDefault();
		e.stopPropagation();
		detach(); // 防御：上一次手势未正常收尾时先解绑
		resizeActive = true;

		const tipEl = createDiv(WeekViewClasses.elements.resizeTip);
		document.body.appendChild(tipEl);

		const active: ActiveResize = {
			block,
			seg,
			edge,
			columnEl,
			blockEl,
			newStartMin: seg.startMin,
			newEndMin: seg.endMin,
			changed: false,
			tipEl,
		};
		activeRef.current = active;

		const { pointerId, clientY: initialY } = e;
		const { top, height } = blockEl.style;
		const label = blockEl.querySelector(`.${WeekViewClasses.elements.timeBlockTime}`);
		const originalLabel = label?.textContent;
		const restore = () => {
			blockEl.style.top = top;
			blockEl.style.height = height;
			if (label) label.textContent = originalLabel ?? '';
		};
		const move = (ev: PointerEvent) => {
			if (ev.pointerId !== pointerId) return;
			// 先识别返回原像素，再吸附网格，避免改写 10:05 等非整刻时间。
			if (Math.abs(ev.clientY - initialY) < 1) {
				active.newStartMin = active.seg.startMin;
				active.newEndMin = active.seg.endMin;
				active.changed = false;
				restore();
				active.tipEl.textContent = '';
				return;
			}
			const rect = active.columnEl.getBoundingClientRect();
			const minutes = snapMinutes(pxToMinutes(ev.clientY - rect.top), ev.altKey);

			if (active.edge === 'top') {
				// 上边缘：钳制 [0, 段终点 - 最小时长]
				active.newStartMin = Math.max(0, Math.min(minutes, active.seg.endMin - MIN_DURATION_MIN));
			} else {
				// 下边缘：钳制 [段起点 + 最小时长, 24:00]
				active.newEndMin = Math.min(24 * 60, Math.max(minutes, active.seg.startMin + MIN_DURATION_MIN));
			}

			active.changed = active.newStartMin !== active.seg.startMin || active.newEndMin !== active.seg.endMin;
			if (!active.changed) {
				restore();
				active.tipEl.textContent = '';
				return;
			}

			// 乐观 DOM 预览
			active.blockEl.style.top = `${minutesToPx(active.newStartMin)}px`;
			active.blockEl.style.height = `${minutesToPx(active.newEndMin - active.newStartMin)}px`;
			if (label) label.textContent = `${formatMinutes(active.newStartMin)} – ${formatMinutes(active.newEndMin)}`;
			active.tipEl.style.left = `${ev.clientX + 12}px`;
			active.tipEl.style.top = `${ev.clientY - 28}px`;
			active.tipEl.textContent = `${formatMinutes(active.newStartMin)} – ${formatMinutes(active.newEndMin)}`;
		};

		const end = (ev: PointerEvent) => {
			if (ev.pointerId !== pointerId) return;
			const finished = activeRef.current;
			detach(finished?.changed);
			if (!finished || !finished.changed) return; // 未产生时间变化：样式未被改写，无需提交
			pending.current.add(blockEl);
			const settle = (ok: boolean) => {
				pending.current.delete(blockEl);
				if (!ok) restore();
			};
			void commitRef.current(finished.block, finished.seg, finished.edge, finished.newStartMin, finished.newEndMin)
				.then(settle, () => settle(false));
		};

		const cancel = (ev: PointerEvent) => {
			if (ev.pointerId === pointerId) detach();
		};
		handlersRef.current = { move, end, cancel, restore };
		setCssProps(document.body, { cursor: 'ns-resize', userSelect: 'none' });
		document.addEventListener('pointermove', move);
		document.addEventListener('pointerup', end);
		document.addEventListener('pointercancel', cancel);
		return true;
	}, [detach, minutesToPx, pxToMinutes]);

	// 组件卸载时强制解绑（甘特控制器的 destroy 模式）
	useEffect(() => () => detach(), [detach]);

	return beginResize;
}
