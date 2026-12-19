import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import { computeNodeStats } from '../src/tasks/hierarchy/aggregate';
import { projectList } from '../src/ui/utils/listProjection';
import { virtualTaskMetadata } from '../src/tasks/virtualTaskGenerator';
import type { GCTask } from '../src/types';

const make = (lineNumber: number, parentTid?: string) =>
	({
		filePath: lineNumber + '.md',
		lineNumber,
		tid: String(lineNumber),
		description: 'Task ' + lineNumber,
		parentTid,
	}) as GCTask;
const a = make(1),
	b = make(2, '1'),
	c = make(3, '2'),
	d = make(4);
const all = [c, d, b, a];
const index = buildTaskHierarchy(all);
const project = (filtered = all, query = '', collapsed: string[] = [], revealed: string[] = []) =>
	projectList(index, all, filtered, query, new Set(collapsed), new Set(revealed), false);
test('same cached progress across projections; sibling order and collapse', () => {
	const parent = index.byTid.get('1')!;
	const stats = computeNodeStats(parent);
	expect(project().rows.map((r) => r.task)).toEqual([d, a, b, c]);
	expect(project(all, '', ['1']).rows.map((r) => r.task)).toEqual([d, a]);
	expect(computeNodeStats(parent)).toBe(stats);
});
test('filtered ancestors are context, revealing does not increase match count', () => {
	expect(project([c]).rows.map((r) => r.context)).toEqual([true, true, false]);
	expect(project([a]).rows[0].hidden).toBe(2);
	expect(project([a], '', [], ['1']).rows.length).toBe(3);
	expect(project(all, 'task 3').count).toBe(1);
	expect(project(all, 'task 3').rows.map((r) => r.task)).toEqual([a, b, c]);
});
test('future instance follows source, never changes progress', () => {
	const v = { ...c };
	virtualTaskMetadata.set(v, { sourceTask: c, sourceTaskId: '3', occurrenceDate: new Date() });
	expect(project([v, ...all]).rows.map((r) => r.task)).toEqual([d, a, b, c, v]);
	expect(computeNodeStats(index.byTid.get('1')!).leafTotal).toBe(1);
});

test('missing and cyclic parents never hide real rows', () => {
	const broken = [make(1, '2'), make(2, '1'), make(3, '9'), make(4, '4')];
	const rows = projectList(
		buildTaskHierarchy(broken),
		broken,
		broken,
		'',
		new Set(),
		new Set(),
		false,
	).rows;
	expect(rows.map((row) => row.task)).toEqual(broken);
	expect(rows.every((row) => row.warning)).toBe(true);
});

test('tag search retains ancestor context, flat search only shows hits', () => {
	const tag = { ...c, tags: ['cuda'] };
	const data = [a, b, tag],
		idx = buildTaskHierarchy(data);
	expect(
		projectList(idx, data, data, '#cuda', new Set(), new Set(), false).rows.map((row) => row.task),
	).toEqual(data);
	expect(
		projectList(idx, data, data, '#cuda', new Set(), new Set(), true).rows.map((row) => row.task),
	).toEqual([tag]);
});
