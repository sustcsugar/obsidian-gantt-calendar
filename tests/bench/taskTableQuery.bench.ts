/**
 * Bundle in the worktree with esbuild --bundle --platform=node --alias:obsidian=./tests/__mocks__/obsidian.ts
 * and run in Node. Measures query + projection on a warm hierarchy, excluding I/O and DOM.
 */
import { strict as assert } from 'node:assert';
import { projectIndex } from '../../src/projects/model';
import { buildTaskHierarchy } from '../../src/tasks/hierarchy/taskHierarchy';
import type { GCTask } from '../../src/types';
import { normalizeTaskQuery } from '../../src/ui/views/taskTable/query/preferences';
import { runTaskQuery, type TaskQueryInput } from '../../src/ui/views/taskTable/query/projection';

const projects = projectIndex(Array.from({ length: 50 }, (_, i) => ({
	id: 'p' + i, path: 'Project ' + i + '.md', status: 'active',
})));
const tasks = Array.from({ length: 10000 }, (_, i): GCTask => {
	const title = 'Review ' + (i * 2311 % 10000);
	const fileName = 'Project ' + Math.floor(i / 200);
	return {
		fileName, filePath: fileName + '.md', lineNumber: i % 200 + 1,
		tid: String(i + 1), parentTid: i % 5 ? String(i - i % 5 + 1) : undefined,
		description: title, completed: i % 7 === 0, content: '- [ ] ' + title,
		priority: i % 3 ? 'normal' : 'high', tags: ['work/' + i % 30, 'team/' + i % 5],
		dueDate: i % 11 ? new Date(2026, 11, 1 + i % 28, 8 + i % 6) : undefined,
		metadataFields: [{ key: 'owner', value: i % 2 ? 'Ada' : 'Lin' }],
	};
});
const base: TaskQueryInput = {
	tasks, projects, hierarchy: buildTaskHierarchy(tasks),
	filter: {
		sort: { field: 'dueDate', order: 'asc' }, tag: { selectedTags: [], operator: 'OR' },
		status: { selectedStatuses: [] },
	},
	preferences: normalizeTaskQuery({
		thenBy: [{ field: 'priority', order: 'desc' }, { field: 'description', order: 'asc' }],
	}),
};

function bench(name: string, input: TaskQueryInput, expected: number) {
	const warm = runTaskQuery(input);
	assert.equal(warm.count, expected);
	const times: number[] = [];
	for (let i = 0; i < 12; i++) {
		const start = performance.now();
		const result = runTaskQuery(input);
		times.push(performance.now() - start);
		assert.equal(result.items.length, warm.items.length);
	}
	times.sort((a, b) => a - b);
	process.stdout.write(JSON.stringify({
		name, count: warm.count, items: warm.items.length,
		medianMs: Number(((times[5] + times[6]) / 2).toFixed(2)), maxMs: Number(times[11].toFixed(2)),
	}) + '\n');
}

bench('tree', base, 10000);
bench('flat', { ...base, flat: true }, 10000);
bench('two tags per task', { ...base, preferences: { ...base.preferences, groupBy: 'tags' } }, 10000);
bench('search + two conditions + projects', {
	...base, search: 'review', preferences: {
		...base.preferences, groupBy: 'project', conditions: [
			{ field: 'metadata', key: 'owner', operator: 'equals', value: 'ada' },
			{ field: 'tags', operator: 'contains', value: 'work/' },
		],
	},
}, 5000);
