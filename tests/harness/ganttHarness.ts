/**
 * 甘特渲染装置（jsdom）
 *
 * 目的：不打开 Obsidian 也能把 `SvgGanttRenderer` 渲染出来，并对它做三件事——
 * 数结构（行/条/节点）、数代价（监听器、全文档查询）、验行为（增量更新只动该动的行）。
 *
 * 这是 T22（甘特增量 O(N²)）与 T31（身份改造）的共同前置：
 * 没有它，那两件事都只能靠"打开 Obsidian 手点"验证。
 */

import { installObsidianDom } from './obsidianDom';
import { SvgGanttRenderer } from '../../src/gantt/wrappers/svgGanttRenderer';
import type { GanttChartTask, GanttChartConfig } from '../../src/gantt/types';
import type { IPluginContext } from '../../src/types';

export interface Dataset {
	tasks: GanttChartTask[];
}

/** 生成稳定的测试数据集：description 带序号，日期逐日展开 */
export function makeGanttTasks(n: number, startDay = 0): GanttChartTask[] {
	const tasks: GanttChartTask[] = [];
	for (let i = 0; i < n; i++) {
		const day = startDay + (i % 20);
		const start = `2026-09-${String(1 + (day % 28)).padStart(2, '0')}`;
		const end = `2026-09-${String(1 + ((day + 2) % 28)).padStart(2, '0')}`;
		tasks.push({
			id: `s-t${i + 1}`,
			name: `任务 ${i + 1}`,
			start,
			end,
			// 进度取三档：100（进度矩形填满）/ 50（半宽）/ 0（不画进度矩形）
			progress: [100, 50, 0][i % 3],
			completed: i % 3 === 0,
			filePath: `notes/f${Math.floor(i / 20)}.md`,
			fileName: `f${Math.floor(i / 20)}.md`,
			lineNumber: i + 1,
			description: `任务 ${i + 1}`,
			priority: 'normal',
		});
	}
	return tasks;
}

export const BASE_CONFIG: GanttChartConfig = {
	view_mode: 'week',
	language: 'zh',
	header_height: 50,
	column_width: 50,
	padding: 18,
};

/** 渲染器只读这几个设置的字段，给最小替身即可 */
function fakePlugin(): IPluginContext {
	return {
		settings: {
			globalTaskFilter: '',
			showGlobalFilterInTaskText: false,
			ganttStartField: 'startDate',
			ganttEndField: 'dueDate',
		},
		taskCache: {
			getAllTasks: () => [],
			whenReady: () => Promise.resolve(),
		},
		app: undefined,
		saveSettings: () => Promise.resolve(),
	} as unknown as IPluginContext;
}

export interface Mounted {
	container: HTMLElement;
	renderer: SvgGanttRenderer;
	dispose: () => void;
}

export interface Metrics {
	nodes: number;
	rows: number;
	bars: number;
	listeners: number;
	querySelectors: number;
	renderMs: number;
}

/**
 * 挂载渲染器。
 *
 * `measure: true` 时会在渲染期间统计 addEventListener / querySelector 调用次数，
 * 用来给"每个任务一次全文档查询"这类代价留基线。
 */
export function mountGantt(
	tasks: GanttChartTask[],
	options: { config?: Partial<GanttChartConfig>; measure?: boolean } = {}
): Mounted & { metrics?: Metrics } {
	installObsidianDom();

	const container = document.createElement('div');
	document.body.appendChild(container);

	const config: GanttChartConfig = { ...BASE_CONFIG, ...options.config };
	const renderer = new SvgGanttRenderer(container, config, fakePlugin());

	let metrics: Metrics | undefined;
	const detach: Array<() => void> = [];

	if (options.measure) {
		const addSpy = jest.spyOn(EventTarget.prototype, 'addEventListener');
		const querySpy = jest.spyOn(Element.prototype, 'querySelector');
		detach.push(() => addSpy.mockRestore(), () => querySpy.mockRestore());

		const t0 = performance.now();
		renderer.init(tasks);
		const renderMs = performance.now() - t0;

		metrics = {
			nodes: container.querySelectorAll('*').length,
			rows: container.querySelectorAll('[data-task-row]').length,
			bars: container.querySelectorAll('[data-task-bar]').length,
			listeners: addSpy.mock.calls.length,
			querySelectors: querySpy.mock.calls.length,
			renderMs,
		};
		addSpy.mockClear();
		querySpy.mockClear();
	} else {
		renderer.init(tasks);
	}

	return {
		container,
		renderer,
		metrics,
		dispose: () => {
			renderer.destroy();
			for (const fn of detach) fn();
			container.remove();
		},
	};
}

/** 读某一条任务条在 SVG 里的 x 坐标（用于验证"只有该动的行动了"） */
export function barX(container: HTMLElement, taskId: string): string | null {
	const group = container.querySelector(`[data-task-bar="${taskId}"]`);
	const bar = group?.querySelector('.task-bar');
	return bar?.getAttribute('x') ?? null;
}
