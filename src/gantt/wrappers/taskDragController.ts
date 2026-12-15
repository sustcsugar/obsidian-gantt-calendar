/**
 * 甘特图拖拽状态机
 *
 * 管理任务条拖拽的完整生命周期：
 * 1. setupTaskBarDragging — 为 bar/leftHandle/rightHandle 绑定 mousedown
 * 2. startDragging — 初始化状态、注册全局 mousemove/mouseup
 * 3. handleDragMove — 实时更新任务条视觉位置
 * 4. handleDragEnd — 区分点击/拖拽语义，调用 onDateChange 回调
 *
 * 状态机流转：
 *   mousedown → startDragging → mousemove → handleDragMove（视觉更新）
 *                    ↓
 *              mouseup → handleDragEnd
 *                        ├── !hasMoved → handleTaskClick（点击语义）
 *                        └── hasMoved  → onDateChange（拖拽语义）
 */

import { parseLocalDate, findStartGridUnitIndex, findEndGridUnitIndex, getGridUnitX } from './dateGeometry';
import type { IRenderContext, TaskDragState } from './renderContext';
import type { GanttChartTask } from '../types';
import { Logger } from '../../utils/logger';
import { GanttClasses, setCssProps } from '../../utils/bem';
import type { drawBar } from './drawBar';

type DragTarget = NonNullable<ReturnType<typeof drawBar>> & { minDate: Date };

/**
 * 拖拽时更新任务条及其子元素的视觉位置（乐观更新）
 */
function updateTaskBarVisual(
	ctx: IRenderContext,
	newStart: Date,
	newEnd: Date,
	minDate: Date,
	dragState: TaskDragState,
): void {
	if (!dragState.task) return;
	// 触屏（粗指针）命中区放大，与渲染器创建侧保持一致
	const HANDLE_HIT_AREA = Number(dragState.rightHandleElement?.getAttribute('width') ?? 12);
	const HANDLE_VISUAL_SIZE = 4;

	const startUnitIndex = findStartGridUnitIndex(newStart, minDate, { columnWidth: ctx.columnWidth, granularity: ctx.granularity });
	const endUnitIndex = findEndGridUnitIndex(newEnd, minDate, { columnWidth: ctx.columnWidth, granularity: ctx.granularity });
	const rowIndex = ctx.rowIndexById.get(dragState.task.id) ?? 0;

	const x = getGridUnitX(startUnitIndex, ctx.columnWidth);
	const y = rowIndex * ctx.rowHeight + (ctx.rowHeight - 24) / 2;
	const duration = endUnitIndex - startUnitIndex;
	const barWidth = Math.max(duration * ctx.columnWidth, 20);

	// 更新任务条
	const barEl = dragState.barElement;
	if (barEl) {
		barEl.setAttribute('x', String(x));
		barEl.setAttribute('y', String(y));
		barEl.setAttribute('width', String(barWidth));
	}

	// 更新左手柄
	if (dragState.leftHandleElement) {
		dragState.leftHandleElement.setAttribute('x', String(x));
		dragState.leftHandleElement.setAttribute('y', String(y));
	}
	if (dragState.leftVisualElement) {
		dragState.leftVisualElement.setAttribute('x', String(x + 2));
		dragState.leftVisualElement.setAttribute('y', String(y + 8));
	}

	// 更新右手柄
	const rightHandleX = x + barWidth - HANDLE_HIT_AREA;
	if (dragState.rightHandleElement) {
		dragState.rightHandleElement.setAttribute('x', String(rightHandleX));
		dragState.rightHandleElement.setAttribute('y', String(y));
	}
	if (dragState.rightVisualElement) {
		dragState.rightVisualElement.setAttribute('x', String(rightHandleX + HANDLE_HIT_AREA - 2 - HANDLE_VISUAL_SIZE));
		dragState.rightVisualElement.setAttribute('y', String(y + 8));
	}

	// 同步更新引导条（创建 → 开始）
	const barGroup = barEl?.parentElement as SVGGElement | null;
	if (barGroup) {
		const progress = barGroup.querySelector(`.${GanttClasses.elements.barProgress}`);
		if (progress) {
			progress.setAttribute('x', String(x));
			progress.setAttribute('width', String(barWidth * dragState.task.progress / 100));
		}
		barGroup.querySelector(`.${GanttClasses.elements.barTime}`)?.setAttribute('x', String(x + barWidth + 6));
		const leadBar = barGroup.querySelector(`.${GanttClasses.elements.leadBar}`);
		if (leadBar) {
			const task = dragState.task;
			let leadStart = task.leadStart;
			// 实时推导：如果创建时间早于新起点，添加引导条
			if (!leadStart && task.createdDate) {
				const created = new Date(task.createdDate);
				if (!isNaN(created.getTime()) && created.getTime() < newStart.getTime()) {
					const y2 = created.getFullYear();
					const m2 = String(created.getMonth() + 1).padStart(2, '0');
					const d2 = String(created.getDate()).padStart(2, '0');
					leadStart = `${y2}-${m2}-${d2}`;
				}
			}
			if (leadStart) {
				const leadStartDate = parseLocalDate(leadStart);
				const leadUnitIdx = findStartGridUnitIndex(leadStartDate, ctx.minDate!, { columnWidth: ctx.columnWidth, granularity: ctx.granularity });
				const leadX = getGridUnitX(leadUnitIdx, ctx.columnWidth);
				const leadWidth = Math.max(x - leadX, 0);
				leadBar.setAttribute('x', String(leadX));
				leadBar.setAttribute('y', String(y));
				leadBar.setAttribute('width', String(leadWidth));
			}
		}
	}
}

/**
 * 日期加减天数
 */
function addDays(date: Date, days: number): Date {
	const result = new Date(date);
	result.setDate(result.getDate() + days);
	return result;
}

/**
 * 创建拖拽控制器
 *
 * @param ctx 渲染器共享状态
 * @param onDateChange 拖拽完成回调（task, newStart, newEnd）
 * @param onTaskClick 任务点击回调
 * @param getTask 根据稳定 ID 获取当前行
 */
export function createTaskDragController(
	ctx: IRenderContext,
	getTask: (id: string) => GanttChartTask | undefined,
	onDateChange?: (task: GanttChartTask, start: Date, end: Date) => void | Promise<void>,
	onTaskClick?: (task: GanttChartTask) => void,
): {
	setupTaskBarDragging: (barGroup: SVGGElement, taskId: string, target: DragTarget) => void;
	handleDragMove: (e: PointerEvent) => void;
	handleDragEnd: (e: PointerEvent) => void;
	addDays: (date: Date, days: number) => Date;
	destroy: () => void;
} {
	const state = ctx.taskDragState;
	const owner = ctx.ganttContainer?.ownerDocument ?? activeDocument;

	function setupTaskBarDragging(barGroup: SVGGElement, taskId: string, target: DragTarget): void {
		setCssProps(barGroup as unknown as HTMLElement, { touchAction: 'none' });
		const bind = (element: SVGRectElement, type: 'move' | 'resize-left' | 'resize-right') => {
			element.addEventListener('pointerdown', e => {
				if (e.button !== 0 || state.isDragging) return;
				e.preventDefault();
				if (type !== 'move') e.stopPropagation();
				startDragging(taskId, type, e.clientX, target);
			});
		};
		bind(target.left, 'resize-left');
		bind(target.right, 'resize-right');
		bind(target.bar, 'move');
	}

	function startDragging(
		taskId: string,
		dragType: 'move' | 'resize-left' | 'resize-right',
		startX: number,
		{ minDate, bar, left: leftHandle, right: rightHandle }: DragTarget
	): void {
		const latestTask = getTask(taskId);
		if (!latestTask) {
			Logger.warn('TaskDragController', `Task ${taskId} not found in current tasks during drag start`);
			return;
		}

		Object.assign(state, {
			isDragging: true,
			dragType,
			task: latestTask,
			startX,
			originalStart: parseLocalDate(latestTask.start),
			originalEnd: parseLocalDate(latestTask.end),
			taskMinDate: minDate,
			hasMoved: false,
			barElement: bar,
			leftHandleElement: leftHandle,
			rightHandleElement: rightHandle,
			leftVisualElement: null,
			rightVisualElement: null,
		});

		// 保存视觉元素引用（小白点，通过 pointer-events: none 识别）
		const barGroup = bar.parentElement;
		if (barGroup) {
			const allRects = Array.from(barGroup.querySelectorAll('rect'));
			const visuals = allRects.filter(r => r.style?.pointerEvents === 'none');
			const barX = parseFloat(bar.getAttribute('x') || '0');
			const barWidth = parseFloat(bar.getAttribute('width') || '0');

			state.leftVisualElement = visuals.find(v => {
				const vx = parseFloat(v.getAttribute('x') || '0');
				return vx < barX + barWidth / 2;
			}) as SVGRectElement || null;

			state.rightVisualElement = visuals.find(v => {
				const vx = parseFloat(v.getAttribute('x') || '0');
				return vx >= barX + barWidth / 2;
			}) as SVGRectElement || null;
		}

		setCssProps(owner.body, {
			cursor: dragType === 'move' ? 'grabbing' : dragType === 'resize-left' ? 'w-resize' : 'e-resize',
			userSelect: 'none',
		});

		owner.addEventListener('pointermove', handleDragMove);
		owner.addEventListener('pointerup', handleDragEnd);
		owner.addEventListener('pointercancel', destroy);
	}

	function dragRange(delta: number): [Date, Date] {
		const start = state.originalStart!;
		const end = state.originalEnd!;
		if (state.dragType === 'resize-left') {
			const next = addDays(start, delta);
			return [next > end ? end : next, end];
		}
		if (state.dragType === 'resize-right') {
			const next = addDays(end, delta);
			return [start, next < start ? start : next];
		}
		return [addDays(start, delta), addDays(end, delta)];
	}

	function handleDragMove(e: PointerEvent): void {
		if (!state.isDragging) return;
		const deltaX = e.clientX - state.startX;
		if (Math.abs(deltaX) > 3) state.hasMoved = true;
		const [start, end] = dragRange(Math.round(deltaX / ctx.columnWidth));
		updateTaskBarVisual(ctx, start, end, state.taskMinDate!, state);
	}

	function handleDragEnd(e: PointerEvent): void {
		if (!state.isDragging) return;

		const { task, startX, hasMoved } = state;

		state.isDragging = false;
		setCssProps(owner.body, { cursor: '', userSelect: '' });
		owner.removeEventListener('pointermove', handleDragMove);
		owner.removeEventListener('pointerup', handleDragEnd);
		owner.removeEventListener('pointercancel', destroy);

		state.justFinishedDragging = true;
		window.setTimeout(() => { state.justFinishedDragging = false; }, 100);
		if (!task) return;
		if (!hasMoved) {
			state.task = null;
			onTaskClick?.(task);
			return;
		}
		const [newStart, newEnd] = dragRange(Math.round((e.clientX - startX) / ctx.columnWidth));
		updateTaskBarVisual(ctx, newStart, newEnd, state.taskMinDate!, state);
		state.task = null;
		if (+newStart === +state.originalStart! && +newEnd === +state.originalEnd!) return;
		if (onDateChange) {
			Promise.resolve(onDateChange(task, newStart, newEnd)).catch((error) => {
				Logger.error('SvgGanttRenderer', 'Error updating task dates:', error);
			});
		}
	}

	/** 强制结束拖拽并清理监听器（用于 renderer destroy / 重渲染前） */
	function destroy(): void {
		if (state.isDragging) {
			updateTaskBarVisual(ctx, state.originalStart!, state.originalEnd!, state.taskMinDate!, state);
		}
		owner.removeEventListener('pointermove', handleDragMove);
		owner.removeEventListener('pointerup', handleDragEnd);
		owner.removeEventListener('pointercancel', destroy);
		state.isDragging = false;
		state.task = null;
		state.justFinishedDragging = false;
		setCssProps(owner.body, { cursor: '', userSelect: '' });
	}

	return { setupTaskBarDragging, handleDragMove, handleDragEnd, addDays, destroy };
}
