/** @jest-environment jsdom */
import { mountGantt } from '../harness/ganttHarness';
import { buildTaskHierarchy } from '../../src/tasks/hierarchy/taskHierarchy';
import { TaskDataAdapter } from '../../src/gantt/adapters/taskDataAdapter';
import type { GCTask } from '../../src/types';

it.each([2000, 100000, 300000])('甘特视口节点和事件开销 · %i 行', count => {
	const tasks = Array.from({ length: count }, (_, i): GCTask => ({
		tid: 't' + i, stableId: 't' + i, parentTid: i % 30 ? 't' + (i - i % 30) : undefined,
		filePath: 'plan.md', fileName: 'plan', lineNumber: i + 1,
		content: '任务 ' + i, description: '任务 ' + i, priority: 'normal', completed: i % 3 === 0,
		startDate: i === count - 1 ? new Date(2060, 3, 20) : new Date(2026, 11, 14 + i % 4),
		dueDate: i === count - 1 ? new Date(2060, 3, 21) : new Date(2026, 11, 15 + i % 4),
	}));
	const start = performance.now();
	const index = buildTaskHierarchy(tasks);
	const indexed = performance.now();
	const rows = TaskDataAdapter.toGanttChartTasksHierarchical(tasks, 'startDate', 'dueDate', index);
	const adapted = performance.now();
	const { renderer, container, metrics, dispose } = mountGantt(rows, { config: { on_row_menu: () => {} }, measure: true });
	try {
		const last = rows[count - 1];
		const before = performance.now();
		renderer.locateTask(last.id);
		const located = performance.now();
		expect(container.querySelector('[data-task-row="' + last.id + '"]')).not.toBeNull();
		expect(container.querySelector('[data-task-bar="' + last.id + '"]')).not.toBeNull();
		expect(metrics!.nodes).toBeLessThan(1800);
		expect(metrics!.listeners).toBeLessThan(600);
		console.info({ count, indexMs: indexed - start, adaptMs: adapted - indexed, ...metrics, locateMs: located - before });
	} finally {
		dispose();
	}
}, 60000);
