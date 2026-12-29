import type { GCTask, SortState } from '../src/types';
import { projectIndex } from '../src/projects/model';
import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { virtualTaskMetadata } from '../src/tasks/virtualTaskGenerator';
import {
	clickTaskSort, normalizeTaskQuery, resolveTaskSort, runTaskQuery, withTaskSort,
	type TaskQueryInput, type TaskQueryPreferences, type TaskQueryCondition,
} from '../src/ui/views/taskTable/query';

function task(lineNumber: number, description: string, patch: Partial<GCTask> = {}): GCTask {
	return {
		lineNumber, description, content: '- [ ] ' + description, filePath: 'Inbox.md', fileName: 'Inbox',
		priority: 'normal', completed: false, tid: String(lineNumber), ...patch,
	};
}
const day = (date: number, hour = 0, minute = 0) => new Date(2026, 11, date, hour, minute);
const projects = projectIndex([
	{ id: 'gpu', path: 'A/Plan.md', status: 'active' },
	{ id: 'cpu', path: 'B/Plan.md', status: 'active' },
]);
const due: SortState = { field: 'dueDate', order: 'asc' };
const filter: TaskQueryInput['filter'] = {
	status: { selectedStatuses: [] }, tag: { selectedTags: [], operator: 'OR' }, sort: due,
};
const defaults = normalizeTaskQuery(undefined);
function run(tasks: GCTask[], preferences: Partial<TaskQueryPreferences> = {}, input: Partial<TaskQueryInput> = {}) {
	return runTaskQuery({
		tasks, projects, hierarchy: buildTaskHierarchy(tasks), filter,
		preferences: { ...defaults, ...preferences }, ...input,
	});
}
const titles = (result: ReturnType<typeof run>) => result.rows.map(row => row.task.description);

test('legacy sort stays authoritative, Shift edits a unique chain, clear differs from reset', () => {
	const rules = clickTaskSort([due], 'priority', true);
	expect(rules).toEqual([due, { field: 'priority', order: 'asc' }]);
	expect(clickTaskSort(rules, 'priority', true)).toEqual([due, { field: 'priority', order: 'desc' }]);
	expect(clickTaskSort(rules, 'description')).toEqual([{ field: 'description', order: 'asc' }]);
	expect(clickTaskSort(rules, 'dueDate')).toEqual([{ field: 'dueDate', order: 'desc' }]);
	const next = withTaskSort(defaults, due, rules.slice().reverse());
	expect(next.sort).toEqual(rules[1]);
	expect(next.preferences.primary).toBeUndefined();
	expect(resolveTaskSort(next.preferences, { field: 'createdDate', order: 'desc' })).toEqual([
		{ field: 'createdDate', order: 'desc' }, due,
	]);
	const extra = withTaskSort(defaults, due, [{ field: 'status', order: 'asc' }, due]);
	expect(extra.sort).toEqual(due);
	expect(resolveTaskSort(extra.preferences, extra.sort)[0].field).toBe('status');
	const cleared = withTaskSort(extra.preferences, due, []);
	expect(resolveTaskSort(normalizeTaskQuery(JSON.parse(JSON.stringify(cleared.preferences))), due)).toEqual([]);
	expect(resolveTaskSort(defaults, due)).toEqual([due]);
});

test('preferences ignore invalid options, reserved keys, invalid days and duplicate sorts without storing session state', () => {
	const raw = {
		search: 'private', collapsedGroups: ['a'], primary: due, emptyLast: 1, groupBy: 'constructor',
		thenBy: [null, { field: 'path', order: 'asc' }, due, due, { field: 'priority', order: 1 }],
		conditions: [
			{ field: 'dueDate', operator: 'range', value: '2026-02-30' },
			{ field: 'project', operator: 'contains', value: 'P' },
			{ field: 'metadata', key: 'parent', operator: 'empty' },
			{ field: 'metadata', key: 'owner', operator: 'equals', value: 'Ada', extra: 1 },
			{ field: 'tags', operator: 'empty', value: 'ignored' },
		],
	};
	const result = normalizeTaskQuery(raw);
	expect(result).toEqual({
		...defaults, thenBy: [due], conditions: [
			{ field: 'metadata', key: 'owner', operator: 'equals', value: 'Ada' },
			{ field: 'tags', operator: 'empty' },
		],
	});
	expect(resolveTaskSort(result, due)).toEqual([due]);
	expect(normalizeTaskQuery(JSON.parse(JSON.stringify(result)))).toEqual(result);
});

test.each(['createdDate', 'startDate', 'scheduledDate', 'dueDate', 'completionDate', 'cancelledDate'] as const)(
	'%s respects time, equal inputs, legacy missing order and always-last', field => {
		const tasks = [
			task(1, 'Z', { [field]: day(1, 8) }), task(2, 'A', { [field]: day(1, 8) }),
			task(3, 'C', { [field]: day(1, 8, 2) }), task(4, 'D'), task(5, 'E', { [field]: new Date(NaN) }),
		];
		const sort = (order: 'asc' | 'desc', emptyLast = false) => {
			const state = withTaskSort({ ...defaults, emptyLast }, due, [{ field, order }]);
			return titles(run(tasks, state.preferences, { filter: { ...filter, sort: state.sort } }));
		};
		expect(sort('asc')).toEqual(['Z', 'A', 'C', 'D', 'E']);
		expect(sort('desc')).toEqual(['D', 'E', 'C', 'Z', 'A']);
		expect(sort('desc', true)).toEqual(['C', 'Z', 'A', 'D', 'E']);
	},
);

test('secondary keys precede title and preserve numeric collation, priority weights and input order', () => {
	const tasks = [task(1, 'Task 11'), task(2, 'Task 2'), task(3, 'Z', { priority: 'highest' }), task(4, 'A', { priority: 'lowest' })];
	const before = JSON.stringify(tasks);
	expect(titles(run(tasks, { thenBy: [
		{ field: 'priority', order: 'desc' }, { field: 'description', order: 'asc' },
	] }))).toEqual(['Z', 'Task 2', 'Task 11', 'A']);
	expect(JSON.stringify(tasks)).toBe(before);
});

test('tree sorts filtered ancestors in place, keeps branches and full progress, flat sorts globally', () => {
	const root = task(1, 'Parent', { dueDate: day(10), completed: true });
	const branch = task(2, 'Branch', { parentTid: '1', dueDate: day(18) });
	const child = task(3, 'child', { parentTid: '2', dueDate: day(1) });
	const sibling = task(4, 'Sibling', { parentTid: '1', completed: true });
	const independent = task(5, 'Independent', { dueDate: day(12) });
	const tasks = [independent, child, sibling, root, branch];
	const input = { filtered: [independent, child] };
	const result = run(tasks, {}, input);
	expect(titles(result)).toEqual(['Parent', 'Branch', 'child', 'Independent']);
	expect(result.count).toBe(2);
	expect(result.rows.map(r => [r.context, r.depth])).toEqual([[true, 0], [true, 1], [false, 2], [false, 0]]);
	expect(result.rows[0].stats?.progress).toBe(50);
	expect(titles(run(tasks, {}, { ...input, flat: true }))).toEqual(['child', 'Independent']);
	expect(titles(run(tasks, { primary: { field: 'progress', order: 'desc' } }, { flat: true }))[0]).toBe('Sibling');
	expect(titles(run(tasks, {}, { ...input, collapsed: new Set(['1']) }))).toEqual(['Parent', 'Independent']);
});

test('orphan and cycle warnings, nested indentation and recurring previews keep projection identities', () => {
	const root = task(1, 'A', { parentTid: 'missing' });
	const nested = task(2, 'B', { indentParentLine: 1, repeat: 'every day' });
	const v = { ...nested, dueDate: day(14) };
	virtualTaskMetadata.set(v, { sourceTask: nested, sourceTaskId: 'Inbox.md:2', occurrenceDate: day(14) });
	const tasks = [task(3, 'C', { parentTid: '4' }), task(4, 'D', { parentTid: '3' }), nested, root];
	const result = run(tasks, {}, { filtered: [...tasks, v] });
	expect(result.rows.filter(r => r.warning)).toHaveLength(3);
	expect(result.rows.find(r => r.preview)).toMatchObject({ depth: 2, key: 'Inbox.md:2@2026-12-14' });
	expect(new Set(result.rows.map(r => r.key)).size).toBe(5);
	const only = run(tasks, {}, { filtered: [v] });
	expect(only.rows.map(r => r.context)).toEqual([true, true, false]);
	expect(only.count).toBe(1);
});

test('AND combines existing status and nested tags with local inclusive date, project, text and repeated inline keys', () => {
	const data = {
		filePath: 'A/Plan.md', status: 'waiting', priority: 'high', tags: ['Work/GPU'],
		dueDate: day(29, 23, 59), metadataFields: [{ key: 'owner', value: 'Bob' }, { key: 'owner', value: 'Ada' }],
	};
	const tasks = [
		task(1, 'Review', data), task(2, 'Review', { ...data, filePath: 'B/Plan.md' }),
		task(3, 'Review', { ...data, status: 'done' }), task(4, 'Review', { ...data, tags: ['Personal'] }),
		task(5, 'Review', { ...data, dueDate: day(30) }), task(6, 'Review', { ...data, metadataFields: [] }),
	];
	const conditions: TaskQueryCondition[] = [
		{ field: 'dueDate', operator: 'range', value: '2026-12-28', end: '2026-12-29' },
		{ field: 'description', operator: 'contains', value: 'VIEW' },
		{ field: 'priority', operator: 'equals', value: 'high' },
		{ field: 'status', operator: 'equals', value: 'waiting' },
		{ field: 'project', operator: 'equals', value: 'gpu' },
		{ field: 'tags', operator: 'equals', value: '#work/gpu' },
		{ field: 'metadata', key: 'owner', operator: 'equals', value: 'Ada' },
		{ field: 'completionDate', operator: 'empty' },
		{ field: 'dueDate', operator: 'notEmpty' },
	];
	const scoped = { ...filter, status: { selectedStatuses: ['waiting'] }, tag: { ...filter.tag, selectedTags: ['work'] } };
	for (const search of ['ada', ' PLAN.MD ', '#work', 'view']) {
		const result = run(tasks, { conditions }, { filter: scoped, search });
		expect(result.rows.map(r => r.task)).toEqual([tasks[0]]);
	}
	expect(run(tasks, { conditions }, { filter: scoped, search: 'other' }).count).toBe(0);
	expect(run(tasks, {}, { filter: scoped }).count).toBe(4);
});

test('scope allows only context across projects and no hidden out-of-scope children on reveal', () => {
	const root = task(1, 'Parent', { filePath: 'B/Plan.md' });
	const hit = task(2, 'Hit', { filePath: 'A/Plan.md', parentTid: '1' });
	const other = task(3, 'Other', { filePath: 'B/Plan.md', parentTid: '2' });
	const result = run([other, hit, root], {}, { scope: 'gpu', revealed: new Set(['1']) });
	expect(titles(result)).toEqual(['Parent', 'Hit']);
	expect(result.rows[0].context).toBe(true);
	expect(result.count).toBe(1);
});

test('synthetic Markdown custom properties, search reveal bounds and read-only context', () => {
	const lines = [
		'- [ ] Plan %%[tid:: aaa00001]%% %%[owner:: Ada]%%',
		'- [ ] Write notes %%[parent:: aaa00001]%%',
		'- [x] Old notes %%[parent:: aaa00001]%%',
	];
	const tasks = lines.map((line, index) => parseSingleTaskLine(line, 'Sample.md', 'Sample', index + 1)!);
	const saved = JSON.stringify(tasks);
	const input = { filtered: tasks.slice(0, 2), search: 'ada' };
	const result = run(tasks, {}, input);
	expect(result.rows[0]).toMatchObject({ hidden: 1, context: false });
	const shown = run(tasks, {}, { ...input, revealed: new Set(['aaa00001']) });
	expect(titles(shown)).toEqual(['Plan', 'Write notes']);
	expect(shown.count).toBe(1);
	expect(run(tasks, {}, { search: 'aaa00001' }).count).toBe(0);
	expect(JSON.stringify(tasks)).toBe(saved);
});

test('extended sorts, legacy missing priority and empty-last progress retain legitimate zero values', () => {
	const a = task(1, 'A', { status: 'waiting', filePath: 'A/Plan.md', priority: 'low' });
	const b = task(2, 'B', { completed: true, priority: '' });
	const c = task(3, 'C', { priority: 'highest' });
	const tasks = [b, a, c];
	const sort = (field: 'priority' | 'project' | 'status' | 'progress', emptyLast = false) => {
		const state = withTaskSort({ ...defaults, emptyLast }, due, [{ field, order: 'asc' }]);
		return titles(run(tasks, state.preferences, { filter: { ...filter, sort: state.sort } }));
	};
	expect(sort('priority')).toEqual(['A', 'B', 'C']);
	expect(sort('priority', true)).toEqual(['A', 'C', 'B']);
	expect(sort('project')).toEqual(['A', 'B', 'C']);
	expect(sort('status')).toEqual(['B', 'C', 'A']);
	expect(sort('progress', true)).toEqual(['A', 'C', 'B']);
});

test('tag grouping deduplicates case within a task, disambiguates render copies and never numbers a heading', () => {
	const a = task(1, 'A', { tags: ['red', 'Red', 'blue'], dueDate: day(18) });
	const b = task(2, 'B', { tags: ['red'], parentTid: '1', dueDate: day(12) });
	const c = task(3, 'C');
	const tasks = [a, b, c];
	const grouped = run(tasks, { groupBy: 'tags' });
	expect(grouped.count).toBe(3);
	expect(grouped.groups.map(group => [group.value, group.count])).toEqual([['red', 2], ['blue', 1], ['', 1]]);
	expect(titles(grouped)).toEqual(['B', 'A', 'A', 'C']);
	expect(grouped.rows[1].key).toBe(grouped.rows[2].key);
	expect(new Set(grouped.items.map(item => item.key)).size).toBe(7);
	const folded = run(tasks, { groupBy: 'tags' }, { collapsedGroups: new Set([grouped.groups[0].key]) });
	expect(folded.count).toBe(3);
	expect(folded.groups[0].collapsed).toBe(true);
	expect(folded.rows.map(row => row.index)).toEqual([0, 1]);
	expect(titles(folded)).toEqual(['A', 'C']);
	expect(titles(run(tasks))).toEqual(['A', 'B', 'C']);
});

test('projects use ids including missing, conflict and opt-out, dates group by local day, custom statuses survive', () => {
	const tasks = [
		task(1, 'a', { filePath: 'A/Plan.md', dueDate: day(29), status: 'deferred' }),
		task(2, 'b', { filePath: 'B/Plan.md', dueDate: day(29, 23), completed: true }),
		task(3, 'c', { metadataFields: [{ key: 'gc-project', value: 'absent' }], cancelled: true }),
		task(4, 'd', { metadataFields: [{ key: 'gc-project', value: 'gpu' }, { key: 'gc-project', value: 'cpu' }] }),
		task(5, 'e', { filePath: 'A/Plan.md', metadataFields: [{ key: 'gc-project', value: 'none' }] }),
	];
	const groups = (groupBy: TaskQueryPreferences['groupBy']) => run(tasks, { groupBy }).groups.map(g => g.value);
	expect(groups('project')).toEqual(['gpu', 'cpu', ':missing', ':conflict', 'none']);
	expect(groups('dueDate')).toEqual(['2026-12-29', '']);
	expect(groups('status')).toEqual(['deferred', 'done', 'canceled', 'todo']);
	expect(groups('priority')).toEqual(['normal']);
});
