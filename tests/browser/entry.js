import { initModalHost } from '../../src/ui/modals/modalHost';
import { initializeI18n } from '../../src/i18n/i18n';
import { makeGanttTasks, mountGantt } from '../harness/ganttHarness';
import { TaskDataAdapter } from '../../src/gantt/adapters/taskDataAdapter';
import { buildTaskHierarchy } from '../../src/tasks/hierarchy/taskHierarchy';
import { openGanttRowMenu } from '../../src/gantt/ganttRowMenu';
import { TooltipClasses } from '../../src/utils/bem';

initializeI18n('zh');
const config = {
	column_width: 40,
	on_row_menu: (task, anchor, details) =>
		openGanttRowMenu(
			{ settings: {} },
			task,
			anchor,
			details,
			() => {},
			() => {},
		),
};
const adapt = (tasks, index) =>
	TaskDataAdapter.toGanttChartTasksHierarchical(tasks, 'startDate', 'dueDate', index);
const make = (i) => ({
	tid: 't' + i,
	stableId: 't' + i,
	parentTid: i % 30 ? 't' + (i - (i % 30)) : undefined,
	filePath: 'plan.md',
	fileName: 'plan',
	lineNumber: i + 1,
	tags: [],
	content: 'Task ' + i,
	description: 'Task ' + i,
	priority: 'normal',
	completed: i % 3 === 0,
	startDate: new Date(2026, 11, 14 + (i % 4)),
	dueDate: new Date(2026, 11, 15 + (i % 4)),
});

window.fixture = ({ short, scroll, dark }) => {
	document.body.className = dark ? 'theme-dark' : 'theme-light';
	const tasks = makeGanttTasks(scroll ? 200 : 10);
	if (!short) Object.assign(tasks[0], { start: '2026-06-20', end: '2026-06-21' });
	const family = [make(300), make(301)];
	Object.assign(family[0], {
		completed: false,
		startDate: new Date(2026, 8, 4),
		dueDate: new Date(2026, 8, 5),
	});
	Object.assign(family[1], { startDate: new Date(2026, 8, 2), dueDate: new Date(2026, 8, 7) });
	tasks.splice(1, 2, ...adapt(family, buildTaskHierarchy(family)));
	mountGantt(tasks, { config });
	initModalHost();
	return {
		tooltip: '.' + TooltipClasses.elements.description,
		properties: '.' + TooltipClasses.elements.properties,
	};
};

window.benchmark = (count) => {
	const tasks = Array.from({ length: count }, (_, i) => make(i));
	Object.assign(tasks.at(-1), { startDate: new Date(2060, 3, 20), dueDate: new Date(2060, 3, 21) });
	const t0 = performance.now();
	const index = buildTaskHierarchy(tasks);
	const t1 = performance.now();
	const rows = adapt(tasks, index);
	const t2 = performance.now();
	const { container, renderer, dispose } = mountGantt(rows, { config });
	const flush = () => container.querySelector('[data-task-row] input').getBoundingClientRect();
	flush();
	const t3 = performance.now();
	const nodes = container.querySelectorAll('*').length;
	const last = rows.at(-1);
	const t4 = performance.now();
	renderer.locateTask(last.id);
	const bar = container.querySelector(`[data-task-bar="${last.id}"] rect`).getBoundingClientRect();
	const viewport = container.querySelector('.gc-gantt-view__chart').getBoundingClientRect();
	const t5 = performance.now();
	if (
		bar.left < viewport.left ||
		bar.right > viewport.right ||
		bar.bottom > viewport.bottom ||
		bar.top < viewport.top
	)
		throw Error('locate missed');
	const next = rows.slice();
	next[count - 1] = { ...last, name: 'Updated' };
	const t6 = performance.now();
	renderer.updateTasks(next);
	flush();
	const t7 = performance.now();
	if (!container.querySelector(`[data-task-row="${last.id}"]`).textContent.includes('Updated'))
		throw Error('update missed');
	dispose();
	return {
		nodes,
		index: t1 - t0,
		adapt: t2 - t1,
		total: t2 - t0,
		mount: t3 - t2,
		locate: t5 - t4,
		update: t7 - t6,
	};
};
