/**
 * 甘特图 Grid 网格 + Today 线渲染
 *
 * 职责：绘制垂直/水平网格线、行背景、今天指示线。
 */

import type { TimeGranularity } from '../types';
import { GRANULARITY_CONFIGS } from '../types';
import { isMajorGridLine } from './dateGeometry';
import { getTodayInTimezone } from '../../dateUtils/timezone';
import { GanttClasses } from '../../utils/bem';

function addSvgClass(element: Element, className: string): void {
	const existing = element.getAttribute('class');
	if (existing) {
		if (!existing.split(' ').includes(className)) {
			element.setAttribute('class', `${existing} ${className}`);
		}
	} else {
		element.setAttribute('class', className);
	}
}

export interface GridRenderOptions {
	svg: SVGSVGElement | null;
	minDate: Date;
	totalUnits: number;
	granularity: TimeGranularity;
	columnWidth: number;
	rowHeight: number;
	tasksLength: number;
	width: number;
	height: number;
	padding: number;
}

/**
 * 渲染网格（只画垂直时间线）
 *
 * 行底纹（斑马纹）与行分隔线交给 CSS：过去每行一个 rect、每行一条 line，
 * 2000 行就是 4000 个元素，插入一行还要全部重建（实测占一次插入分配量的 95%）。
 * 现在用 repeating-linear-gradient 画在 svg 背景上，行高通过 CSS 变量传入。
 */
export function renderGrid(
	ns: string,
	opts: GridRenderOptions
): void {
	const { svg, totalUnits, granularity, columnWidth, rowHeight, height } = opts;
	if (!svg) return;

	// 行高驱动 CSS 底纹；改行高时这里同步
	svg.style.setProperty('--gc-gantt-row-h', `${rowHeight}px`);

	const gridGroup = activeDocument.createElementNS(ns, 'g');
	addSvgClass(gridGroup, GanttClasses.elements.grid);

	// 垂直线（时间单元分隔）
	for (let i = 0; i <= totalUnits; i++) {
		const x = i * columnWidth;
		const line = activeDocument.createElementNS(ns, 'line');
		line.setAttribute('x1', String(x));
		line.setAttribute('y1', '0');
		line.setAttribute('x2', String(x));
		line.setAttribute('y2', String(height));
		line.setAttribute('stroke', 'var(--background-modifier-border)');
		line.setAttribute('stroke-width', '0.5');
		line.setAttribute('stroke-dasharray', isMajorGridLine(i, granularity) ? 'none' : '2 2');
		gridGroup.appendChild(line);
	}

	svg.appendChild(gridGroup);
}

/**
 * 渲染今天线
 */
export function renderTodayLine(
	ns: string,
	svg: SVGSVGElement | null,
	minDate: Date,
	totalUnits: number,
	height: number,
	granularity: TimeGranularity,
	columnWidth: number
): void {
	if (!svg) return;

	const today = getTodayInTimezone();
	const config = GRANULARITY_CONFIGS[granularity];
	const unitsDiff = (today.getTime() - minDate.getTime()) / config.milliseconds;

	if (unitsDiff >= 0 && unitsDiff <= totalUnits) {
		const x = unitsDiff * columnWidth;
		const line = activeDocument.createElementNS(ns, 'line');
		line.setAttribute('x1', String(x));
		line.setAttribute('y1', '0');
		line.setAttribute('x2', String(x));
		line.setAttribute('y2', String(height));
		line.setAttribute('stroke', 'var(--interactive-accent)');
		line.setAttribute('stroke-width', '1');
		line.setAttribute('stroke-dasharray', '4 4');
		svg.appendChild(line);
	}
}
