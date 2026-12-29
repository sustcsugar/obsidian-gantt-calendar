/** @jest-environment jsdom */
import { act, createElement as h, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { TFile } from 'obsidian';
import type { IPluginContext } from '../src/types';
import { initializeI18n } from '../src/i18n/i18n';
import { installObsidianDom } from './harness/obsidianDom';
import { PluginContext } from '../src/ui/pluginContext';
import { TaskView } from '../src/ui/views/TaskView';
import { TooltipProvider } from '../src/ui/components/TooltipProvider';
import { ModalProvider } from '../src/ui/components/ModalProvider';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { normalizeTaskQuery } from '../src/ui/views/taskTable/query';
import { TagPill } from '../src/components/tagPill';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import {
	TableEditProvider, TableBatchBar, TableEditCell, TableRowMenu, useTableEdit, type TableEditRow,
} from '../src/ui/views/taskTable/edit';

function Body({ mounted }: {mounted: TableEditRow[]}) {
	const edit = useTableEdit();
	return h('div', {onClick:edit.onBlankClick, 'data-grid':true}, h(TableBatchBar),
		...mounted.map((row,i) => h(TableRowMenu, {row,key:row.key},
			h('div',{role:'row','data-id':row.key,'aria-selected':edit.selectedKeys.has(row.key)},
				...(['index','checkbox','description','status','priority','dueDate','tags','repeat','source','progress'] as const)
					.map(field => h(TableEditCell,{row,field,number:i+1,key:field},field === 'progress' ? '50%' : undefined))
			))));
}

const get = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const click = (selector: string, options: MouseEventInit = {}) =>
	act(async () => { get(selector).dispatchEvent(new MouseEvent('click',{bubbles:true,...options})); });
const key = (selector: string, name: string) =>
	act(async () => { get(selector).dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:name})); });
const type = (selector: string, value: string) => act(async () => {
	const input = get(selector);
	Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input,value);
	input.dispatchEvent(new Event('input',{bubbles:true}));
});

async function fixture() {
	installObsidianDom();
	await initializeI18n('en');
	Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,ResizeObserver:class { observe() {} disconnect() {} },
		matchMedia:()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}})});
	Object.assign(HTMLDialogElement.prototype,{
		showModal(this: HTMLDialogElement) { this.open = true; }, close(this: HTMLDialogElement) { this.open = false; },
	});
	const files: Record<string,string> = { a:'- [ ] Alpha #one', b:'- [ ] Beta #two', c:'- [ ] Gamma' };
	const rows = Object.keys(files).map(path => ({key:'s:'+path,task:parseSingleTaskLine(files[path],path,path,1)!}));
	const failures = new Set<string>();
	const open = jest.fn();
	const writes: string[] = [];
	const app = {
		vault:{
			getAbstractFileByPath:(path:string)=>Object.assign(new TFile(),{path}),
			read:async (file:TFile)=>files[file.path],
			process:async ({path}:TFile,edit:(text:string)=>string)=>{
				const updated = edit(files[path]);
				if (failures.has(path)) throw new Error('locked');
				writes.push(path);
				files[path] = updated;
			},
		},
		workspace:{getLeavesOfType:()=>[], getLeaf:()=>({openFile:open,view:{editor:{setCursor:jest.fn()}}}),revealLeaf:jest.fn()},
	};
	const plugin = {app,settings:{enabledTaskFormats:['tasks']},
		taskCache:{getAllTasks:()=>rows.map(r=>r.task),refreshFile:async()=>{}},
	} as unknown as IPluginContext;
	const host = document.body.createDiv(), root = createRoot(host);
	const render = (visible: TableEditRow[], mounted = visible) => act(async () => {
		const children: ReactNode = h(Body,{mounted});
		root.render(h(PluginContext.Provider,{value:plugin}, h(TableEditProvider,{rows:visible},children)));
	});
	await render(rows);
	const mountView = async () => {
		const parse = () => Object.keys(files).map(path=>({...parseSingleTaskLine(files[path],path,path,1)!,stableId:path}));
		const store = useCalendarStore.getState();
		store.setViewType('task');
		store.setTasks(parse());
		store.setStatusFilter('task',{selectedStatuses:[]});
		store.setSort('task',{field:'description',order:'desc'});
		useCalendarStore.setState({listPrefs:{}});
		plugin.settings.taskViewDateRangeMode = 'all';
		plugin.taskCache.getAllTasks = parse;
		await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},
			h(ModalProvider,null,h(TooltipProvider,null,h(TaskView))))));
		return plugin.settings;
	};
	return {rows,files,render,mountView,failures,writes,open,close:()=>{act(()=>root.unmount());host.remove();}};
}

it('real TaskView selects all tag copies once, edits after reordering, rejects conflicts and retries only failures',async()=>{
	const {files,mountView,writes,failures,close} = await fixture();
	try {
		files.a += ' #two';
		await mountView();
		const store = useCalendarStore.getState();
		const index = (id:string)=>'[data-table-row="s:'+id+'"] [data-gc-table-edit=index]';
		const group = (groupBy:'tags'|'none')=>act(()=>store.updateListPrefs('task',{query:normalizeTaskQuery({groupBy})}));
		group('tags');
		await click(index('a'));
		expect(document.querySelectorAll('[aria-selected=true]')).toHaveLength(2);
		expect(get('[data-gc-table-batch] strong').textContent).toBe('Selected 1');
		await click(index('b'),{ctrlKey:true});
		failures.add('b');
		await click('[data-gc-batch-action=done]');
		expect(writes).toEqual(['a']);
		failures.clear();
		await click('[data-gc-batch-action=retry]');
		expect(writes).toEqual(['a','b']);
		group('none');
		await click('[data-sort][data-query-header=description]');
		expect(get('[data-table-row]').dataset.tableRow).toBe('s:a');
		const name = '[data-table-row="s:c"] [data-gc-table-edit=description]';
		await key(name,'F2');
		await type(name+' input','Aardvark');
		await key(name+' input','Enter');
		expect(writes).toEqual(['a','b','c']);
		expect(files.c).toContain('Aardvark');
		expect(get('[data-table-row]').dataset.tableRow).toBe('s:c');
		await click(index('a'));
		await click('[data-query-panel-toggle=search]');
		await type('[data-query-search]','Aardvark');
		expect(get('[data-gc-table-batch]')).toBeNull();
		files.c += ' #external';
		await click('[data-table-row="s:c"] [data-gc-table-edit=checkbox]');
		expect(get('[data-gc-batch-action=retry]')).toBeTruthy();
		expect(writes).toHaveLength(3);
		expect(files.c).toContain('#external');
	} finally {close();}
});

it('real TaskView prunes selection when a branch closes and clears it on blank space',async()=>{
	const {files,mountView,close} = await fixture();
	try {
		files.a += ' %%[tid:: aaaaaaaa]%%';
		files.b += ' %%[parent:: aaaaaaaa]%%';
		await mountView();
		await click('[data-table-row="s:b"] [data-gc-table-edit=index]');
		expect(get('[data-gc-table-batch]')).toBeTruthy();
		await click('.gc-tree-arrow');
		expect(get('[data-gc-table-batch]')).toBeNull();
		await click('[data-table-row="s:a"] [data-gc-table-edit=index]');
		await click('[data-task-table]');
		expect(get('[data-gc-table-batch]')).toBeNull();
	} finally {close();}
});

it('updates the table when the toolbar changes the date range or checkbox visibility',async()=>{
	const {mountView,close} = await fixture();
	try {
		const settings = await mountView();
		expect(document.querySelectorAll('[data-table-row]')).toHaveLength(3);
		settings.taskViewDateRangeMode = 'day';
		act(()=>useCalendarStore.getState().bumpSettings());
		expect(document.querySelectorAll('[data-table-row]')).toHaveLength(0);
		settings.taskViewDateRangeMode = 'all';
		settings.taskViewShowCheckbox = false;
		act(()=>useCalendarStore.getState().bumpSettings());
		expect(document.querySelectorAll('[data-table-row]')).toHaveLength(3);
		expect(get('[data-table-row] input[type=checkbox]')).toBeNull();
	} finally {close();}
});

it('keeps the original card priority indicators and tag pills inside a single editable control',async()=>{
	const {files,mountView,writes,open,close} = await fixture();
	try {
		Object.assign(files,{
			a:'- [ ] Alpha #release #docs 🔺', b:'- [x] Beta #release ⏫', c:'- [ ] Gamma',
			d:'- [ ] Delta #design 🔼', e:'- [ ] Echo 🔽', f:'- [ ] Foxtrot ⏬',
		});
		await mountView();
		const row = (id:string)=>'[data-table-row="s:'+id+'"] ';
		const badges = (selector:string)=>Array.from(document.querySelectorAll(selector),el=>el.outerHTML);
		const priority = '[data-field=priority] .gc-task-card__priority-badge';
		const tags = '[data-field=tags] .gc-tag';
		const indicators = badges(priority), pills = badges(tags);
		expect(indicators).toHaveLength(5);
		expect(pills).toHaveLength(4);
		expect(get(row('b') + priority + ' [data-gc-icon]').dataset.gcIcon).toBe('chevron-up');
		expect(get(row('b') + '[data-field=priority]').style.getPropertyValue('--task-text-color')).toContain('var(--gc-status-');
		expect(get(row('a') + tags).classList.contains('gc-tag--color-'+TagPill.getColorIndex('release'))).toBe(true);
		expect(get(row('c') + '[data-field=priority] [data-gc-icon]')).toBeNull();
		expect(get(row('c') + tags)).toBeNull();
		expect(get('[data-table-row] button button')).toBeNull();
		await click('[data-mode-button]');
		expect(badges('.gc-task-card__priority-badge')).toEqual(indicators);
		expect(badges('.gc-task-card__tags .gc-tag')).toEqual(pills);
		await click('[data-mode-button]');
		await click(row('a')+priority+' [data-gc-icon]');
		await key('[data-value=highest]','Escape');
		expect(document.activeElement).toBe(get(row('a')+'[data-gc-table-edit=priority]'));
		await click(row('b')+tags+' .gc-tag__label');
		expect(get('dialog[open]')).toBeTruthy();
		await key('dialog','Escape');
		await click(row('c')+'[data-gc-table-edit=priority]');
		await click('[role=menu] [data-value=low]');
		expect(files.c).toContain('🔽');
		expect(writes).toEqual(['c']);
		expect(open).not.toHaveBeenCalled();
		expect(get('[data-table-row][aria-selected=true]')).toBeNull();
	} finally {close();}
});

it('applies task card display switches without changing the saved table layout or active sort',async()=>{
	const {mountView,close} = await fixture();
	try {
		const settings = await mountView();
		await click('[data-query-header=priority]');
		await click('[data-columns-button]');
		await click('[data-density="32"]');
		await key('[data-table-panel]','Escape');
		const initial = useCalendarStore.getState().listPrefs.task?.table;
		expect(initial).toBeDefined();
		settings.taskViewShowPriority = false;
		act(()=>useCalendarStore.getState().bumpSettings());
		expect(get('[data-field=priority]')).toBeNull();
		expect(get('[data-field=tags] .gc-tag')).toBeTruthy();
		expect(get('[data-query-hidden-sort=priority]')).toBeTruthy();
		settings.taskViewShowTags = false;
		act(()=>useCalendarStore.getState().bumpSettings());
		expect(get('[data-field=tags]')).toBeNull();
		await click('[data-columns-button]');
		expect(get('[data-panel-field=tags] input[type=checkbox]:disabled')).toBeTruthy();
		await key('[data-table-panel]','Escape');
		settings.taskViewShowPriority = settings.taskViewShowTags = true;
		act(()=>useCalendarStore.getState().bumpSettings());
		expect(get('[data-field=priority][aria-sort=ascending]')).toBeTruthy();
		expect(get('[data-field=tags] .gc-tag')).toBeTruthy();
		expect(useCalendarStore.getState().listPrefs.task?.table).toEqual(initial);
	} finally {close();}
});

const title = '[data-id="s:a"] [data-gc-table-edit=description]';
const input = title + ' input';
it('retains rejected drafts through window remount, cancels with focus and commits once on Enter', async () => {
	const {rows,files,render,failures,writes,close} = await fixture();
	try {
		await act(async()=>{ get(title).dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); });
		await type(input,'New title');
		failures.add('a');
		await key(input,'Enter');
		expect(get('[role=alert]').textContent).toContain('Alpha');
		expect(files.a).toBe('- [ ] Alpha #one');
		await render(rows,[rows[1]]);
		await render([...rows].reverse());
		expect((get(input) as HTMLInputElement).value).toBe('New title');
		await key(input,'Escape');
		expect(get(input)).toBeNull();
		expect(document.activeElement).toBe(get(title));
		failures.clear();
		await key(title,'Enter');
		await type(input,'Final');
		await act(async () => {
			for (let i=0;i<2;i++) get(input).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
		});
		expect(files.a).toBe('- [ ] #one Final');
		expect(writes).toEqual(['a']);
	} finally { close(); }
});

it('keeps selection independent of completion, prunes hidden keys, clears on blank and retries failures alone', async () => {
	const {rows,render,failures,writes,close} = await fixture();
	try {
		await click('[data-id="s:a"] [data-gc-table-edit=index]');
		await click('[data-id="s:c"] [data-gc-table-edit=index]', {shiftKey:true});
		expect(document.querySelectorAll('[aria-selected=true]')).toHaveLength(3);
		await render([rows[1],rows[0]]);
		await render(rows);
		expect(document.querySelectorAll('[aria-selected=true]')).toHaveLength(2);
		await click('[data-id="s:c"] input[type=checkbox]');
		expect(document.querySelectorAll('[aria-selected=true]')).toHaveLength(2);
		failures.add('b');
		await click('[data-gc-batch-action=done]');
		expect(writes).toEqual(['c','a']);
		expect(get('[role=alert]').textContent).toContain('Beta');
		failures.clear();
		await click('[data-gc-batch-action=retry]');
		expect(writes).toEqual(['c','a','b']);
		await click('[data-id="s:a"] [data-gc-table-edit=index]');
		await click('[data-grid]');
		expect(get('[aria-selected=true]')).toBeNull();
	} finally { close(); }
});

it('mounts real date, tag and repeat panels and prevents contextual or derived field edits', async () => {
	const {rows,files,render,open,writes,close} = await fixture();
	try {
		await render([rows[0],{...rows[1],context:true},{...rows[2],preview:true}]);
		expect(get('[data-id="s:b"] button[data-gc-table-edit=priority]')).toBeNull();
		expect(get('[data-id="s:c"] input[type=checkbox]')).toBeNull();
		expect(get('[data-gc-table-edit=progress]').textContent).toBe('50%');
		await click('[data-id="s:b"] [data-gc-table-edit=source]');
		expect(open).toHaveBeenCalled();
		await click('[data-id="s:a"] [data-gc-table-edit=repeat]');
		expect(get('dialog[open]')).toBeTruthy();
		await key('dialog','Escape');
		await click('[data-id="s:a"] [data-gc-table-edit=tags]');
		await click('dialog [data-tag=two]');
		await key('dialog','Escape');
		expect(writes).toEqual([]);
		await click('[data-id="s:a"] [data-gc-table-edit=dueDate]');
		await click('[data-gc-shortcut=monday]');
		await type('dialog [data-gc-clock]','00:00');
		await click('[data-gc-table-apply]');
		expect(files.a).toContain('00:00');
		expect(writes).toEqual(['a']);
	} finally { close(); }
});

it('writes through the real priority, status and tag menus and returns keyboard focus on Esc', async () => {
	const {files,writes,close} = await fixture();
	try {
		const priority = '[data-id="s:a"] [data-gc-table-edit=priority]';
		await click(priority);
		await key('[data-value=normal]','Escape');
		expect(document.activeElement).toBe(get(priority));
		await click(priority);
		await click('[role=menu] [data-value=high]');
		await click('[data-id="s:b"] [data-gc-table-edit=status]');
		await click('[role=menu] [data-value=canceled]');
		await click('[data-id="s:c"] [data-gc-table-edit=tags]');
		await click('dialog [data-tag=two]');
		await click('dialog [data-tag=one]');
		await click('[data-gc-table-apply]');
		expect(writes).toEqual(['a','b','c']);
		expect(files.a).toContain('⏫');
		expect(files.b).toContain('[-]');
		expect(files.b).toContain('❌');
		expect(files.c).toContain('#two #one');
	} finally {close();}
});

it('opens the shared row menu by right click and follows the selected task source', async () => {
	const {writes,open,close} = await fixture();
	try {
		await act(async()=>{get(title).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));});
		expect(get('[data-menu-key=edit]')).toBeTruthy();
		await click('[data-menu-key=source]');
		expect(open).toHaveBeenCalledWith(expect.objectContaining({path:'a'}));
		expect(writes).toEqual([]);
	} finally {close();}
});

it('cancels scrolling gestures and suppresses the click following a long press on a checkbox', async () => {
	const {writes,close} = await fixture();
	const box = '[data-id="s:a"] input[type=checkbox]';
	const pointer = (type:string,x:number) => {
		get(box).dispatchEvent(Object.assign(new MouseEvent(type,{bubbles:true,clientX:x,clientY:12}),{pointerType:'touch'}));
	};
	jest.useFakeTimers();
	try {
		act(()=>{pointer('pointerdown',12);pointer('pointermove',44);jest.advanceTimersByTime(510);});
		expect(get('[data-menu-key=edit]')).toBeNull();
		act(()=>{pointer('pointerdown',12);jest.advanceTimersByTime(510);pointer('pointerup',12);});
		expect(get('[data-menu-key=edit]')).toBeTruthy();
		await click(box,{detail:1,cancelable:true});
		expect(writes).toEqual([]);
	} finally {close();jest.useRealTimers();}
});

it('applies a timed batch date to the selected keys and cancels selection by keyboard', async () => {
	const {files,writes,close} = await fixture();
	const first = '[data-id="s:a"] [data-gc-table-edit=index]';
	const third = '[data-id="s:c"] [data-gc-table-edit=index]';
	try {
		await click(first);
		await click(third,{ctrlKey:true});
		await key(third,'Escape');
		expect(get('[data-gc-table-batch]')).toBeNull();
		await click(first);
		await click(third,{metaKey:true});
		await click('[data-gc-batch-action=scheduledDate]');
		await click('[data-gc-shortcut=tomorrow]');
		await type('dialog [data-gc-clock]','14:10');
		await click('[data-gc-table-apply]');
		expect(files.a).toContain('⏳');
		expect(files.c).toContain('14:10');
		expect(writes).toEqual(['a','c']);
		expect(get('[data-gc-table-batch]')).toBeNull();
	} finally {close();}
});

it('TaskView exposes old filters once and OR can recover a completed task outside the previous date and tag',async()=>{
	const {files,mountView,writes,close}=await fixture();
	try {
		files.b='- [x] Beta #two 📅 2020-02-02';
		const settings=await mountView();
		const store=useCalendarStore.getState();
		settings.taskViewDateRangeMode='day';
		await act(async()=>{
			store.setTagFilter('task',{selectedTags:['one'],operator:'OR'});
			store.setStatusFilter('task',{selectedStatuses:['todo']});
			store.bumpSettings();
		});
		await click('[data-query-panel-toggle=filters]');
		expect(document.querySelectorAll('[data-query-condition]')).toHaveLength(3);
		expect(document.querySelectorAll('[data-table-row]')).toHaveLength(0);
		await click('[data-query-join=or]');
		await click('[data-choice=query-filter]');
		await click('[data-choice-menu=query-filter] [data-value=description]');
		await type('[data-query-condition=description] input','Beta');
		expect(document.querySelectorAll('[data-table-row]')).toHaveLength(3);
		expect(get('[data-table-row="s:b"]')).toBeTruthy();
		await click('[data-query-action=clearFilters]');
		expect(document.querySelectorAll('[data-query-condition]')).toHaveLength(0);
		expect(document.querySelectorAll('[data-table-row]')).toHaveLength(3);
		expect(writes).toHaveLength(0);
	} finally {
		close();
		useCalendarStore.getState().setTagFilter('task',{selectedTags:[],operator:'OR'});
	}
});
