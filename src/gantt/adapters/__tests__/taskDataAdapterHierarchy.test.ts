import { overruns } from '../../wrappers/rowDetails';
import { generateVirtualInstances } from '../../../tasks/virtualTaskGenerator';
import type { GCTask } from '../../../types';
import { buildTaskHierarchy } from '../../../tasks/hierarchy/taskHierarchy';
import { TaskDataAdapter } from '../taskDataAdapter';

let lineCounter = 0;

function makeTask(overrides: Partial<GCTask> = {}): GCTask {
	lineCounter += 1;
	return {
		filePath: 'a.md',
		fileName: 'a',
		lineNumber: lineCounter,
		content: `- [ ] 任务 ${lineCounter}`,
		description: `任务 ${lineCounter}`,
		completed: false,
		priority: 'normal',
		...overrides,
	};
}

const start = (m: number, d: number) => new Date(2026, m - 1, d);

describe('toGanttChartTasksHierarchical', () => {
	it('父任务自身无日期时由子任务推导聚合范围与进度', () => {
		const parent = makeTask({ tid: 'pppp1111' });
		const child1 = makeTask({ parentTid: 'pppp1111', startDate: start(2, 3), dueDate: start(2, 6), completed: true });
		const child2 = makeTask({ parentTid: 'pppp1111', startDate: start(2, 1), dueDate: start(2, 9) });
		const index = buildTaskHierarchy([parent, child1, child2]);

		const rows = TaskDataAdapter.toGanttChartTasksHierarchical(
			[parent, child1, child2], 'startDate', 'dueDate', index
		);

		expect(rows).toHaveLength(3);
		const agg = rows[0];
		expect(agg.isAggregate).toBe(true);
		expect(agg.start).toBe('2026-02-01');
		expect(agg.end).toBe('2026-02-09');
		expect(agg.progress).toBe(50);
		expect(agg.childProgress).toEqual({ done: 1, total: 2 });
		expect(agg.level).toBe(0);
		expect(rows[1].level).toBe(1);
	});

	it('父任务显式日期优先于子任务范围', () => {
		const parent = makeTask({ tid: 'pppp1111', startDate: start(1, 1), dueDate: start(1, 31) });
		const child = makeTask({ parentTid: 'pppp1111', startDate: start(1, 10), dueDate: start(1, 20) });
		const index = buildTaskHierarchy([parent, child]);

		const rows = TaskDataAdapter.toGanttChartTasksHierarchical([parent, child], 'startDate', 'dueDate', index);
		expect(rows[0].start).toBe('2026-01-01');
		expect(rows[0].end).toBe('2026-01-31');
	});

	it('父任务自己没有日期且子任务也没有日期时不渲染该行', () => {
		const parent = makeTask({ tid: 'pppp1111' });
		const child = makeTask({ parentTid: 'pppp1111' });
		const index = buildTaskHierarchy([parent, child]);

		const rows = TaskDataAdapter.toGanttChartTasksHierarchical([parent, child], 'startDate', 'dueDate', index);
		expect(rows).toHaveLength(0);
	});

	it('子行带 parentId，父行带 tid', () => {
		const parent = makeTask({ tid: 'pppp1111', startDate: start(3, 1), dueDate: start(3, 5) });
		const child = makeTask({ parentTid: 'pppp1111', startDate: start(3, 2), dueDate: start(3, 4) });
		const index = buildTaskHierarchy([parent, child]);

		const rows = TaskDataAdapter.toGanttChartTasksHierarchical([child, parent], 'startDate', 'dueDate', index);
		expect(rows[0].tid).toBe('pppp1111');
		expect(rows[1].parentId).toBe(rows[0].id);
	});

	it('折叠时子行不进入结果但父行标记 collapsed', () => {
		const parent = makeTask({ tid: 'pppp1111', startDate: start(4, 1), dueDate: start(4, 5) });
		const child = makeTask({ parentTid: 'pppp1111', startDate: start(4, 2), dueDate: start(4, 4) });
		const index = buildTaskHierarchy([parent, child]);

		const rows = TaskDataAdapter.toGanttChartTasksHierarchical(
			[parent, child], 'startDate', 'dueDate', index, { collapsedTids: new Set(['pppp1111']) }
		);
		expect(rows).toHaveLength(1);
		expect(rows[0].collapsed).toBe(true);
		expect(rows[0].hasChildren).toBe(true);
	});

	it('关闭层级时旧批量函数行为不变（无 level/聚合字段）', () => {
		const parent = makeTask({ tid: 'pppp1111', startDate: start(5, 1), dueDate: start(5, 5) });
		const rows = TaskDataAdapter.toGanttChartTasks([parent], 'startDate', 'dueDate');
		expect(rows).toHaveLength(1);
		expect(rows[0].level).toBeUndefined();
		expect(rows[0].isAggregate).toBeUndefined();
	});
});

it('折叠不丢失真实任务身份，父任务在进度满时仍待验收', () => {
	const parent = makeTask({ tid: 'parent', checkboxSymbol: 'a' });
	const leaf = makeTask({ parentTid: 'parent', startDate: start(12, 14), dueDate: start(12, 16), completed: true });
	const tasks = [parent, leaf];
	const [summary] = TaskDataAdapter.toGanttChartTasksHierarchical(tasks, 'startDate', 'dueDate',
		buildTaskHierarchy(tasks), { collapsedTids: new Set(['parent']) });
	expect(summary).toMatchObject({ sourceTask: parent, checkboxSymbol: 'a', completed: false, progress: 100 });
});

it('4000 层深链仅计一次末级任务，树线长度有界', () => {
	const tasks = Array.from({ length: 4000 }, (_, n) => makeTask({
		tid: String(n), parentTid: n ? String(n - 1) : undefined, completed: n === 3999,
		startDate: start(12, 14), dueDate: start(12, 18),
	}));
	const rows = TaskDataAdapter.toGanttChartTasksHierarchical(tasks, 'startDate', 'dueDate', buildTaskHierarchy(tasks));
	expect(rows).toHaveLength(4000);
	expect(rows[0].childProgress).toEqual({ done: 1, total: 1 });
	expect(rows[3999]).toMatchObject({ level: 3999, treeLines: [false, false, false, false] });
});

it('无排期父项保留可见分支，冲突不伪造日期，统计不受隐藏原因影响', () => {
	const a = makeTask({ tid: 'A' });
	const b = makeTask({ parentTid: 'A', tid: 'B', startDate: start(12, 14), dueDate: start(12, 16) });
	const c = makeTask({ parentTid: 'B', completed: true });
	const d = makeTask({ parentTid: 'B', cancelled: true });
	const tasks = [a, b, c, d];
	const rows = () => TaskDataAdapter.toGanttChartTasksHierarchical([a, b, d], 'startDate', 'dueDate', buildTaskHierarchy(tasks));
	expect(rows()).toMatchObject([
		{ start: '2026-12-14', end: '2026-12-16', hasChildren: true, childProgress: { done: 1, total: 2 } },
		{ isAggregate: true, hasChildren: false, hiddenByFilter: 1, hiddenByDate: 1, cancelledLeaves: 1 },
	]);
	a.startDate = start(12, 19);
	a.dueDate = start(12, 17);
	c.createdDate = start(12, 13);
	c.dueDate = start(12, 17);
	expect(rows()).toMatchObject([
		{ noBarReason: 'conflict', start: '2026-12-19', end: '2026-12-17', startDerived: false, endDerived: false },
		{ earliestLeafStart: '2026-12-13', latestLeafEnd: '2026-12-17', end: '2026-12-17', plannedEnd: '2026-12-16' },
	]);
});

it('筛掉父项时不受其折叠影响，保留定位和完整路径，断链与重号另行提示', () => {
	const a = makeTask({ tid: 'A' });
	const b = makeTask({ tid: 'B', parentTid: 'A' });
	const dates = { startDate: start(12, 14), dueDate: start(12, 17) };
	const c = makeTask({ ...dates, parentTid: 'B' });
	const d = makeTask({ ...dates, parentTid: 'missing' });
	const e = makeTask({ ...dates, tid: 'dup', parentTid: 'A' });
	const f = makeTask({ ...dates, tid: 'dup', parentTid: 'A' });
	const index = buildTaskHierarchy([a, b, c, d, e, f]);
	const rows = TaskDataAdapter.toGanttChartTasksHierarchical([c, d, e, f], 'startDate', 'dueDate', index, { collapsedTids: new Set(['B']) });
	expect(rows[0]).toMatchObject({ level: 0, parentHidden: true, parentTask: b });
	expect(rows[0].getAncestorNames?.()).toEqual([a.description, b.description]);
	expect(rows[1].parentTask).toBeUndefined();
	for (const row of rows.slice(1)) expect(row.hierarchyIssue).toBeTruthy();
	expect(index.byTid.get('A')?.children).toHaveLength(2);
});

it('周期预览定位源行，不改真实叶子计数、汇总日期或身份', () => {
	const parent = makeTask({ tid: 'A' });
	const task = makeTask({ parentTid: 'A', repeat: 'every day', startDate: start(12, 14), dueDate: start(12, 15) });
	const previews = generateVirtualInstances([task], start(12, 14), start(12, 18), 'startDate', 2);
	const rows = TaskDataAdapter.toGanttChartTasksHierarchical([parent, task, ...previews],
		'startDate', 'dueDate', buildTaskHierarchy([parent, task]));
	expect(rows).toHaveLength(4);
	expect(rows[0]).toMatchObject({ end: '2026-12-15', childProgress: { total: 1, done: 0 } });
	expect(rows[2].isVirtual).toBe(true);
	expect(rows[2].sourceTask).toBe(task);
	expect(rows[2].id).not.toBe(rows[1].id);
});

it('父项单侧计划落在子区间外时仍保留该计划点，并传递到祖父', () => {
	const a = makeTask({ tid: 'A' });
	const b = makeTask({ tid: 'B', parentTid: 'A', startDate: start(12, 20) });
	const c = makeTask({ parentTid: 'B', startDate: start(12, 14), dueDate: start(12, 16) });
	const rows = () => TaskDataAdapter.toGanttChartTasksHierarchical([a, b, c], 'startDate', 'dueDate', buildTaskHierarchy([a, b, c]));
	expect(rows().slice(0, 2)).toMatchObject([
		{ start: '2026-12-14', end: '2026-12-20' },
		{ start: '2026-12-14', end: '2026-12-20', endSourceField: 'startDate' },
	]);
	b.startDate = undefined;
	b.dueDate = start(12, 10);
	expect(rows().slice(0, 2)).toMatchObject([
		{ start: '2026-12-10', end: '2026-12-16' },
		{ start: '2026-12-10', end: '2026-12-16', startSourceField: 'dueDate' },
	]);
});

it('同日子任务提前和延后时保留时刻，全天截止则覆盖当日', () => {
	const at = (hour: number) => new Date(2026, 11, 15, hour);
	const datePrecision = { startDate: 'time', dueDate: 'time' } as const;
	const a = makeTask({ tid: 'A', startDate: at(9), dueDate: at(11), datePrecision });
	const b = makeTask({ parentTid: 'A', startDate: at(8), dueDate: at(12), datePrecision });
	const parent = () => TaskDataAdapter.toGanttChartTasksHierarchical([a, b], 'startDate', 'dueDate', buildTaskHierarchy([a, b]))[0];
	expect(parent()).toMatchObject({ startDerived: true, endDerived: true, timeLabel: '08:00 → 12:00' });
	expect(overruns(parent())).toHaveLength(2);
	a.dueDate = at(0);
	a.datePrecision = { startDate: 'time', dueDate: 'day' };
	expect(parent().endDerived).toBe(false);
	expect(overruns(parent())).toHaveLength(1);
});
