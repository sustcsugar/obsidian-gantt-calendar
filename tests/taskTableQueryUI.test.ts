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
function enterGroup(value:string) {
	const group=value.startsWith('metadata:')?'custom':value==='project'?'project':value==='dueDate'?'createdDate':'description';
	click('[data-menu-key="'+group+'"]');
}
const choose = (kind: string, value: string) => {
	click('[data-choice="' + kind + '"]');
	if(kind==='query-sort'||kind==='query-filter') enterGroup(value);
	click('[data-choice-menu="' + kind + '"] [data-value="' + value + '"]');
};

test('real header clicks, Shift, hidden key, direction, reorder, remove, clear, reset and column menu', () => {
	expect(document.querySelector('[data-query-hidden-sort]')?.closest('button')?.getAttribute('aria-label')).toContain('Due');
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
	click('[data-query-panel-toggle=search]');
	expect(document.activeElement).toBe(document.querySelector('[data-query-search]'));
	input('[data-query-search]', 'child');
	expect(query.count).toBe(1);
	expect(query.rows[0].context).toBe(true);
	expect(query.rows[1].depth).toBe(1);
	click('[data-query-panel-toggle="filters"]');
	choose('query-filter', 'metadata:reviewer');
	input('[data-query-condition] input', 'Sam');
	expect(query.count).toBe(0);
	click('[data-query-panel-toggle=search]');
	click('[data-query-action="clearSearch"]');
	expect(query.count).toBe(1);
	click('[data-query-panel-toggle=filters]');
	click('[data-query-action="clearFilters"]');
	expect(query.count).toBe(3);
	expect(query.rows).toHaveLength(2);
	choose('query-group', 'priority');
	const group = document.querySelector('[data-choice=query-group]')!;
	expect(group.getAttribute('data-active')).toBe('true');
	expect(group.querySelector('[data-gc-icon=layers]')).toBeTruthy();
	for (const button of document.querySelectorAll('[data-query-panel-toggle], [data-choice=query-group]')) {
		expect(button.textContent).toBe('');
	}
	expect(query.groups).toHaveLength(2);
	expect(query.rows).toHaveLength(3);
	click('[data-query-group]');
	expect(query.rows).toHaveLength(2);
	expect(document.querySelector('[data-query-group]')?.getAttribute('aria-expanded')).toBe('false');
	choose('query-group', 'none');
	expect(group.getAttribute('data-active')).toBe('false');
	expect(group.querySelector('[data-gc-icon=layers]')).toBeTruthy();
	expect(query.rows.map(row => row.task.description)).toEqual(['Parent', 'Third']);
	expect([...collapsed]).toEqual(['1']);
});

test('header menu can seed filters and grouping and labels follow locale', async () => {
	await initializeI18n('zh');
	act(() => taskColumnActions(query, 'priority').flatMap(s => s.items).find(i => i.key === 'filter')!.onClick!());
	choose('query-value', 'low');
	expect(query.count).toBe(2);
	expect(document.querySelector('[data-query-panel-toggle="filters"]')?.getAttribute('aria-label')).toContain('筛选');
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
	expect(query.expression.children[0]).toMatchObject({ value:today });
	expect(query.count).toBe(0);
	click('[data-query-action="clearDate"]');
	expect(query.count).toBe(3);
	choose('query-operator', 'empty');
	expect(query.count).toBe(3);
	choose('query-operator', 'notEmpty');
	expect(query.count).toBe(0);
	click('[data-query-node=rule] [data-query-action="remove"]');
	expect(query.count).toBe(3);
});

test('nested filter, negation, copying to a rank, Shift and clearing each side remain independent',()=>{
	act(()=>query.setCollapsed(new Set()));
	const group='[data-query-expression="2"]';
	const chooseAt=(scope:string,kind:string,value:string)=>{
		click(scope+' [data-choice=query-'+kind+']');
		if(kind==='filter') enterGroup(value);
		click('[data-choice-menu=query-'+kind+'] [data-value="'+value+'"]');
	};
	click('[data-query-panel-toggle=filters]');
	click('[data-query-action=addGroup]');
	click(group+' [data-query-join=or]');
	chooseAt(group,'filter','dueDate');
	chooseAt(group,'operator','overdue');
	chooseAt(group,'filter','priority');
	chooseAt(group,'value','high');
	chooseAt('[data-query-expression="1"] > [data-query-line]:last-child','filter','description');
	input('[data-query-condition=description] input','Third');
	click('[data-query-expression="1"] > [data-query-node=rule] [data-query-not=rule]');
	for (const token of ['Overdue',' OR ','High',' AND NOT ','Third'])
		expect(document.querySelector('[data-query-preview]')?.textContent).toContain(token);
	expect(query.count).toBe(1);
	click(group+' [data-query-not=group]');
	expect(query.count).toBe(1);
	expect(query.rows.find(row=>!row.context)?.task.description).toBe('Child');
	click(group+' [data-query-not=group]');
	click('[data-query-panel-toggle=sort]');
	click('[data-query-action=clearSort]');
	click('[data-query-action=use-filter]');
	click('[data-query-header=priority]',true);
	expect(query.rules.map(r=>r.field)).toEqual(['expression','priority']);
	expect(document.querySelector('[data-query-header=priority] [data-query-rank]')?.textContent).toBe('2');
	click('[data-query-panel-toggle=filters]');
	click('[data-query-action=clearFilters]');
	expect(query.count).toBe(3);
	expect(query.rows[0].task.description).toBe('Parent');
	click('[data-query-panel-toggle=sort]');
	click('[data-query-rule=expression] [data-query-action=reverse]');
	expect(query.rows[0].task.description).toBe('Third');
	click('[data-query-rule=priority] [data-query-action=up]');
	expect(document.querySelector('[data-query-header=priority] [data-query-rank]')?.textContent).toBe('1');
	click('[data-query-action=emptyFirst]');
	expect(query.preferences.emptyFirst).toBe(true);
	click('[data-query-action=defaultSort]');
	expect(query.preferences.emptyFirst).toBeUndefined();
	expect(query.count).toBe(3);
});

test('search is transient and focused, Escape clears and restores focus, invalid ranges are visible',()=>{
	click('[data-query-panel-toggle=search]');
	input('[data-query-search]','child');
	expect(query.count).toBe(1);
	act(()=>{document.activeElement!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});
	expect(document.activeElement).toBe(document.querySelector('[data-query-panel-toggle=search]'));
	expect(query.count).toBe(3);
	expect(query.search).toBe('');
	click('[data-query-panel-toggle=filters]');
	click('[data-query-quick=week]');
	expect(query.count).toBe(0);
	click('[data-query-quick=all]');
	expect(query.count).toBe(3);
	choose('query-filter','progress');
	choose('query-operator','range');
	input('[data-query-operands] input','101');
	expect(document.querySelector('[data-query-condition] [role=alert]')?.textContent).toContain('0–100');
	expect(query.count).toBe(3);
	expect(document.querySelector('[data-query-panel-toggle=filters]')?.getAttribute('data-active')).toBe('false');
});

test('the focused search owns the first Escape when Obsidian already prevented the default on startup',()=>{
	click('[data-query-panel-toggle=search]');
	input('[data-query-search]','child');
	const sendEscape=(isComposing:boolean)=>{
		const event=new KeyboardEvent('keydown',{key:'Escape',isComposing,bubbles:true,cancelable:true});
		event.preventDefault();
		act(()=>{document.activeElement!.dispatchEvent(event);});
	};
	sendEscape(true);
	expect(query.search).toBe('child');
	sendEscape(false);
	expect(query.search).toBe('');
	expect(document.querySelector('[data-query-panel]')).toBeNull();
	expect(document.activeElement).toBe(document.querySelector('[data-query-panel-toggle=search]'));
});

test('opening a query in another host closes the first even for a keyboard click', () => {
	act(() => root.render(h('div', null, h(Harness), h(Harness))));
	const buttons = document.querySelectorAll<HTMLButtonElement>('[data-query-panel-toggle=filters]');
	act(() => buttons[0].click());
	act(() => buttons[1].click());
	expect(document.querySelectorAll('[data-query-panel]')).toHaveLength(1);
	expect(buttons[0].getAttribute('aria-expanded')).toBe('false');
	expect(buttons[1].getAttribute('aria-expanded')).toBe('true');
});

test('condition menus group full field names and preserve custom keys and selection', () => {
	click('[data-query-panel-toggle=filters]');
	click('[data-choice=query-filter]');
	const menu = document.querySelector('[data-choice-menu=query-filter]')!;
	expect(Array.from(menu.querySelectorAll('[data-menu-key]'), n=>n.textContent)).toEqual([
		'Task information','Classification and hierarchy','Dates and recurrence','Source and diagnostics','Custom properties',
	]);
	expect(menu.querySelector('[data-value]')).toBeNull();
	enterGroup('dueDate');
	expect(document.querySelector('[data-value=scheduledDate]')?.textContent).toBe('Scheduled date');
	expect(document.querySelector('[data-value=anchor]')?.textContent).toBe('Effective schedule date');
	enterGroup('metadata:reviewer');
	expect(document.querySelector('[data-value="metadata:reviewer"]')?.textContent).toBe('reviewer');
	enterGroup('status');
	click('[data-choice-menu=query-filter] [data-value=status]');
	click('[data-choice=query-field]');
	expect(document.querySelector('[data-menu-key=description]')?.getAttribute('aria-current')).toBe('true');
	enterGroup('status');
	expect(document.querySelector('[data-choice-menu=query-field] [aria-checked=true]')?.textContent).toBe('Task status');
});

test('sort menus keep allowed keys and conditional ranks use filter fields', () => {
	click('[data-query-panel-toggle=sort]');
	click('[data-choice=query-sort]');
	enterGroup('dueDate');
	expect(document.querySelector('[data-choice-menu] [data-value=dueDate]')).toBeNull();
	expect(document.querySelector('[data-choice-menu] [data-value=anchor]')).toBeNull();
	enterGroup('metadata:reviewer');
	click('[data-choice-menu] [data-value="meta:reviewer"]');
	expect(query.rules[1].field).toBe('meta:reviewer');
	click('[data-query-rule="meta:reviewer"] [data-choice=query-sort-field]');
	enterGroup('metadata:reviewer');
	expect(document.querySelector('[data-choice-menu] [aria-checked=true]')?.textContent).toBe('reviewer');
	enterGroup('status');
	click('[data-choice-menu] [data-value=status]');
	expect(query.rules[1].field).toBe('status');
	click('[data-query-action=boolean]');
	click('[data-query-rule=expression] [data-choice=query-filter]');
	enterGroup('dueDate');
	click('[data-choice-menu] [data-value=anchor]');
	expect(query.rules[2]).toMatchObject({field:'expression',expression:{children:[{field:'anchor'}]}});
	click('[data-query-rule=expression] [data-choice=query-field]');
	enterGroup('metadata:reviewer');
	click('[data-choice-menu] [data-value="metadata:reviewer"]');
	expect(query.rules[2]).toMatchObject({expression:{children:[{field:'metadata',key:'reviewer'}]}});
});
