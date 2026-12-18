import { TFile } from 'obsidian';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { updateTaskProperties } from '../src/tasks/taskUpdater';
import { postponeTask } from '../src/contextMenu/commands/postponeTask';
import { restoreTask } from '../src/contextMenu/commands/restoreTask';
import { cancelTask } from '../src/contextMenu/commands/cancelTask';
import { taskUndo, TaskUndoService } from '../src/tasks/taskUndo';
import { assignParent, listParentCandidates } from '../src/tasks/taskHierarchyUpdater';
import { buildTaskHierarchy } from '../src/tasks/hierarchy/taskHierarchy';
import { i18n } from '../src/i18n/i18n';
import type { GCTask } from '../src/types';

interface FakeButton {
	textContent: string;
	onclick?: (event?: unknown) => void;
}

interface FakeNotice {
	noticeEl: HTMLElement;
	message: string;
	hide: jest.Mock;
	button?: FakeButton;
}

function makeApp(files: Record<string, string>, tasks: GCTask[] = []) {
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
		plugins: { getPlugin: () => ({ taskCache: { getAllTasks: () => tasks } }) },
	};

	return { app: app as unknown as Parameters<typeof updateTaskProperties>[0], writes };
}

function makeNoticeFactory() {
	const notices: FakeNotice[] = [];
	const factory = jest.fn((message: string) => {
		const notice: FakeNotice = {
		noticeEl: {} as unknown as HTMLElement,
			message,
			hide: jest.fn(),
		};
		notice.noticeEl = {
			appendChild: (child: FakeButton) => {
				notice.button = child;
			},
		} as unknown as HTMLElement;
		notices.push(notice);
		return notice;
	});
	const buttonFactory = jest.fn(() => ({}) as HTMLButtonElement);
	return { notices, factory, buttonFactory };
}

function makeService() {
	const notice = makeNoticeFactory();
	const service = new TaskUndoService(notice.factory, notice.buttonFactory);
	return { service, ...notice };
}

function makeTask(line: string, lineNumber = 1): GCTask {
	const task = parseSingleTaskLine(line, 'notes/p.md', 'p.md', lineNumber);
	if (!task) throw new Error(`fixture line is not a task: ${line}`);
	return task;
}

it('TSK-139 · 撤销属性时不覆盖后续标签修改', async () => {
	const line = '- [ ] 复核 #old';
	const task = makeTask(line);
	const files = { [task.filePath]: line };
	const { app } = makeApp(files);
	const { service } = makeService();
	const updates = { tags: ['mine'] };
	await updateTaskProperties(app, task, updates, ['tasks']);
	service.registerProperty({ app, oldTask: task, updates, enabledFormats: ['tasks'], onRefresh: jest.fn() }, 'saved');
	const external = '- [ ] 复核 #external';
	files[task.filePath] = external;
	expect(await service.undo()).toBe(false);
	expect(files[task.filePath]).toBe(external);
});

async function flushAsync(): Promise<void> {
	await new Promise(resolve => setImmediate(resolve));
}

describe('TaskUndoService', () => {
	it.each([
		'- [ ] 发布 %%[tid:: A]%% %%[parent:: B]%%',
		'- [ ] 发布 %%[tid:: X]%%',
		'- [ ] 发布 %%[tid:: A]%%\n- [ ] 重复 %%[tid:: A]%%',
	])('G10 · 撤销解除前重读父链，拒绝成环或标识冲突 %s', async latest => {
		const child = makeTask('- [ ] 写作 %%[tid:: B]%%');
		const parent = { ...makeTask('- [ ] 发布 %%[tid:: A]%%'), filePath: 'parent.md' };
		const files = { [child.filePath]: '- [ ] 写作 %%[tid:: B]%%', 'parent.md': latest };
		const { app, writes } = makeApp(files, [child, parent]);
		const { service } = makeService();
		service.registerRelationship({ app, task: child, previous: 'A', enabledFormats: ['tasks'] }, 'detached');
		expect(await service.undo()).toBe(false);
		expect(writes).toEqual([]);
	});

	it('G10 · 改挂与撤销只改父引用，外部再次改挂时停止撤销', async () => {
		const original = '- [a] 复核 %%[tid:: D]%% %%[parent:: B]%%';
		const task = makeTask(original);
		const parent = { ...makeTask('- [ ] 发布 %%[tid:: A]%%'), filePath: 'parent.md' };
		const path = task.filePath;
		const files = { [path]: original + ' %%[guid:: sync]%%', 'parent.md': '- [ ] 发布 %%[tid:: A]%%' };
		const oldParent = { ...makeTask('- [ ] 说明 %%[tid:: B]%%'), filePath: 'old.md' };
		files[oldParent.filePath] = '- [ ] 说明 %%[tid:: B]%%';
		const { app } = makeApp(files, [task, parent, oldParent]);
		const { service } = makeService();
		const move = async () => {
			const moved = await assignParent(app, task, parent, [task, parent], ['tasks']);
			service.registerRelationship({ app, task: moved.task!, previous: 'B', current: 'A', enabledFormats: ['tasks'] }, 'moved');
		};
		await move();
		expect(files[path]).toBe('- [a] 复核 %%[tid:: D]%% %%[parent:: A]%% %%[guid:: sync]%%');
		files[path] += ' #编辑器 %%[owner:: 李]%%';
		expect(await service.undo()).toBe(true);
		expect(files[path]).toBe('- [a] #编辑器 复核 %%[tid:: D]%% %%[parent:: B]%% %%[guid:: sync]%% %%[owner:: 李]%%');
		await move();
		files[path] = files[path].replace('parent:: A', 'parent:: X');
		expect(await service.undo()).toBe(false);
		expect(files[path]).toContain('parent:: X');
	});

	it('G11 · 冲突的 tid 全部不可选，保存时拒绝缓存尚未反映的环', async () => {
		const task = makeTask('- [ ] 复核 %%[tid:: D]%%');
		const parent = makeTask('- [ ] 发布 %%[tid:: A]%%', 2);
		const duplicate = { ...parent, lineNumber: 3 };
		const all = [task, parent, duplicate];
		expect(listParentCandidates(all, task, buildTaskHierarchy(all))).toEqual([]);
		const files = { [task.filePath]: '- [ ] 复核 %%[tid:: D]%%\n- [ ] 发布 %%[tid:: A]%% %%[parent:: D]%%' };
		const { app, writes } = makeApp(files);
		await expect(assignParent(app, task, parent, [task, parent], ['tasks'])).rejects.toMatchObject({ code: 'cycle' });
		expect(writes).toHaveLength(0);
	});
	it.each(['延期', '取消'])('TSK-135 首次%s后撤销不留日期', async action => {
		const original = '- [ ] 写报告 🛫 2026-12-10';
		const task = makeTask(original);
		const files = { [task.filePath]: original };
		const { app } = makeApp(files);
		if (action === '延期') await postponeTask(app, task, 1, ['tasks'], jest.fn());
		else await cancelTask(app, task, ['tasks'], jest.fn());
		expect(files[task.filePath]).toContain(action === '延期' ? '📅' : '❌');
		if (action === '取消') expect(files[task.filePath]).toContain('[-]');
		expect(await taskUndo.undo()).toBe(true);
		expect(files[task.filePath]).toBe(original);
	});

	it.each([
		{ startDate: new Date(2026, 11, 10) },
		{ completionDate: new Date(2026, 11, 10), completed: true, status: 'done' as const },
	])('TSK-135 新增字段撤销保留后来修改的截止日 %o', async updates => {
		const oldTask = makeTask('- [ ] 写报告 📅 2026-12-15');
		const files = { [oldTask.filePath]: '- [ ] 写报告 📅 2026-12-15' };
		const { app } = makeApp(files);
		const { service } = makeService();
		await updateTaskProperties(app, oldTask, updates, ['tasks']);
		service.registerProperty({ app, oldTask, updates, enabledFormats: ['tasks'], onRefresh: jest.fn() }, 'changed');
		files[oldTask.filePath] = files[oldTask.filePath].replace('12-15', '12-18');
		expect(await service.undo()).toBe(true);
		expect(files[oldTask.filePath]).toBe('- [ ] 写报告 📅 2026-12-18');
	});

	it.each(['', ' %%[tid:: A]%%'])('TSK-003 撤销改名逐字恢复，外部再次改名则拒绝 %s', async id => {
		const original = '- [ ] #工作 旧标题' + id + ' 📅 2026-12-13';
		const oldTask = makeTask(original);
		const files = { [oldTask.filePath]: original };
		const { app } = makeApp(files);
		const { service } = makeService();
		const updates = { content: '新标题' };
		const rename = async () => {
			await updateTaskProperties(app, oldTask, updates, ['tasks']);
			service.registerProperty({ app, oldTask, updates, enabledFormats: ['tasks'], onRefresh: jest.fn() }, 'changed');
		};
		await rename();
		expect(await service.undo()).toBe(true);
		expect(files[oldTask.filePath]).toBe(original);
		await rename();
		const external = original.replace('旧标题', '其他标题');
		files[oldTask.filePath] = external;
		expect(await service.undo()).toBe(false);
		expect(files[oldTask.filePath]).toBe(external);
	});

	it('撤销属性更新时恢复旧字段值并刷新视图', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-01';
		const files = { 'notes/p.md': original };
		const { app } = makeApp(files);
		const task = makeTask(original);
		const onRefresh = jest.fn();
		const updates = { dueDate: new Date('2026-08-02T00:00:00') };
		const { service, notices, buttonFactory } = makeService();

		await updateTaskProperties(app, task, updates, ['tasks', 'dataview']);
		service.registerProperty({
			app,
			oldTask: task,
			updates,
			enabledFormats: ['tasks', 'dataview'],
			onRefresh,
		}, '操作完成');

		expect(notices).toHaveLength(1);
		expect(notices[0].message).toBe('操作完成');
		expect(buttonFactory).toHaveBeenCalledTimes(1);
		expect(notices[0].button?.textContent).toBe(i18n.t('contextMenu.commands.undoAction'));
		expect(files['notes/p.md']).toContain('2026-08-02');

		notices[0].button?.onclick?.();
		await flushAsync();

		expect(notices[0].hide).toHaveBeenCalledTimes(1);
		expect(files['notes/p.md']).toBe(original);
		expect(onRefresh).toHaveBeenCalledTimes(1);
		expect(notices).toHaveLength(2);
		expect(notices[1].message).toBe(i18n.t('contextMenu.commands.undoSuccess'));
	});

	it('TSK-135 外部再次延期后，撤销拒绝覆盖新截止日', async () => {
		const original = '- [ ] Review 📅 2026-12-15';
		const oldTask = makeTask(original);
		const files = { [oldTask.filePath]: original };
		const { app } = makeApp(files);
		await postponeTask(app, oldTask, 1, ['tasks'], jest.fn());
		const external = original.replace('12-15', '12-18');
		files[oldTask.filePath] = external;
		expect(await taskUndo.undo()).toBe(false);
		expect(files[oldTask.filePath]).toBe(external);
	});

	it('TSK-119 用户已手动恢复时不能再插入一份', async () => {
		const line = '- [ ] Review';
		const files = { 'notes/p.md': line };
		const { app, writes } = makeApp(files);
		const { service } = makeService();
		service.registerDeletedLine({ app, filePath: 'notes/p.md', lineIndex: 0, line, onRefresh: jest.fn() }, 'deleted');
		expect(await service.undo()).toBe(false);
		expect(writes).toEqual([]);
	});

	it('撤销删除时按原 0-based 行索引插回原行', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-25';
		const files = {
			'notes/p.md': `# 标题\n- [ ] 另一个任务 📅 2026-08-30`,
		};
		const { app } = makeApp(files);
		const onRefresh = jest.fn();
		const { service, notices } = makeService();

		service.registerDeletedLine({
			app,
			filePath: 'notes/p.md',
			lineIndex: 1,
			line: original,
			onRefresh,
		}, '任务已删除');

		notices[0].button?.onclick?.();
		await flushAsync();

		expect(files['notes/p.md']).toBe(`# 标题\n${original}\n- [ ] 另一个任务 📅 2026-08-30`);
		expect(onRefresh).toHaveBeenCalledTimes(1);
	});

	it('TSK-119 撤销删除保留并发编辑，拒写时不刷新', async () => {
		const files = { 'notes/p.md': 'first' };
		const { app } = makeApp(files);
		const { service } = makeService();
		const onRefresh = jest.fn();
		const snapshot = { app, filePath: 'notes/p.md', lineIndex: 0, line: '- [ ] restore', onRefresh };
		app.vault.process = async (_, edit) => {
			files['notes/p.md'] += '\nexternal';
			return files['notes/p.md'] = edit(files['notes/p.md']);
		};
		service.registerDeletedLine(snapshot, 'deleted');
		expect(await service.undo()).toBe(true);
		expect(files['notes/p.md']).toBe('- [ ] restore\nfirst\nexternal');
		app.vault.process = async () => { throw new Error('read only'); };
		service.registerDeletedLine({ ...snapshot, line: '- [ ] second' }, 'deleted');
		expect(await service.undo()).toBe(false);
		expect(onRefresh).toHaveBeenCalledTimes(1);
		expect(files['notes/p.md']).toBe('- [ ] restore\nfirst\nexternal');
	});

	it('TSK-119 兼容接口读后文件被改动时拒绝覆盖', async () => {
		const files = { 'notes/p.md': 'first' };
		const { app, writes } = makeApp(files);
		const { service } = makeService();
		jest.spyOn(app.vault, 'read').mockImplementationOnce(async () => {
			files['notes/p.md'] += '\nexternal';
			return 'first';
		});
		service.registerDeletedLine({ app, filePath: 'notes/p.md', lineIndex: 0, line: '- [ ] restore', onRefresh: jest.fn() }, 'deleted');
		expect(await service.undo()).toBe(false);
		expect(writes).toEqual([]);
		expect(files['notes/p.md']).toBe('first\nexternal');
	});

	it('删除撤销的行索引越界时钳制到文件末尾', async () => {
		const line = '- [ ] 被删除的任务 📅 2026-08-25';
		const files = { 'notes/p.md': '# 标题' };
		const { app } = makeApp(files);
		const onRefresh = jest.fn();
		const { service, notices } = makeService();

		service.registerDeletedLine({
			app,
			filePath: 'notes/p.md',
			lineIndex: 999,
			line,
			onRefresh,
		}, '任务已删除');

		notices[0].button?.onclick?.();
		await flushAsync();

		expect(files['notes/p.md']).toBe(`# 标题\n${line}`);
		expect(onRefresh).toHaveBeenCalledTimes(1);
	});

	it('新操作覆盖旧快照，撤销只作用于最近一次操作', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-01';
		const files = { 'notes/p.md': original };
		const { app, writes } = makeApp(files);
		const task = makeTask(original);
		const onRefresh = jest.fn();
		const updates = { dueDate: new Date('2026-08-02T00:00:00') };
		const { service, notices } = makeService();

		await updateTaskProperties(app, task, updates, ['tasks', 'dataview']);
		service.registerProperty({
			app,
			oldTask: task,
			updates,
			enabledFormats: ['tasks', 'dataview'],
			onRefresh,
		}, '延期完成');

		const deletedLine = files['notes/p.md'];
		files['notes/p.md'] = '# 标题';
		service.registerDeletedLine({
			app,
			filePath: 'notes/p.md',
			lineIndex: 1,
			line: deletedLine,
			onRefresh,
		}, '删除完成');

		notices[0].button?.onclick?.();
		await flushAsync();
		expect(files['notes/p.md']).toBe('# 标题');
		notices[1].button?.onclick?.();
		await flushAsync();

		expect(files['notes/p.md']).toBe(`# 标题\n${deletedLine}`);
		expect(notices[1].hide).toHaveBeenCalledTimes(1);

		// 再次点击同一条旧 Notice 按钮时，快照已被 undo 清空或已失效，不会重复恢复。
		const writeCountAfterFirstUndo = writes.length;
		notices[1].button?.onclick?.();
		await flushAsync();
		expect(writes).toHaveLength(writeCountAfterFirstUndo);
	});
});

it('F15 外部去掉截止时间，延期撤销须拒写', async () => {
	const original = '- [ ] Review 📅 2026-12-17 14:30';
	const task = makeTask(original);
	const files = { [task.filePath]: original };
	const { app } = makeApp(files);
	await postponeTask(app, task, 1, ['tasks'], jest.fn());
	expect(files[task.filePath]).toContain('2026-12-18 14:30');
	const external = '- [ ] Review 📅 2026-12-18';
	files[task.filePath] = external;
	expect(await taskUndo.undo()).toBe(false);
	expect(files[task.filePath]).toBe(external);
});

it.each(['- [ ] Old #work 📅 2026-12-17', '  3. [ ]  Old   #work', '- [z] Old'])('S04 F13 逐字恢复 %s', async original => {
	const task = makeTask(original);
	const files = { [task.filePath]: original };
	const { app } = makeApp(files);
	if (original.includes('[z]')) {
		await cancelTask(app, task, ['tasks'], jest.fn());
	} else {
		const updates = { content: 'New' };
		await updateTaskProperties(app, task, updates, ['tasks']);
		taskUndo.registerProperty({ app, oldTask: task, updates, enabledFormats: ['tasks'], onRefresh: jest.fn() }, 'rename');
	}
	expect(files[task.filePath]).not.toBe(original);
	expect(await taskUndo.undo()).toBe(true);
	expect(files[task.filePath]).toBe(original);
});

it('TSK-135 取消后外部改期，撤销仅恢复原复选框和取消字段', async () => {
	const original = '- [z] A 📅 2026-12-17';
	const task = makeTask(original);
	const files = { [task.filePath]: original };
	const { app } = makeApp(files);
	await cancelTask(app, task, ['tasks'], jest.fn());
	expect(files[task.filePath]).toContain('[-]');
	files[task.filePath] = files[task.filePath].replace('12-17', '12-22');
	expect(await taskUndo.undo()).toBe(true);
	expect(files[task.filePath]).toBe('- [z] A 📅 2026-12-22');
});

it.each(['rename', 'symbol'])('TSK-135 恢复取消后外部修改 %s，保护新符号或还原具体时间', async kind => {
	const original = '- [-] Old %%[tid:: A]%% ❌ 2026-12-16 14:30';
	const task = makeTask(original);
	const files = { [task.filePath]: original };
	const { app } = makeApp(files);
	await restoreTask(app, task, ['tasks'], jest.fn());
	const updated = files[task.filePath];
	expect(updated).not.toContain('14:30');
	const external = kind === 'rename' ? updated.replace('Old', 'New') : updated.replace('[ ]', '[z]');
	files[task.filePath] = external;
	expect(await taskUndo.undo()).toBe(kind === 'rename');
	expect(files[task.filePath]).toBe(kind === 'rename' ? original.replace('Old', 'New') : external);
});
