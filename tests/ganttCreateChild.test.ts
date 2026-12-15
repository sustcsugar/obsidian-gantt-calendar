/** @jest-environment jsdom */
import { TFile, type App } from 'obsidian';
import { createTaskInDailyNote } from '../src/utils/dailyNoteHelper';
import type { DailyNoteIndex } from '../src/utils/dailyNoteSettingsBridge';
import type { GanttCalendarSettings } from '../src/settings';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { TaskUndoService } from '../src/tasks/taskUndo';
import { showConfirmDialog } from '../src/ui/modals/ConfirmDialog';
import { getDailyNote } from 'obsidian-daily-notes-interface';
import { installObsidianDom } from './harness/obsidianDom';

jest.mock('../src/ui/modals/ConfirmDialog', () => ({ showConfirmDialog: jest.fn() }));
jest.mock('obsidian-daily-notes-interface', () => ({ getDailyNote: jest.fn() }));

beforeAll(installObsidianDom);

it.each(['tasks', 'dataview'])('G09 · %s 取消、拒写重试、提交响应丢失和同名子任务定位', async format => {
	const daily = Object.assign(new TFile(), { path: 'today.md', name: 'today.md' });
	const project = Object.assign(new TFile(), { path: 'project.md', name: 'project.md' });
	const files: Record<string, string> = { 'today.md': '## 任务\n## 旧任务\n- [ ] 同名', 'project.md': '- [ ] 发布' };
	const parent = parseSingleTaskLine(files[project.path], project.path, project.name, 1)!;
	const writes: string[] = [];
	const taskCache = {
		getAllTasks: () => [project, daily].flatMap(file => files[file.path].split('\n').flatMap(
			(line, i) => parseSingleTaskLine(line, file.path, file.name, i + 1) ?? []
		)),
	};
	let reject = true;
	let failVerification = false;
	const settings = { followObsidianDailyNote: true, newTaskHeading: '任务', enabledTaskFormats: [format] } as GanttCalendarSettings;
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => path === project.path ? project : daily,
			read: async (file: TFile) => {
				if (file === daily && failVerification) {
					failVerification = false;
					throw new Error('offline');
				}
				return files[file.path];
			},
			modify: async (file: TFile, text: string) => {
				if (file === daily && reject) throw new Error('rejected');
				files[file.path] = text;
				writes.push(file.path);
				if (file === daily && writes.length === 2) {
					failVerification = format === 'dataview';
					files[file.path] = '# 文件前插行\n' + text;
					throw new Error('response lost');
				}
			},
		},
		plugins: { getPlugin: () => ({ settings, taskCache }), plugins: { 'gantt-calendar': { settings } } },
	} as unknown as App;
	const index = { getIndex: () => ({}) } as unknown as DailyNoteIndex;
	const date = new Date(2026, 11, 15);
	const receipt = {};
	const create = () => createTaskInDailyNote(app, { receipt, parent, description: '同名', createdDate: date, dueDate: date }, settings, index);
	Object.assign(window, { moment: () => ({}) });
	(getDailyNote as jest.Mock).mockReset();
	(showConfirmDialog as jest.Mock).mockResolvedValue(false);
	await expect(create()).resolves.toBeNull();
	expect(writes).toEqual([]);
	(getDailyNote as jest.Mock).mockReturnValue(daily);
	await expect(create()).rejects.toMatchObject({ code: 'child-create-failed' });
	expect(writes).toEqual([project.path]);
	const tid = parseSingleTaskLine(files[project.path])!.tid;
	expect(tid).toBeTruthy();
	reject = false;
	if (format === 'dataview') await expect(create()).rejects.toThrow();
	const created = await create();
	expect(created).toMatchObject({ filePath: daily.path, lineNumber: 3, description: '同名', parentTid: tid, format });
	expect(writes).toEqual([project.path, daily.path]);
	expect(files[daily.path].split('\n').slice(3)).toEqual(['## 旧任务', '- [ ] 同名']);
	const undo = new TaskUndoService(() => ({ noticeEl: createDiv() }));
	undo.registerRelationship({ app, task: created!, current: tid, enabledFormats: [format] }, 'created');
	expect(await undo.undo()).toBe(true);
	const tasks = taskCache.getAllTasks().filter(task => task.filePath === daily.path);
	expect(tasks).toHaveLength(2);
	expect(tasks[0].parentTid).toBeUndefined();
	expect(files[daily.path].split('\n').slice(3)).toEqual(['## 旧任务', '- [ ] 同名']);
});
