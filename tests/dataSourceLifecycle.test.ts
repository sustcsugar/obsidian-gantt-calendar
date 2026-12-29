/** @jest-environment jsdom */
import { setImmediate } from 'node:timers';

/**
 * TSK-153 · 数据源销毁后迟到的读取不得发布
 *
 * 场景：刷新或扫描的 vault.read 挂起期间数据源被 destroy（宿主关闭视图、
 * 重建设置），read 返回后旧实现照样 detectChanges → changeHandler → 写 cache，
 * 把过期任务塞回已清空的仓库，或覆盖重建后的新数据。
 *
 * 契约：destroy 令所有在途读取失效；旧读取返回时既不写缓存、不进仓库，
 * 也不通知任何订阅；重建后的新一代只包含新数据。
 */

import { MarkdownDataSource } from '../src/data-layer/MarkdownDataSource';
import { TaskRepository } from '../src/data-layer/TaskRepository';
import { EventBus } from '../src/data-layer/EventBus';
import { TFile } from 'obsidian';
import * as parser from '../src/tasks/taskParser/main';
import type { DataSourceConfig } from '../src/data-layer/types';

const CONFIG: DataSourceConfig = {
	enabled: true,
	syncDirection: 'import-only',
	autoSync: false,
	conflictResolution: 'local-win',
	globalFilter: '',
	enabledFormats: ['tasks', 'dataview'],
};

type Harness = ReturnType<typeof harness>;

function harness(initial: Record<string, string>) {
	const files = { ...initial };
	const fileOf = (path: string) => {
		const f = new TFile() as TFile & { extension: string; stat: { mtime: number; ctime: number; size: number } };
		f.path = path;
		f.extension = 'md';
		f.stat = { mtime: 1, ctime: 1, size: 1 };
		return f;
	};
	const entries = Object.keys(files).map(fileOf);
	let read: (path: string) => Promise<string> = async path => files[path];
	let renamed: (file: TFile, oldPath: string) => void = () => {};
	let indexed = (_file: TFile, _data?: string) => {};
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => entries.find(f => f.path === path),
			getMarkdownFiles: () => entries,
			read: (file: { path: string }) => read(file.path),
			on: (event: string, callback: typeof renamed) => { if (event === 'rename') renamed = callback; return {}; },
			offref: () => {},
		},
		metadataCache: {
			getFileCache: (file: TFile) => ({
				listItems: files[file.path].split('\n').map((_, line) => ({ position: { start: { line } } })),
			}),
			on: (_event: string, callback: typeof indexed) => { indexed = callback; return {}; },
			offref: () => {},
		},
	};
	const bus = new EventBus();
	const repo = new TaskRepository(bus);
	const source = new MarkdownDataSource(app as never, bus, CONFIG);
	repo.registerDataSource(source);
	const notifications = jest.fn();
	for (const name of ['task:created', 'task:updated', 'task:deleted']) bus.on(name, notifications);
	return {
		files, bus, repo, source, notifications, app, indexed: () => indexed(entries[0]), hostData: (file: TFile) => indexed(file, files[file.path]),
		/** 让后续所有读取挂起，直到调用返回的 release */
		blockRead: () => {
			let release!: (content: string) => void;
			read = () => new Promise<string>(resolve => { release = resolve; });
			return (content: string) => release(content);
		},
		restoreRead: () => { read = async path => files[path]; },
		rename: (file: TFile, oldPath: string) => renamed(file, oldPath),
		file: (path: string) => entries.find(f => f.path === path)!,
	};
}

const settle = () => new Promise(resolve => setImmediate(resolve));
const descriptions = (h: Harness) => h.repo.getAllTasks().map(t => t.description);

describe('TSK-153 · 销毁后迟到的读取', () => {
	it('刷新读取期间 destroy 并清空仓库：迟到结果不进仓库、不通知', async () => {
		const h = harness({ 'p.md': '- [ ] A' });
		await h.source.initialize(CONFIG);
		expect(descriptions(h)).toEqual(['A']);

		const release = h.blockRead();
		const pending = h.source.processFileModification('p.md');
		await settle();
		h.source.destroy();
		h.repo.clear();
		release('- [ ] B');
		await pending;

		expect(descriptions(h)).toEqual([]);
		expect(h.notifications).not.toHaveBeenCalled();
	});

	it('destroy 后重建：旧读取返回不得覆盖新一代数据', async () => {
		const h = harness({ 'p.md': '- [ ] A', 'q.md': '- [ ] keep' });
		await h.source.initialize(CONFIG);
		expect(descriptions(h).sort()).toEqual(['A', 'keep']);

		const release = h.blockRead();
		const pending = h.source.processFileModification('p.md');
		await settle();
		h.source.destroy();
		h.repo.clear();
		h.restoreRead();
		h.files['p.md'] = '- [ ] C';
		await h.source.initialize(CONFIG);
		expect(descriptions(h).sort()).toEqual(['C', 'keep']);
		const before = h.notifications.mock.calls.length;

		release('- [ ] B');
		await pending;
		expect(descriptions(h).sort()).toEqual(['C', 'keep']);
		expect(h.notifications.mock.calls.length).toBe(before);
	});

	it('rename 事件的异步解析在 destroy 后返回：不发布、不清新路径', async () => {
		const h = harness({ 'p.md': '- [ ] A' });
		await h.source.initialize(CONFIG);
		expect(descriptions(h)).toEqual(['A']);

		const release = h.blockRead();
		const file = h.file('p.md');
		h.files['renamed.md'] = h.files['p.md'];
		delete h.files['p.md'];
		file.path = 'renamed.md';
		h.rename(file, 'p.md');
		await settle();
		h.source.destroy();
		h.repo.clear();
		release('- [ ] stale');
		await settle();

		expect(descriptions(h)).toEqual([]);
		expect(h.notifications).not.toHaveBeenCalled();
	});
});

it('reads tasks even before the first metadata event', async () => {
	const h = harness({ 'p.md': '- [ ] A' });
	const read = jest.spyOn(h.app.vault, 'read');
	jest.spyOn(h.app.metadataCache, 'getFileCache').mockReturnValueOnce(null as never);

	await h.source.initialize(CONFIG);
	expect(descriptions(h)).toEqual(['A']);
	expect(read).toHaveBeenCalledTimes(1);
});

it('coalesces an index event racing a successful read', async () => {
	const h = harness({ 'p.md': '- [ ] A' });
	const read = jest.spyOn(h.app.vault, 'read');
	const pending = h.source.initialize(CONFIG);
	h.indexed();
	await pending;
	expect(read).toHaveBeenCalledTimes(1);
});

it('restores only matching task rows, skips negative entries and clears the vault snapshot', async () => {
	const storage = new Map<string, unknown>();
	const local = {
		loadLocalStorage: (key: string) => storage.get(key),
		saveLocalStorage: (key: string, value: unknown) => value === null ? storage.delete(key) : storage.set(key, value),
	};
	const open = async (config = CONFIG, modify = false) => {
		const h = harness({ 'p.md': 'private paragraph\n- [ ] A\n  - [ ] B', 'empty.md': 'private paragraph' });
		Object.assign(h.app, local);
		if (modify) h.file('p.md').stat.size++;
		const read = jest.spyOn(h.app.vault, 'read');
		await h.source.initialize(config);
		h.source.destroy();
		return { h, read };
	};
	expect((await open()).read).toHaveBeenCalledTimes(2);
	expect(JSON.stringify([...storage])).not.toContain('private paragraph');
	const warm = await open();
	expect(warm.read).not.toHaveBeenCalled();
	expect(descriptions(warm.h)).toEqual(['A', 'B']);
	expect(warm.h.repo.getAllTasks()[1].indentParentLine).toBe(2);
	expect((await open(CONFIG, true)).read).toHaveBeenCalledTimes(1);
	expect((await open({ ...CONFIG, globalFilter: 'tag' })).read).toHaveBeenCalledTimes(2);
	storage.set('gantt-calendar:task-lines', { data: 'broken', sum: 7 });
	expect((await open()).read).toHaveBeenCalledTimes(2);
	warm.h.source.snapshot.setEnabled(false);
	expect(storage.has('gantt-calendar:task-lines')).toBe(false);
	expect((await open()).read).toHaveBeenCalledTimes(2);
	expect(storage.has('gantt-calendar:task-lines')).toBe(false);
});

it('filters official Markdown metadata before reading and keeps completed and custom tasks', async () => {
	const bodies: Record<string, string> = {
		'plain.md': 'paragraph', 'list.md': '- list', 'open.md': '- [ ] Open', 'done.md': '- [x] Done',
		'bang.md': '- [!] Bang', 'question.md': '- [?] Question', 'other.md': '- [界] Other',
		'custom.md': '- [/] Custom', 'late.md': '- [ ] Late', 'unknown.md': '- [ ] Unknown',
		'photo.png': '', 'book.pdf': '', 'book.epub': '',
	};
	const h = harness(bodies);
	const files = h.app.vault.getMarkdownFiles();
	for (const file of files) Object.assign(file, { extension: file.path.split('.').pop() });
	const markdown = files.filter(file => file.extension === 'md');
	jest.spyOn(h.app.vault, 'getMarkdownFiles').mockReturnValue(markdown);
	const all = jest.fn(() => files);
	Object.assign(h.app.vault, { getFiles: all });
	const read = jest.spyOn(h.app.vault, 'read');
	const parse = jest.spyOn(parser, 'parseTasksFromListItems');
	const metadata = jest.fn((file: TFile) => {
		if (file.path === 'late.md') return null;
		if (file.path === 'unknown.md') return null;
		if (file.path === 'plain.md') return {};
		const task = bodies[file.path].match(/\[(.)\]/)?.[1];
		return { listItems: [{ parent: -1, task, position: { start: { line: 0 } } }] };
	});
	Object.assign(h.app.metadataCache, { getFileCache: metadata });
	const pending = h.source.initialize(CONFIG);
	h.hostData(h.file('list.md'));
	h.hostData(h.file('plain.md'));
	h.hostData(h.file('late.md'));
	await pending;
	expect(all).not.toHaveBeenCalled();
	expect(metadata.mock.calls.map(([file]) => file.path).sort()).toEqual(markdown.map(f => f.path).sort());
	const expected = ['open.md', 'done.md', 'custom.md', 'late.md', 'unknown.md', 'bang.md', 'question.md', 'other.md'].sort();
	expect(read.mock.calls.map(([file]) => file.path).sort()).toEqual(expected);
	expect(parse.mock.calls.map(([file]) => file.path).sort()).toEqual(expected);
	expect(descriptions(h).sort()).toEqual(['Bang', 'Custom', 'Done', 'Late', 'Open', 'Other', 'Question', 'Unknown']);
	expect(h.repo.getAllTasks().find(task => task.description === 'Done')?.completed).toBe(true);
	for (const file of files.slice(-3)) await h.source.processFileModification(file.path);
	expect(read).toHaveBeenCalledTimes(8);
	parse.mockRestore();
});

it.each([' ', 'x', '!', '?', '/', '*', '界', '🚀', ...Array.from({ length: 12 }, (_, i) =>
	String.fromCodePoint(0x2400 + i * 31))])('matches the full parser on cold, warm, remapped and incremental %s', async symbol => {
	const storage = new Map<string, unknown>();
	const path = 'only.md';
	const text = '- [' + symbol + '] One';
	const open = async (key: string) => {
		const h = harness({ [path]: text });
		const statuses = [{ key, symbol, name: key, completed: false, cancelled: false }];
		Object.assign(h.app, {
			loadLocalStorage: (k: string) => storage.get(k),
			saveLocalStorage: (k: string, v: unknown) => storage.set(k, v),
			plugins: { getPlugin: () => ({ settings: { taskStatuses: statuses } }) },
		});
		Object.assign(h.app.metadataCache, { getFileCache: () => ({
			listItems: [{ parent: -1, task: symbol.length > 1 ? undefined : symbol }],
		}) });
		const read = jest.spyOn(h.app.vault, 'read');
		const check = () => {
			const expected = parser.parseTasksFromListItems(h.file(path), [h.files[path]], undefined,
				{ enabledFormats: ['tasks', 'dataview'], globalTaskFilter: '', statuses: statuses as never });
			expect(expected).toHaveLength(1);
			expect(h.repo.getAllTasks()).toMatchObject(expected);
		};
		await h.source.initialize(CONFIG);
		check();
		return { h, read, check };
	};
	const cold = await open('custom');
	expect(cold.read).toHaveBeenCalledTimes(1);
	cold.h.source.destroy();
	const warm = await open('custom');
	expect(warm.read).not.toHaveBeenCalled();
	warm.h.source.destroy();
	const remapped = await open('remapped');
	expect(remapped.read).toHaveBeenCalledTimes(1);
	remapped.h.files[path] = text + ' edited';
	await remapped.h.source.processFileModification(path);
	remapped.check();
	remapped.h.source.destroy();
});

it('publishes indentation-only changes without changing the checkbox content', async () => {
	const h = harness({ 'p.md': '- [ ] A\n  - [ ] B\n    - [ ] C' });
	await h.source.initialize(CONFIG);
	const parent = () => h.repo.getAllTasks().find(t => t.description === 'C')?.indentParentLine;
	expect(parent()).toBe(2);
	h.files['p.md'] = '- [ ] A\n  - [ ] B\n  - [ ] C';
	await h.source.processFileModification('p.md');
	expect(parent()).toBe(1);
	h.source.destroy();
});
