/** @jest-environment jsdom */
import { act, createElement as h, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { initializeI18n } from '../src/i18n/i18n';
import { projectIndex } from '../src/projects/model';
import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import { DEFAULT_SORT_STATE, type GCTask } from '../src/types';
import { formatDate } from '../src/dateUtils/format';
import { installObsidianDom } from './harness/obsidianDom';
import {
	normalizeTaskQuery, TaskQueryToolbar, TaskSortHeader, TaskGroupHeading, useTaskQuery,
	taskColumnActions, type TaskQueryController,
} from '../src/ui/views/taskTable/query';

const tasks = ['Parent', 'Child', 'Third'].map((description, i): GCTask => ({
	description, completed: false, content: '- [ ] ' + description, lineNumber: i + 1, filePath: 'Test.md',
	fileName: 'Test', priority: i === 0 ? 'high' : 'low', tid: String(i + 1), parentTid: i === 1 ? '1' : undefined,
	metadataFields: [{ key: 'reviewer', value: i ? 'Ada' : 'Sam' }],
}));
const hierarchy = buildTaskHierarchy(tasks);
const projects = projectIndex([]);
const collapsed = new Set(['1']);
let query: TaskQueryController;
let root: Root;
function Harness() {
	const [{ sort, preferences }, change] = useState({
		sort: DEFAULT_SORT_STATE, preferences: normalizeTaskQuery(undefined),
	});
	query = useTaskQuery({
		tasks, projects, hierarchy, collapsed, preferences,
		filter: { tag: { selectedTags: [], operator: 'OR' }, status: { selectedStatuses: [] }, sort },
		onChange: (preferences, sort) => change({ preferences, sort }),
	});
	return h('div', null,
		h(TaskQueryToolbar, { query, visibleFields: ['description', 'priority'] }),
		h(TaskSortHeader, { query, field: 'priority' }),
		h(TaskSortHeader, { query, field: 'description' }),
		...query.items.map(item => item.kind === 'group'
			? h(TaskGroupHeading, { query, group: item, key: item.key })
			: h('span', { key: item.key }, item.row.task.description)),
	);
}

beforeEach(async () => {
	installObsidianDom();
	await initializeI18n('en');
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	root = createRoot(document.body.appendChild(document.createElement('div')));
	act(() => root.render(h(Harness)));
});
afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
});

function click(selector: string, shiftKey = false) {
	const node = document.querySelector<HTMLElement>(selector);
	if (!node) throw Error('Missing ' + selector);
	act(() => { node.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey })); });
}
function input(selector: string, value: string) {
	const node = document.querySelector<HTMLInputElement>(selector)!;
	act(() => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, value);
		node.dispatchEvent(new Event('input', { bubbles: true }));
	});
}
const choose = (kind: string, value: string) => {
	click('[data-choice="' + kind + '"]');
	click('[data-choice-menu="' + kind + '"] [data-value="' + value + '"]');
};

test('real header clicks, Shift, hidden key, direction, reorder, remove, clear, reset and column menu', () => {
	expect(document.querySelector('[data-query-hidden-sort]')?.textContent).toContain('Due');
	click('[data-query-panel-toggle="sort"]');
	expect(document.querySelector('[data-query-rule="dueDate"]')?.textContent).toContain('Hidden');
	click('[data-query-header="priority"]', true);
	click('[data-query-header="priority"]', true);
	expect(document.querySelector('[data-query-header="priority"]')?.textContent).toContain('2');
	expect(query.rules[1]).toEqual({ field: 'priority', order: 'desc' });
	click('[data-query-rule="priority"] [data-query-action="up"]');
	expect(query.rules[0].field).toBe('priority');
	click('[data-query-rule="priority"] [data-query-action="reverse"]');
	expect(query.rules[0].order).toBe('asc');
	click('[data-query-rule="dueDate"] [data-query-action="remove"]');
	expect(query.rules).toHaveLength(1);
	choose('query-sort', 'project');
	expect(query.rules[1].field).toBe('project');
	click('[data-query-action="emptyLast"]');
	expect(query.preferences.emptyLast).toBe(true);
	click('[data-query-action="clearSort"]');
	expect(query.rules).toEqual([]);
	click('[data-query-action="defaultSort"]');
	expect(query.rules).toEqual([{ field: 'dueDate', order: 'asc' }]);
	click('[data-query-header="description"]');
	expect(query.rules).toEqual([{ field: 'description', order: 'asc' }]);
	act(() => taskColumnActions(query, 'priority').flatMap(s => s.items).find(i => i.key === 'sort-desc')!.onClick!());
	expect(query.rules).toEqual([{ field: 'priority', order: 'desc' }]);
});

test('search opens only temporary paths, metadata filters compose, group fold and clearing restore the tree', () => {
	expect(query.rows).toHaveLength(2);
	input('[data-query-search]', 'child');
	expect(query.count).toBe(1);
	expect(query.rows[0].context).toBe(true);
	expect(query.rows[1].depth).toBe(1);
	click('[data-query-panel-toggle="filters"]');
	choose('query-filter', 'metadata:reviewer');
	input('[data-query-condition] input', 'Sam');
	expect(query.count).toBe(0);
	click('[data-query-action="clearSearch"]');
	expect(query.count).toBe(1);
	click('[data-query-action="clearFilters"]');
	expect(query.count).toBe(3);
	expect(query.rows).toHaveLength(2);
	choose('query-group', 'priority');
	expect(query.groups).toHaveLength(2);
	expect(query.rows).toHaveLength(3);
	click('[data-query-group]');
	expect(query.rows).toHaveLength(2);
	expect(document.querySelector('[data-query-group]')?.getAttribute('aria-expanded')).toBe('false');
	choose('query-group', 'none');
	expect(query.rows.map(row => row.task.description)).toEqual(['Parent', 'Third']);
	expect([...collapsed]).toEqual(['1']);
});

test('header menu can seed filters and grouping and labels follow locale', async () => {
	await initializeI18n('zh');
	act(() => taskColumnActions(query, 'priority').flatMap(s => s.items).find(i => i.key === 'filter')!.onClick!());
	choose('query-value', 'low');
	expect(query.count).toBe(2);
	expect(document.querySelector('[data-query-panel-toggle="filters"]')?.textContent).toContain('筛选');
	act(() => taskColumnActions(query, 'priority').flatMap(s => s.items).find(i => i.key === 'group')!.onClick!());
	expect(query.groups).toHaveLength(1);
	expect(query.groups[0].value).toBe('low');
});

test('date bounds, empty operators and removing a filter work through the shared picker and menus', () => {
	click('[data-query-panel-toggle="filters"]');
	choose('query-filter', 'dueDate');
	expect(query.count).toBe(3);
	click('[data-day-trigger][aria-label="From"]');
	const today = formatDate(new Date());
	click('[data-gc-date-popup] [aria-label="' + today + '"]');
	expect(query.preferences.conditions[0].value).toBe(today);
	expect(query.count).toBe(0);
	click('[data-query-action="clearDate"]');
	expect(query.count).toBe(3);
	choose('query-operator', 'empty');
	expect(query.count).toBe(3);
	choose('query-operator', 'notEmpty');
	expect(query.count).toBe(0);
	click('[data-query-condition] [data-query-action="remove"]');
	expect(query.count).toBe(3);
});
