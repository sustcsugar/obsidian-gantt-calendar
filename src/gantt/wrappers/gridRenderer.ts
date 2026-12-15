/**
 * 甘特图 Grid 网格 + Today 线渲染
 *
 * 职责：绘制垂直网格线和今天指示线。两栏横线与行背景由 CSS 平铺。
 */

import type { TimeGranularity } from '../types';
import { calendarDaysBetween, isMajorGridLine } from './dateGeometry';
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
	svg: SVGSVGElement | SVGGElement | null;
	minDate: Date;
	totalUnits: number;
	granularity: TimeGranularity;
	columnWidth: number;
	tasksLength: number;
	width: number;
	height: number;
	padding: number;
	window?: import('./viewport').WindowRange;
}

/**
 * 渲染网格（只画垂直时间线）
 *
 * 行底纹（斑马纹）与行分隔线交给 CSS：过去每行一个 rect、每行一条 line，
 * 2000 行就是 4000 个元素，插入一行还要全部重建（实测占一次插入分配量的 95%）。
 * 两栏从主网格继承行高，横向换窗不影响底纹。
 */
export function renderGrid(
	ns: string,
	opts: GridRenderOptions
): void {
	const { svg, totalUnits, granularity, columnWidth, height } = opts;
	if (!svg) return;

	const gridGroup = activeDocument.createElementNS(ns, 'g');
	addSvgClass(gridGroup, GanttClasses.elements.grid);

	// 垂直线（时间单元分隔）
	for (let i = opts.window?.first ?? 0; i <= (opts.window?.end ?? totalUnits); i++) {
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
	svg: SVGSVGElement | SVGGElement | null,
	minDate: Date,
	totalUnits: number,
	height: number,
	_granularity: TimeGranularity,
	columnWidth: number
): void {
	if (!svg) return;

	const today = getTodayInTimezone();
	const unitsDiff = calendarDaysBetween(minDate, today);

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
