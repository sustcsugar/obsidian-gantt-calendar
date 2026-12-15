/** @jest-environment jsdom */
import { makeGanttTasks, mountGantt } from './harness/ganttHarness';
import { GanttClasses } from '../src/utils/bem';
import { visibleRange } from '../src/gantt/wrappers/viewport';

it('长短排期切换后两栏底纹跟随真实行高，时间轴可铺满而不缩放日期坐标', () => {
	const tasks = makeGanttTasks(3);
	const { container, renderer, dispose } = mountGantt(tasks);
	const classes = GanttClasses.elements;
	const grid = container.querySelector<HTMLElement>('.' + classes.mainGrid)!;
	const chart = grid.querySelector('.' + classes.chartSvg)!;
	const list = grid.querySelector('.' + classes.tasklistSvg)!;
	try {
		const extended = { ...tasks[2], id: 'extra', end: '2030-12-15' };
		for (const rows of [tasks, [...tasks, extended], tasks.slice(0, 2)]) {
			renderer.updateTasks(rows);
			const rowHeight = Number(list.querySelector('foreignObject')!.getAttribute('height'));
			expect(grid.style.getPropertyValue('--gc-gantt-row-h')).toBe(rowHeight + 'px');
			for (const svg of [list, chart]) {
				expect(Number(svg.getAttribute('height'))).toBe(rowHeight * rows.length);
				expect(svg.querySelector('.' + classes.rowHighlight)?.getAttribute('width')).toBe('100%');
			}
			expect(chart.hasAttribute('viewBox')).toBe(false);
		}
	} finally {
		dispose();
	}
});

it('30 万行视口覆盖边界，缓冲上限与任务数无关', () => {
	for (const top of [0, 320, 1285, 4150123, 11999600, 12000000]) {
		const { first, end } = visibleRange(top, 400, 40, 300000);
		expect(first).toBeLessThanOrEqual(Math.floor(top / 40));
		expect(end).toBeGreaterThanOrEqual(Math.min(300000, Math.ceil((top + 400) / 40)));
		expect(end - first).toBeLessThanOrEqual(48);
	}
});

it('十万行跨数十年只挂载可见窗口，支持离窗更新、跳转、滚动和重排', () => {
	jest.useFakeTimers();
	const tasks = makeGanttTasks(100000);
	const last = tasks[tasks.length - 1];
	Object.assign(last, { start: '2060-03-19', end: '2060-03-22' });
	const { container, renderer, dispose } = mountGantt(tasks);
	const chart = container.querySelector<HTMLElement>('.' + GanttClasses.elements.chart)!;
	const header = container.querySelector<HTMLElement>('.' + GanttClasses.elements.header)!;
	const bounded = () => {
		expect(container.querySelectorAll('[data-task-row]').length).toBeLessThan(56);
		expect(container.querySelectorAll('[data-task-bar]').length).toBeLessThan(56);
		expect(header.querySelectorAll('text').length).toBeLessThan(72);
		expect(container.querySelectorAll('*').length).toBeLessThan(1800);
	};
	try {
		bounded();
		const updated = tasks.slice();
		updated[99999] = { ...last, name: '末行变更' };
		renderer.updateTasks(updated);
		renderer.locateTask(last.id);
		expect(chart.scrollTop).toBeGreaterThan(3999000);
		expect(chart.scrollLeft).toBeGreaterThan(500000);
		expect(header.scrollLeft).toBe(chart.scrollLeft);
		expect(container.textContent).toContain('末行变更');
		expect(container.querySelector('[data-task-row="s-t100000"] foreignObject')?.getAttribute('y')).toBe('3999960');
		bounded();
		chart.scrollTop = 80000;
		chart.dispatchEvent(new Event('scroll'));
		jest.advanceTimersByTime(32);
		expect(container.querySelector('[data-task-row="s-t2001"]')).not.toBeNull();
		bounded();
		renderer.updateTasks(updated.slice(0, 30));
		renderer.locateTask(tasks[0].id);
		expect(chart.scrollTop).toBe(0);
		expect(container.querySelector('[data-task-row="s-t1"]')).not.toBeNull();
		bounded();
	} finally {
		dispose();
		jest.useRealTimers();
	}
});
