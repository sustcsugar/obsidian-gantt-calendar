import React from 'react';
import { createRoot } from 'react-dom/client';
import { TFile, Platform } from 'obsidian';
import { TaskStore } from '../../src/TaskStore';
import { defaults } from '../../src/ui/views/home/layout';
import { DEFAULT_SETTINGS } from '../../src/settings/constants';
import { initializeI18n } from '../../src/i18n/i18n';
import { PluginContext } from '../../src/ui/pluginContext';
import { TooltipProvider } from '../../src/ui/components/TooltipProvider';
import { HomeView } from '../../src/ui/views/home/HomeView';
import { useCalendarStore } from '../../src/ui/store/calendarStore';
import { Pomodoro } from '../../src/tasks/pomodoro';
import { projectIndex } from '../../src/projects/model';
import { installObsidianDom } from '../harness/obsidianDom';

installObsidianDom();
const files = Array.from({ length: 3100 }, (_, i) =>
	Object.assign(new TFile(), {
		path: i + '.md',
		extension: 'md',
		basename: String(i),
		stat: { ctime: 1, mtime: 1, size: 1024 },
	}),
);
const map = new Map(files.map((f) => [f.path, f]));
const snapshot = new Map();
let cache, root, opened, reads;
const app = {
	loadLocalStorage: (key) => snapshot.get(key),
	saveLocalStorage: (key, value) => snapshot.set(key, value),
	vault: {
		getMarkdownFiles: () => files,
		getAbstractFileByPath: (path) => map.get(path),
		on: () => ({}),
		offref() {},
		read: async (f) => {
			reads++;
			return window.readNote(f.path);
		},
	},
	metadataCache: { on: () => ({}), offref() {} },
	workspace: {
		getLeavesOfType: () => [],
		revealLeaf() {},
		getLeaf: () => ({
			view: {},
			async openFile(file) {
				this.view.file = file;
				opened = file.path;
			},
		}),
	},
};
const index = projectIndex([{ id: 'work', path: 'Work.md', status: 'active' }]);
const plugin = {
	app,
	settings: { ...DEFAULT_SETTINGS, homeLayouts: { version: 1, desktop: defaults(null) } },
	projects: { snapshot: () => index, subscribe: () => () => {} },
	pomodoro: new Pomodoro(app, () => {}),
	async saveHomeLayouts(value) {
		plugin.settings.homeLayouts = value;
		useCalendarStore.getState().bumpSettings();
	},
};
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
window.runHome = async (mode, mobile = false) => {
	root?.unmount();
	if (mode !== 'warm') cache?.clear();
	if (mode === 'cold') snapshot.clear();
	Object.assign(Platform, { isMobile: mobile, isPhone: mobile });
	reads = 0;
	opened = null;
	const started = performance.now();
	if (mode !== 'warm') cache = new TaskStore(app);
	plugin.taskCache = cache;
	useCalendarStore.setState({
		tasksReady: mode === 'warm',
		tasks: mode === 'warm' ? cache.getAllTasks() : [],
		viewType: 'home',
	});
	root = createRoot(document.querySelector('main'));
	root.render(
		<PluginContext.Provider value={plugin}>
			<TooltipProvider>
				<HomeView mobile={mobile} />
			</TooltipProvider>
		</PluginContext.Provider>,
	);
	const scan = (mode === 'warm' ? Promise.resolve() : cache.initialize('')).then(() => {
		const tasks = cache.getAllTasks();
		useCalendarStore.setState({ tasksReady: true, tasks });
		return { tasks, full: performance.now() - started };
	});
	let first, source;
	while (!opened && performance.now() - started < 15000) {
		await frame();
		const el =
			document.querySelector('[data-indexing-tasks] [data-record]') ||
			[...document.querySelectorAll('[data-task-widget] *')].find(
				(node) => node.childElementCount === 0 && node.textContent.includes('Work item'),
			);
		if (!el || !el.getBoundingClientRect().width) continue;
		const rect = el.getBoundingClientRect();
		const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
		if (!hit || !hit.closest('[data-widget=tasks]')) continue;
		source = !!el.closest('[data-indexing-tasks]');
		hit.click();
		await Promise.resolve();
		if (opened) first = performance.now() - started;
	}
	const { tasks, full } = await scan;
	const good = new Set();
	for (const t of tasks) {
		const id = Number(t.filePath.split('.')[0]) * 100 + t.lineNumber - 1;
		if (
			t.description === 'Work item ' + id &&
			!t.completed &&
			t.dueDate?.getFullYear() === 2026 &&
			t.dueDate.getMonth() === 11 &&
			t.dueDate.getDate() === 29 &&
			t.status === 'todo' &&
			t.priority === 'normal' &&
			t.content === 'Work item ' + id + ' 📅 2026-12-29' &&
			id >= 0 &&
			id < 10000
		)
			good.add(id);
	}
	await frame();
	await frame();
	if (!document.querySelector('[data-task-widget]')) throw Error('Task list did not render');
	return {
		first,
		source,
		opened,
		full,
		reads,
		count: tasks.length,
		example: good.size === 10000 ? undefined : tasks[0],
		matched: good.size,
	};
};
window.homeReady = initializeI18n('zh');
