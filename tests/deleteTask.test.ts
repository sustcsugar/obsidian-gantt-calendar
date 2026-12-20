/**
 * deleteTask 安全性回归测试：
 * - 删除前必须通过破坏性确认
 * - 写回必须持有文件锁并重新定位任务行
 */
import { Notice, TFile } from 'obsidian';
import { taskUndo } from '../src/tasks/taskUndo';
import { deleteTask } from '../src/contextMenu/commands/deleteTask';
import { showConfirmDialog } from '../src/ui/modals/ConfirmDialog';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import { i18n } from '../src/i18n/i18n';
import type { GCTask } from '../src/types';

jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'),
	Notice: jest.fn().mockImplementation(() => ({ noticeEl: { appendChild: jest.fn() } })),
}));

jest.mock('../src/ui/modals/ConfirmDialog', () => ({
	showConfirmDialog: jest.fn(),
}));

const mockedConfirm = showConfirmDialog as jest.Mock;

function makeApp(files: Record<string, string>) {
	const writes: string[] = [];
	const fileOf = (path: string) => {
		const file = new TFile();
		file.path = path;
		return file;
	};
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => fileOf(path),
			read: async (file: TFile) => files[file.path],
			modify: async (file: TFile, content: string) => {
				files[file.path] = content;
				writes.push(content);
			},
		},
		plugins: { getPlugin: () => null },
	};

	return { app: app as unknown as Parameters<typeof deleteTask>[0], writes };
}

function makeTask(line: string, lineNumber = 1): GCTask {
	const task = parseSingleTaskLine(line, 'notes/p.md', 'p.md', lineNumber);
	if (!task) throw new Error(`fixture line is not a task: ${line}`);
	return task;
}

describe('deleteTask safety', () => {
	beforeEach(() => {
		mockedConfirm.mockReset();
	});

	it('未确认时不读取锁定后的内容，更不修改文件', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-25';
		const files = { 'notes/p.md': original };
		const { app, writes } = makeApp(files);
		const read = jest.spyOn(app.vault, 'read');
		mockedConfirm.mockResolvedValue(false);
		const task = makeTask(original);
		const onRefresh = jest.fn();

		await deleteTask(app, task, onRefresh);

		expect(read).not.toHaveBeenCalled();
		expect(mockedConfirm).toHaveBeenCalledTimes(1);
		expect(mockedConfirm).toHaveBeenCalledWith(
			app,
			expect.stringContaining('Delete Task'),
			expect.stringContaining(task.description),
			expect.objectContaining({ isDestructive: true }),
		);
		expect(writes).toHaveLength(0);
		expect(files['notes/p.md']).toBe(original);
		expect(onRefresh).not.toHaveBeenCalled();
	});

	it('确认后删除目标行并触发刷新', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-25';
		const files = {
			'notes/p.md': `# 标题\n${original}\n- [ ] 另一个任务 📅 2026-08-30`,
		};
		const { app, writes } = makeApp(files);
		mockedConfirm.mockResolvedValue(true);
		const task = makeTask(original, 2);
		const onRefresh = jest.fn();

		await deleteTask(app, task, onRefresh);

		expect(files['notes/p.md']).toBe('# 标题\n- [ ] 另一个任务 📅 2026-08-30');
		expect(writes).toHaveLength(1);
		expect(onRefresh).toHaveBeenCalledTimes(1);
	});

	it('行号漂移时重定位目标行，不误删其他任务', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-25';
		const files = {
			'notes/p.md': `# 标题\n- [ ] 别的任务 📅 2026-08-30\n${original}`,
		};
		const { app, writes } = makeApp(files);
		mockedConfirm.mockResolvedValue(true);
		// 解析时目标在第 1 行；并发插入后实际在第 3 行
		const task = makeTask(original, 1);
		const onRefresh = jest.fn();

		await deleteTask(app, task, onRefresh);

		expect(files['notes/p.md']).toBe('# 标题\n- [ ] 别的任务 📅 2026-08-30');
		expect(writes).toHaveLength(1);
		expect(onRefresh).toHaveBeenCalledTimes(1);
	});

	it('TSK-119 删除时保留读写之间追加的内容', async () => {
		const task = makeTask('- [ ] remove');
		const files = { [task.filePath]: '- [ ] remove\r\nkeep' };
		const { app } = makeApp(files);
		mockedConfirm.mockResolvedValue(true);
		const read = app.vault.read.bind(app.vault);
		app.vault.read = async file => {
			const old = await read(file);
			files[file.path] += '\r\nexternal';
			return old;
		};
		app.vault.process = async (file, edit) => {
			files[file.path] += '\r\nexternal';
			return files[file.path] = edit(files[file.path]);
		};
		await deleteTask(app, task, jest.fn());
		expect(files[task.filePath]).toBe('keep\r\nexternal');
	});

	it.each(['- [ ] Review\n- [ ] Review', '~~~md\n- [ ] Review\n~~~'])('TSK-119 歧义行及代码示例不能删除 %s', async text => {
		const task = makeTask('- [ ] Review');
		const files = { [task.filePath]: text };
		const { app, writes } = makeApp(files);
		mockedConfirm.mockResolvedValue(true);
		const refresh = jest.fn();
		await deleteTask(app, task, refresh);
		expect(writes).toEqual([]);
		expect(refresh).not.toHaveBeenCalled();
	});

	it('目标行不存在时报错提示并保持文件不变', async () => {
		const original = '- [ ] 完全不同的任务 📅 2026-08-30';
		const files = { 'notes/p.md': original };
		const { app, writes } = makeApp(files);
		mockedConfirm.mockResolvedValue(true);
		const task = makeTask('- [ ] 已被外部删除的任务 📅 2026-08-25');

		const refresh = jest.fn();
		await deleteTask(app, task, refresh);
		expect(refresh).not.toHaveBeenCalled();
		expect(Notice).toHaveBeenCalledWith(i18n.t('contextMenu.commands.deleteTask.taskNotFound'));

		expect(writes).toHaveLength(0);
		expect(files['notes/p.md']).toBe(original);
	});
});
it.each(['', '\n', '\r\n'])('F17 删除唯一任务后逐字恢复换行 %j', async ending => {
	const line = '- [ ] task';
	const task = makeTask(line);
	const files = { [task.filePath]: line + ending };
	const { app } = makeApp(files);
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, task, jest.fn());
	expect(files[task.filePath]).toBe('');
	expect(await taskUndo.undo()).toBe(true);
	expect(files[task.filePath]).toBe(line + ending);
});

it('F11 真实缓存能定位的两个同文任务删除一个后仍可撤销', async () => {
	const line = '- [ ] Same';
	const tasks = [makeTask(line), makeTask(line, 2)];
	const path = tasks[0].filePath;
	const files = { [path]: line + '\n' + line };
	const { app } = makeApp(files);
	Object.assign(app, { plugins: { getPlugin: () => ({ taskCache: { getAllTasks: () => tasks } }) } });
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, tasks[0], jest.fn());
	expect(files[path]).toBe(line);
	expect(await taskUndo.undo()).toBe(true);
	expect(files[path]).toBe(line + '\n' + line);
});

it.each(['tid', 'guid'])('F16 手动恢复同一 %s 后修改标题，禁止重复插入', async field => {
	const marker = '%%[' + field + ':: unique]%%';
	const line = '- [ ] Old ' + marker;
	const task = makeTask(line);
	const files = { [task.filePath]: line };
	const { app } = makeApp(files);
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, task, jest.fn());
	expect(files[task.filePath]).toBe('');
	const restored = '- [x] Edited ' + marker;
	files[task.filePath] = restored;
	expect(await taskUndo.undo()).toBe(false);
	expect(files[task.filePath]).toBe(restored);
});

it('S05 引用块内围栏中的示例禁止删除', async () => {
	const task = makeTask('> - [ ] Example', 2);
	const text = '> ~~~\n> - [ ] Example\n> ~~~';
	const files = { [task.filePath]: text };
	const { app } = makeApp(files);
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, task, jest.fn());
	expect(files[task.filePath]).toBe(text);
});

it.each(['- > ~~~\n  > - [ ] Code\n  > ~~~', '    ~~~\n    - [ ] Code\n    ~~~'])('TSK-004 禁止删除嵌套或缩进代码 %s', async text => {
	const task = makeTask(text.split('\n')[1], 2);
	const files = { [task.filePath]: text };
	const { app } = makeApp(files);
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, task, jest.fn());
	expect(files[task.filePath]).toBe(text);
});

it.each(['---\ntitle: new\n---\nbody', '~~~\nbody\n~~~', 'unrelated\nreplacement'])('TSK-119 旧位置失效不得插入 YAML、代码或陌生段落 %s', async text => {
	const task = makeTask('- [ ] A', 2);
	const files = { [task.filePath]: 'body\n- [ ] A\nend' };
	const { app } = makeApp(files);
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, task, jest.fn());
	expect(files[task.filePath]).toBe('body\nend');
	files[task.filePath] = text;
	expect(await taskUndo.undo()).toBe(false);
	expect(files[task.filePath]).toBe(text);
});

it('删除父任务不级联删除子任务，子任务保留 parent 字段并标记为孤儿，撤销后恢复', async () => {
	const parentLine = '- [ ] 父任务 %%[tid:: p1]%% 📅 2026-12-17';
	const childLine = '- [ ] 子任务 %%[parent:: p1]%% 📅 2026-12-18';
	const original = parentLine + '\n' + childLine;
	const files = { 'notes/p.md': original };
	const { app } = makeApp(files);
	mockedConfirm.mockResolvedValue(true);
	await deleteTask(app, makeTask(parentLine, 1), jest.fn());
	// 只删除父任务所在行，子任务行与 parent 字段原样保留
	expect(files['notes/p.md']).toBe(childLine);
	const remaining = parseSingleTaskLine(childLine, 'notes/p.md', 'p.md', 1)!;
	expect(remaining.parentTid).toBe('p1');
	const index = buildTaskHierarchy([remaining]);
	expect(index.byKey.get('notes/p.md:1')?.orphan).toBe(true);
	// 撤销后恢复原文件，父子字段都还在
	expect(await taskUndo.undo()).toBe(true);
	expect(files['notes/p.md']).toBe(original);
});
