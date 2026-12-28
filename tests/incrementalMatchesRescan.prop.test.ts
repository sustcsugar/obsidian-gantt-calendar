/**
 * 属性测试：随机编辑序列下，「增量维护的仓库」必须等于「全量重扫」
 *
 * 这是身份改造的验收标准。增量路径有太多分支（插行、删行、改内容、
 * 批量增删、指纹命中/未命中、二次匹配上限），手写用例只能覆盖想得到的组合；
 * 这里用固定种子的随机序列反复验证同一条不变量：
 *
 *   对同一个文件内容，边走增量得到的任务集
 *   == 用全新数据源重扫一次得到的任务集
 *
 * 对比路径、行号和全部业务字段，排除会话内生成的 stableId。
 */

import { MarkdownDataSource } from '../src/data-layer/MarkdownDataSource';
import { TaskRepository } from '../src/data-layer/TaskRepository';
import { EventBus } from '../src/data-layer/EventBus';
import { TFile } from 'obsidian';
import type { GCTask } from '../src/types';
import type { DataSourceConfig } from '../src/data-layer/types';

const CONFIG: DataSourceConfig = {
	enabled: true,
	syncDirection: 'import-only',
	autoSync: false,
	conflictResolution: 'local-win',
	globalFilter: '',
	enabledFormats: ['tasks', 'dataview'],
};

function makeApp(files: Record<string, string>, indices?: number[]) {
	const fileOf = (path: string) => {
		const f = new TFile() as TFile & { extension: string; stat: { mtime: number; ctime: number; size: number } };
		f.path = path;
		f.extension = 'md';
		f.stat = { mtime: Date.now(), ctime: Date.now(), size: 100 };
		return f;
	};
	const entries = Object.keys(files).map(fileOf);
	let rename = (_file: TFile, _oldPath: string) => {};
	let publish = (_file: TFile) => {};
	return {
		vault: {
			getAbstractFileByPath: (path: string) => entries.find(f => f.path === path),
			getMarkdownFiles: () => entries,
			read: async (f: { path: string }) => files[f.path],
			on: (event: string, callback: typeof rename) => { if (event === 'rename') rename = callback; return {}; },
			rename: (path: string) => {
				const file = entries[0];
				const old = file.path;
				file.path = path;
				files[path] = files[old];
				delete files[old];
				rename(file, old);
			},
			offref: () => {},
		},
		metadataCache: {
			ready: () => publish(entries[0]),
			on: (_event: string, handler: (file: TFile) => void) => { publish = handler; return {}; },
			offref: jest.fn(),
			getFileCache: (file: TFile) => indices?.length === 0 ? null : ({
				listItems: (indices ?? files[file.path].split('\n').map((_, i) => i))
					.map(line => ({ task: files[file.path].split('\n')[line]?.match(/\[(.)\]/u)?.[1], position: { start: { line } } })),
			}),
		},
	};
}

function buildPipeline(files: Record<string, string>, indices?: number[]) {
	const bus = new EventBus();
	const repo = new TaskRepository(bus);
	const app = makeApp(files, indices);
	const source = new MarkdownDataSource(app as never, bus, CONFIG);
	repo.registerDataSource(source);
	return {
		bus, app,
		initialize: () => source.initialize(CONFIG),
		render: (path: string) => source.processFileModification(path),
		getAll: () => repo.getAllTasks(),
	};
}

async function fullRescan(files: Record<string, string>): Promise<string[]> {
	const fresh = buildPipeline(files);
	await fresh.initialize();
	return signature(fresh.getAll());
}

function signature(tasks: GCTask[]): string[] {
	return tasks.map(task => JSON.stringify({ ...task, stableId: undefined })).sort();
}

it.each([
	['~~~md', '~~~'], ['```md', '```'], ['````md', '```'], ['---', '---'],
])('TSK-004 增量与宿主索引一致 %s', async (open, close) => {
	const text = [open, '- [ ] example', close, '- [ ] real'].join('\r\n');
	const closed = open !== '````md';
	const p = buildPipeline({ 'p.md': text }, closed ? [3] : []);
	const expected = closed ? ['real'] : [];
	await p.initialize();
	expect(p.getAll().map(t => t.description)).toEqual(expected);
	await p.render('p.md');
	expect(p.getAll().map(t => t.description)).toEqual(expected);
});

it('TSK-115 迟到索引、重复重扫及删除后，每轮只发布一次加载结果', async () => {
	const indices: number[] = [];
	const files = { 'p.md': '- [ ] A\n- [ ] B' };
	const p = buildPipeline(files, indices);
	const loaded = jest.fn();
	p.bus.on('tasks:loaded', loaded);
	const file = p.app.vault.getMarkdownFiles()[0];
	const rounds = [['A', 'B'], ['A', 'B'], ['A', 'B'], ['A'], []];
	for (const [round, expected] of rounds.entries()) {
		if (round) indices.splice(0, indices.length, ...expected.map((_, i) => i));
		if (round >= 3) {
			files['p.md'] = expected.map(name => '- [ ] ' + name).join('\n');
			file.stat.mtime++;
		}
		await p.initialize();
		expect(p.getAll().map(t => t.description)).toEqual(expected);
		expect(loaded).toHaveBeenCalledTimes(round + 1);
	}
});

it('TSK-115 迟到的列表索引在无再次编辑时也可补齐首次扫描', async () => {
	const indices: number[] = [];
	const p = buildPipeline({ 'a.md': '- [ ] Late' }, indices);
	await p.initialize();
	expect(p.getAll()).toMatchObject([{ description: 'Late', lineNumber: 1 }]);
	const created = jest.fn();
	p.bus.on('task:created', created);
	indices.push(0);
	p.app.metadataCache.ready();
	await new Promise(resolve => setImmediate(resolve));
	expect(created).not.toHaveBeenCalled();
	expect(p.getAll()).toMatchObject([{ description: 'Late', lineNumber: 1 }]);
});

it('TSK-115 标题插入时迁移行号键，保留身份，删行后无残留', async () => {
	const files = { 'p.md': '- [ ] A' };
	const p = buildPipeline(files);
	await p.initialize();
	const id = p.getAll()[0].stableId;
	expect(id).toBeTruthy();
	files['p.md'] = '# Heading\n- [ ] A';
	await p.render('p.md');
	expect(p.getAll()).toMatchObject([{ stableId: id, lineNumber: 2 }]);
	files['p.md'] = '# Heading';
	await p.render('p.md');
	expect(p.getAll()).toEqual([]);
});

/** 固定种子的线性同余随机数：失败可复现 */
function seeded(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 0x100000000;
	};
}

type Op = { kind: 'insert'; at: number } | { kind: 'delete'; at: number } | { kind: 'edit'; at: number } | { kind: 'move'; at: number };

describe('增量 == 全量重扫（属性测试）', () => {
	const FILE = 'notes/p.md';

	for (const seed of [1, 7, 42, 2026]) {
		it(`随机编辑序列 seed=${seed} 下，增量结果与全量重扫一致`, async () => {
			const random = seeded(seed);
			let lines: string[] = ['- [ ] 任务种子 📅 2026-08-10'];
			const files: Record<string, string> = { [FILE]: lines.join('\n') };
			const pipeline = buildPipeline(files);
			await pipeline.render(FILE);

			let counter = 0;
			for (let step = 0; step < 24; step++) {
				const pick = (n: number) => Math.min(n - 1, Math.floor(random() * n));
				const op: Op = ((): Op => {
					const roll = random();
					if (roll < 0.4 || lines.length === 0) return { kind: 'insert', at: pick(lines.length + 1) };
					if (roll < 0.6) return { kind: 'delete', at: pick(lines.length) };
					if (roll < 0.9) return { kind: 'edit', at: pick(lines.length) };
					return { kind: 'move', at: pick(lines.length) };
				})();

				switch (op.kind) {
					case 'insert': {
						counter += 1;
						lines.splice(op.at, 0, `- [ ] 新任务${counter} 📅 2026-08-${String(10 + (counter % 18)).padStart(2, '0')}`);
						break;
					}
					case 'delete':
						lines.splice(op.at, 1);
						break;
					case 'edit': {
						// 就地改内容：加/去一个标签，保证指纹变化
						const line = lines[op.at];
						lines[op.at] = line.includes('#改过') ? line.replace(' #改过', '') : `${line} #改过`;
						break;
					}
					case 'move': {
						if (op.at + 1 < lines.length) {
							const tmp = lines[op.at];
							lines[op.at] = lines[op.at + 1];
							lines[op.at + 1] = tmp;
						}
						break;
					}
				}

				files[FILE] = lines.join('\n');
				await pipeline.render(FILE);

				const incremental = signature(pipeline.getAll());
				const full = await fullRescan(files);
				// 失败时带上步号与当时的文件内容，便于复现
				if (JSON.stringify(incremental) !== JSON.stringify(full)) {
					throw new Error(
						`seed=${seed} step=${step} 增量与重扫不一致\n增量: ${incremental.join(' | ')}\n重扫: ${full.join(' | ')}\n文件:\n${files[FILE]}`
					);
				}
			}
		});
	}
});

it('主动刷新读取失败时保留旧任务，重试只发布已保存行', async () => {
	let reject = false;
	const files = {
		get 'a.md'() {
			if (reject) throw new Error('read failed');
			return line;
		},
	};
	let line = '- [ ] 待处理 📅 2026-12-17';
	const pipeline = buildPipeline(files);
	await pipeline.render('a.md');
	line = '- [x] 已完成 📅 2026-12-17';
	reject = true;
	await expect(pipeline.render('a.md')).rejects.toThrow('read failed');
	expect(pipeline.getAll()).toMatchObject([{ description: '待处理', lineNumber: 1 }]);
	reject = false;
	await pipeline.render('a.md');
	expect(pipeline.getAll()).toMatchObject([{ description: '已完成', lineNumber: 1 }]);
});

it('F08 慢重扫不得回退已发布的增量任务', async () => {
	const files = { 'p.md': '- [ ] A', 'slow.md': '- [ ] B' };
	const p = buildPipeline(files);
	await p.initialize();
	for (const file of p.app.vault.getMarkdownFiles()) file.stat.mtime++;
	let release!: (value: string) => void;
	const wait = new Promise<string>(resolve => { release = resolve; });
	p.app.vault.read = async file => file.path === 'slow.md' ? wait : files['p.md'];
	const scan = p.initialize();
	await new Promise(resolve => setImmediate(resolve));
	files['p.md'] += '\n- [ ] New';
	await p.render('p.md');
	release(files['slow.md']);
	await scan;
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
});

it('F09 文件消失后另一文件读取失败，重试必须能清除旧任务', async () => {
	const files = { 'p.md': '- [ ] A', 'other.md': '- [ ] B' };
	const p = buildPipeline(files);
	await p.initialize();
	const entries = p.app.vault.getMarkdownFiles();
	entries.shift();
	entries[0].stat.mtime++;
	jest.spyOn(p.app.vault, 'read').mockRejectedValueOnce(new Error('read failed'));
	await expect(p.initialize()).rejects.toThrow('read failed');
	await p.initialize();
	expect(signature(p.getAll())).toEqual(await fullRescan({ 'other.md': files['other.md'] }));
});

it('F10 首扫开始后、完成前的索引就绪事件不能漏掉', async () => {
	const indices: number[] = [];
	const p = buildPipeline({ 'p.md': '- [ ] Late' }, indices);
	const scan = p.initialize();
	indices.push(0);
	p.app.metadataCache.ready();
	await scan;
	expect(p.getAll()).toMatchObject([{ description: 'Late' }]);
});

it.each([
	['- > ~~~\n  > - [ ] sample\n  > ~~~\n- [ ] real', 3],
	['    ~~~\n    - [ ] sample\n    ~~~\n- [ ] real', 3],
	['- list\n  ~~~\n  - [ ] sample\n\n- [ ] real', 4],
	['> ~~~\n> - [ ] sample\n> ~~~\n- [ ] real', 3],
	['    ~~~\n\n- [ ] real', 2],
	['- list\n    ~~~\n    - [ ] sample\n    ~~~\n- [ ] real', 4],
])('S05 F12 增量与首扫区分引用和缩进 %s', async (text, index) => {
	const p = buildPipeline({ 'p.md': text }, [index]);
	await p.initialize();
	await p.render('p.md');
	expect(p.getAll()).toMatchObject([{ description: 'real' }]);
});

it('TSK-115 慢增量晚于重扫返回，不得缓存旧内容与新 mtime', async () => {
	const files = { 'p.md': '- [ ] A' };
	const p = buildPipeline(files);
	await p.initialize();
	let release!: (text: string) => void;
	jest.spyOn(p.app.vault, 'read').mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
	const slow = p.render('p.md');
	files['p.md'] = '- [ ] New';
	p.app.vault.getMarkdownFiles()[0].stat.mtime++;
	await p.initialize();
	release('- [ ] Old');
	await slow;
	await p.initialize();
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
});

it('TSK-115 失败的增量不应阻止同时完成的重扫发布', async () => {
	const files = { 'p.md': '- [ ] Old' };
	const p = buildPipeline(files);
	await p.initialize();
	files['p.md'] = '- [ ] New';
	p.app.vault.getMarkdownFiles()[0].stat.mtime++;
	let release!: (text: string) => void;
	jest.spyOn(p.app.vault, 'read').mockImplementationOnce(() => new Promise(resolve => { release = resolve; }))
		.mockRejectedValueOnce(new Error('busy'));
	const scan = p.initialize();
	await expect(p.render('p.md')).rejects.toThrow('busy');
	release(files['p.md']);
	await scan;
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
});

it('TSK-115 首扫中改名与索引事件交错，新路径在本轮生效', async () => {
	const files = { 'p.md': '- [ ] A' };
	const p = buildPipeline(files);
	let release!: (text: string) => void;
	jest.spyOn(p.app.vault, 'read').mockImplementationOnce(() => new Promise(resolve => { release = resolve; }));
	const scan = p.initialize();
	p.app.vault.rename('new.md');
	p.app.metadataCache.ready();
	release('- [ ] A');
	await scan;
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
});

it('TSK-115 非空旧索引指向标题，索引更新与同 mtime 重扫均能得到新任务', async () => {
	const files = { 'p.md': '# Heading\n- [ ] New' };
	const indices = [0];
	const p = buildPipeline(files, indices);
	await p.initialize();
	indices[0] = 1;
	p.app.metadataCache.ready();
	await new Promise(resolve => setImmediate(resolve));
	await p.initialize();
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
});

it('TSK-115 读取期间文件持续变化时拒绝发布，稳定后允许重试', async () => {
	const files = { 'p.md': '- [ ] A' };
	const p = buildPipeline(files);
	await p.initialize();
	const file = p.app.vault.getMarkdownFiles()[0];
	let count = 0;
	p.app.vault.read = async () => {
		if (++count < 6) file.stat.mtime++;
		return '- [ ] B';
	};
	await expect(p.render('p.md')).rejects.toThrow('p.md');
	expect(p.getAll()).toMatchObject([{ description: 'A' }]);
	count = 6;
	await p.render('p.md');
	expect(p.getAll()).toMatchObject([{ description: 'B' }]);
});

it('TSK-154 · [X] 改 [x] 后增量发布的 checkboxSymbol 与独立全扫一致，且只发布一次更新', async () => {
	const files = { 'p.md': '- [X] 甲' };
	const p = buildPipeline(files);
	await p.initialize();
	expect(p.getAll().map(t => [t.checkboxSymbol, t.status, t.completed])).toEqual([['X', 'done', true]]);
	files['p.md'] = '- [x] 甲';
	const updated = jest.fn();
	p.bus.on('task:updated', updated);
	await p.render('p.md');
	expect(p.getAll().map(t => t.checkboxSymbol)).toEqual(['x']);
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
	expect(updated).toHaveBeenCalledTimes(1);
});

it('TSK-154 · 自定义状态符号变化同样发布，增量与全扫字段一致', async () => {
	const files = { 'p.md': '- [!] 甲' };
	const p = buildPipeline(files);
	Object.assign(p.app, { plugins: { getPlugin: () => ({ settings: { taskStatuses: [
		{ key: 'todo', symbol: ' ', name: 'Todo', description: '', completed: false, cancelled: false },
		{ key: 'important', symbol: '!', name: 'Important', description: '', completed: false, cancelled: false },
		{ key: 'in_progress', symbol: '/', name: 'Doing', description: '', completed: false, cancelled: false },
	] } }) } });
	await p.initialize();
	expect(p.getAll().map(t => [t.checkboxSymbol, t.status])).toEqual([['!', 'important']]);
	files['p.md'] = '- [/] 甲';
	const updated = jest.fn();
	p.bus.on('task:updated', updated);
	await p.render('p.md');
	expect(p.getAll().map(t => [t.checkboxSymbol, t.status])).toEqual([['/', 'in_progress']]);
	expect(signature(p.getAll())).toEqual(await fullRescan(files));
	expect(updated).toHaveBeenCalledTimes(1);
});
