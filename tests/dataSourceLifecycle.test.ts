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
			on: () => ({}),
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
		files, bus, repo, source, notifications,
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
