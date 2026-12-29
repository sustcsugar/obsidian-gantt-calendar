/**
 * taskUpdater 写回层回归测试：
 * - 行号漂移校验与重定位（P0）
 * - 同文件并发写串行化（P0）
 * - 混合格式未识别字段保留（P0）
 */
import { TFile } from 'obsidian';
import { completeRecurringTask } from '../src/tasks/recurringTaskCompleter';
import { clearParent } from '../src/tasks/taskHierarchyUpdater';
import { updateTaskCompletion, updateTaskProperties } from '../src/tasks/taskUpdater';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import type { GCTask } from '../src/types';

// ==================== 最小 vault mock ====================

function makeApp(files: Record<string, string>, writes: string[] = []) {
	const fileOf = (path: string) => {
		const f = new TFile();
		f.path = path;
		return f;
	};
	return {
		vault: {
			getAbstractFileByPath: (path: string) => fileOf(path),
			read: async (file: TFile) => files[file.path],
			modify: async (file: TFile, content: string) => {
				files[file.path] = content;
				writes.push(content);
			},
		},
		plugins: { getPlugin: () => null },
	} as unknown as Parameters<typeof updateTaskProperties>[0];
}

function makeTask(line: string, filePath = 'notes/p.md', lineNumber = 1): GCTask {
	const task = parseSingleTaskLine(line, filePath, 'p.md', lineNumber)!;
	if (!task) throw new Error(`fixture line is not a task: ${line}`);
	return task;
}

it.each([
 ['📅 2027-01-01', '[completion:: 2027-01-31 09:15]'],
 ['[due:: 2027-01-01]', '✅ 2027-01-31 09:15'],
])('mixed due and completion dates survive a title edit: %s %s', async (due, completion) => {
 const line = `- [x] Original ${due} ${completion}`;
 const task = makeTask(line);
 expect(task.dueDate).toEqual(new Date(2027, 0, 1));
 expect(task.completionDate).toEqual(new Date(2027, 0, 31, 9, 15));
 expect(task.datePrecision?.completionDate).toBe('time');
 const files = { [task.filePath]: line };
 const app = makeApp(files);
 const updated = await updateTaskProperties(app, task, { content: 'Edited' }, ['tasks', 'dataview']);
 expect(files[task.filePath]).toBe(`- [x] Edited ${due} ${completion}`);
 await updateTaskCompletion(app, updated, false, ['tasks','dataview']);
 expect(files[task.filePath]).toBe(`- [ ] Edited ${due}`);
});

it('TSK-139 · 清除父任务与完成周期合为一次写入，新一期不继承旧父任务', async () => {
	const line = '- [ ] 复核 %%[tid:: T]%% %%[parent:: P]%% 🔁 every day for 2 times (1/2) 📅 2026-12-17';
	const task = makeTask(line);
	const files = { [task.filePath]: line };
	const writes: string[] = [];
	await clearParent(makeApp(files, writes), task, ['tasks'], { status: 'done', completed: true, completionDate: new Date(2026, 11, 17) });
	expect(writes).toHaveLength(1);
	expect(files[task.filePath]).not.toContain('parent::');
	const lines = files[task.filePath].split('\n');
	expect(lines).toHaveLength(2);
	expect(lines[1]).toContain('(2/2)');
	expect(lines[1]).not.toContain('tid::');
});

it('TSK-139 · 同字段外部改期时保留笔记且不插入下一期', async () => {
	const task = makeTask('- [ ] 复核 🔁 every day 📅 2026-12-17');
	const changed = '- [ ] 复核 🔁 every day 📅 2026-12-18';
	const files = { [task.filePath]: changed };
	await expect(completeRecurringTask(makeApp(files), task, ['tasks'], 'dueDate', { dueDate: new Date(2026, 11, 19) })).rejects.toThrow();
	expect(files[task.filePath]).toBe(changed);
});

describe('updateTaskProperties - 写回安全', () => {
	it('正常更新：勾选任务并写入完成日期', async () => {
		const files = { 'notes/p.md': '- [ ] 开发任务 🛫 2026-08-20 📅 2026-08-25' };
		const app = makeApp(files);
		const task = makeTask('- [ ] 开发任务 🛫 2026-08-20 📅 2026-08-25');

		await updateTaskProperties(app, task, { completed: true, status: 'done', completionDate: new Date(2026, 7, 27) }, ['tasks', 'dataview']);

		const line = files['notes/p.md'];
		expect(line).toMatch(/^- \[x\]/);
		expect(line).toContain('✅ 2026-08-27');
		expect(line).toContain('🛫 2026-08-20');
	});

	it('行号漂移：上方插入行后仍能定位正确任务行', async () => {
		const original = '- [ ] 目标任务 📅 2026-08-25';
		const files = { 'notes/p.md': `# 标题\n- [ ] 别的任务 📅 2026-08-30\n${original}` };
		const app = makeApp(files);
		// 任务解析时在第 1 行，现在实际在第 3 行
		const task = makeTask(original, 'notes/p.md', 1);

		await updateTaskProperties(app, task, { dueDate: new Date(2026, 8, 1) }, ['tasks', 'dataview']);

		const lines = files['notes/p.md'].split('\n');
		expect(lines[0]).toBe('# 标题');
		expect(lines[1]).toContain('📅 2026-08-30'); // 别的任务未被破坏
		expect(lines[2]).toContain('📅 2026-09-01'); // 目标任务被正确更新
	});

	it('行号漂移且任务已被删除：抛错而非覆写错误行', async () => {
		const files = { 'notes/p.md': '- [ ] 完全不同的任务 📅 2026-08-30' };
		const app = makeApp(files);
		const task = makeTask('- [ ] 已被删除的任务 📅 2026-08-25');

		await expect(
			updateTaskProperties(app, task, { dueDate: new Date(2026, 8, 1) }, ['tasks', 'dataview'])
		).rejects.toThrow(/Task not found in file/);
		// 文件内容未被改动
		expect(files['notes/p.md']).toBe('- [ ] 完全不同的任务 📅 2026-08-30');
	});

	it('混合格式：未识别的 dataview 字段在更新后保留', async () => {
		const line = '- [ ] 混合格式任务 ⏫ [due:: 2026-08-25] [project:: 重构]';
		const files = { 'notes/p.md': line };
		const app = makeApp(files);
		const task = makeTask(line);

		await updateTaskProperties(app, task, { completed: true, status: 'done', completionDate: new Date(2026, 7, 27) }, ['tasks', 'dataview']);

		const result = files['notes/p.md'];
		expect(result).toContain('[project:: 重构]'); // 未识别字段未丢失
		expect(result).toContain('✅ 2026-08-27');
	});

	it('非结构化 %%注释%% 在更新后保留', async () => {
		const line = '- [ ] 带注释任务 %%临时备注%% 📅 2026-08-25';
		const files = { 'notes/p.md': line };
		const app = makeApp(files);
		const task = makeTask(line);

		await updateTaskProperties(app, task, { dueDate: new Date(2026, 8, 2) }, ['tasks', 'dataview']);

		expect(files['notes/p.md']).toContain('%%临时备注%%');
		expect(files['notes/p.md']).toContain('📅 2026-09-02');
	});

	it('并发写：同文件两次快速更新均生效（不丢更新）', async () => {
		const files = {
			'notes/p.md': '- [ ] 任务A 📅 2026-08-25\n- [ ] 任务B 📅 2026-08-25',
		};
		const app = makeApp(files);
		const [taskA, taskB] = [
			makeTask('- [ ] 任务A 📅 2026-08-25', 'notes/p.md', 1),
			makeTask('- [ ] 任务B 📅 2026-08-25', 'notes/p.md', 2),
		];

		// 同时发起，不 await 第一个
		const p1 = updateTaskProperties(app, taskA, { dueDate: new Date(2026, 8, 1) }, ['tasks', 'dataview']);
		const p2 = updateTaskProperties(app, taskB, { dueDate: new Date(2026, 8, 2) }, ['tasks', 'dataview']);
		await Promise.all([p1, p2]);

		const content = files['notes/p.md'];
		expect(content).toContain('任务A 📅 2026-09-01');
		expect(content).toContain('任务B 📅 2026-09-02');
	});

	it('只有创建+截止的任务：拖拽回退起点时补写开始日期而非改创建时间', async () => {
		// 场景：任务无 🛫，甘特条以 ➕ 创建时间充当起点
		const line = '- [ ] 无开始日期任务 ➕ 2026-08-10 📅 2026-08-20';
		const files = { 'notes/p.md': line };
		const app = makeApp(files);
		const task = makeTask(line);

		// 甘特拖拽把起点向后拖到 08-15：handler 应写 startDate（新字段），创建时间不动
		await updateTaskProperties(app, task, {
			startDate: new Date(2026, 7, 15),
			dueDate: new Date(2026, 7, 25),
		}, ['tasks', 'dataview']);

		const result = files['notes/p.md'];
		expect(result).toContain('➕ 2026-08-10'); // 创建时间未被修改
		expect(result).toContain('🛫 2026-08-15'); // 开始日期被新增
		expect(result).toContain('📅 2026-08-25');
	});

	it.each(['+', '  12.', '  12)'])('保留列表标记和缩进 %s', async marker => {
		const line = marker + ' [ ] 任务 📅 2026-08-25';
		const files = { 'notes/p.md': line };
		await updateTaskProperties(makeApp(files), makeTask(line), { dueDate: new Date(2026, 8, 3) }, ['tasks', 'dataview']);
		expect(files['notes/p.md']).toBe(marker + ' [ ] 任务 📅 2026-09-03');
	});
});

it('G12 · 按唯一原行写入，保留编辑器刚改的状态、标签、时刻和元数据', async () => {
	const task = makeTask('- [ ] 复核 #旧 📅 2026-12-17');
	const path = task.filePath;
	const files = { [path]: '- [a] 复核 #新增 %%[guid:: sync]%% 🛫 2026-12-16 15:35 📅 2026-12-17' };
	await updateTaskProperties(makeApp(files), task, { dueDate: new Date(2026, 11, 18) }, ['tasks']);
	expect(files[path]).toBe('- [a] #新增 复核 %%[guid:: sync]%% 🛫 2026-12-16 15:35 📅 2026-12-18');
});

it('G12 · 行号指向同名但不同 tid 时按 tid 定位；没有唯一身份时拒写', async () => {
	const task = makeTask('- [ ] 同名 %%[tid:: target]%%');
	const path = task.filePath;
	const files = { [path]: '- [ ] 同名 %%[tid:: first]%%\n- [ ] 同名 %%[tid:: target]%%' };
	const update = (target: GCTask) => updateTaskProperties(makeApp(files), target, { status: 'done' }, ['tasks']);
	await update(task);
	expect(files[path]).toBe('- [ ] 同名 %%[tid:: first]%%\n- [x] 同名 %%[tid:: target]%%');
	files[path] = '- [ ] 同名\n- [ ] 同名';
	await expect(update(makeTask('- [ ] 同名'))).rejects.toThrow();
	expect(files[path]).toBe('- [ ] 同名\n- [ ] 同名');
	const old = '- [ ] 复核 #旧';
	files[path] = old + '\n- [ ] 复核 #新增';
	await expect(update(makeTask(old))).rejects.toThrow();
	expect(files[path]).toBe(old + '\n- [ ] 复核 #新增');
	const app = makeApp(files);
	const selected = makeTask(old);
	const snapshot = [selected, makeTask('- [ ] 复核 #另一项', path, 2)];
	Object.assign(app, { plugins: { getPlugin: () => ({ taskCache: { getTasksByFilePath: () => snapshot } }) } });
	await expect(updateTaskCompletion(app, selected, true, ['tasks'])).rejects.toThrow();
	expect(files[path]).toBe(old + '\n- [ ] 复核 #新增');
});

it.each(['🔁 every day for 2 times (1/2) 📅 2026-12-17', '[repeat:: every day for 2 times (1/2)] [due:: 2026-12-17]'])('TSK-139 · %s 合并修改并在最后一期停止', async rule => {
	const line = '- [ ] 复核 ' + rule;
	const task = makeTask(line);
	const files = { [task.filePath]: line };
	const app = makeApp(files);
	await completeRecurringTask(app, task, ['tasks', 'dataview'], 'dueDate', { content: '验收' });
	const lines = files[task.filePath].split('\n');
	expect(lines).toHaveLength(2);
	expect(lines[1]).toContain('验收');
	expect(lines[1]).toContain('every day for 2 times (2/2)');
	const last = makeTask(lines[1], task.filePath, 2);
	const snapshot = [makeTask(lines[0]), last];
	Object.assign(app, { plugins: { getPlugin: () => ({ taskCache: { getAllTasks: () => snapshot } }) } });
	await completeRecurringTask(app, last, ['tasks', 'dataview'], 'dueDate');
	expect(files[task.filePath].split('\n')).toHaveLength(2);
});

it.each(['🔁 every day 📅 2026-12-17', '[repeat:: every day] [due:: 2026-12-17]'])('G13 · %s 周期完成重试不产生重复下一期，保留父关联并分离身份', async rule => {
	const line = '- [ ] 复核 %%[parent:: P]%% %%[tid:: T]%% %%[guid:: G]%% ' + rule;
	const task = makeTask(line);
	const files = { [task.filePath]: '# 新增\n' + line.replace('复核', '复核 #新增') };
	const complete = () => completeRecurringTask(makeApp(files), task, ['tasks', 'dataview'], 'dueDate');
	await Promise.all([complete(), complete()]);
	const lines = files[task.filePath].split('\n');
	expect(lines).toHaveLength(3);
	expect(lines[0]).toBe('# 新增');
	expect(makeTask(lines[1])).toMatchObject({ completed: true, parentTid: 'P', tid: 'T', feishuGuid: 'G', tags: ['新增'] });
	const next = makeTask(lines[2]);
	expect(next).toMatchObject({ completed: false, parentTid: 'P', dueDate: new Date(2026, 11, 18), tags: ['新增'] });
	expect(next.tid).not.toBe('T');
	expect(next.feishuGuid).toBeUndefined();
});

it('G12 · 原子提交时文件已完成，重试保留已有完成时间', async () => {
	const cached = makeTask('- [ ] 复核');
	const files = { [cached.filePath]: '- [x] 复核 ✅ 2026-12-16 12:30' };
	const app = makeApp(files);
	app.vault.process = async (file, edit) => files[file.path] = edit(files[file.path]);
	const saved = await updateTaskCompletion(app, cached, true, ['tasks']);
	expect(saved.completionDate).toEqual(new Date(2026, 11, 16, 12, 30));
	expect(files[cached.filePath]).toBe('- [x] 复核 ✅ 2026-12-16 12:30');
});

it('keeps native indentation and metadata through edit and completion', async () => {
	const line = '\t- [ ] Original %%[tid:: child]%% #work';
	const task = makeTask(line, 'p.md', 2);
	const files = { 'p.md': '- [ ] Parent\n' + line };
	const app = makeApp(files);
	const edited = await updateTaskProperties(app, task, { content: 'Edited' }, ['tasks']);
	await updateTaskCompletion(app, edited, true, ['tasks']);
	expect(files['p.md']).toContain('- [ ] Parent\n\t- [x] ');
	expect(files['p.md']).toContain('Edited');
	expect(files['p.md']).toContain('%%[tid:: child]%%');
	expect(files['p.md']).toContain('#work');
	expect(files['p.md']).not.toContain('parent::');
});
