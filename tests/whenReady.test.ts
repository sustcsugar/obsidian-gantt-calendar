/**
 * TaskStore.whenReady 初始化门闩行为：
 * - 初始化前 await 阻塞，initialize 完成后唤醒
 * - 已初始化时立即返回
 * - 并发 initialize 等待同一门闩
 * - clear() 后重新等待
 */
import { TFile } from 'obsidian';
import { TaskStore } from '../src/TaskStore';

// 最小 App mock：initializeInternal 路径需要 vault.getMarkdownFiles
function makeApp(): ConstructorParameters<typeof TaskStore>[0] {
	// 非空文件列表：空列表会触发 initializeInternal 的 vault-未就绪重试；
	// getAbstractFileByPath 返回 null → parseFileForScan 返回 null → 零任务快速路径
	return {
		vault: {
			getMarkdownFiles: () => [{ path: 'a.md', extension: 'md', stat: { ctime: 0, mtime: 0, size: 0 } }],
			getAbstractFileByPath: () => null,
			// setupFileWatchers 需要 on/offref
			on: () => ({}),
			offref: () => {},
		},
		metadataCache: { on: () => ({}) },
	} as unknown as ConstructorParameters<typeof TaskStore>[0];
}

describe('TaskStore.whenReady', () => {
	it('初始化完成前处于 pending，完成后唤醒', async () => {
		const store = new TaskStore(makeApp());
		let settled = false;
		const waiting = store.whenReady().then(() => { settled = true; });

		// 门闩未开
		await new Promise(r => setTimeout(r, 10));
		expect(settled).toBe(false);

		await store.initialize('');
		await waiting;
		expect(settled).toBe(true);
	});

	it('已初始化后 whenReady 立即返回', async () => {
		const store = new TaskStore(makeApp());
		await store.initialize('');
		await Promise.race([
			store.whenReady(),
			new Promise((_, rej) => setTimeout(() => rej(new Error('whenReady blocked')), 50)),
		]);
	});

	it('并发 initialize 调用等待同一门闩，不重复扫描', async () => {
		const app = makeApp();
		const file = Object.assign(new TFile(), { path: 'p.md', extension: 'md', stat: { mtime: 1 } });
		let release!: (text: string) => void;
		const content = new Promise<string>(resolve => { release = resolve; });
		const read = jest.fn(() => content);
		Object.assign(app.vault, { getMarkdownFiles: () => [file], getAbstractFileByPath: () => file, read });
		Object.assign(app.metadataCache, { getFileCache: () => ({ listItems: [{ position: { start: { line: 0 } } }] }) });
		const store = new TaskStore(app);
		const first = store.initialize('');
		let ready = false;
		const second = store.initialize('').then(() => { ready = true; return store.getAllTasks(); });
		await new Promise(resolve => setImmediate(resolve));
		expect(ready).toBe(false);
		release('- [ ] hello');
		await first;
		expect(await second).toMatchObject([{ description: 'hello' }]);
		expect(read).toHaveBeenCalledTimes(1);
	});

	it('clear() 后 whenReady 重新阻塞', async () => {
		const store = new TaskStore(makeApp());
		await store.initialize('');
		store.clear();

		let settled = false;
		const waiting = store.whenReady().then(() => { settled = true; });
		await new Promise(r => setTimeout(r, 10));
		expect(settled).toBe(false);

		await store.initialize('');
		await waiting;
		expect(settled).toBe(true);
	});
});

it('TSK-115 切换全局筛选首次读取失败，按同配置重试要重建仓库', async () => {
	const app = makeApp();
	const file = Object.assign(new TFile(), { path: 'p.md', extension: 'md', stat: { mtime: 1 } });
	const read = jest.fn(async () => '- [ ] #tag A\n- [ ] B');
	Object.assign(app.vault, { getMarkdownFiles: () => [file], getAbstractFileByPath: () => file, read });
	Object.assign(app.metadataCache, { getFileCache: () => ({ listItems: [0, 1].map(line => ({ position: { start: { line } } })) }) });
	const store = new TaskStore(app);
	await store.initialize('');
	expect(store.getAllTasks()).toHaveLength(2);
	read.mockRejectedValueOnce(new Error('busy'));
	await expect(store.initialize('#tag')).rejects.toThrow('busy');
	await store.initialize('#tag');
	expect(store.getAllTasks()).toMatchObject([{ description: 'A' }]);
});
