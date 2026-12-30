import { TFile, type App } from 'obsidian';
import { parseTasksFromListItems } from '../src/tasks/taskParser/main';
import { ALL_BUILTIN_STATUSES } from '../src/tasks/taskStatus';
import { bindCompletionSettlement } from '../src/tasks/completionSettlement';
import { virtualTaskMetadata } from '../src/tasks/virtualTaskGenerator';
import { taskUndo } from '../src/tasks/taskUndo';
import { taskKey } from '../src/ui/utils/taskKey';
import type { IPluginContext } from '../src/types';
import { membership, projectIndex } from '../src/projects/model';
import {
	applyTableAction, emptySelection, selectRow, reconcileSelection, dateShortcut, type TableEditRow,
} from '../src/ui/views/taskTable/edit';

/** Real updater and parser, with writes confined to these strings. */
function vault(files: Record<string, string>) {
	const statuses = [...ALL_BUILTIN_STATUSES, { ...ALL_BUILTIN_STATUSES[0], key: 'review', symbol: 'r', name: 'Review' }];
	const parse = (path: string) => parseTasksFromListItems({ path, basename: path }, files[path].split('\n'), undefined,
		{ enabledFormats: ['tasks', 'dataview'], statuses });
	const snapshot = Object.keys(files).flatMap(parse);
	const rows = snapshot.map(task => ({ key: taskKey(task), task }));
	const refresh = jest.fn(async (_path: string) => {});
	const confirmDelete = jest.fn(async (_items: readonly TableEditRow[]) => true);
	const writes: string[] = [];
	const fail = new Set<string>();
	const before = jest.fn((_path: string) => {});
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => path in files ? Object.assign(new TFile(), { path }) : null,
			read: (file: TFile) => Promise.resolve(files[file.path]),
			process: async ({ path }: TFile, edit: (value: string) => string) => {
				before(path);
				const value = edit(files[path]);
				if (fail.has(path)) throw new Error('Read only');
				if (value !== files[path]) writes.push(path);
				files[path] = value;
			},
		},
		plugins: { getPlugin: () => ({
			settings: { taskStatuses: statuses },
			taskCache: { getAllTasks: () => snapshot },
		}) },
	} as unknown as App;
	const host = { app, formats: ['tasks', 'dataview'], refresh, confirmDelete };
	return { host, rows, files, parse, writes, before, fail };
}

function projectVault(body: string) {
	const original = {id:'atlas',path:'Atlas.md',status:'active'};
	const other = {id:'beta',path:'Beta.md',status:'active'};
	const file = (id:string) => '---\ngc-project-id: '+id+'\n---\n';
	const fixture = vault({[original.path]:file(original.id)+body,[other.path]:file(other.id)});
	const {app} = fixture.host;
	Object.assign(app.vault,{getFileByPath:(path:string)=>app.vault.getAbstractFileByPath(path)});
	const index = projectIndex([original,other]);
	const plugin = {app,projects:{snapshot:()=>index,ready:true}} as unknown as IPluginContext;
	return {...fixture,host:{...fixture.host,plugin},original,other,index};
}

it('overrides a project without moving notes and distinguishes no project from inherited ownership', async()=>{
	const line = '- [ ] Stay #one  📅 2027-01-03 %%[tid:: 12345678]%% %%[custom:: keep]%%';
	const {host,original,other,index,parse,files,writes} = projectVault(line);
	const file = original.path;
	const task = () => parse(file)[0];
	expect(membership(task(),index)).toBe(original.id);
	for (const [value,id] of [[other,'beta'],['none','none'],[undefined,'atlas']] as const) {
		const row = {key:'row',task:task()};
		const result = await applyTableAction(host,[row,row],{kind:'project',value,inherited:original});
		expect(result.failed).toEqual([]);
		expect(membership(task(),index)).toBe(id);
		expect(files[file]).toContain(line);
	}
	expect(files[file]).toBe('---\ngc-project-id: atlas\n---\n'+line);
	expect(writes).toEqual([file,file,file]);
});

it('rejects duplicate ownership, stale sources, changed projects and read-only project edits',async()=>{
	for(const scenario of ['multiple','source','inherit','target','index','readonly','preview','locked']){
		const {host,original,other,index,files,rows,before,writes,fail} = projectVault('- [ ] Keep %%[gc-project:: atlas]%%'+
			(scenario==='multiple'?' %%[gc-project:: beta]%%':''));
		const row = {...rows[0],context:scenario==='readonly',preview:scenario==='preview'};
		if(scenario==='target')files[other.path]=files[other.path].replace('beta','changed');
		if(scenario==='locked')fail.add(original.path);
		before.mockImplementation(path=>{
			if(scenario==='source')files[path]+=' #external';
			if(scenario==='inherit')files[path]=files[path].replace('id: atlas','id: changed');
			if(scenario==='index')index.byId.delete(other.id);
		});
		const result = await applyTableAction(host,[row],{kind:'project',value:scenario==='inherit'?undefined:other,inherited:original});
		const reason = row.context||row.preview?'readonly':scenario==='locked'?'write':scenario==='multiple'?'projects':'conflict';
		expect(result.failed).toEqual([{row,reason}]);
		expect(writes).toEqual([]);
		expect(host.refresh).not.toHaveBeenCalled();
	}
});

it('selects by key through reordered projections, skips context and previews and forgets hidden rows', () => {
	const [a,b,c,d,e] = vault({ a: '- [ ] A\n- [ ] B\n- [ ] C\n- [ ] D\n- [ ] E' }).rows;
	const ordered = [e,{...b, context:true},a,{...d, preview:true},c];
	const one = selectRow(emptySelection, ordered, a.key, {});
	const many = selectRow(one, ordered, e.key, { metaKey:true });
	expect(many.keys).toEqual(new Set([a.key, e.key]));
	expect(selectRow(many, ordered, a.key, { ctrlKey:true }).keys).toEqual(new Set([e.key]));
	const span = selectRow(many, ordered, c.key, { shiftKey:true });
	expect(span.keys).toEqual(new Set([e.key,a.key,c.key]));
	expect(reconcileSelection(span, [c,b,a]).keys).toEqual(new Set([a.key,c.key]));
	expect(reconcileSelection(span, [c,b,a]).anchor).toBeUndefined();
	expect(selectRow(span, ordered, e.key, {}).keys).toEqual(new Set([e.key]));
});

it('starts a tag range at the clicked copy and keeps a single write identity', () => {
	const [a,b,c] = vault({a:'- [ ] A\n- [ ] B\n- [ ] C'}).rows;
	const ordered = [{...a,slotKey:'first'},b,{...a,slotKey:'second'},c];
	const selection = selectRow(emptySelection,ordered,a.key,{},'second');
	expect(selectRow(selection,ordered,c.key,{shiftKey:true}).keys).toEqual(new Set([a.key,c.key]));
	expect(selectRow(selection,[a,c],c.key,{shiftKey:true}).keys).toEqual(new Set([a.key,c.key]));
});

it('uses local calendar dates for the weekend, next Monday and year boundaries', () => {
	const sunday = new Date(2027, 0, 3, 23, 51);
	expect(dateShortcut('weekend', sunday)).toEqual(new Date(2027,0,3));
	expect(dateShortcut('weekend', new Date(2026,11,31))).toEqual(new Date(2027,0,2));
	expect(dateShortcut('monday', sunday)).toEqual(new Date(2027,0,4));
	expect(dateShortcut('monday', new Date(2027,0,4))).toEqual(new Date(2027,0,11));
	expect(dateShortcut('tomorrow', new Date(2026,11,31))).toEqual(new Date(2027,0,1));
});

it.each(['createdDate','startDate','scheduledDate','dueDate','completionDate','cancelledDate'] as const)(
	'round trips %s including midnight precision, date-only replacement, linked status and clearing', async field => {
		const { host, rows, parse, files } = vault({ a:'- [r] Task [priority:: high] %%[cost:: 14]%%' });
		const day = new Date(2026,11,30);
		for (const precision of ['time','day'] as const) {
			const result = await applyTableAction(host, [{...rows[0], task: parse('a')[0]}], { kind:'date', field, value:day, precision });
			expect(result.failed).toEqual([]);
			const [task] = parse('a');
			expect(task[field]).toEqual(day);
			expect(task.datePrecision?.[field]).toBe(precision);
			expect(task.status).toBe(field === 'completionDate' ? 'done' : field === 'cancelledDate' ? 'canceled' : 'review');
			expect(files.a).toContain('%%[cost:: 14]%%');
		}
		await applyTableAction(host, [{...rows[0], task:parse('a')[0]}], { kind:'date', field, value:null, precision:'day' });
		expect(parse('a')[0][field]).toBeUndefined();
		expect(parse('a')[0].status).toBe(['completionDate','cancelledDate'].includes(field) ? 'todo' : 'review');
	});

it('protects a custom checkbox, metadata, indentation, list markers and CRLF during rename and guarded undo', async () => {
	const original = '- [ ] Root\r\n  1. [r] Old #work %%[parent:: p]%% %%[extra:: value]%% [cost:: 4] %%opaque%% 📅 2026-12-28 11:30\r\n';
	const { host, rows, files, parse } = vault({ a:original });
	const result = await applyTableAction(host, [rows[1]], { kind:'description', value:'Renamed' });
	expect(result.failed).toEqual([]);
	expect(files.a).toContain('  1. [r]');
	expect(files.a).toContain('%%opaque%%');
	expect(files.a).toContain('[cost:: 4]');
	expect(files.a.endsWith('\r\n')).toBe(true);
	expect(parse('a')[1]).toMatchObject({ parentTid:'p', status:'review', tags:['work'], datePrecision:{ dueDate:'time' } });
	expect(parse('a')[1].description).toContain('Renamed');
	expect(await taskUndo.undo()).toBe(true);
	expect(files.a).toBe(original);
});

it('acts on the locked line, refuses stale and ambiguous sources and retries only failed files', async () => {
	const { host, files, rows, writes, before, fail, parse } = vault({
		a:'- [ ] Same %%[tid:: one]%%\n- [ ] Same %%[tid:: two]%%',
		b:'- [ ] Changed [priority:: low]', c:'- [ ] Gone', d:'- [ ] Other',
	});
	before.mockImplementationOnce(() => { files.a = 'Heading\n' + files.a; });
	files.b = '- [ ] Changed [priority:: high]';
	delete files.c;
	fail.add('d');
	const action = { kind:'priority', value:'highest' } as const;
	const result = await applyTableAction(host, rows, action);
	expect(result.failed.map(f => f.row.key)).toEqual(rows.slice(2).map(r => r.key));
	expect(host.refresh).toHaveBeenCalledTimes(1);
	expect(files.b).toBe('- [ ] Changed [priority:: high]');
	expect(files.d).toBe('- [ ] Other');
	expect(parse('a').map(t => t.priority)).toEqual(['highest','highest']);
	fail.clear();
	await applyTableAction(host, result.failed.map(f => f.row), action);
	expect(writes).toEqual(['a','a','d']);
});

it('completes recurring and ordinary tasks bottom up exactly once, without inheriting IDs or resetting completion', async () => {
	const { host, files, rows, parse, writes } = vault({
		a:'- [ ] Daily %%[tid:: abc]%% %%[guid:: g]%% 🔁 every day 📅 2026-12-29 13:31\n- [ ] Next\n- [x] Old ✅ 2026-11-05',
		b:'- [-] Other [cancelled:: 2026-12-25]',
	});
	const settle = jest.fn();
	const release = bindCompletionSettlement(settle);
	try {
		const result = await applyTableAction(host, rows, { kind:'completed', value:true });
		expect(result.failed).toEqual([]);
		expect(parse('a').map(t => t.completed)).toEqual([true,false,true,true]);
		expect(parse('a')[1].dueDate).toEqual(new Date(2026,11,30,13,31));
		expect(parse('a')[1].tid).toBeUndefined();
		expect(parse('a')[1].feishuGuid).toBeUndefined();
		expect(files.a).toContain('✅ 2026-11-05');
		expect(files.b).not.toContain('[cancelled::');
		expect(settle).toHaveBeenCalledTimes(3);
		expect(writes).toHaveLength(3);
		const reopened = await applyTableAction(host, [{ ...rows[0], task:parse('a')[0] }], { kind:'completed', value:false });
		expect(reopened.failed).toEqual([]);
		expect(parse('a')[0].completionDate).toBeUndefined();
		expect(parse('a')).toHaveLength(4);
	} finally { release(); }
});

it('adds and removes only the specified tags across files and validates date order', async () => {
	const { host, rows, parse, writes } = vault({ a:'- [z] A #a #b 🛫 2026-12-29 11:00', b:'- [ ] B #b [due:: 2027-01-01]' });
	await applyTableAction(host, rows, { kind:'addTags', value:['b','客户/甲'] });
	expect(parse('a')[0].tags).toEqual(['a','b','客户/甲']);
	expect(parse('a')[0].checkboxSymbol).toBe('z');
	const updated = rows.map(row => ({...row, task:parse(row.task.filePath)[0]}));
	expect((await applyTableAction(host, updated, {
		kind:'date', field:'dueDate', value:new Date(2026,11,29,10), precision:'time',
	})).failed.map(f => f.row.key)).toEqual([rows[0].key]);
	await applyTableAction(host, rows.map(row => ({...row, task:parse(row.task.filePath)[0]})), { kind:'removeTags', value:['b'] });
	expect(parse('a')[0].tags).toEqual(['a','客户/甲']);
	expect(parse('b')[0].tags).toEqual(['客户/甲']);
	expect(writes).toHaveLength(5);
});

it('requires explicit deletion confirmation, handles offsets and keeps other notes on partial failure', async () => {
	const { host, files, rows, writes } = vault({ a:'- [ ] One\n- [ ] Keep\n- [ ] Three', b:'- [ ] Four' });
	const selected = [rows[0],rows[2],rows[3]];
	host.confirmDelete.mockResolvedValueOnce(false);
	expect((await applyTableAction(host, selected, { kind:'delete' })).cancelled).toBe(true);
	expect(writes).toEqual([]);
	host.confirmDelete.mockImplementationOnce(async () => { files.b += ' %%edited%%'; return true; });
	const result = await applyTableAction(host, selected, { kind:'delete' });
	expect(result.failed.map(f => f.row.key)).toEqual([rows[3].key]);
	expect(files).toEqual({ a:'- [ ] Keep', b:'- [ ] Four %%edited%%' });
	expect(host.confirmDelete).toHaveBeenCalledTimes(2);
});

it('never writes a preview, context, stale same-title replacement, injected metadata or multi-line title', async () => {
	const { host, rows, files, writes } = vault({ a:'- [ ] Same\n- [ ] Same', b:'- [ ] Other' });
	const [first, second, other] = rows;
	const preview = { ...other.task };
	virtualTaskMetadata.set(preview, {sourceTaskId:'b:1', sourceTask:other.task, occurrenceDate:new Date()});
	files.a = '- [ ] Same';
	const forbidden = [first, second, { ...other, context:true }, { key:'virtual', task:preview }];
	expect((await applyTableAction(host, forbidden, { kind:'completed', value:true })).failed).toHaveLength(4);
	for (const value of ['','Title\n- [ ] injection','Title %%[parent:: p]%%','Other 📅 2030-01-01']) {
		expect((await applyTableAction(host, [other], { kind:'description', value })).failed).toHaveLength(1);
	}
	expect(writes).toEqual([]);
});

it('keeps saved and failed refreshes distinct, even if the host loses its acknowledgement', async () => {
	const {host,rows,files,writes} = vault({a:'- [ ] Daily 🔁 every day 📅 2027-01-02'});
	const process = host.app.vault.process.bind(host.app.vault);
	host.app.vault.process = async (file,edit) => { await process(file,edit); throw new Error('Lost response'); };
	host.refresh.mockRejectedValueOnce(new Error('Index unavailable'));
	const result = await applyTableAction(host,[rows[0],rows[0]],{kind:'completed',value:true});
	expect(result).toMatchObject({succeeded:[rows[0].key],failed:[],staleFiles:['a']});
	expect(files.a.split('\n')).toHaveLength(2);
	expect(writes).toEqual(['a']);
});

it('keeps a committed edit out of retry when showing undo feedback fails', async () => {
	const {host,rows,writes} = vault({a:'- [ ] Alpha'});
	const notice = jest.spyOn(taskUndo,'registerProperty').mockImplementationOnce(()=>{throw new Error('Notice unavailable');});
	try {
		const result = await applyTableAction(host,rows,{kind:'priority',value:'low'});
		expect(result.succeeded).toEqual([rows[0].key]);
		expect(result.failed).toEqual([]);
		expect(writes).toEqual(['a']);
		expect(host.refresh).toHaveBeenCalledWith('a');
	} finally {notice.mockRestore();}
});

it('preserves unrelated notes when cancellation replaces completion and respects custom status symbols', async () => {
	const {host,parse,rows,files} = vault({a:'- [x] Old ✅ 2026-12-01 13:00'});
	await applyTableAction(host,rows,{kind:'date',field:'cancelledDate',value:new Date(2026,11,31,11,39),precision:'time'});
	expect(parse('a')[0].completionDate).toBeUndefined();
	expect(files.a).toContain('[-] Old ❌ 2026-12-31 11:39');
	await applyTableAction(host,[{...rows[0],task:parse('a')[0]}],{kind:'status',value:'review'});
	expect(files.a).toBe('- [r] Old');
});

it.each([
	'- [ ] Task 📅 2026-12-28 📅 2026-12-29',
	'- [ ] Task [due:: 2026-12-28] [due:: 2026-12-29]',
	'- [ ] Task [start:: 2026-12-28] 📅 2026-12-29',
	'- [ ] Task [due:: invalid]',
	'- [ ] Task %%[unstructured]%%',
])('rejects lossy reconstruction before commit for %s', async original => {
	const {host,files,rows,writes} = vault({a:original});
	const result = await applyTableAction(host,rows,{kind:'priority',value:'high'});
	expect(result.failed[0]?.reason).toBe('format');
	expect(files.a).toBe(original);
	expect(writes).toEqual([]);
});

it('never moves indented children to a new parent by inserting an occurrence or deleting only their parent', async () => {
	const {host,rows,writes,files} = vault({a:'- [ ] Parent 🔁 every day 📅 2026-12-28\n  - [ ] Child\n- [ ] Keep'});
	for (const kind of ['completed','delete'] as const) {
		const result = await applyTableAction(host,[rows[0]],kind === 'completed' ? {kind,value:true} : {kind});
		expect(result.failed[0]?.reason).toBe('children');
	}
	expect(writes).toEqual([]);
	const result = await applyTableAction(host,rows.slice(0,2),{kind:'delete'});
	expect(result.failed).toEqual([]);
	expect(files.a).toBe('- [ ] Keep');
});

it('only undoes a deletion if the surrounding lines are still unchanged', async () => {
	const original = 'Heading\n- [ ] One\nFooter';
	const {host,rows,files} = vault({a:original});
	await applyTableAction(host,rows,{kind:'delete'});
	expect(await taskUndo.undo()).toBe(true);
	expect(files.a).toBe(original);
	await applyTableAction(host,rows,{kind:'delete'});
	files.a = 'Heading\nEdited';
	expect(await taskUndo.undo()).toBe(false);
	expect(files.a).toBe('Heading\nEdited');
});

it('round trips the repeat editor with date and tags unmodified', async () => {
	const {host,rows,parse,files} = vault({a:'- [ ] One #work [due:: 2027-01-15 09:06]'});
	await applyTableAction(host,rows,{kind:'repeat',value:'every week on Monday'});
	expect(files.a).toContain('[repeat:: every week on Monday]');
	await applyTableAction(host,[{...rows[0],task:parse('a')[0]}],{kind:'repeat',value:null});
	expect(files.a).toBe('- [ ] #work One [due:: 2027-01-15 09:06]');
});

it('refuses to drop an opaque title token or introduce a new property while renaming', async () => {
	const {host,rows,writes} = vault({a:'- [ ] Original [颜色:: 蓝]', b:'- [ ] Title'});
	for (const [row,value] of [[rows[0],'Rename'],[rows[1],'Rename [cost:: 10]']] as const) {
		const result = await applyTableAction(host,[row],{kind:'description',value});
		expect(result.failed).toHaveLength(1);
	}
	expect(writes).toEqual([]);
});

it('drops a stale selection if a fallback position key is recycled for another task', () => {
	const {rows} = vault({a:'- [ ] Original'});
	const selection = selectRow(emptySelection,rows,rows[0].key,{});
	const replacement = vault({a:'- [ ] Replacement'}).rows;
	expect(reconcileSelection(selection,replacement).keys.size).toBe(0);
});

it('checks eligibility again after the deletion prompt resolves', async () => {
	const {host,rows,writes} = vault({a:'- [ ] Delete?'});
	let visible = true;
	host.confirmDelete.mockImplementationOnce(async()=>{visible = false;return true;});
	const result = await applyTableAction({...host,isCurrent:()=>visible},rows,{kind:'delete'});
	expect(writes).toEqual([]);
	expect(result.failed[0].reason).toBe('readonly');
});
