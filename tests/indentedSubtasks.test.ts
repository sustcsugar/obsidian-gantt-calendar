import { projectList } from '../src/ui/utils/listProjection';
import { orderTasksWithHierarchy } from '../src/gantt/adapters/hierarchyOrder';
import { parseTasksFromListItems } from '../src/tasks/taskParser/main';
import { buildTaskHierarchy, getParentNode } from '../src/tasks/hierarchy/taskHierarchy';
import { fingerprintTask } from '../src/data-layer/taskIdentity';

function scan(...lines: string[]) {
	return parseTasksFromListItems({ path: 'note.md', basename: 'note' }, lines, undefined);
}

test('native checkbox nesting survives sorting, mixed tabs and dedent', () => {
	const tasks = scan('- [ ] A', '\t- [x] B %%[tid:: b]%%', '\t\t- [ ] C', '    - [ ] D', '- [ ] E', '  - [ ] F');
	const index = buildTaskHierarchy([...tasks].reverse());
	expect(tasks.map(t => getParentNode(index, t)?.task.lineNumber)).toEqual([undefined, 1, 2, 1, undefined, 5]);
	expect(index.roots).toHaveLength(2);
	expect(tasks.every(t => !t.parentTid)).toBe(true);
	expect(fingerprintTask(tasks[5])).not.toBe(fingerprintTask(scan('- [ ] F')[0]));
});

test('paragraphs, sibling lists and code cannot supply parents', () => {
	const tasks = scan('- [ ] A', 'paragraph', '  - [ ] B', '- plain', '  - [ ] C', '', '    - [ ] code', '~~~', '- [ ] hidden', '~~~', '  - [ ] D');
	expect(tasks.map(t => t.lineNumber)).toEqual([1, 3, 5, 11]);
	expect(buildTaskHierarchy(tasks).roots).toHaveLength(4);
});

test('explicit links win even when indentation would close a cycle', () => {
	const tasks = scan('- [ ] A %%[parent:: b]%%', '  - [ ] B %%[tid:: b]%%', '  - [ ] C %%[parent:: b]%%');
	const index = buildTaskHierarchy(tasks);
	expect(index.roots.map(n => n.task.lineNumber)).toEqual([2]);
	expect(index.roots[0].children.map(n => n.task.lineNumber)).toEqual([1, 3]);
});

test('list and Gantt agree on anonymous ancestry after sorting', () => {
	const tasks = scan('- [ ] A', '    - [ ] B', '        - [ ] C', '    - [ ] D').reverse();
	const index = buildTaskHierarchy(tasks);
	const list = projectList(index, tasks, tasks, '', new Set(), new Set(), false);
	const gantt = orderTasksWithHierarchy(tasks, index);
	expect(list.rows.map(r => r.depth)).toEqual([0, 1, 1, 2]);
	expect(gantt.map(r => r.level)).toEqual([0, 1, 1, 2]);
	expect(gantt.map(r => r.task.lineNumber)).toEqual([1, 4, 2, 3]);
});

test('explicit or missing parents win over indentation, with one edge per child', () => {
	const tasks = scan('- [ ] A %%[tid:: a]%%', '- [ ] B', '  - [ ] C %%[parent:: a]%%',
		'  - [ ] D %%[parent:: missing]%%', '  - [ ] E %%[tid:: e]%%');
	const index = buildTaskHierarchy([...tasks, tasks[2]]);
	expect(index.byTid.get('a')?.children.map(n => n.task.lineNumber)).toEqual([3]);
	expect(index.byKey.get('note.md:2')?.children.map(n => n.task.lineNumber)).toEqual([5]);
	expect(index.byKey.get('note.md:4')?.orphan).toBe(true);
	expect(getParentNode(index, tasks[3])).toBeUndefined();
});
