/**
 * SVG 甘特图渲染器
 * 自研实现，参考甘特图设计模式
 * 完全控制渲染、交互和样式
 *
 * 布局结构：
 * ┌────────────┬──────────────────────────────┐
 * │ 空白区域   │ 时间轴（水平固定）           │
 * ├────────────┼──────────────────────────────┤
 * │ 任务列表   │ 甘特图（双向滚动）           │
 * │ (垂直固定) │                              │
 * └────────────┴──────────────────────────────┘
 */

import type { GanttChartTask, GanttChartConfig, DateFieldType } from '../types';
import { TimeGranularity } from '../types';
import { calendarDaysBetween, parseLocalDate, findStartGridUnitIndex as findStartIdx, findEndGridUnitIndex as findEndIdx, getGridUnitX as getX, getDateForUnit as getUnit } from './dateGeometry';
import { createTaskDragController } from './taskDragController';
import { reconcileGroups, sameRange, visibleRange, type WindowRange } from './viewport';
import { renderHeader } from './headerRenderer';
import { renderCorner } from './cornerRenderer';
import { renderGrid, renderTodayLine } from './gridRenderer';
import type { IPluginContext,  GCTask } from '../../types';
import { GanttClasses, setCssProps } from '../../utils/bem';
import { TooltipManager, type MousePosition } from '../../utils/tooltipManager';
import { isTouchNow } from '../../ui/utils/platform';
import { Logger } from '../../utils/logger';
import { LinkRenderer } from '../../utils/linkRenderer';
import { getTodayInTimezone } from '../../dateUtils/timezone';
import { drawBar } from './drawBar';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { i18n } from '../../i18n/i18n';
import { fraction, overruns, progressDescription, rowDetails, scheduleStatus } from './rowDetails';
import { App, setIcon } from 'obsidian';

/**
 * SVG 元素辅助方法
 */
function addSvgClass(element: Element, className: string): void {
	const existing = element.getAttribute('class') || '';
	const classes = existing.split(' ').filter(c => c);
	if (!classes.includes(className)) {
		classes.push(className);
	}
	element.setAttribute('class', classes.join(' '));
}

/**
 * SVG 甘特图渲染器
 *
 * 使用 SVG 绘制专业的甘特图
 */
export class SvgGanttRenderer {
	// 多个 SVG 元素
	private headerSvg: SVGSVGElement | null = null;   // 时间轴
	private taskListSvg: SVGSVGElement | null = null;  // 任务列表
	private ganttSvg: SVGSVGElement | null = null;     // 甘特图主体
	private cornerSvg: SVGSVGElement | null = null;    // 左上角空白

	private config: GanttChartConfig;
	private tasks: GanttChartTask[] = [];
	private container: HTMLElement;
	private plugin: IPluginContext;
	private readonly tooltip: TooltipManager;
	private app: App | null;  // Obsidian App 实例

	// 时间颗粒度
	private granularity: TimeGranularity = TimeGranularity.DAY;

	// 尺寸相关
	private headerHeight = 50;
	private rowHeight = 40;
	private chartResize?: ResizeObserver;
	private columnWidth = 50;
	private get taskNumberColumnWidth(): number { return this.taskColumnWidth >= 240 ? 32 : 0; }
	private taskColumnWidth = 240;  // 任务列宽度（包含序号列）
	private preferredWidth = 240;
	private resizerWidth = 4;  // 分隔条宽度
	private padding = 18;

	// 日期范围（用于滚动到今天）
	private minDate: Date | null = null;
	private totalUnits = 0;  // 颗粒度单元数（原totalDays）

	// 布局容器 - 单个 Grid 包含所有元素
	private mainGrid: HTMLElement | null = null;
	private headerContainer: HTMLElement | null = null;
	private taskListContainer: HTMLElement | null = null;
	private ganttContainer: HTMLElement | null = null;
	private cornerContainer: HTMLElement | null = null;
	private resizer: HTMLElement | null = null;  // 分隔条元素

	// 拖动状态
	private isResizing = false;
	// Document-level resize listeners are kept as fields so destroy() can
	// always detach them (anonymous listeners would leak per engine rebuild).
	private resizeMoveHandler: ((e: MouseEvent) => void) | null = null;
	private resizeEndHandler: ((e: MouseEvent) => void) | null = null;

	/**
	 * 行悬停高亮带：每个区域只保留一条矩形，悬停时移动它。
	 * 旧实现给每一行都建一个背景 rect 再改 fill，2000 行就是 2000 个元素 + 逐行改色；
	 * 现在斑马纹交给 CSS 底纹，高亮只动一条。
	 */
	private rowHighlight = {
		taskList: null as SVGRectElement | null,
		gantt: null as SVGRectElement | null,
	};
	/**
	 * 增量更新的定位索引：任务 ID → 行元素 / 条元素，以及 ID → 行号。
	 *
	 * 旧实现每次刷新对**每个任务**做一次 `querySelector('[data-task-row=…]')`，
	 * 2000 行时单次编辑约 6000 次全文档查询（实测 3N+8，见 tests/harness）。
	 * 改成渲染时顺手登记、更新时直接查表。
	 */
	private rowElements = new Map<string, SVGGElement>();
	private barElements = new Map<string, SVGGElement>();
	private rowIndexById = new Map<string, number>();
	private currentHighlightRow = -1;
	private rowLayer?: SVGGElement;
	private barLayer?: SVGGElement;
	private columnLayer?: SVGGElement;
	private rows?: WindowRange;
	private columns?: WindowRange;
	private mountedTasks = new Map<string, GanttChartTask>();
	private viewportFrame?: number;

	// 事件回调
	private onDateChange?: (task: GanttChartTask, start: Date, end: Date) => void | Promise<void>;
	private onProgressChange?: (task: GanttChartTask, progress: number) => void | Promise<void>;
	private startField: DateFieldType = 'startDate';
	private endField: DateFieldType = 'dueDate';

	constructor(
		container: HTMLElement,
		config: GanttChartConfig,
		plugin: IPluginContext,
		_originalTasks: GCTask[] = [],
		app: App | null = null,
		startField: DateFieldType = 'startDate',
		endField: DateFieldType = 'dueDate',
	) {
		this.container = container;
		this.config = config;
		this.plugin = plugin;
		this.tooltip = new TooltipManager(plugin);
		const width = plugin.settings.ganttColumnWidth;
		if (Number.isFinite(width) && width >= 100) this.preferredWidth = width;
		this.taskColumnWidth = this.preferredWidth;
		// _originalTasks 参数保留以保持向后兼容，但不再使用（GanttChartTask 已包含所有必要信息）
		this.app = app ?? plugin?.app ?? null;
		this.onDateChange = config.on_date_change;
		this.startField = startField;
		this.endField = endField;

		// 从配置读取尺寸
		this.headerHeight = config.header_height ?? 50;
		this.columnWidth = config.column_width ?? 50;
		this.padding = config.padding ?? 18;

		// 初始化时间颗粒度
		this.granularity = config.granularity ?? TimeGranularity.DAY;
	}

	/**
	 * 初始化渲染器
	 */
	init(tasks: GanttChartTask[]): void {
		this.tasks = tasks;
		this.render();
	}

	/**
	 * 刷新任务数据
	 */
	refresh(tasks: GanttChartTask[]): void {
		this.tasks = tasks;
		this.render();
	}

	/**
	 * 更新配置（支持颗粒度切换）
	 */
	updateConfig(config: Partial<GanttChartConfig>): void {
		// 更新颗粒度
		if (config.on_date_change) this.onDateChange = config.on_date_change;
		if (config.granularity) {
			this.granularity = config.granularity;
		}

		// 更新配置对象
		this.config = { ...this.config, ...config };

		// 更新尺寸配置（如果提供）
		if (config.header_height !== undefined) {
			this.headerHeight = config.header_height;
		}
		if (config.column_width !== undefined) {
			this.columnWidth = config.column_width;
		}
		if (config.padding !== undefined) {
			this.padding = config.padding;
		}

		// 重新渲染
		this.render();
	}

	/**
	 * 增量更新任务（不完整重建视图）
	 * 只更新受影响的 DOM 元素，保持滚动位置
	 */
	updateTasks(newTasks: GanttChartTask[]): void {
		if (this.taskDragState.isDragging) this.dragController?.destroy();
		const oldTasks = this.tasks;
		const focus = this.captureFocus();
		const old = this.rowIndexById;
		const anchor = focus ? old.get(focus.id) : undefined;
		const chart = this.ganttContainer;
		const top = chart?.scrollTop ?? 0;
		this.tasks = newTasks;
		const reordered = oldTasks.length !== newTasks.length || oldTasks.some((t, i) => t.id !== newTasks[i].id);
		if (reordered) this.indexRows();
		const range = this.calculateDateRange();
		const resize = range.minDate.getTime() !== this.minDate?.getTime() || range.totalUnits !== this.totalUnits;
		if (resize || reordered) {
			this.resizeScene(range, oldTasks.length !== newTasks.length, resize);
		}
		if (reordered && anchor !== undefined && focus && chart) {
			const next = this.rowIndexById.get(focus.id);
			if (next !== undefined && next !== anchor && anchor * this.rowHeight >= top &&
				anchor * this.rowHeight < top + chart.clientHeight) {
				chart.scrollTop = Math.max(0, top + (next - anchor) * this.rowHeight);
				if (this.taskListContainer) this.taskListContainer.scrollTop = chart.scrollTop;
			}
		}
		this.syncViewport(true, resize);
		if (!focus) return;
		if (focus.element === this.container.ownerDocument.activeElement) return;
		const before = (id: string) => oldTasks[old.get(id) ?? -1];
		let target: GanttChartTask | undefined = before(focus.id);
		while (target && !this.rowIndexById.has(target.id)) {
			target = target.parentId ? before(target.parentId) : undefined;
		}
		if (!target) {
			const index = old.get(focus.id) ?? 0;
			target = oldTasks.slice(index + 1).find(t => this.rowIndexById.has(t.id))
				?? oldTasks.slice(0, index).reverse().find(t => this.rowIndexById.has(t.id)) ?? newTasks[0];
		}
		if (target) this.focusTask(target.id, target.id === focus.id ? focus.selector : undefined);
	}

	private captureFocus() {
		const element = this.container.ownerDocument.activeElement;
		const id = element?.closest('[data-task-row]')?.getAttribute('data-task-row');
		if (!element || !id || !this.container.contains(element)) return;
		const selector = element.matches('[aria-expanded]') ? '[aria-expanded]' :
			element.matches('[aria-haspopup]') ? '[aria-haspopup]' : 'input';
		return { id, element, selector };
	}

	locateTask(id: string): void {
		const task = this.currentTask(id);
		const chart = this.ganttContainer;
		if (!task || !chart || !this.minDate || task.noBarReason) return;
		const start = this.getGridUnitX(this.findStartGridUnitIndex(parseLocalDate(task.start), this.minDate));
		const end = this.getGridUnitX(this.findEndGridUnitIndex(parseLocalDate(task.end), this.minDate));
		const width = chart.clientWidth || 600;
		chart.scrollLeft = Math.max(0, end - start > width ? start - this.columnWidth : (start + end - width) / 2);
		if (this.headerContainer) this.headerContainer.scrollLeft = chart.scrollLeft;
		this.focusTask(id);
		this.syncViewport();
		const bar = this.barElements.get(id);
		if (bar && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			bar.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 420, iterations: 2 });
		}
	}

	focusTask(id: string, selector?: string): void {
		const index = this.rowIndexById.get(id);
		const chart = this.ganttContainer;
		if (index === undefined || !chart) return;
		const y = index * this.rowHeight;
		if (y < chart.scrollTop || y + this.rowHeight > chart.scrollTop + (chart.clientHeight || 600)) {
			chart.scrollTop = Math.max(0, y - (chart.clientHeight || 600) / 2);
			if (this.taskListContainer) this.taskListContainer.scrollTop = chart.scrollTop;
			this.syncViewport();
		}
		const row = this.rowElements.get(id);
		if (!row) return;
		const control = (selector && row.querySelector<HTMLElement>(selector)) || row.querySelector<HTMLElement>('button,input');
		control?.focus({ preventScroll: true });
		if (!selector) control?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
	}

	private isTaskDifferent(old: GanttChartTask, task: GanttChartTask): boolean {
		if (old === task) return false;
		return old.start !== task.start || old.end !== task.end || old.leadStart !== task.leadStart ||
			old.progress !== task.progress || old.completed !== task.completed || old.cancelled !== task.cancelled || old.name !== task.name ||
			old.priority !== task.priority || old.timeLabel !== task.timeLabel ||
			old.level !== task.level || old.parentId !== task.parentId || old.treeLines?.join() !== task.treeLines?.join() ||
			old.hasChildren !== task.hasChildren || old.isAggregate !== task.isAggregate || old.collapsed !== task.collapsed ||
			old.isVirtual !== task.isVirtual || old.noBarReason !== task.noBarReason || old.hierarchyIssue !== task.hierarchyIssue ||
			old.plannedStart !== task.plannedStart || old.plannedEnd !== task.plannedEnd ||
			old.startDerived !== task.startDerived || old.endDerived !== task.endDerived ||
			old.earliestLeafStart !== task.earliestLeafStart || old.latestLeafEnd !== task.latestLeafEnd ||
			old.childProgress?.done !== task.childProgress?.done || old.childProgress?.total !== task.childProgress?.total;
	}

	/**
	 * 设置事件处理器
	 */
	setEventHandlers(handlers: {
		onDateChange?: (task: GanttChartTask, start: Date, end: Date) => void | Promise<void>;
		onProgressChange?: (task: GanttChartTask, progress: number) => void | Promise<void>;
	}): void {
		this.onDateChange = handlers.onDateChange;
		this.onProgressChange = handlers.onProgressChange;
	}

	/**
	 * 主渲染方法 - 使用单个 Grid 布局实现冻结效果
	 * Grid 结构：
	 * ┌────────────┬──────────────────────────────┐
	 * │ 空白区域   │ 时间轴（sticky）             │
	 * ├────────────┼──────────────────────────────┤
	 * │ 任务列表   │ 甘特图（双向滚动）           │
	 * └────────────┴──────────────────────────────┘
	 */
	private render(): void {
		this.dragController?.destroy();
		// 行号索引与本次渲染的任务顺序对齐（复用节点时坐标按新行号算）
		this.indexRows();
		this.rows = this.columns = undefined;
		this.mountedTasks.clear();

		// Preserve scroll across full re-renders (config change / bulk task change).
		// First render starts at 0 and GanttView then explicitly scrolls to today.
		const savedScrollLeft = this.ganttContainer?.scrollLeft ?? 0;
		const savedScrollTop = this.ganttContainer?.scrollTop ?? 0;
		const listLeft = this.taskListContainer?.scrollLeft ?? 0;

		// 清空容器
		this.container.empty();
		this.currentHighlightRow = -1;


		// 计算日期范围
		const { minDate, totalUnits } = this.calculateDateRange();

		// 保存日期范围信息（用于滚动到今天）
		this.minDate = minDate;
		this.totalUnits = totalUnits;

		// 计算尺寸
		const ganttWidth = totalUnits * this.columnWidth + this.padding * 2;
		const ganttHeight = Math.max(1, this.tasks.length * this.rowHeight);
		const taskListHeight = ganttHeight;

		// 创建单个 Grid 容器
		this.mainGrid = this.container.createDiv(GanttClasses.elements.mainGrid);
		this.taskColumnWidth = this.fitWidth(this.preferredWidth);
		setCssProps(this.mainGrid, {
			'--task-column-width': String(this.taskColumnWidth) + 'px',
			'--gc-gantt-row-h': String(this.rowHeight) + 'px',
		});

		// 1. 左上角空白区域
		this.cornerContainer = this.mainGrid.createDiv(GanttClasses.elements.corner);
		this.cornerSvg = this.createSvgElement(
			this.cornerContainer,
			this.taskColumnWidth,
			this.headerHeight,
			GanttClasses.elements.cornerSvg
		);
		this.renderCorner(this.cornerSvg);

		// 2. 顶部时间轴容器（可水平滚动）
		this.headerContainer = this.mainGrid.createDiv(GanttClasses.elements.header);
		this.headerSvg = this.createSvgElement(
			this.headerContainer,
			ganttWidth,
			this.headerHeight,
			GanttClasses.elements.headerSvg
		);


		// 3. 左侧任务列表容器（冻结窗格，不随甘特图横向滚动）
		this.taskListContainer = this.mainGrid.createDiv(GanttClasses.elements.tasklist);
		// 使用容器实际宽度（受 grid 约束）作为 SVG 宽度
		const actualTaskListWidth = Math.max(180, this.taskListContainer.offsetWidth || this.taskColumnWidth);
		this.taskListSvg = this.createSvgElement(
			this.taskListContainer,
			actualTaskListWidth,
			taskListHeight,
			GanttClasses.elements.tasklistSvg
		);
		this.rowHighlight.taskList = this.createRowHighlightBand(this.taskListSvg);
		this.rowLayer = this.makeLayer(this.taskListSvg);

		// 4. 右侧甘特图容器（双向滚动）
		this.ganttContainer = this.mainGrid.createDiv(GanttClasses.elements.chart);
		this.ganttSvg = this.createSvgElement(
			this.ganttContainer,
			ganttWidth,
			ganttHeight,  // 使用完整高度以保持y坐标系统一致
			GanttClasses.elements.chartSvg
		);
		// 初始化拖拽控制器（必须在 renderGanttChart 之前）
		this.dragController = createTaskDragController(
			this as unknown as import('./renderContext').IRenderContext,
			id => this.currentTask(id),
			async (task, start, end) => {
				try {
					await this.onDateChange?.(task, start, end);
				} catch (error) {
					const latest = this.currentTask(task.id);
					const bar = this.barElements.get(task.id);
					if (latest && bar) this.updateTaskBarElement(bar, latest);
					Logger.error('SvgGanttRenderer', 'Error updating task dates:', error);
				}
			},
			(task: GanttChartTask) => this.handleTaskClick(task),
		);

		this.rowHighlight.gantt = this.createRowHighlightBand(this.ganttSvg);
		this.columnLayer = this.makeLayer(this.ganttSvg);
		this.barLayer = this.makeLayer(this.ganttSvg);
		addSvgClass(this.barLayer, GanttClasses.elements.tasks);

		// 5. 创建分隔条（覆盖在 Grid 上）
		this.resizer = this.mainGrid.createDiv(GanttClasses.elements.resizer);
		this.setupSyncScrolling();
		this.setupResizer();
		this.setupRowHighlight();
		this.setupDropReceiver();

		if (this.ganttContainer) {
			this.ganttContainer.scrollLeft = savedScrollLeft;
			this.ganttContainer.scrollTop = savedScrollTop;
			this.taskListContainer.scrollLeft = listLeft;
			this.taskListContainer.scrollTop = this.ganttContainer.scrollTop;
			this.headerContainer.scrollLeft = this.ganttContainer.scrollLeft;
		}
		this.syncViewport(true, true);
	}

	/**
	 * 计算日期范围
	 */
	private calculateDateRange(): {
		minDate: Date;
		totalUnits: number;  // 颗粒度单元数（原totalDays）
		granularity: TimeGranularity
	} {

		// 适配器给出的日期已规范为 YYYY-MM-DD，只需解析两个边界。
		let earliest = '';
		let latest = '';
		for (const task of this.tasks) {
			if (task.noBarReason || !task.start || !task.end) continue;
			const start = task.leadStart ?? task.start;
			if (!earliest || start < earliest) earliest = start;
			if (task.end > latest) latest = task.end;
		}
		if (!earliest) {
			const today = getTodayInTimezone();
			const defaultUnits = 30; // 默认30个单元
			return {
				minDate: today,
				totalUnits: defaultUnits,
				granularity: this.granularity
			};
		}

		const first = parseLocalDate(earliest);
		const span = Math.max(1, calendarDaysBetween(first, parseLocalDate(latest)));
		const paddingUnits = 2;
		const minDate = this.getDateForUnit(first, -paddingUnits, this.granularity);
		const totalUnits = span + 2 * paddingUnits;
		return { minDate, totalUnits, granularity: this.granularity };
	}

	/**
	 * 创建 SVG 元素的辅助方法
	 */
	/**
	 * Parse YYYY-MM-DD strings as LOCAL dates.
	 * new Date('YYYY-MM-DD') parses as UTC midnight, which shifts the whole
	 * grid by one day in any timezone west of UTC. All grid math must use
	 * local midnight, matching how tasks are serialized back to markdown.
	 */
	private static parseLocalDate(dateStr: string): Date {
		return parseLocalDate(dateStr);
	}

	private createSvgElement(
		container: HTMLElement,
		width: number,
		height: number,
		className: string
	): SVGSVGElement {
		const svg = container.createSvg('svg');
		addSvgClass(svg, className);
		this.sizeSvg(svg, width, height);
		return svg;
	}

	private sizeSvg(svg: SVGSVGElement, width: number, height: number): void {
		svg.setAttribute('width', String(width));
		svg.setAttribute('height', String(height));
		// 时间轴不足一屏时，CSS 扩展背景。保留原生像素坐标，防止任务条相对表头居中偏移。
		if (!svg.classList.contains(GanttClasses.elements.chartSvg)) {
			svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
		}
	}

	/**
	 * 设置同步滚动
	 */
	private setupSyncScrolling(): void {
		if (!this.headerContainer || !this.taskListContainer || !this.ganttContainer) return;

		const headerContainer = this.headerContainer;
		const taskListContainer = this.taskListContainer;
		const ganttContainer = this.ganttContainer;

		// 仅图表有可见滚动条，表头、左栏须扣除相同的实际占位（悬浮滚动条为零）。
		const alignViewports = () => {
			const right = ganttContainer.offsetWidth - ganttContainer.clientWidth;
			const bottom = ganttContainer.offsetHeight - ganttContainer.clientHeight;
			setCssProps(headerContainer, { marginRight: `${right}px` });
			setCssProps(taskListContainer, { marginBottom: `${bottom}px` });
		};
		this.chartResize?.disconnect();
		alignViewports();
		if (typeof ResizeObserver !== 'undefined') {
			this.chartResize = new ResizeObserver(() => {
				if (!this.isResizing) this.setColumnWidth(this.preferredWidth);
				alignViewports();
				this.scheduleViewport();
			});
			this.chartResize.observe(ganttContainer);
		}

		// 按轴比较当前位置，避免忽略同一帧内来自另一侧的真实滚动。
		ganttContainer.addEventListener('scroll', () => {
			this.scheduleViewport();
			if (headerContainer.scrollLeft !== ganttContainer.scrollLeft) headerContainer.scrollLeft = ganttContainer.scrollLeft;
			if (taskListContainer.scrollTop !== ganttContainer.scrollTop) taskListContainer.scrollTop = ganttContainer.scrollTop;
		});
		headerContainer.addEventListener('scroll', () => {
			this.scheduleViewport();
			if (ganttContainer.scrollLeft !== headerContainer.scrollLeft) ganttContainer.scrollLeft = headerContainer.scrollLeft;
		});
		taskListContainer.addEventListener('scroll', () => {
			this.scheduleViewport();
			if (ganttContainer.scrollTop !== taskListContainer.scrollTop) ganttContainer.scrollTop = taskListContainer.scrollTop;
		});
	}

	/**
	 * 设置分隔条拖动
	 * 使用 CSS 变量控制宽度，确保所有区域同步变化
	 */
	private fitWidth(width: number): number {
		const available = this.mainGrid?.getBoundingClientRect().width;
		return Math.max(100, Math.min(Math.round(width), available ? available - this.resizerWidth - 200 : width));
	}

	private commitWidth(): void {
		this.preferredWidth = this.taskColumnWidth;
		this.config.on_column_width?.(this.taskColumnWidth);
	}

	private setColumnWidth(width: number): void {
		const next = this.fitWidth(width);
		if (next === this.taskColumnWidth || !this.mainGrid || !this.cornerSvg || !this.taskListSvg) return;
		this.taskColumnWidth = next;
		setCssProps(this.mainGrid, { '--task-column-width': next + 'px' });
		this.resizer?.setAttribute('aria-valuenow', String(next));
		const listWidth = Math.max(next, 180);
		this.sizeSvg(this.cornerSvg, next, this.headerHeight);
		this.cornerSvg.replaceChildren();
		this.renderCorner(this.cornerSvg);
		this.sizeSvg(this.taskListSvg, listWidth, Number(this.taskListSvg.getAttribute('height')));
	}

	private setupResizer(): void {
		if (!this.resizer || !this.mainGrid) return;

		// Re-render safety: detach previous document listeners before registering
		this.removeResizeListeners();

		const resizer = this.resizer;
		const mainGrid = this.mainGrid;
		resizer.tabIndex = 0;
		resizer.setAttribute('role', 'separator');
		resizer.setAttribute('aria-orientation', 'vertical');
		resizer.setAttribute('aria-label', i18n.t('gantt.splitter'));
		resizer.setAttribute('aria-valuemin', '100');
		resizer.setAttribute('aria-valuenow', String(this.taskColumnWidth));
		resizer.addEventListener('keydown', e => {
			if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home') return;
			e.preventDefault();
			this.setColumnWidth(e.key === 'Home' ? 240 : this.taskColumnWidth + (e.key === 'ArrowLeft' ? -12 : 12));
			this.commitWidth();
		});
		resizer.addEventListener('dblclick', () => { this.setColumnWidth(240); this.commitWidth(); });
		resizer.addEventListener('pointerdown', e => {
			this.isResizing = true;
			setCssProps(this.container.ownerDocument.body, { cursor: 'col-resize', userSelect: 'none' });
			e.preventDefault();
		});
		this.resizeMoveHandler = e => {
			if (this.isResizing) this.setColumnWidth(e.clientX - mainGrid.getBoundingClientRect().left);
		};

		// 鼠标释放结束拖动
		this.resizeEndHandler = () => {
			if (this.isResizing) {
				this.isResizing = false;
				this.commitWidth();
				setCssProps(this.container.ownerDocument.body, { cursor: '', userSelect: '' });
			}
		};

		this.container.ownerDocument.addEventListener('pointermove', this.resizeMoveHandler);
		this.container.ownerDocument.addEventListener('pointerup', this.resizeEndHandler);
		this.container.ownerDocument.addEventListener('pointercancel', this.resizeEndHandler);
	}

	private removeResizeListeners(): void {
		if (this.resizeMoveHandler) {
			this.container.ownerDocument.removeEventListener('pointermove', this.resizeMoveHandler);
			this.resizeMoveHandler = null;
		}
		if (this.resizeEndHandler) {
			this.container.ownerDocument.removeEventListener('pointerup', this.resizeEndHandler);
			this.container.ownerDocument.removeEventListener('pointercancel', this.resizeEndHandler);
			this.resizeEndHandler = null;
		}
		this.isResizing = false;
	}

	/** 创建一条横跨整行的悬停高亮带（默认隐藏、不吃事件、绘制在内容之下） */
	private createRowHighlightBand(svg: SVGSVGElement): SVGRectElement {
		const ns = 'http://www.w3.org/2000/svg';
		const band = this.container.ownerDocument.createElementNS(ns, 'rect');
		band.setAttribute('x', '0');
		band.setAttribute('y', '0');
		band.setAttribute('width', '100%');
		band.setAttribute('height', String(this.rowHeight));
		band.setAttribute('pointer-events', 'none');
		setCssProps(band as unknown as HTMLElement, { display: 'none' });
		addSvgClass(band, GanttClasses.elements.rowHighlight);
		// 插在第一个内容节点之前，保证高亮在行的下方（不遮文字）
		svg.insertBefore(band, svg.children[1] ?? null);
		return band;
	}

	/**
	 * 设置行悬停高亮
	 *
	 * 旧实现给每行建一个背景 rect、悬停时改两条 rect 的 fill/class，
	 * 行数一多不仅要维护 N 个元素，插入行还得逐个纠正。
	 * 现在斑马纹由 CSS 底纹绘制，高亮是一条可移动的矩形：只需改 y。
	 */
	private setupRowHighlight(): void {
		if (!this.taskListContainer || !this.ganttContainer) return;

		const setBand = (band: SVGRectElement | null, rowIndex: number): void => {
			if (!band) return;
			band.setAttribute('y', String(rowIndex * this.rowHeight));
		};

		const updateHighlight = (rowIndex: number): void => {
			if (rowIndex < 0 || rowIndex >= this.tasks.length || rowIndex === this.currentHighlightRow) return;
			this.currentHighlightRow = rowIndex;
			for (const band of [this.rowHighlight.taskList, this.rowHighlight.gantt]) {
				if (!band) continue;
				setBand(band, rowIndex);
				setCssProps(band as unknown as HTMLElement, { display: 'block' });
			}
		};

		const clearHighlight = (): void => {
			if (this.currentHighlightRow < 0) return;
			this.currentHighlightRow = -1;
			for (const band of [this.rowHighlight.taskList, this.rowHighlight.gantt]) {
				if (!band) continue;
				setCssProps(band as unknown as HTMLElement, { display: 'none' });
			}
		};

		const highlightFocus = () => {
			const focus = this.captureFocus();
			if (focus) updateHighlight(this.rowIndexById.get(focus.id) ?? -1);
			else clearHighlight();
		};
		this.taskListContainer.addEventListener('focusin', highlightFocus);
		this.taskListContainer.addEventListener('focusout', clearHighlight);
		this.taskListContainer.addEventListener('mousemove', (e) => {
			const rect = this.taskListContainer!.getBoundingClientRect();
			const offsetY = e.clientY - rect.top + this.taskListContainer!.scrollTop;
			updateHighlight(Math.floor(offsetY / this.rowHeight));
		});
		this.taskListContainer.addEventListener('mouseleave', highlightFocus);

		this.ganttContainer.addEventListener('mousemove', (e) => {
			const rect = this.ganttContainer!.getBoundingClientRect();
			const offsetY = e.clientY - rect.top + this.ganttContainer!.scrollTop;
			updateHighlight(Math.floor(offsetY / this.rowHeight));
		});
		this.ganttContainer.addEventListener('mouseleave', highlightFocus);
	}

	/**
	 * 设置从侧边栏拖拽任务到甘特图的 drop 接收
	 */
	private setupDropReceiver(): void {
		if (!this.ganttContainer) return;

		const container = this.ganttContainer;

		container.addEventListener('dragover', (e: DragEvent) => {
			e.preventDefault();
			if (e.dataTransfer) {
				e.dataTransfer.dropEffect = 'move';
			}
			container.addClass(GanttClasses.modifiers.chartDropTarget);
		});

		container.addEventListener('dragleave', () => {
			container.removeClass(GanttClasses.modifiers.chartDropTarget);
		});

		container.addEventListener('drop', (e: DragEvent) => {
			e.preventDefault();
			container.removeClass(GanttClasses.modifiers.chartDropTarget);

			if (!e.dataTransfer) return;
			const taskId = e.dataTransfer.getData('taskId');
			if (!taskId) return;

			// taskId 格式: "filePath:lineNumber"
			const colonIndex = taskId.lastIndexOf(':');
			if (colonIndex === -1) return;
			const filePath = taskId.substring(0, colonIndex);
			const lineNumber = parseInt(taskId.substring(colonIndex + 1), 10);

			// 在甘特图任务列表中找到匹配的任务
			const ganttTask = this.tasks.find(t =>
				t.filePath === filePath && t.lineNumber === lineNumber
			);

			if (!ganttTask || ganttTask.isAggregate || ganttTask.isVirtual || !this.onDateChange || !this.minDate) return;

			// 根据 drop 的 x 坐标计算目标日期
			const rect = container.getBoundingClientRect();
			const dropX = e.clientX - rect.left + container.scrollLeft;
			const unitIndex = Math.max(0, Math.floor(dropX / this.columnWidth));
			const targetDate = this.getDateForUnit(this.minDate, unitIndex, this.granularity);

			// 保持任务原有持续天数
			const originalStart = SvgGanttRenderer.parseLocalDate(ganttTask.start);
			const originalEnd = SvgGanttRenderer.parseLocalDate(ganttTask.end);
			const durationDays = calendarDaysBetween(originalStart, originalEnd);
			const newStart = targetDate;
			const newEnd = this.getDateForUnit(targetDate, durationDays, this.granularity);

			void Promise.resolve(this.onDateChange(ganttTask, newStart, newEnd))
				.catch(error => Logger.error('SvgGanttRenderer', 'Error updating task dates:', error));
		});
	}

	/**
	 * 渲染左上角空白区域（包含序号和任务列标题）
	 */
	private renderCorner(svg: SVGSVGElement | null): void {
		renderCorner({
			svg,
			taskNumberColumnWidth: this.taskNumberColumnWidth,
			taskColumnWidth: this.taskColumnWidth,
			headerHeight: this.headerHeight,
		});
	}

	/**
	 * 渲染任务列表（左侧）
	 */
	private renderTaskList(svg: SVGGElement, previous: Map<string, GanttChartTask>): void {
		if (!svg) return;
		const reuse = this.rowElements;
		this.rowElements = new Map();
		for (const task of this.mountedTasks.values()) {
			const index = this.rowIndexById.get(task.id)!;
			const old = previous.get(task.id);
			const group = reuse.get(task.id) ?? (svg.ownerDocument.createElementNS(svg.namespaceURI, 'g') as SVGGElement);
			if (!old || !group.firstElementChild || this.isTaskDifferent(old, task)) {
				this.paintRow(group, task, index);
			} else if (group.firstElementChild.getAttribute('y') !== String(index * this.rowHeight)) {
				const content = group.firstElementChild;
				content.setAttribute('y', String(index * this.rowHeight));
				const number = content.firstElementChild?.firstElementChild;
				if (number) number.textContent = String(index + 1);
			}
			this.rowElements.set(task.id, group);
		}
		reconcileGroups(svg, reuse, this.rowElements);
	}

	private paintRow(group: SVGGElement, task: GanttChartTask, index: number): void {
		const { id, name } = task;
		const classes = GanttClasses.elements;
		group.setAttribute('data-task-row', id);
		const content = group.ownerDocument.createElementNS(group.namespaceURI, 'foreignObject');
		content.setAttribute('width', '100%');
		content.setAttribute('height', String(this.rowHeight));
		content.setAttribute('y', String(index * this.rowHeight));
		const cell = createDiv(classes.taskContentCell);
		content.appendChild(cell);
		group.replaceChildren(content);

		cell.createSpan({ cls: classes.taskNumberCell, text: String(index + 1) });
		if (task.level) cell.addClass(GanttClasses.modifiers.childRow);
		if (task.isAggregate) cell.addClass(GanttClasses.modifiers.parentRow);
		if (task.completed) cell.addClass(GanttClasses.modifiers.doneRow);
		const guides = task.treeLines ?? [];
		guides.forEach((continues, depth) => {
			const guide = cell.createSpan(classes.guide);
			if (continues) guide.addClass(GanttClasses.modifiers.continues);
			if (depth === guides.length - 1) guide.addClass(GanttClasses.modifiers.branch);
			if (!depth && (task.level ?? 0) > 4) guide.setText('…');
			guide.setAttribute('aria-hidden', 'true');
		});

		if (task.hasChildren) {
			const toggle = cell.createEl('button', { cls: classes.collapseToggle });
			toggle.type = 'button';
			toggle.setAttribute('aria-expanded', String(!task.collapsed));
			toggle.setAttribute('aria-label', task.collapsed ? i18n.t('gantt.expand', { name }) : i18n.t('gantt.collapse', { name }));
			setIcon(toggle, task.collapsed ? 'chevron-right' : 'chevron-down');
			toggle.addEventListener('click', event => {
				event.stopPropagation();
				toggle.focus({ preventScroll: true });
				const current = this.currentTask(id);
				const key = current?.collapseKey ?? current?.tid;
				if (key) this.config.on_toggle_collapse?.(key);
			});
		} else {
			cell.createSpan(classes.collapsePlaceholder).setAttribute('aria-hidden', 'true');
		}

		const open = () => {
			const latest = this.currentTask(id);
			if (latest) this.handleTaskListItemClick(latest);
		};
		if (task.isVirtual) {
			const preview = cell.createEl('button', { cls: classes.preview });
			preview.type = 'button';
			preview.setAttribute('aria-label', `${scheduleStatus(task)} · ${name}`);
			setIcon(preview, 'repeat');
			preview.addEventListener('click', open);
		} else {
			cell.createEl('label', { cls: classes.checkTarget }).appendChild(this.createTaskCheckbox(task));
		}
		const title = cell.createDiv(classes.taskTitle);
		if (!task.noBarReason && !task.isVirtual) title.setAttribute('aria-description', i18n.t('gantt.locate'));
		const filter = this.plugin.settings.showGlobalFilterInTaskText && this.plugin.settings.globalTaskFilter?.trim();
		this.renderTaskDescriptionWithLinks(title, filter ? `${filter} ${name}` : name);
		title.addEventListener('click', e => {
			e.stopPropagation();
			if ((e.target as Element).closest('a')) return;
			const current = this.currentTask(id);
			this.hidePopup();
			if (current && !current.noBarReason && !current.isVirtual) this.locateTask(id);
			else open();
		});
		// Links and row controls use the host's short hint. Switching targets inside a row
		// must also cancel a pending task tooltip, without waiting for the row to be left.
		cell.addEventListener('mouseover', event => {
			const control = (event.target as Element).closest('[aria-label]');
			if (control && cell.contains(control)) {
				this.hidePopup();
				return;
			}
			const latest = this.currentTask(id);
			if (latest && !isTouchNow()) this.showPopup(latest, cell, { x: event.clientX, y: event.clientY });
		});
		cell.addEventListener('mouseleave', () => this.hidePopup(cell));

		const info = scheduleStatus(task);
		const warning = task.hierarchyIssue || overruns(task).join(' ');
		if (info || warning) {
			const marker = cell.createSpan({ cls: classes.rowNotice, text: info || '!' });
			marker.setAttribute('aria-label', [info, warning].filter(Boolean).join(' · '));
		}
		if (task.isAggregate) {
			cell.createSpan({ cls: classes.progressBadge, text: fraction(task) });
		}
		if (this.config.on_row_menu && !task.isVirtual) {
			const menu = cell.createEl('button', { cls: classes.rowMenu });
			menu.type = 'button';
			menu.setAttribute('aria-label', i18n.t('gantt.actions', { name }));
			menu.setAttribute('aria-haspopup', 'menu');
			if (task.isAggregate) {
				menu.setAttribute('aria-description', progressDescription(task));
			}
			setIcon(menu, 'ellipsis');
			const showMenu = (e: Event) => {
				e.preventDefault();
				e.stopPropagation();
				this.hidePopup();
				const latest = this.currentTask(id);
				if (!latest) return;
				const mouse = e as MouseEvent;
				const point = e.type === 'contextmenu' && (mouse.clientX || mouse.clientY || mouse.button === 2)
					? new DOMRect(mouse.clientX, mouse.clientY, 0, 0) : undefined;
				this.config.on_row_menu?.(latest, menu, rowDetails(latest), point);
			};
			menu.addEventListener('click', showMenu);
			cell.addEventListener('contextmenu', showMenu);
		}
	}

	/**
	 * 渲染任务描述为富文本（包含可点击的链接）
	 * 支持与 BaseViewRenderer 相同的链接格式
	 */
	private renderTaskDescriptionWithLinks(container: HTMLElement, text: string): void {
		if (this.app) {
			LinkRenderer.renderTaskDescriptionWithLinks(container, text, this.app);
		} else {
			container.textContent = text;
		}
	}

	/**
	 * 创建任务复选框
	 */
	private readonly pending = new Map<string, boolean>();

	private currentTask(id: string): GanttChartTask | undefined {
		const index = this.rowIndexById.get(id);
		return index === undefined ? undefined : this.tasks[index];
	}

	private createTaskCheckbox({ id, name, completed }: GanttChartTask): HTMLInputElement {
		const checkbox = createEl('input');
		checkbox.type = 'checkbox';
		checkbox.className = GanttClasses.elements.taskCheckbox;
		checkbox.setAttribute('aria-label', name);
		checkbox.checked = this.pending.get(id) ?? !!completed;
		if (this.pending.has(id)) checkbox.setAttribute('aria-busy', 'true');
		checkbox.addEventListener('click', event => {
			event.stopPropagation();
			if (this.pending.has(id)) event.preventDefault();
		});
		checkbox.addEventListener('change', event => {
			event.stopPropagation();
			void this.toggleComplete(id, checkbox);
		});
		return checkbox;
	}

	private async toggleComplete(id: string, checkbox: HTMLInputElement): Promise<void> {
		const task = this.currentTask(id);
		if (!task || task.isVirtual || this.pending.has(id)) return;
		const done = checkbox.checked;
		this.pending.set(id, done);
		checkbox.setAttribute('aria-busy', 'true');
		let saved = false;
		try {
			if (this.config.on_toggle_complete) await this.config.on_toggle_complete(task, done);
			else await this.onProgressChange?.(task, done ? 100 : 0);
			saved = true;
		} catch (error) {
			Logger.error('SvgGanttRenderer', 'Error updating task completion:', error);
		} finally {
			this.pending.delete(id);
			const latest = this.currentTask(id);
			const input = this.rowElements.get(id)?.querySelector('input');
			if (input && latest) {
				input.removeAttribute('aria-busy');
				input.checked = saved && latest === task ? done : !!latest.completed;
				input.closest(`.${GanttClasses.elements.taskContentCell}`)?.classList.toggle(GanttClasses.modifiers.doneRow, input.checked);
			}
		}
	}

	/**
	 * 处理任务列表项点击事件 - 跳转到文件
	 */
	private handleTaskListItemClick(task: GanttChartTask): void {
		if (this.config.on_click) {
			this.config.on_click(task);
			return;
		}
		if (!task.filePath || task.lineNumber === undefined || !this.app) return;

		// 使用 openFileInExistingLeaf 跳转到文件
		void openFileInExistingLeaf(this.app, task.filePath, task.lineNumber);
	}

	/**
	 * 渲染头部（时间轴）- 支持颗粒度
	 */
	private renderHeader(
		svg: SVGSVGElement | null,
		minDate: Date,
		totalUnits: number,
		granularity: TimeGranularity
	): void {
		renderHeader({
			svg, minDate, totalUnits, granularity,
			columnWidth: this.columnWidth,
			headerHeight: this.headerHeight, window: this.columns,
			padding: this.padding,
		});
	}

	private indexRows(): void {
		this.rowIndexById = new Map();
		for (let i = 0; i < this.tasks.length; i++) this.rowIndexById.set(this.tasks[i].id, i);
	}

	private makeLayer(svg: SVGSVGElement): SVGGElement {
		const group = svg.ownerDocument.createElementNS(svg.namespaceURI, 'g') as SVGGElement;
		svg.appendChild(group);
		return group;
	}

	private resizeScene(range: {minDate: Date; totalUnits: number}, heightChanged: boolean, datesChanged: boolean): void {
		const old = this.minDate;
		const chart = this.ganttContainer;
		if (!chart || !old || !this.ganttSvg || !this.taskListSvg || !this.headerSvg) return;
		// 日期原点改变时保留用户正在看的日历日期。
		const left = chart.scrollLeft + calendarDaysBetween(range.minDate, old) * this.columnWidth;
		this.minDate = range.minDate;
		this.totalUnits = range.totalUnits;
		const width = this.totalUnits * this.columnWidth + 2 * this.padding;
		const height = Math.max(1, this.tasks.length * this.rowHeight);
		this.sizeSvg(this.ganttSvg, width, height);
		if (heightChanged) this.sizeSvg(this.taskListSvg, Number(this.taskListSvg.getAttribute('width')), height);
		if (datesChanged) {
			this.sizeSvg(this.headerSvg, width, this.headerHeight);
			chart.scrollLeft = Math.max(0, left);
			if (this.headerContainer) this.headerContainer.scrollLeft = chart.scrollLeft;
		}
		if (heightChanged || datesChanged) this.columns = undefined;
	}

	private scheduleViewport(): void {
		if (this.viewportFrame !== undefined) return;
		const win = this.container.ownerDocument.defaultView;
		if (!win?.requestAnimationFrame) return this.syncViewport();
		this.viewportFrame = win.requestAnimationFrame(() => {
			this.viewportFrame = undefined;
			this.syncViewport();
		});
	}

	private syncViewport(force = false, datesChanged = false): void {
		const chart = this.ganttContainer;
		if (!chart || !this.minDate || !this.barLayer || !this.rowLayer || !this.columnLayer || !this.headerSvg) return;
		const cols = visibleRange(chart.scrollLeft, chart.clientWidth || 1200, this.columnWidth, this.totalUnits);
		if (!sameRange(this.columns, cols)) {
			this.columns = cols;
			this.headerSvg.replaceChildren();
			this.columnLayer.replaceChildren();
			this.renderHeader(this.headerSvg, this.minDate, this.totalUnits, this.granularity);
			const height = Math.max(1, this.tasks.length * this.rowHeight);
			const ns = 'http://www.w3.org/2000/svg';
			this.renderGrid(ns, this.columnLayer, this.minDate, this.totalUnits, this.totalUnits * this.columnWidth, height, this.granularity);
			renderTodayLine(ns, this.columnLayer, this.minDate, this.totalUnits, height, this.granularity, this.columnWidth);
		}
		const rows = visibleRange(chart.scrollTop, chart.clientHeight || 600, this.rowHeight, this.tasks.length);
		if (!force && sameRange(this.rows, rows)) return;
		if (this.rows && !sameRange(this.rows, rows)) this.hidePopup();
		this.rows = rows;
		const next = new Map<string, GanttChartTask>();
		for (let i = rows.first; i < rows.end; i++) next.set(this.tasks[i].id, this.tasks[i]);
		// 保留键盘焦点和拖拽中的行，避免 DOM 离窗中断操作。
		for (const id of [this.captureFocus()?.id, this.taskDragState.isDragging ? this.taskDragState.task?.id : undefined]) {
			const task = id && this.currentTask(id);
			if (task && !next.has(task.id)) next.set(task.id, task);
		}
		const previous = this.mountedTasks;
		this.mountedTasks = next;
		this.renderTaskList(this.rowLayer, previous);
		this.renderTaskBars(this.barLayer, datesChanged ? new Map<string, GanttChartTask>() : previous);
	}

	private getDateForUnit(minDate: Date, unitIndex: number, granularity: TimeGranularity): Date {
		return getUnit(minDate, unitIndex, granularity);
	}

	/**
	 * 根据开始日期查找对应的网格单元索引
	 * 向上取整确保任务条从正确的网格线开始
	 *
	 * @param startDate - 开始日期
	 * @param minDate - 最小日期（网格起点）
	 * @returns 网格单元索引（整数，与 renderGrid 中的 i 对应）
	 */
	private findStartGridUnitIndex(startDate: Date, minDate: Date): number {
		return findStartIdx(startDate, minDate, { columnWidth: this.columnWidth, granularity: this.granularity });
	}

	/**
	 * 根据结束日期查找对应的网格单元索引
	 * 结束日期应该对齐到下一个网格单元的开始，确保包含结束日期当天
	 *
	 * @param endDate - 结束日期
	 * @param minDate - 最小日期（网格起点）
	 * @returns 网格单元索引（整数，表示结束网格线的位置）
	 */
	private findEndGridUnitIndex(endDate: Date, minDate: Date): number {
		return findEndIdx(endDate, minDate, { columnWidth: this.columnWidth, granularity: this.granularity });
	}

	/**
	 * 根据网格单元索引计算精确的 x 坐标
	 * 与 renderGrid 中的计算方式完全一致：x = i * this.columnWidth
	 *
	 * @param unitIndex - 网格单元索引
	 * @returns x 坐标
	 */
	private getGridUnitX(unitIndex: number): number {
		return getX(unitIndex, this.columnWidth);
	}

	/**
	 * 渲染网格线 - 支持颗粒度
	 */
	private renderGrid(
		ns: string,
		svg: SVGGElement,
		minDate: Date,
		totalUnits: number,
		width: number,
		height: number,
		granularity: TimeGranularity
	): void {
		renderGrid(
			ns,
			{ svg, minDate, totalUnits, granularity, columnWidth: this.columnWidth,
			  tasksLength: this.tasks.length, window: this.columns, width, height, padding: this.padding },
		);
	}

	/**
	 * 渲染任务条 - 支持颗粒度（保持原始精度）
	 */
	private renderTaskBars(svg: SVGGElement, previous: Map<string, GanttChartTask>): void {
		const ns = 'http://www.w3.org/2000/svg';
		const reuse = this.barElements;
		this.barElements = new Map();
		for (const task of this.mountedTasks.values()) {
			if (task.noBarReason || !task.start || !task.end) continue;
			const { id } = task;
			let group = reuse.get(id);
			if (!group) {
				group = this.container.ownerDocument.createElementNS(ns, 'g');
				group.setAttribute('data-task-bar', id);
				group.addEventListener('click', e => {
					e.stopPropagation();
					const latest = this.currentTask(id);
					if (latest && !this.taskDragState.justFinishedDragging) this.handleTaskClick(latest);
				});
				group.addEventListener('mouseenter', e => {
					const latest = this.currentTask(id);
					if (latest && !isTouchNow()) this.showPopup(latest, e.currentTarget as Element, { x: e.clientX, y: e.clientY });
				});
				group.addEventListener('mouseleave', () => this.hidePopup(group));
			}
			this.barElements.set(id, group);
			const old = previous.get(id);
			if (!old || this.isTaskDifferent(old, task)) {
				this.updateTaskBarElement(group, task);
			} else {
				const center = this.rowIndexById.get(id)! * this.rowHeight + this.rowHeight / 2;
				const dy = center - Number(group.dataset.center);
				if (dy) {
					for (const shape of Array.from(group.children)) {
						shape.setAttribute('y', String(Number(shape.getAttribute('y')) + dy));
					}
					group.dataset.center = String(center);
				}
			}
		}
		reconcileGroups(svg, reuse, this.barElements);
	}

	private updateTaskBarElement(group: SVGGElement, task: GanttChartTask): void {
		const min = this.minDate;
		if (!min) return;
		const left = this.findStartGridUnitIndex(parseLocalDate(task.start), min);
		const right = this.findEndGridUnitIndex(parseLocalDate(task.end), min);
		const x = this.getGridUnitX(left);
		const width = Math.max((right - left) * this.columnWidth, 20);
		const center = this.rowIndexById.get(task.id)! * this.rowHeight + this.rowHeight / 2;
		const leadX = task.leadStart ? this.getGridUnitX(this.findStartGridUnitIndex(parseLocalDate(task.leadStart), min)) : x;
		group.dataset.center = String(center);
		group.style.removeProperty('touch-action');
		const drag = drawBar(group, task, x, center, width, leadX);
		if (drag) this.dragController?.setupTaskBarDragging(group, task.id, { ...drag, minDate: min });
	}

	/**
	 * 处理任务点击
	 */
	private handleTaskClick(task: GanttChartTask): void {
		if (this.config.on_click) {
			this.config.on_click(task);
		} else {
			this.handleTaskListItemClick(task);
		}
	}

	/**
	 * 显示弹窗（按文档共享详情）
	 * @param task - 甘特图任务
	 * @param targetElement - 目标元素
	 * @param mousePosition - 鼠标位置（可选）
	 */
	private showPopup(task: GanttChartTask, targetElement: Element, mousePosition?: MousePosition): void {
		if (!this.plugin || !task.filePath) return;

		this.tooltip.show(task.sourceTask ?? task as unknown as GCTask, targetElement as HTMLElement, mousePosition);
	}

	/**
	 * 隐藏弹窗（按文档共享详情）
	 */
	private hidePopup(anchor?: Element): void {
		this.tooltip.hide(anchor);
	}

	/** 拖拽控制器 */
	private dragController: ReturnType<typeof createTaskDragController> | null = null;

	/**
	 * 拖动状态
	 */
	private taskDragState = {
		isDragging: false,
		dragType: 'none' as 'none' | 'move' | 'resize-left' | 'resize-right',
		task: null as GanttChartTask | null,
		startX: 0,
		originalStart: null as Date | null,
		originalEnd: null as Date | null,
		taskMinDate: null as Date | null,
		hasMoved: false,
		barElement: null as SVGRectElement | null,
		leftHandleElement: null as SVGRectElement | null,
		rightHandleElement: null as SVGRectElement | null,
		leftVisualElement: null as SVGRectElement | null,
		rightVisualElement: null as SVGRectElement | null,
		justFinishedDragging: false, // 标志位：刚结束拖动，用于屏蔽点击事件
	};

	/**
	 * 滚动到今天 - 支持颗粒度
	 */
	scrollToToday(): void {
		if (!this.ganttContainer || !this.minDate) return;

		const today = getTodayInTimezone();
		const unitsDiff = calendarDaysBetween(this.minDate, today);

		if (unitsDiff >= 0 && unitsDiff <= this.totalUnits) {
			// 计算今天的 x 坐标
			const todayX = unitsDiff * this.columnWidth;

			// 获取容器宽度
			const containerWidth = this.ganttContainer.clientWidth;

			// 滚动到使今天线居中的位置
			const scrollLeft = todayX - containerWidth / 2;

			// 设置滚动位置
			this.ganttContainer.scrollLeft = Math.max(0, scrollLeft);
		}
	}

	/**
	 * 获取滚动位置
	 */
	getScrollPosition(): { scrollLeft: number; scrollTop: number } {
		return {
			scrollLeft: this.ganttContainer?.scrollLeft ?? 0,
			scrollTop: this.ganttContainer?.scrollTop ?? 0
		};
	}

	/**
	 * 设置滚动位置
	 */
	setScrollPosition(scrollLeft: number, scrollTop: number): void {
		if (this.ganttContainer) {
			window.requestAnimationFrame(() => {
				if (this.ganttContainer) {
					this.ganttContainer.scrollLeft = scrollLeft;
					this.ganttContainer.scrollTop = scrollTop;
				}
			});
		}
	}

	/**
	 * 滚动到最左边
	 */
	scrollToLeft(): void {
		if (this.ganttContainer) {
			this.ganttContainer.scrollLeft = 0;
		}
	}

	/**
	 * 滚动到最右边
	 */
	scrollToRight(): void {
		if (this.ganttContainer) {
			this.ganttContainer.scrollLeft = this.ganttContainer.scrollWidth;
		}
	}

	/**
	 * 销毁渲染器
	 */
	destroy(): void {
		if (this.viewportFrame !== undefined) this.container.ownerDocument.defaultView?.cancelAnimationFrame(this.viewportFrame);
		this.viewportFrame = undefined;
		this.rowLayer = this.barLayer = this.columnLayer = undefined;
		this.mountedTasks.clear();
		this.chartResize?.disconnect();
		this.tooltip.cancel();

		// Detach document-level listeners: destroying the view during an active
		// drag/resize would otherwise keep this renderer alive forever.
		this.dragController?.destroy();
		this.dragController = null;
		this.removeResizeListeners();
		setCssProps(this.container.ownerDocument.body, { cursor: '', userSelect: '' });
		this.taskDragState.isDragging = false;
		this.taskDragState.justFinishedDragging = false;
		this.headerSvg = null;
		this.taskListSvg = null;
		this.ganttSvg = null;
		this.cornerSvg = null;
		this.headerContainer = null;
		this.taskListContainer = null;
		this.ganttContainer = null;
		this.cornerContainer = null;
		this.mainGrid = null;
		this.resizer = null;
		this.tasks = [];
		this.rowElements.clear();
		this.pending.clear();
		this.barElements.clear();
		this.rowIndexById.clear();
	}

	/**
	 * 获取 SVG 元素（保留兼容性）
	 */
	getSvgElement(): SVGSVGElement | null {
		return this.ganttSvg;
	}
}
