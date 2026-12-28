/** @jest-environment jsdom */
import { TFile, type App } from 'obsidian';
import { TaskStore } from '../src/TaskStore';
import { TaskUpdateHandler } from '../src/gantt/handlers/taskUpdateHandler';
import { TaskDataAdapter } from '../src/gantt/adapters/taskDataAdapter';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import type { IPluginContext } from '../src/types';

it.each(['17:30', '00:00', ''])('拖动截止日保留编辑器最新时刻和精度 %s', async time => {
	const file = Object.assign(new TFile(), { path: 'a.md', extension: 'md', stat: { mtime: 1000 } });
	let text = '- [ ] 复核 🛫 2026-12-14 📅 2026-12-16 13:00';
	const app = { vault: {
		getAbstractFileByPath: () => file,
		read: async () => text,
		modify: async (_file: TFile, next: string) => { text = next; },
	} } as unknown as App;
	const taskCache = new TaskStore(app);
	const handler = new TaskUpdateHandler(app, {
		app, taskCache, settings: { enabledTaskFormats: ['tasks'] },
	} as unknown as IPluginContext);
	await taskCache.refreshFile(file.path);
	const row = TaskDataAdapter.toGanttChartTasks(taskCache.getAllTasks(), 'startDate', 'dueDate')[0];
	text = text.replace('13:00', time).trim();
	await handler.handleDateChange(row, new Date(2026, 11, 14), new Date(2026, 11, 18), 'startDate', 'dueDate');
	expect(text).toBe(('- [ ] 复核 🛫 2026-12-14 📅 2026-12-18 ' + time).trim());
	taskCache.clear();
});

it('完成后一次读取失败仍能回流最新状态，只提交一次，拒写能由调用方识别', async () => {
	const file = Object.assign(new TFile(), { path: 'project.md', extension: 'md', stat: { mtime: 1000 } });
	let content = '- [ ] 发布 🛫 2026-12-14 📅 2026-12-16';
	let failRead = false;
	let writes = 0;
	const app = { vault: {
		getAbstractFileByPath: () => file,
		read: async () => {
			if (failRead) {
				failRead = false;
				throw new Error('offline');
			}
			return content;
		},
		modify: async (_file: TFile, text: string) => {
			if (++writes > 1) throw new Error('read only');
			content = text;
			failRead = true;
		},
	} } as unknown as App;
	const taskCache = new TaskStore(app);
	const handler = new TaskUpdateHandler(app, {
		app, taskCache, settings: { enabledTaskFormats: ['tasks'] },
	} as unknown as IPluginContext);
	await taskCache.refreshFile(file.path);
	const row = () => TaskDataAdapter.toGanttChartTasks(taskCache.getAllTasks(), 'startDate', 'dueDate')[0];
	await handler.handleCompletion(row(), true);
	expect(content).toContain('[x]');
	expect(writes).toBe(1);
	expect(useCalendarStore.getState().tasks).toMatchObject([{ completed: true }]);
	await expect(handler.handleCompletion(row(), false)).rejects.toThrow('read only');
	expect(content).toContain('[x]');
	taskCache.clear();
});

it('A 写入后持续刷新失败，B 刷新成功不会回滚 A 的确认值', async () => {
	const files = ['a.md', 'b.md'].map(path => Object.assign(new TFile(), { path, extension: 'md', stat: { mtime: 1000 } }));
	const content = new Map(files.map(file => [file, '- [ ] task 🛫 2026-12-14 📅 2026-12-16']));
	let offline = false;
	const app = { vault: {
		getAbstractFileByPath: (path: string) => files.find(file => file.path === path),
		read: async (file: TFile) => {
			if (offline && file === files[0]) throw new Error('offline');
			return content.get(file);
		},
		modify: async (file: TFile, next: string) => {
			content.set(file, next);
			offline = true;
		},
	} } as unknown as App;
	const taskCache = new TaskStore(app);
	const handler = new TaskUpdateHandler(app, {
		app, taskCache, settings: { enabledTaskFormats: ['tasks'] },
	} as unknown as IPluginContext);
	for (const file of files) await taskCache.refreshFile(file.path);
	const store = useCalendarStore.getState;
	store().setTasks(taskCache.getAllTasks());
	const rows = TaskDataAdapter.toGanttChartTasks(store().tasks, 'startDate', 'dueDate');
	await handler.handleCompletion(rows[0], true);
	expect(store().tasks.map(t => t.completed)).toEqual([true, false]);
	await handler.handleCompletion(rows[1], true);
	expect(store().tasks.map(t => t.completed)).toEqual([true, true]);
	taskCache.clear();
});

it('持续刷新失败时保留已写入完成状态，避免同一任务重复提交', async () => {
	const file = Object.assign(new TFile(), { path: 'a.md', extension: 'md', stat: { mtime: 1000 } });
	let text = '- [ ] task 🛫 2026-12-14 📅 2026-12-16';
	let offline = false;
	const app = { vault: {
		getAbstractFileByPath: () => file,
		read: async () => {
			if (offline) throw new Error('offline');
			return text;
		},
		modify: async (_file: TFile, next: string) => {
			text = next;
			offline = true;
		},
	} } as unknown as App;
	const taskCache = new TaskStore(app);
	const handler = new TaskUpdateHandler(app, {
		app, taskCache, settings: { enabledTaskFormats: ['tasks'] },
	} as unknown as IPluginContext);
	await taskCache.refreshFile(file.path);
	useCalendarStore.getState().setTasks(taskCache.getAllTasks());
	const row = TaskDataAdapter.toGanttChartTasks(taskCache.getAllTasks(), 'startDate', 'dueDate')[0];
	await handler.handleCompletion(row, true);
	expect(text).toContain('[x]');
	expect(useCalendarStore.getState().tasks).toMatchObject([{ completed: true }]);
	taskCache.clear();
});
