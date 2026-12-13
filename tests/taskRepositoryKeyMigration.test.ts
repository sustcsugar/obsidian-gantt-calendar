/**
 * TaskRepository 缓存键迁移
 *
 * 背景（2026-12-13 审查 P0）：MarkdownDataSource 的行号漂移重配会把
 * 「伪删除 + 伪新增」降级成 `updated`，但上报时用的是**旧 ID**，而任务对象里的
 * `lineNumber` 已经是新值。仓库若只 `set(旧 ID, 新任务)`，缓存键就与任务自身
 * 的规范 ID 分叉：下次该任务被编辑会按新 ID 再插一份，旧键永不回收 →
 * 同一任务在 getAllTasks() 里出现两次（视图渲染两张同 key 卡片）。
 *
 * 不变量：缓存键必须等于任务自身的规范 ID（`filePath:lineNumber`）。
 */

import { TaskRepository } from '../src/data-layer/TaskRepository';
import { EventBus } from '../src/data-layer/EventBus';
import type { ChangeEventHandler, IDataSource } from '../src/data-layer/IDataSource';
import type { DataSourceChanges } from '../src/data-layer/types';
import type { GCTask } from '../src/types';

function makeTask(lineNumber: number, description = '任务'): GCTask {
	return {
		filePath: 'notes/p.md',
		fileName: 'p.md',
		lineNumber,
		content: `- [ ] ${description}`,
		description,
		completed: false,
		priority: 'normal',
	};
}

/** 只保留变更推送能力的最小数据源（其余成员与本测试无关） */
function createSource(): { source: IDataSource; emit: (changes: DataSourceChanges) => Promise<void> } {
	let handler: ChangeEventHandler | undefined;
	const source = {
		sourceId: 'mock',
		sourceName: 'Mock',
		isReadOnly: false,
		async initialize() { /* noop */ },
		async getTasks() { return []; },
		onChange(h: ChangeEventHandler) { handler = h; },
	} as unknown as IDataSource;
	return {
		source,
		emit: async (changes) => {
			await handler?.(changes);
		},
	};
}

describe('TaskRepository：缓存键与任务规范 ID 保持一致', () => {
	it('行号漂移后按旧 ID 上报的 updated 不会留下旧键（任务不重复）', async () => {
		const repo = new TaskRepository(new EventBus());
		const { source, emit } = createSource();
		repo.registerDataSource(source);

		// 首次扫描：任务在第 10 行
		await emit({ sourceId: 'mock', created: [makeTask(10)], updated: [], deleted: [] });
		expect(repo.getAllTasks()).toHaveLength(1);

		// 用户在上方插了一行：同一条任务现在在第 12 行，数据源按旧 ID 上报 updated
		await emit({
			sourceId: 'mock',
			created: [],
			updated: [{ id: 'notes/p.md:10', changes: {}, task: makeTask(12) }],
			deleted: [],
		});
		expect(repo.getAllTasks()).toHaveLength(1);

		// 之后该任务被编辑：按新位置 12 上报
		await emit({
			sourceId: 'mock',
			created: [],
			updated: [{ id: 'notes/p.md:12', changes: {}, task: makeTask(12, '改过') }],
			deleted: [],
		});

		const tasks = repo.getAllTasks();
		expect(tasks).toHaveLength(1);
		expect(tasks[0].description).toBe('改过');
	});

	it('漂移后删除整个文件仍能清空（迁移必须同步文件索引，否则留幽灵任务）', async () => {
		const repo = new TaskRepository(new EventBus());
		const { source, emit } = createSource();
		repo.registerDataSource(source);

		await emit({ sourceId: 'mock', created: [makeTask(10)], updated: [], deleted: [] });
		await emit({
			sourceId: 'mock',
			created: [],
			updated: [{ id: 'notes/p.md:10', changes: {}, task: makeTask(12) }],
			deleted: [],
		});
		await emit({ sourceId: 'mock', created: [], updated: [], deleted: [], deletedFilePaths: ['notes/p.md'] });

		expect(repo.getAllTasks()).toHaveLength(0);
	});
});
