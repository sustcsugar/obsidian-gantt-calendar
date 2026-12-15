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
 * 比的是 (描述, 行号) 的多重集——同内容多任务也能区分。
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

function makeApp(files: Record<string, string>) {
	const fileOf = (path: string) => {
		const f = new TFile() as TFile & { extension: string; stat: { mtime: number; ctime: number; size: number } };
		f.path = path;
		f.extension = 'md';
		f.stat = { mtime: Date.now(), ctime: Date.now(), size: 100 };
		return f;
	};
	return {
		vault: {
			getAbstractFileByPath: (path: string) => fileOf(path),
			getMarkdownFiles: () => [],
			read: async (f: { path: string }) => files[f.path],
			on: () => ({}),
			offref: () => {},
		},
		metadataCache: { on: () => ({}) },
	} as never;
}

interface Pipeline {
	render: (filePath: string) => Promise<void>;
	getAll: () => GCTask[];
}

/** 一条完整的「数据源 → 仓库」增量流水线 */
function buildPipeline(files: Record<string, string>, filePath: string): Pipeline {
	const repo = new TaskRepository(new EventBus());
	const source = new MarkdownDataSource(makeApp(files), new EventBus(), CONFIG);
	repo.registerDataSource(source);
	return {
		render: (p) => source.processFileModification(p),
		getAll: () => repo.getAllTasks(),
	};
}

/** 全新流水线，对当前内容做一次「全量重扫」 */
async function fullRescan(files: Record<string, string>, filePath: string): Promise<string[]> {
	const fresh = buildPipeline(files, filePath);
	await fresh.render(filePath);
	return signature(fresh.getAll());
}

function signature(tasks: GCTask[]): string[] {
	return tasks.map((t) => `${t.description}@${t.lineNumber}`).sort();
}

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
			const pipeline = buildPipeline(files, FILE);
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
				const full = await fullRescan(files, FILE);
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
	const pipeline = buildPipeline(files, 'a.md');
	await pipeline.render('a.md');
	line = '- [x] 已完成 📅 2026-12-17';
	reject = true;
	await expect(pipeline.render('a.md')).rejects.toThrow('read failed');
	expect(signature(pipeline.getAll())).toEqual(['待处理@1']);
	reject = false;
	await pipeline.render('a.md');
	expect(signature(pipeline.getAll())).toEqual(['已完成@1']);
});
