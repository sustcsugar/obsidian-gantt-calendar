import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import type { GCTask } from '../src/types';
import { projectIndex } from '../src/projects/model';
import { createCalendarStore } from '../src/ui/store/calendarStore';
import { fieldsFor, readTable, moveColumn, preset, saveLayout, visibleColumns } from '../src/ui/views/table/layout';
import { normalizeTaskQuery, runTaskQuery, withTaskSort, type TaskSortRule } from '../src/ui/views/taskTable/query';
import { cellText } from '../src/ui/views/table/values';
import { updateSortState } from '../src/tasks/taskSorter';

const make = (description: string, lineNumber: number, parentTid?: string): GCTask => ({
	fileName: 'fixture', filePath: 'fixture.md', lineNumber, content: '- [ ] ' + description,
	description, tid: 'tid' + lineNumber, parentTid, priority: 'normal', completed: false,
});
const a = make('A2', 20);
const b = make('B', 4);
const c = make('A1', 2, a.tid);
const d = make('Z', 10, a.tid);
const tasks = [b, d, c, a];
const index = buildTaskHierarchy(tasks);
const context = { hierarchy: index, projects: projectIndex([]), statuses: [] };
const fields = fieldsFor(tasks);

test('default columns, density, invalid values and new columns after restoration', () => {
	const table = readTable(undefined, fields);
	expect(table).not.toHaveProperty('mode');
	expect(visibleColumns(table.layout).map(c => [c.id, c.width])).toEqual([
		['description', 300], ['priority', 88], ['dueDate', 144], ['project', 128], ['tags', 160],
	]);
	const restored = readTable({mode: 'cards', layout: {density: 800, columns: [
		{id: 'tags', width: -3, visible: true}, {id: 'tags', width: 200},
		{id: 'description', width: 8500, visible: false}, {id: 'content'}, null,
	]}}, fields);
	expect(restored).not.toHaveProperty('mode');
	expect(restored.version).toBe(1);
	expect(restored.layout.density).toBe(40);
	expect(restored.layout.columns).toHaveLength(fields.length);
	expect(visibleColumns(restored.layout)[0]).toEqual({id:'description', width:720, visible:true});
	expect(restored.layout.columns[1]).toEqual({id:'tags', width:72, visible:true});
	expect(readTable({layout:null, saved: [null, 4]}, fields).saved).toEqual([]);
});

test('move, hide and restore presets and named snapshots without changing other preferences or sort', () => {
	const store = createCalendarStore();
	const {updateListPrefs, setSort} = store.getState();
	updateListPrefs('mobile', {sort:'2'});
	updateListPrefs('task', {flat:true, collapsed:['abc']});
	setSort('task', {field:'priority', order:'desc'});
	const initial = readTable(undefined, fields);
	const moved = moveColumn(initial.layout, 'tags', 'priority');
	expect(visibleColumns(moved).map(c => c.id)).toEqual(['description','tags','priority','dueDate','project']);
	expect(moveColumn(moved, 'description', 'tags')).toEqual(moved);
	expect(moveColumn(moved, 'tags', 'description')).toEqual(moved);
	const saved = saveLayout({...initial,layout:moved}, ' On call ');
	const review = preset('review', fields);
	expect(visibleColumns(review).map(c=>c.id)).toContain('completionDate');
	const updated = saveLayout({...saved, layout:review}, 'On call');
	expect(saved.saved[0].layout).toEqual(moved);
	expect(updated.saved).toEqual([{name:'On call',layout:review}]);
	updateListPrefs('task', {table:updated});
	const {listPrefs, viewFilters} = store.getState();
	expect(readTable(JSON.parse(JSON.stringify(listPrefs.task.table)), fields)).toEqual(updated);
	expect(listPrefs.task).toMatchObject({flat:true, collapsed:['abc']});
	expect(listPrefs.mobile).toEqual({sort:'2'});
	expect(viewFilters.task.sort).toEqual({field:'priority',order:'desc'});
});

test('metadata columns never expose reserved keys, preserve duplicates and respect date precision', () => {
	const task = {...a, dueDate:new Date(2026,1,3,0,0), metadataFields:[
		...['guid', 'tid', 'parent', 'gc-project', 'desc', 'GUID'].map(key=>({key,value:'private'})),
		{key:'owner',value:'Lee'}, {key:'owner',value:'Anna'},
	]};
	expect(fieldsFor([task]).filter(f=>f.id.startsWith('meta:')).map(f=>f.id)).toEqual(['meta:owner']);
	expect(cellText(task,'meta:owner',context)).toBe('Lee · Anna');
	expect(cellText(task,'dueDate',context)).toBe('2026-02-03');
	expect(cellText({...task,datePrecision:{dueDate:'time'}},'dueDate',context)).toBe('2026-02-03 00:00');
	expect(cellText(c,'parent',context)).toBe('A2');
	expect(cellText(a,'lineNumber',context)).toBe('20');
});

test('switching columns ascends, repeating reverses, context roots and children sort at their own level', () => {
	const sort = updateSortState({field:'priority',order:'desc'},'description');
	expect(sort.order).toBe('asc');
	const reverse = updateSortState(sort,'description');
	const rows = (state:TaskSortRule,flat=false,folded:string[]=[]) => {
		const {preferences,sort:primary} = withTaskSort(normalizeTaskQuery(undefined),sort,[state]);
		return runTaskQuery({...context,tasks,filtered:[b,d,c],preferences,flat,collapsed:new Set(folded),
			filter:{status:{selectedStatuses:[]},tag:{selectedTags:[],operator:'OR'},sort:primary}}).rows;
	};
	expect(rows(sort).map(r=>r.task)).toEqual([a,c,d,b]);
	expect(rows(reverse).map(r=>r.task)).toEqual([b,a,d,c]);
	expect(rows(reverse,true).map(r=>r.task)).toEqual([d,b,c]);
	expect(rows(sort,false,[a.tid!]).map(r=>r.index)).toEqual([0,1]);
	expect(rows({field:'lineNumber',order:'asc'}).map(r=>r.task)).toEqual([b,a,c,d]);
	expect(tasks).toEqual([b,d,c,a]);
});
