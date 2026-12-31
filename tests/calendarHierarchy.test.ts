/** @jest-environment jsdom */

import { readFileSync } from 'fs';
import { projectIndex } from '../src/projects/model';
import { refreshTaskPalette } from "../src/ui/taskPalette";
import { i18n } from '../src/i18n/i18n';
import { GanttClasses, SidebarClasses, TaskCardClasses, ToolbarClasses, TreeClasses, TooltipClasses, MonthPanelClasses, MonthViewClasses } from '../src/utils/bem';
import { initModalHost, destroyModalHost } from '../src/ui/modals/modalHost';
import { act, type ComponentProps } from 'react';
import { App, TFile, WorkspaceLeaf } from 'obsidian';
import { GCSidebarView } from '../src/GCSidebarView';
import { GCMainView } from '../src/GCMainView';
import { updateTaskProperties } from '../src/tasks/taskUpdater';
import { TaskStore } from '../src/TaskStore';
import { DEFAULT_SETTINGS } from '../src/settings/constants';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { installObsidianDom } from './harness/obsidianDom';

jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'),
	Notice: class {
		noticeEl = document.body.createDiv();
		constructor(message: string) { this.noticeEl.textContent = message; }
		hide() { this.noticeEl.remove(); }
	},
}));

jest.mock('motion/react', () => ({
	useIsPresent: () => true,
	AnimatePresence: ({ children }: { children: unknown }) => children,
	motion: { div: ({ children, className, style, ref }: ComponentProps<'div'>) =>
		jest.requireActual<typeof import('react')>('react').createElement('div', { className, style, ref }, children) },
}));

const plan = 'plan.md';
const work = 'work.md';
const initial: Record<string, string> = {
	[plan]: [
		'- [ ] #发布 #总览 发布 1.7 %%[tid:: aaaaaaaa]%%',
		'- [x] #发布 编写说明 %%[tid:: bbbbbbbb]%% %%[parent:: aaaaaaaa]%% 🛫 2026-12-14 📅 2026-12-16',
		'- [x] #发布 草稿 %%[parent:: bbbbbbbb]%% 🛫 2026-12-14 📅 2026-12-15',
	].join('\n'),
	[work]: [
		'- [ ] 复核 #发布 #审核 🛫 2026-12-16 📅 2026-12-17 %%[parent:: bbbbbbbb]%%',
		'- [x] 打包 #发布 🛫 2026-12-18 📅 2026-12-18 %%[parent:: aaaaaaaa]%%',
	].join('\n'),
};

function memoryVault(notes: Record<string, string>) {
	const files = Object.keys(notes).map(path => Object.assign(new TFile(), {
		path, extension: 'md', name: path, basename: path.slice(0, -3),
		stat: { mtime: 1, ctime: 1, size: notes[path].length },
	}));
	let notify: (file: TFile) => void = () => {};
	const fileAt = (path: string) => files.find(f => f.path === path)!;
	const modify = async (file: TFile, content: string) => {
		notes[file.path] = content;
		file.stat.mtime++;
		notify(file);
	};
	const vault = {
		getMarkdownFiles: () => files,
		getAbstractFileByPath: fileAt,
		read: async (file: TFile) => notes[file.path],
		modify,
		process: async (file: TFile, change: (content: string) => string) => {
			await modify(file, change(notes[file.path]));
			return notes[file.path];
		},
		on: (event: string, fn: typeof notify) => {
			if (event === 'modify') notify = fn;
			return {};
		},
		offref: () => {},
	};
	const metadataCache = {
		getFileCache: (file: TFile) => ({
			listItems: notes[file.path].split('\n').map((text, line) => ({
				task: text[3], position: { start: { line }, end: { line } },
			})),
		}),
		on: () => ({}),
	};
	return { app: { vault, metadataCache } as unknown as App, vault, notes };
}

beforeAll(() => {
	installObsidianDom();
	Object.assign(HTMLElement.prototype, {
		appendText(this: HTMLElement, text: string) { this.append(text); },
		scrollIntoView() {},
	});
	Object.assign(window, {
		IS_REACT_ACT_ENVIRONMENT: true,
		matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
		ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
	});
});

let host: ReturnType<typeof memoryVault>;
let view: GCMainView;
let cache: TaskStore;
let plugin: import('../src/types').IPluginContext;

beforeEach(() => {
	jest.useFakeTimers({ now: new Date(2026, 11, 17, 12) });
	host = memoryVault({ ...initial });
	useCalendarStore.setState(useCalendarStore.getInitialState(), true);
});

async function mount() {
	cache = new TaskStore(host.app);
	await cache.initialize('');
	plugin = {
		app: host.app, taskCache: cache,
		settings: { ...DEFAULT_SETTINGS, defaultView: 'gantt', globalTaskFilter: '', enableDailyNote: false },
		saveSettings: async () => {},
		refreshCalendarViews: () => {},
	};
	view = new GCMainView({} as WorkspaceLeaf, plugin);
	Object.assign(host.app, { plugins: { getPlugin: () => plugin } });
	view.contentEl = document.body.createDiv();
	await act(() => { initModalHost(); return view.onOpen(); });
}

async function unmount() {
	await act(() => { destroyModalHost(); return view.onClose(); });
	cache.clear();
	document.body.empty();
}

// 模拟宿主重新打开笔记库，重扫内存文件。设置写盘另由 ganttSettings 覆盖。
async function reopen() {
	const { viewFilters, listPrefs, ganttCollapsedTids } = useCalendarStore.getState();
	await unmount();
	useCalendarStore.setState(useCalendarStore.getInitialState(), true);
	const store = useCalendarStore.getState();
	store.hydrateViewFilters(viewFilters);
	useCalendarStore.setState({listPrefs});
	store.hydrateGanttCollapsed(ganttCollapsedTids);
	await mount();
}

afterEach(async () => {
	await unmount();
	jest.restoreAllMocks();
	jest.useRealTimers();
});

function row(name: string) {
	const match = Array.from(document.querySelectorAll('[data-task-row]')).find(el => el.textContent?.includes(name));
	if (!match) throw new Error(name + ' missing in ' + document.body.textContent);
	return match;
}

const checkbox = (name: string) => row(name).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
async function click(el: HTMLElement) {
	await act(async () => {
		el.click();
		await jest.advanceTimersByTimeAsync(200);
	});
}


function expectProgress(a: string, b: string) {
	expect(row('发布 1.7').textContent).toContain(a);
	expect(row('编写说明').textContent).toContain(b);
}

const visibleRows = () => Array.from(document.querySelectorAll('[data-task-row]'));
function expectAligned(rows: number, bars = rows) {
	expect(visibleRows()).toHaveLength(rows);
	expect(document.querySelectorAll('[data-task-bar]')).toHaveLength(bars);
	for (const [index, item] of visibleRows().entries()) {
		expect(item.firstElementChild!.getAttribute('y')).toBe(String(index * 40));
		const rect = document.querySelector('[data-task-bar="' + item.getAttribute('data-task-row') + '"] rect');
		if (rect) expect(Number(rect.getAttribute('y')) + Number(rect.getAttribute('height')) / 2).toBe(index * 40 + 20);
	}
}

test('默认筛选下从侧栏完成复核，甘特保留整组，撤回后侧栏恢复', async () => {
	await mount();
	const sidebar = new GCSidebarView({} as WorkspaceLeaf, plugin);
	sidebar.contentEl = document.body.createDiv();
	try {
		await act(() => sidebar.onOpen());
		const tab = Array.from(sidebar.contentEl.querySelectorAll('span')).find(el =>
			el.textContent?.includes(i18n.t('sidebar.tabTitles.taskList')))!;
		await click(tab);
		const pending = () => Array.from(sidebar.contentEl.getElementsByClassName(SidebarClasses.elements.taskList)[0].getElementsByClassName(TaskCardClasses.block))
			.find(el => el.textContent?.includes('复核'));
		await click(pending()!.querySelector<HTMLInputElement>('input')!);
		expect(pending()).toBeUndefined();
		expect(checkbox('复核').checked).toBe(true);
		expectAligned(5);
		expect(host.notes[work]).toMatch(/^- \[x\].*复核/);
		await click(checkbox('复核'));
		expect(pending()).toBeDefined();
		expect(host.notes[plan]).toBe(initial[plan]);
	} finally {
		await act(() => sidebar.onClose());
	}
});

test('默认待办从首次挂载到重开保留完成子孙，根完成只改根行', async () => {
	await mount();
	expect(useCalendarStore.getState().viewFilters.gantt.status.selectedStatuses).toEqual(['todo']);
	expectAligned(5);
	await click(checkbox('复核'));
	expect(host.notes[work]).toMatch(/^- \[x\].*复核/);
	expect(host.notes[plan]).toBe(initial[plan]);
	await reopen();
	expectAligned(5);
	expectProgress('3/3', '2/2');
	expect(checkbox('复核').checked).toBe(true);
	expect(checkbox('发布 1.7').checked).toBe(false);
	const children = host.notes[work];
	await click(checkbox('发布 1.7'));
	expectAligned(0);
	await reopen();
	expectAligned(0);
	expect(host.notes[work]).toBe(children);
	expect(host.notes[plan]).toMatch(/^- \[x\]/);
	expect(host.notes[plan].split('\n').slice(1)).toEqual(initial[plan].split('\n').slice(1));
});

describe('显式清空筛选后逐视图操作', () => {
	let cellHeight = 80;
	beforeEach(async () => {
		// jsdom has no layout engine. Simulate space for two complete month rows.
		cellHeight = 80;
		const bounds = (element: HTMLElement) => window.Element.prototype.getBoundingClientRect.call(element);
		jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function(this: HTMLElement) {
			const rect = bounds(this);
			if (this.classList.contains(MonthViewClasses.elements.dayCell)) rect.height = cellHeight;
			return rect;
		});
		const store = useCalendarStore.getState();
		for (const scope of ['day', 'week', 'month', 'year', 'gantt'] as const) {
			store.setStatusFilter(scope, { selectedStatuses: [] });
		}
		await mount();
	});

	test('G01 勾 A、重开 B、分别恢复，只改目标行完成字段', async () => {
		for (const [target, index, completed] of [
			['发布 1.7', 0, true], ['编写说明', 1, false], ['发布 1.7', 0, false], ['编写说明', 1, true],
		] as const) {
			const before = host.notes[plan].split('\n');
			await click(checkbox(target));
			expect(checkbox(target).checked).toBe(completed);
			const after = host.notes[plan].split('\n');
			expect(after[index].startsWith(completed ? '- [x]' : '- [ ]')).toBe(true);
			expect(after[index]).toContain(index === 0 ? '%%[tid:: aaaaaaaa]%%' : '%%[parent:: aaaaaaaa]%%');
			before[index] = after[index];
			expect(after).toEqual(before);
			expect(host.notes[work]).toBe(initial[work]);
			expectProgress('2/3', '1/2');
		}
	});

	const switchTo = async (type: string) => {
		if (type === 'year') {
			await act(async()=>useCalendarStore.getState().setViewType('year'));
			expect(document.querySelector('[data-portrait] [data-mode=planned][aria-pressed=true]')).toBeTruthy();
			return;
		}
		return click(document.querySelector<HTMLElement>(
		'button[aria-label="' + i18n.t('toolbar.leftButtons.' + type + '.ariaLabel') + '"]')!);
	};
	const cards = () => Array.from(document.querySelectorAll('.' + TaskCardClasses.block + ', [data-table-title]'));
	const card = (name: string) => cards().find(el => el.textContent?.includes(name));
	const review = () => card('复核')!.querySelector<HTMLInputElement>('input')!;
	const button = (name: string) => Array.from(document.querySelectorAll('button')).find(el => el.textContent === name)!;
	const day = (date: number) => document.querySelector<HTMLElement>('[data-date="2026-12-' + date + '"]')!;
	function yearCounts() {
		const dates = Array.from(document.querySelectorAll('[data-plan-list] [data-record] > small'),
			el => el.textContent);
		return [14, 15, 16, 17, 18].map(day => dates.filter(date => date === '2026-12-' + day).length);
	}

	test.each([
		{ change: '完成', symbol: 'x', due: '17', checked: true },
		{ change: '改期', symbol: ' ', due: '19', checked: false },
	])('TSK-001 编辑器已$change，旧缓存只更新优先级，重扫与日视图保留文件字段', async ({ symbol, due, checked }) => {
		const cached = cache.getTasksByFilePath(work)[0];
		expect(cached.completed).toBe(false);
		expect(cached.dueDate?.getDate()).toBe(17);
		// 文件内容已变，宿主尚未发送 modify 事件。
		host.notes[work] = initial[work].replace('[ ]', '[' + symbol + ']').replace('12-17', '12-' + due);
		await act(async () => {
			await updateTaskProperties(host.app, cached, { priority: 'high' }, ['tasks']);
			await jest.advanceTimersByTimeAsync(200);
		});
		const [line, neighbor] = host.notes[work].split('\n');
		expect(line.startsWith('- [' + symbol + ']')).toBe(true);
		for (const token of ['复核', '#发布', '#审核', '⏫', '🛫 2026-12-16', '📅 2026-12-' + due, '%%[parent:: bbbbbbbb]%%']) {
			expect(line).toContain(token);
		}
		expect(neighbor).toBe(initial[work].split('\n')[1]);
		await reopen();
		expect(checkbox('复核').checked).toBe(checked);
		expect(await details('复核')).toContain('2026-12-' + due);
		await switchTo('day');
		expect(review().checked).toBe(checked);
		expect(await tooltip('复核')).toContain('2026-12-' + due);
	});

	test('G02 复核完成、重开后重新扫描，父层状态始终取自身', async () => {
		for (const done of [true, false]) {
			await click(checkbox('复核'));
			await reopen();
			expect(checkbox('复核').checked).toBe(done);
			expect(checkbox('发布 1.7').checked).toBe(false);
			expect(checkbox('编写说明').checked).toBe(true);
			expectProgress(done ? '3/3' : '2/3', done ? '2/2' : '1/2');
		}
	});

	test('V01 甘特完成 D，日视图筛选并重开，祖先状态与进度独立', async () => {
		await click(checkbox('复核'));
		expectProgress('3/3', '2/2');
		expect(checkbox('发布 1.7').checked).toBe(false);
		expect(checkbox('编写说明').checked).toBe(true);
		await switchTo('day');
		expect(review().checked).toBe(true);
		await filterStatus('todo');
		expect(card('复核')).toBeUndefined();
		await filterStatus('todo');
		await click(review());
		await switchTo('gantt');
		expectProgress('2/3', '1/2');
		expect(checkbox('发布 1.7').checked).toBe(false);
		expect(checkbox('编写说明').checked).toBe(true);
		expect(host.notes[work].startsWith('- [ ]')).toBe(true);
	});

	test('V06 拒写回滚后可重试，刷新失败仅重读，四视图一致', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		const write = jest.spyOn(host.vault, 'process').mockRejectedValueOnce(new Error('read-only'));
		await click(checkbox('复核'));
		expect(host.notes).toEqual(initial);
		expect(checkbox('复核').checked).toBe(false);
		expect(checkbox('复核').disabled).toBe(false);
		for (const saved of [false, true]) {
			for (const type of ['day', 'week', 'month']) {
				await switchTo(type);
				expect(review().checked).toBe(saved);
			}
			await switchTo('year');
			expect(yearCounts()).toEqual([0, 1, 1, 1, 1]);
			if (!saved) {
				await switchTo('gantt');
				const read = jest.spyOn(host.vault, 'read').mockRejectedValueOnce(new Error('read failed'));
				await click(checkbox('复核'));
				expect(read).toHaveBeenCalled();
				expect(document.body.textContent).toContain(i18n.t('gantt.savedRefreshFailed'));
				expect(host.notes[work].startsWith('- [x]')).toBe(true);
				expectProgress('3/3', '2/2');
			}
		}
		expect(write).toHaveBeenCalledTimes(2);
	});

	const editWork = (content: string) => editNote(work, content);
	async function editNote(path: string, content: string) {
		await act(async () => {
			await host.vault.modify(host.vault.getAbstractFileByPath(path), content);
			await jest.advanceTimersByTimeAsync(200);
		});
	}

	const menu = (name: string) => click(row(name).querySelector<HTMLElement>('[aria-haspopup]')!);
	const toggle = () => click(row('发布 1.7').querySelector<HTMLElement>('[aria-expanded]')!);

	async function cardAction(key: string) {
		await act(async () => { card('复核')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
		await openGroupIfHidden(key);
		expect(button(i18n.t(key))).toBeTruthy();
		await click(button(i18n.t(key)));
	}
	// R02：层级命令收进「层级」二级面板，先显式打开该子菜单再点目标命令
	async function openGroupIfHidden(key: string) {
		const target = () => Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(el => el.textContent?.includes(i18n.t(key)));
		if (!target()) {
			const groups = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-submenu-open]'));
			const group = groups.find(el => el.textContent?.includes(i18n.t('contextMenu.hierarchyGroup')));
			expect(group).toBeDefined();
			await click(group!);
		}
		expect(target()).toBeDefined();
	}

	async function changeDate(field: string, value: string) {
		const label = Array.from(document.querySelectorAll('label')).find(node =>
			node.textContent === i18n.t('common.dateLabels.' + field))!;
		expect(label.querySelector('[data-gc-icon]')).toBeTruthy();
		const input = label.parentElement!.querySelector('input')!;
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await act(async () => { input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); });
	}

	test.each([false, true])('V02 周卡改期后折叠摘要自动推导、显式日期不动，带时刻 %s', async timed => {
		if (timed) await editWork(initial[work].replace('12-16', '12-16 09:15').replace('12-17', '12-17 10:20'));
		await toggle();
		await switchTo('week');
		await cardAction('contextMenu.editTask');
		await changeDate('start', '2026-12-18');
		await changeDate('due', '2026-12-19');
		await click(button(i18n.t('common.save')));
		expect(host.notes[work]).toContain(timed ? '2026-12-18 09:15' : '2026-12-18');
		expect(host.notes[work]).toContain(timed ? '2026-12-19 10:20' : '2026-12-19');
		await switchTo('gantt');
		expect(document.querySelectorAll('[data-task-row]')).toHaveLength(1);
		const detail = await details('发布 1.7');
		expect(detail).toContain('2026-12-14');
		expect(detail).toContain('2026-12-19');
		await toggle();
		const info = await details('编写说明');
		expect(info).toContain('2026-12-19');
		expect(info).toContain('2026-12-16');
		expect(info).toContain(i18n.t('gantt.late', { date: '2026-12-19', count: 3 }));
	});

	async function reparent() {
		await menu('复核');
		await click(button(i18n.t('taskHierarchy.changeParent')));
		const parent = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(el => el.textContent?.includes('发布 1.7'));
		await click(parent!);
		await click(button(i18n.t('common.save')));
		expect(host.notes[work].split('\n')[0]).toContain('[parent:: aaaaaaaa]');
	}

	async function tooltip(name: string) {
		await act(async () => {
			card(name)!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
			await jest.advanceTimersByTimeAsync(500);
		});
		return document.getElementsByClassName(TooltipClasses.block)[0].textContent;
	}

	test('TSK-243 keeps the table search, title draft and selection through a theme refresh', async () => {
		plugin.settings.taskViewDateRangeMode = 'all';
		await switchTo('task');
		await click(document.querySelector<HTMLElement>('[data-query-panel-toggle=search]')!);
		const search = document.querySelector<HTMLInputElement>('[data-query-search]')!;
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search,'复核');
			search.dispatchEvent(new Event('input', { bubbles: true }));
		});
		const row = card('复核')!.closest('[data-table-row]')!;
		await click(row.querySelector<HTMLElement>('[data-gc-table-edit=index]')!);
		await click(row.querySelector<HTMLElement>('[data-gc-table-edit=description]')!);
		const input = row.querySelector<HTMLInputElement>('[data-editing] input')!;
		input.value = '草稿';
		await act(async () => { useCalendarStore.getState().bumpSettings(); });
		expect(search.isConnected).toBe(true);
		expect(search.value).toBe('复核');
		expect(row.getAttribute('aria-selected')).toBe('true');
		expect(input.isConnected).toBe(true);
		expect(input.value).toBe('草稿');
		expect(host.notes[work]).toBe(initial[work]);
	});

	test('TSK-227 月浮层保留节点与滚动位置，项目列双向刷新', async () => {
		const index = projectIndex([{ id: 'fixture', path: work, status: 'active' }]);
		plugin.projects = { snapshot: () => index, subscribe: () => () => {} } as unknown as typeof plugin.projects;
		await switchTo('month');
		await editWork(host.notes[work] + '\n- [ ] 额外任务 #发布 📅 2026-12-16\n- [ ] 校对 #发布 📅 2026-12-16');
		const more = day(16).getElementsByClassName(MonthViewClasses.elements.taskMore)[0] as HTMLElement;
		await click(more);
		const panel = document.querySelector<HTMLElement>('.' + MonthPanelClasses.block)!;
		const scroll = panel.getElementsByClassName(MonthPanelClasses.scroll)[0];
		scroll.scrollTop = 42;
		expect(panel.querySelector('[data-project-badge]')).toBeTruthy();
		for (const show of [false, true]) {
			plugin.settings.monthViewShowProject = show;
			await act(async () => { useCalendarStore.getState().bumpSettings(); });
			expect(panel.isConnected).toBe(true);
			expect(more.getAttribute('aria-expanded')).toBe('true');
			expect(scroll.scrollTop).toBe(42);
			expect(!!panel.querySelector('[data-project-badge]')).toBe(show);
		}
	});

	test.each([
		[0, ' 📅 2026-12-30', '2026-12-31'],
		[3, ' 📅 2026-12-30', '2026-12-27'],
		[0, ' 📅 2026-12-30 17:35', '2026-12-31 17:35'],
		[0, '', '2026-12-27'],
		[3, '', '2026-12-27'],
	] as const)('TSK-230 日期菜单第 %i 项，原截止%s，写回%s', async (item, due, result) => {
		jest.setSystemTime(new Date(2026, 11, 26, 12));
		plugin.settings.taskViewDateRangeMode = 'all';
		await switchTo('task');
		const original = '- [ ] #发布 日期测试 🛫 2026-12-24 10:45';
		await editWork(original + due);
		await act(async () => { card('日期测试')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })); });
		await click(document.querySelector<HTMLElement>('[data-menu-key=schedule]')!);
		await click(document.querySelectorAll<HTMLElement>('[data-gc-submenu-popup] button')[item]);
		expect(host.notes[work]).toBe(original + ' 📅 ' + result);
	});

	test('T02 日期右上角 +8 打开全部十二项，清空隐藏数后保持打开，Esc 聚焦日期', async () => {
		cellHeight = 118;
		await switchTo('month');
		const extra = Array.from({length:12}, (_,i) => '- [ ] 合成任务' + i + ' #发布 📅 2026-12-20');
		await editWork([initial[work], ...extra].join('\n'));
		const more = day(20).getElementsByClassName(MonthViewClasses.elements.taskMore)[0] as HTMLElement;
		expect(more.textContent).toBe('+8');
		await click(more);
		const panel = document.querySelector<HTMLElement>('.' + MonthPanelClasses.block)!;
		expect(panel.getElementsByClassName(TaskCardClasses.block)).toHaveLength(12);
		await editWork([initial[work], extra[0]].join('\n'));
		expect(panel.isConnected).toBe(true);
		expect(more.isConnected).toBe(false);
		const hiddenMenu = document.body.createDiv();
		hiddenMenu.setAttribute('role', 'menu');
		hiddenMenu.hidden = true;
		await act(async () => {
			document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});
		expect(panel.isConnected).toBe(false);
		expect(document.activeElement).toBe(day(20));
	});

	test('T02 月浮层取消拖动恢复原位，跨日改期平移两个端点', async () => {
		await switchTo('month');
		await editWork(host.notes[work] + '\n- [ ] 额外任务 #发布 📅 2026-12-16\n- [ ] 校对 #发布 📅 2026-12-16');
		await click(day(16).getElementsByClassName(MonthViewClasses.elements.taskMore)[0] as HTMLElement);
		const panel = document.querySelector<HTMLElement>('.' + MonthPanelClasses.block)!;
		const source = Array.from(panel.querySelectorAll<HTMLElement>('[draggable="true"]')).find(el => el.textContent?.includes('复核'))!;
		const scroll = panel.getElementsByClassName(MonthPanelClasses.scroll)[0];
		scroll.scrollTop = 42;
		const transfer = new Map<string,string>();
		const dataTransfer = {
			types: ['taskid'],
			setData: (k: string,v: string) => transfer.set(k,v),
			getData: (k: string) => transfer.get(k),
		};
		const drag = async (el: HTMLElement, type: string) => act(async () => {
			el.dispatchEvent(Object.assign(new window.Event(type,{bubbles:true}),{dataTransfer}));
			await jest.advanceTimersByTimeAsync(200);
		});
		await drag(source,'dragstart');
		expect(panel.dataset.dragging).toBe('true');
		await drag(source,'dragend');
		expect(panel.dataset.dragging).toBe('false');
		expect(scroll.scrollTop).toBe(42);
		const before = host.notes[work];
		await drag(source,'dragstart');
		await drag(day(20),'drop');
		const [modified, ...rest] = host.notes[work].split('\n');
		expect(modified).toContain('🛫 2026-12-20 📅 2026-12-21');
		expect(modified).toContain('[parent:: bbbbbbbb]');
		expect(rest).toEqual(before.split('\n').slice(1));
	});

	const listMode = () => document.querySelector<HTMLButtonElement>('.' + ToolbarClasses.block + ' [data-task-list-mode]')!;
	const listAction = (key: string) => document.querySelector<HTMLButtonElement>('[data-menu-key="list-' + key + '"]')!;
	async function chooseMode(key: string) {
		await click(listMode());
		await click(listAction(key));
	}

	test('任务视图只提供一个列表模式菜单，侧栏仍独立切换', async () => {
		await switchTo('task');
		const treeLabel = i18n.t('views.listMode.tree');
		const flatLabel = i18n.t('views.listMode.flat');
		const toggle = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
			.find((b) => b.getAttribute('aria-label') === treeLabel || b.getAttribute('aria-label') === flatLabel)!;
		expect(toggle(document.querySelector('.' + ToolbarClasses.block)!)).toBeUndefined();
		expect(document.querySelectorAll('[data-task-list-mode]')).toHaveLength(1);
		expect(document.querySelector('[data-choice=levels], .' + TreeClasses.controls)).toBeNull();
		expect(document.getElementsByClassName(TreeClasses.arrow).length).toBeGreaterThan(0);
		await click(listMode());
		expect(listAction('tree').getAttribute('aria-checked')).toBe('true');
		expect(listAction('flat').getAttribute('aria-checked')).toBe('false');
		await click(listAction('flat'));
		expect(listMode().getAttribute('aria-expanded')).toBe('false');
		expect(useCalendarStore.getState().listPrefs.task?.flat).toBe(true);
		expect(document.getElementsByClassName(TreeClasses.arrow).length).toBe(0);
		const sidebar = new GCSidebarView({} as WorkspaceLeaf, plugin);
		sidebar.contentEl = document.body.createDiv();
		try {
			await act(() => sidebar.onOpen());
			const tab = Array.from(sidebar.contentEl.querySelectorAll('span')).find((el) =>
				el.textContent?.includes(i18n.t('sidebar.tabTitles.taskList')))!;
			await click(tab);
			const sidebarToggle = () => sidebar.contentEl.querySelector<HTMLButtonElement>('[data-task-list-mode]')!;
			expect(sidebar.contentEl.querySelector('[data-choice=levels]')).toBeNull();
			expect(sidebarToggle().textContent).toBe('');
			await click(sidebarToggle());
			await click(listAction('flat'));
			expect(useCalendarStore.getState().listPrefs.sidebar?.flat).toBe(true);
			expect(sidebar.contentEl.getElementsByClassName(TreeClasses.arrow).length).toBe(0);
			expect(useCalendarStore.getState().listPrefs.task.flat).toBe(true);
			await chooseMode('tree');
			expect(useCalendarStore.getState().listPrefs.sidebar.flat).toBe(true);
			await click(sidebarToggle());
			await click(listAction('level-1'));
			expect(useCalendarStore.getState().listPrefs.sidebar.flat).toBe(false);
			expect(useCalendarStore.getState().listPrefs.sidebar.collapsed?.length).toBeGreaterThan(0);
		} finally {
			await act(() => sidebar.onClose());
		}
	});

	test('平铺可直达当前筛选的层级、全部展开或全部折叠，单独切模式不改折叠偏好', async () => {
		plugin.settings.taskViewDateRangeMode = 'all';
		await switchTo('task');
		const state = () => useCalendarStore.getState();
		const prefs = () => state().listPrefs.task;
		const before = state().viewFilters.task;
		const visible = () => document.querySelectorAll('[data-table-row]').length;
		expect(visible()).toBe(3);
		await chooseMode('flat');
		expect(visible()).toBe(2);
		await click(listMode());
		expect(listAction('flat').getAttribute('aria-checked')).toBe('true');
		expect(listAction('level-3')).toBeNull();
		await click(listAction('level-2'));
		expect(prefs()).toMatchObject({flat:false, collapsed:['bbbbbbbb']});
		expect(visible()).toBe(2);
		expect(card('复核')).toBeUndefined();
		await chooseMode('flat');
		expect(card('复核')).toBeDefined();
		await chooseMode('tree');
		expect(card('复核')).toBeUndefined();
		expect(prefs().collapsed).toEqual(['bbbbbbbb']);
		await chooseMode('flat');
		await chooseMode('expand');
		expect(prefs()).toMatchObject({flat:false, collapsed:[]});
		expect(visible()).toBe(3);
		await chooseMode('flat');
		await chooseMode('collapse');
		expect(visible()).toBe(1);
		expect(prefs()).toMatchObject({flat:false, collapsed:['aaaaaaaa','bbbbbbbb']});
		expect(state().viewFilters.task).toEqual(before);
		expect(host.notes).toEqual(initial);
	});

	test('V03 甘特改挂后月卡提示同步，解除再撤销恢复分支', async () => {
		await reparent();
		await switchTo('month');
		expect(cards()).toHaveLength(4);
		const span = card('复核')!.closest<HTMLElement>('.' + MonthViewClasses.elements.spanBar)!;
		expect(span.style.left).toContain('28.57');
		expect(span.style.width).toContain('28.57');
		expect(await tooltip('复核')).toContain('发布 1.7');
		expect(await tooltip('编写说明')).toContain('草稿');
		expect(await tooltip('编写说明')).not.toContain('复核');
		await cardAction('contextMenu.clearParent');
		await switchTo('gantt');
		expect(host.notes[work].split('\n')[0]).not.toContain('parent::');
		expectProgress('2/2', '1/1');
		await click(Array.from(document.querySelectorAll('button')).filter(el => el.textContent === i18n.t('taskHierarchy.undoLink')).pop()!);
		expectProgress('2/3', '1/1');
		await switchTo('month');
		await editWork(host.notes[work] + '\n- [ ] 额外任务 #发布 📅 2026-12-18\n- [ ] 校对 #发布 📅 2026-12-18');
		expect(day(18).getElementsByClassName(MonthViewClasses.elements.taskMore)).toHaveLength(1);
		const more = day(18).getElementsByClassName(MonthViewClasses.elements.taskMore)[0] as HTMLElement;
		await click(more);
		const panel = document.querySelector<HTMLElement>('.' + MonthPanelClasses.block)!;
		expect(panel.textContent).toContain('额外任务');
		expect(panel.textContent).toContain('校对');
		expect(panel.querySelector('[draggable="true"]')).toBeTruthy();
		await click(more);
		expect(document.querySelector('.' + MonthPanelClasses.block)).toBeNull();
		await click(day(18));
		expect(card('打包')).toBeDefined();
		expect(card('额外任务')).toBeDefined();
		expect(card('校对')).toBeDefined();
		expect(host.notes[work].split('\n')[0]).toContain('[parent:: aaaaaaaa]');
	});

	const queryButton = (selector:string)=>document.querySelector<HTMLElement>(selector)!;
	async function toggleFilter(field:'tags'|'status',value:string) {
		await click(queryButton('[data-query-panel-toggle=filters]'));
		const selector='[data-query-condition='+field+'] [data-choice=query-value]';
		if (!queryButton(selector)) {
			await click(queryButton('[data-choice=query-filter]'));
			await click(queryButton(field==='tags'?'[data-menu-key=project]':'[data-menu-key=description]'));
			await click(queryButton('[data-choice-menu=query-filter] [data-value='+field+']'));
		}
		await click(queryButton(selector));
		await click(queryButton('[data-choice-menu=query-value] [data-value="'+value+'"]'));
		await click(queryButton('[data-query-action=done]'));
	}
	const tagFilter = (name:string)=>toggleFilter('tags',name);

	test('V04 年视图只计锚定日，忽略折叠、关系和汇总范围，点击峰值日进入当日', async () => {
		await switchTo('year');
		expect(document.querySelector('[data-tag-timeline]')?.textContent).toContain('发布');
		expect(document.querySelector('button[aria-label="' + i18n.t('toolbar.tagFilter.ariaLabel') + '"]')).toBeNull();
		for (const action of [() => click(checkbox('复核')), toggle, toggle, reparent]) {
			expect(yearCounts()).toEqual([0, 1, 1, 1, 1]);
			await switchTo('gantt');
			await action();
			await switchTo('year');
		}
		expect(yearCounts()).toEqual([0, 1, 1, 1, 1]);
		await switchTo('gantt');
		await menu('复核');
		await click(button(i18n.t('contextMenu.editTask')));
		await changeDate('due', '2026-12-18');
		await click(button(i18n.t('common.save')));
		await switchTo('year');
		expect(yearCounts()).toEqual([0, 1, 1, 0, 2]);
		await click(document.querySelector<HTMLElement>('.gc-home__best')!);
		expect(card('复核')).toBeDefined();
		expect(card('打包')).toBeDefined();
	});

	function filterStatus(key:string) { return toggleFilter('status',key); }

	test('甘特待办按根任务收起整组，已完成子孙保留勾选，重开仍可恢复', async () => {
		await filterStatus('todo');
		expectAligned(5);
		await click(checkbox('复核'));
		expect(checkbox('复核').checked).toBe(true);
		expectAligned(5);
		expectProgress('3/3', '2/2');
		await reopen();
		expectAligned(5);
		expect(checkbox('复核').checked).toBe(true);
		await click(checkbox('复核'));
		const childrenBefore = host.notes[work];
		await click(checkbox(release));
		expectAligned(0);
		expect(host.notes[work]).toBe(childrenBefore);
		await reopen();
		expectAligned(0);
		await filterStatus('todo');
		expectAligned(5);
		expect(checkbox(release).checked).toBe(true);
		expect(checkbox('复核').checked).toBe(false);
		await click(checkbox(release));
		await filterStatus('todo');
		expectAligned(5);
	});

	test('甘特勾选直接子项后仍可见，标签、单查已完成和关闭层级继续逐项筛选', async () => {
		await click(checkbox('打包'));
		await filterStatus('todo');
		await click(checkbox('打包'));
		expect(checkbox('打包').checked).toBe(true);
		expectAligned(5);
		await tagFilter('总览');
		expectAligned(1);
		await tagFilter('总览');
		await filterStatus('todo');
		await filterStatus('done');
		expectAligned(3);
		expect(checkbox(writing).checked).toBe(true);
		await filterStatus('done');
		await filterStatus('todo');
		await act(async () => {
			plugin.settings.enableTaskHierarchy = false;
			view.refreshSettings();
		});
		expectAligned(1);
		expect(checkbox('复核').checked).toBe(false);
	});

	test('V05 筛选隔离，编辑器变更自动回流，年视图按截止、计划、开始依次回退', async () => {
		await filterStatus('todo');
		expect(checkbox('复核').checked).toBe(false);
		await switchTo('day');
		await filterStatus('done');
		expect(card('复核')).toBeUndefined();
		await switchTo('week');
		await tagFilter('审核');
		expect(cards()).toHaveLength(1);
		expect(await tooltip('复核')).not.toContain(i18n.t('gantt.hiddenParent'));
		await switchTo('year');
		expect(document.querySelector('[data-tag-timeline]')?.textContent).toContain('发布');
		expect(document.querySelector('button[aria-label="' + i18n.t('toolbar.tagFilter.ariaLabel') + '"]')).toBeNull();
		await switchTo('gantt');
		await editWork(initial[work].replace('- [ ]', '- [x]'));
		expectAligned(5);
		expect(checkbox('复核').checked).toBe(true);
		expect(row('发布 1.7').textContent).toContain('3/3');
		await filterStatus('todo');
		expect(checkbox('复核').checked).toBe(true);
		await toggle();
		for (const type of ['day', 'week', 'month']) {
			await switchTo(type);
			expect(review().checked).toBe(true);
			expect(cards()).toHaveLength(type === 'month' ? 4 : 1);
		}
		await switchTo('year');
		await editWork(host.notes[work].replace('📅 2026-12-17', '⏳ 2026-12-15 📅 2026-12-17'));
		expect(yearCounts()).toEqual([0, 1, 1, 1, 1]);
		await editWork(host.notes[work].replace(' 📅 2026-12-17', ''));
		expect(yearCounts()).toEqual([0, 2, 1, 0, 1]);
		await editWork(host.notes[work].replace(' ⏳ 2026-12-15', ''));
		expect(yearCounts()).toEqual([0, 1, 2, 0, 1]);
		await reopen();
		expect(document.querySelectorAll('[data-task-row]')).toHaveLength(1);
		await toggle();
		expect(checkbox('编写说明').checked).toBe(true);
		await switchTo('week');
		expect(cards()).toHaveLength(1);
		expect(review().checked).toBe(true);
	});

	test('G12 事件回流前插行并改标签，连点只写一次且定位最新原行', async () => {
		const write = jest.spyOn(host.vault, 'process');
		await host.vault.modify(host.vault.getAbstractFileByPath(work), '说明\n' + initial[work].replace('#审核', '#审核 #新标签'));
		await act(async () => {
			const input = checkbox('复核');
			input.click();
			expect(input.getAttribute('aria-busy')).toBe('true');
			input.click();
			await jest.advanceTimersByTimeAsync(200);
		});
		const lines = host.notes[work].split('\n');
		expect(write).toHaveBeenCalledTimes(1);
		expect(lines[0]).toBe('说明');
		expect(lines[1].startsWith('- [x]')).toBe(true);
		expect(lines[1]).toContain('#新标签');
		expect(lines[2]).toBe(initial[work].split('\n')[1]);
		expectProgress('3/3', '2/2');
	});

	test('G12 编辑器插入完全相同的复核任务，拒绝猜测目标', async () => {
		jest.spyOn(console, 'error').mockImplementation(() => {});
		const ambiguous = initial[work].split('\n')[0] + '\n' + initial[work];
		await host.vault.modify(host.vault.getAbstractFileByPath(work), ambiguous);
		await click(checkbox('复核'));
		expect(host.notes[work]).toBe(ambiguous);
		expect(document.body.textContent).toContain(i18n.t('taskHierarchy.conflict'));
	});

	const release = '发布 1.7';
	const writing = '编写说明';
	const toggleWriting = () => click(row(writing).querySelector<HTMLElement>('[aria-expanded]')!);
	const bar = (name: string) => document.querySelector('[data-task-bar="' + row(name).getAttribute('data-task-row') + '"]');


	async function details(name: string) {
		await menu(name);
		const panel = document.querySelector('[role="menu"]')!;
		expect(panel.querySelector('button:disabled')).toBeNull();
		expect(panel.textContent).not.toContain('2026-12-');
		await click(button(i18n.t('gantt.schedule')));
		const content = document.querySelector('[data-schedule-details]')!.textContent;
		await click(button(i18n.t('common.close')));
		return content;
	}

	test('G03 取消和无排期的叶子均计入总数，菜单说明两种情况', async () => {
		await editWork(initial[work].replace('- [ ]', '- [-]') + '\n- [ ] 校稿 #发布 %%[parent:: bbbbbbbb]%%');
		expectProgress('2/4', '1/3');
		const info = await details(writing);
		expect(info).toContain(i18n.t('gantt.cancelled', { count: 1 }));
		expect(info).toContain(i18n.t('gantt.undated', { count: 1 }));
		expectAligned(5);
	});

	test('G04 先收内层再收外层，重开后逐层展开，左右行保持对齐', async () => {
		await toggleWriting();
		expectAligned(3);
		await toggle();
		expectAligned(1);
		await reopen();
		expectAligned(1);
		expect(row(release).textContent).toContain('2/3');
		expect(bar(release)!.querySelector('rect')!.getAttribute('width')).toBe('200');
		await toggle();
		expectAligned(3);
		expect(row(writing).querySelector('[aria-expanded="false"]')).not.toBeNull();
		expect(checkbox('打包').checked).toBe(true);
		await toggleWriting();
		expectAligned(5);
		expectProgress('2/3', '1/2');
		expect(host.notes).toEqual(initial);
	});

	function traceJump() {
		const setCursor = jest.fn();
		const leaf = { view: { file: host.vault.getAbstractFileByPath(plan), editor: { setCursor } } };
		Object.assign(host.app, { workspace: {
			getLeavesOfType: () => [leaf], setActiveLeaf: () => {}, revealLeaf: () => {},
		} });
		return setCursor;
	}

	test('G05 / G14 只筛审核时 D 升顶，换隐藏父项后更新跳转，清筛选恢复折叠', async () => {
		const cursor = traceJump();
		await toggle();
		await tagFilter('审核');
		for (const [name, line] of [[writing, 1], [release, 0]] as const) {
			if (line === 0) await editWork(initial[work].replace('bbbbbbbb', 'aaaaaaaa'));
			expectAligned(1);
			expect(row('复核').getElementsByClassName(GanttClasses.elements.guide)).toHaveLength(0);
			const text = await details('复核');
			await menu('复核');
			expect(text).toContain(i18n.t('gantt.hiddenParent'));
			expect(text).toContain(name);
			await click(button(i18n.t('taskHierarchy.openParent')));
			expect(cursor).toHaveBeenLastCalledWith({ line, ch: 0 });
		}
		await tagFilter('审核');
		expectAligned(1);
		expect(row(release).querySelector('[aria-expanded="false"]')).not.toBeNull();
	});

	test('G06 只筛总览，保留完整进度和摘要，清筛选后仍可折叠', async () => {
		await tagFilter('总览');
		expectAligned(1);
		expect(row(release).querySelector('[aria-expanded]')).toBeNull();
		expect(row(release).textContent).toContain('2/3');
		expect(bar(release)!.querySelector('rect')!.getAttribute('height')).toBe('8');
		expect(await details(release)).toContain(i18n.t('gantt.filtered', { count: 2 }));
		await tagFilter('总览');
		expectAligned(5);
		await toggle();
		expectAligned(1);
		await toggle();
		expectAligned(5);
	});

	test('TSK-002 拖动带 [a] 的独立任务，重扫后符号、条色和待办筛选不变', async () => {
		await editWork('- [a] #发布 复核 🛫 2026-12-16 📅 2026-12-17');
		await filterStatus('todo');
		const shape = () => bar('复核')!.querySelector('.' + GanttClasses.elements.taskBar)!;
		const color = shape().getAttribute('fill');
		expect(color).toBeTruthy();
		expect(checkbox('复核').checked).toBe(false);
		await act(async () => {
			shape().dispatchEvent(new MouseEvent('pointerdown', { clientX: 100 }));
			document.dispatchEvent(new MouseEvent('pointermove', { clientX: 140 }));
			document.dispatchEvent(new MouseEvent('pointerup', { clientX: 140 }));
			await jest.advanceTimersByTimeAsync(200);
		});
		expect(host.notes[work]).toBe('- [a] #发布 复核 🛫 2026-12-17 📅 2026-12-18');
		expect(host.notes[plan]).toBe(initial[plan]);
		await reopen();
		expect(checkbox('复核').checked).toBe(false);
		expect(shape().getAttribute('fill')).toBe(color);
		expect(await details('复核')).toContain('2026-12-18');
		await switchTo('day');
		await filterStatus('todo');
		expect(review().checked).toBe(false);
		expect(await tooltip('复核')).toContain('2026-12-18');
	});

	describe('TSK-065 自定义状态设置', () => {
		let parsedStatus: string | undefined;

		beforeEach(async () => {
			plugin.settings.taskStatuses = [
				...DEFAULT_SETTINGS.taskStatuses,
				{ ...DEFAULT_SETTINGS.taskStatuses[0], key: 'review', symbol: 'a', name: 'Review', isDefault: false },
			];
			await editWork('- [a] 复核 📅 2026-12-17');
			const [task] = cache.getTasksByFilePath(work);
			expect(task.checkboxSymbol).toBe('a');
			parsedStatus = task.status;
		});

		test('已配置的 a 应映射到 review，改期重扫和配置更新后仍按设置筛选', async () => {
			expect(parsedStatus).toBe('review');
			await filterStatus('todo');
			expect(document.body.textContent).not.toContain('复核');
			await filterStatus('todo');
			await act(async () => {
				const [task] = cache.getTasksByFilePath(work);
				const updated = await updateTaskProperties(host.app, task, { dueDate: new Date(2026, 11, 18) }, ['tasks']);
				expect(updated.status).toBe('review');
				await jest.advanceTimersByTimeAsync(200);
				await cache.initialize('');
			});
			expect(host.notes[work]).toBe('- [a] 复核 📅 2026-12-18');
			expect(cache.getTasksByFilePath(work)[0].status).toBe('review');
			plugin.settings.taskStatuses = DEFAULT_SETTINGS.taskStatuses;
			await act(async () => { await cache.updateSettings('', ['tasks', 'dataview']); });
			expect(cache.getTasksByFilePath(work)[0].status).toBe('todo');
		});
	});

	test('G07 拖动草稿左端到 13 日，仅改变其开始日，两级推导起点同步移动', async () => {
		const before = initial[plan].replace(' 🛫 2026-12-14', '');
		await editNote(plan, before);
		const handle = bar('草稿')!.querySelector('.' + GanttClasses.elements.handleLeft)!;
		await act(async () => {
			handle.dispatchEvent(new MouseEvent('pointerdown', { clientX: 100 }));
			document.dispatchEvent(new MouseEvent('pointermove', { clientX: 60 }));
			document.dispatchEvent(new MouseEvent('pointerup', { clientX: 60 }));
			await jest.advanceTimersByTimeAsync(200);
		});
		expect(host.notes[work]).toBe(initial[work]);
		expect(host.notes[plan]).toBe(before.replace('🛫 2026-12-14', '🛫 2026-12-13'));
		for (const [name, end] of [[writing, '16'], [release, '18']]) {
			const info = await details(name);
			expect(info).toContain('2026-12-13');
			expect(info).toContain('2026-12-' + end);
			expect(bar(name)!.querySelector('[data-endpoint="start"]')!.getAttribute('fill')).toBe('none');
		}
		expect(bar(writing)!.querySelector('[data-endpoint="end"]')!.getAttribute('fill')).toBe('none');
	});

	test('G08 叶子无日期时，祖先仍覆盖中间层显式排期', async () => {
		await editNote(plan, initial[plan].replace(' 🛫 2026-12-14 📅 2026-12-15', ''));
		await editWork(initial[work].replace(' 🛫 2026-12-16 📅 2026-12-17', '').replace(' 🛫 2026-12-18 📅 2026-12-18', ''));
		expect(bar(release)!.querySelector('rect')!.getAttribute('width')).toBe('120');
		expectAligned(2);
		await toggle();
		expectAligned(1);
		await toggle();
		expectAligned(2);
		expectProgress('2/3', '1/2');
	});

	test('G08 父项日期冲突时右侧留空，以下任务条不串行', async () => {
		await editNote(plan, initial[plan].replace('[tid:: aaaaaaaa]%%', '[tid:: aaaaaaaa]%% 🛫 2026-12-19 📅 2026-12-18'));
		expect(row(release).textContent).toContain(i18n.t('gantt.conflict'));
		expect(bar(release)).toBeNull();
		expect(await details(release)).toContain('2026-12-18');
		expectAligned(5, 4);
		expect(checkbox('复核').checked).toBe(false);
	});

	async function visibleGantt() {
		const result = [];
		for (const item of visibleRows()) {
			const name = item.getElementsByClassName(GanttClasses.elements.taskTitle)[0].textContent;
			const rect = bar(name)?.querySelector('rect');
			result.push({
				name, checked: checkbox(name).checked, progress: item.getElementsByClassName(GanttClasses.elements.progressBadge)[0]?.textContent,
				expanded: item.querySelector('[aria-expanded]')?.getAttribute('aria-expanded'),
				guides: Array.from(item.getElementsByClassName(GanttClasses.elements.guide), guide => guide.className),
				position: ['x', 'y', 'width', 'height'].map(attr => rect?.getAttribute(attr)),
				details: await details(name),
			});
		}
		return result;
	}

	// This scenario remounts the entire workspace after each of six edits.
	test('G14 换父、改名、排序、折叠、展开后，逐步比对增量与全量重扫，再勾选改名项', async () => {
		const changeSort = async () => {
			await click(queryButton('[data-query-panel-toggle=sort]'));
			await click(queryButton('[data-query-rule=dueDate] [data-query-action=reverse]'));
			await click(queryButton('[data-query-action=done]'));
		};
		// E 获得标识后，将 D 从 B 移到同级的 E，再通过表单改挂 A。
		const moveAtSameDepth = () => editWork(initial[work]
			.replace('打包', '打包 %%[tid:: eeeeeeee]%%')
			.replace('bbbbbbbb', 'eeeeeeee'));
		for (const change of [moveAtSameDepth, reparent, () => editWork(host.notes[work].replace('复核', '审校')), changeSort, toggle, toggle]) {
			await change();
			const incremental = await visibleGantt();
			await reopen();
			expect(await visibleGantt()).toEqual(incremental);
		}
		await click(checkbox('审校'));
		expectProgress('3/3', '1/1');
		expect(host.notes[work].startsWith('- [x]')).toBe(true);
		expect(host.notes[work].split('\n')[1]).toEqual(initial[work].split('\n')[1].replace('打包', '打包 %%[tid:: eeeeeeee]%%'));
	}, 15_000);

	test('G15 快速开合以末次为准，关闭层级后平铺，重新开启保留折叠，笔记不变', async () => {
		for (let index = 0; index < 3; index++) {
			await act(async () => { row(release).querySelector<HTMLElement>('[aria-expanded]')!.click(); });
		}
		await reopen();
		expectAligned(1);
		await act(async () => {
			plugin.settings.enableTaskHierarchy = false;
			view.refreshSettings();
		});
		expectAligned(4);
		expect(document.querySelector('[data-task-row] [aria-expanded]')).toBeNull();
		await menu(writing);
		expect(button(i18n.t('taskHierarchy.addChild'))).toBeUndefined();
		expect(button(i18n.t('gantt.locate'))).toBeDefined();
		await act(async () => {
			document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});
		expect(document.querySelector('[data-choice-menu=gantt]')).toBeNull();
		expect(bar(writing)!.querySelector('rect')!.getAttribute('height')).toBe('24');
		await act(async () => {
			plugin.settings.enableTaskHierarchy = true;
			view.refreshSettings();
		});
		expectAligned(1);
		await toggle();
		expectAligned(5);
		expectProgress('2/3', '1/2');
		expect(host.notes).toEqual(initial);
	});

	test('工具栏查找折叠内的孙任务，定位且不修改笔记', async () => {
		await toggleWriting();
		await toggle();
		await click(document.querySelector<HTMLElement>('button[aria-label="' + i18n.t('gantt.search') + '"]')!);
		const choice = Array.from(document.querySelectorAll<HTMLElement>('[role=option]')).find(el => el.textContent?.includes('复核'));
		await click(choice!);
		expectAligned(5);
		expect(row('复核').contains(document.activeElement)).toBe(true);
		expect(host.notes).toEqual(initial);
	});

	test('树形列表：序号列固定不缩进，名称按级缩进，树线连接父子，分支进度在名称格', async () => {
		plugin.settings.taskViewDateRangeMode = 'all';
		await switchTo('task');
		const entries = Array.from(document.getElementsByClassName(TreeClasses.entry));
		expect(entries.length).toBeGreaterThan(2);
		expect(document.getElementsByClassName(TreeClasses.line).length).toBeGreaterThan(0);
		// 序号在最外层列，每行连续编号，位于缩进内容之外
		const leading = (entry: Element) => entry.getElementsByClassName(TreeClasses.leading)[0];
		const numbers = entries.map((entry) => leading(entry).textContent?.trim());
		expect(numbers).toEqual(entries.map((_, i) => String(i + 1)));
		for (const entry of entries) {
			const content = entry.getElementsByClassName(TreeClasses.content)[0];
			expect(leading(entry).nextElementSibling).toBe(content);
			expect(entry.getElementsByClassName(TreeClasses.slot)).toHaveLength(1);
			for (const arrow of entry.getElementsByClassName(TreeClasses.arrow)) expect(arrow.parentElement).toBe(entry.getElementsByClassName(TreeClasses.slot)[0]);
			// 树线直接放在行容器内，跨过行内边距连续绘制，也不进入箭头槽位
			const lines = Array.from(entry.getElementsByClassName(TreeClasses.line));
			for (const line of lines) expect(line.parentElement).toBe(entry);
			expect(lines.length > 0).toBe(Number((entry as HTMLElement).style.getPropertyValue('--tree-depth')) > 0);
		}
		// 分支进度显示在父项名称格内、描述之后
		const parent = entries.find((e) => e.hasAttribute('data-parent') && e.textContent?.includes('发布 1.7'))!;
		const progress = parent.querySelector('[data-table-title] .' + TaskCardClasses.elements.progress)!;
		expect(progress.textContent).toBe('2/3');
		expect(parent.querySelector('.gc-task-card__text')!.compareDocumentPosition(progress) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(document.querySelector('.gc-tree-info')).toBeNull();
		expect(parent.querySelector('.gc-tree-info')).toBeNull();
		// 侧栏：没有序号列，进度同样进入卡片而不是任务下方
		const sidebar = new GCSidebarView({} as WorkspaceLeaf, plugin);
		sidebar.contentEl = document.body.createDiv();
		try {
			await act(() => sidebar.onOpen());
			const tab = Array.from(sidebar.contentEl.querySelectorAll('span')).find((el) =>
				el.textContent?.includes(i18n.t('sidebar.tabTitles.taskList')))!;
			await click(tab);
			const side = Array.from(sidebar.contentEl.getElementsByClassName(TreeClasses.entry));
			expect(side.every((e) => e.getElementsByClassName(TreeClasses.content)[0].parentElement === e)).toBe(true);
			expect(sidebar.contentEl.getElementsByClassName(TreeClasses.line).length).toBeGreaterThan(0);
			expect(sidebar.contentEl.querySelector('.gc-tree-info')).toBeNull();
			const sideParent = side.find((e) => e.textContent?.includes('发布 1.7'))!;
			expect(sideParent.querySelector('.' + TaskCardClasses.elements.progress)?.textContent).toBe('2/3');
			expect(sideParent.querySelector('.gc-task-card [aria-label], [title]')).toBeNull();
		} finally {
			await act(() => sidebar.onClose());
		}
	});

	test('父子关系异常和搜索提示显示在任务卡片内，隐藏项可展开且不触发卡片跳转', async () => {
		plugin.settings.taskViewDateRangeMode = 'all';
		await editWork([
			initial[work],
			'- [ ] 失联任务 %%[parent:: gone]%% 📅 2026-12-17',
			'- [ ] 检索父项 %%[tid:: zzzzzzzz]%% 📅 2026-12-17',
			'- [ ] 检索子项甲 %%[parent:: zzzzzzzz]%% 📅 2026-12-16',
			'- [ ] 检索子项乙 %%[parent:: zzzzzzzz]%% 📅 2026-12-18',
		].join('\n'));
		await switchTo('task');
		const orphan = cards().find((el) => el.textContent?.includes('失联任务'))!;
		expect(orphan).toBeDefined();
		const warning = orphan.querySelector('.gc-task-card__relation-warning');
		expect(warning).not.toBeNull();
		expect(warning?.hasAttribute('title')).toBe(false);
		const warningName = warning?.querySelector('[role=img]')?.getAttribute('aria-labelledby');
		expect(document.getElementById(warningName!)?.textContent).toBe(i18n.t('views.listMode.relationWarning'));
		expect(document.querySelector('.gc-tree-info')).toBeNull();
		expect(orphan.parentElement?.querySelector('.gc-tree-info')).toBeNull();

		const sidebar = new GCSidebarView({} as WorkspaceLeaf, plugin);
		sidebar.contentEl = document.body.createDiv();
		const leaf = { view: { file: host.vault.getAbstractFileByPath(work) }, openFile: jest.fn().mockResolvedValue(undefined) };
		Object.assign(host.app, { workspace: { getLeavesOfType: () => [], getLeaf: () => leaf, revealLeaf: jest.fn(), setActiveLeaf: jest.fn() } });
		const sideCards = () => Array.from(sidebar.contentEl.getElementsByClassName(TaskCardClasses.block));
		const search = (value: string) => act(async () => {
			const input = sidebar.contentEl.querySelector<HTMLInputElement>('input[placeholder="' + i18n.t('sidebar.taskList.searchPlaceholder') + '"]')!;
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
			input.dispatchEvent(new Event('input', { bubbles: true }));
			await jest.advanceTimersByTimeAsync(350);
		});
		try {
			await act(() => sidebar.onOpen());
			const tab = Array.from(sidebar.contentEl.querySelectorAll('span')).find((el) =>
				el.textContent?.includes(i18n.t('sidebar.tabTitles.taskList')))!;
			await click(tab);
			// 侧栏 showWarning=false 仍显示结构关系异常，且提示位于卡片内部
			const sideOrphan = sideCards().find((el) => el.textContent?.includes('失联任务'))!;
			expect(sideOrphan).toBeDefined();
			expect(sideOrphan.querySelector('.gc-task-card__relation-warning')).not.toBeNull();
			expect(sidebar.contentEl.querySelector('.gc-tree-info')).toBeNull();

			// 描述命中在卡片内高亮；按文件名命中不展示来源文件名
			await search('失联');
			const hitCard = sideCards().find((el) => el.textContent?.includes('失联任务'))!;
			expect(hitCard.querySelector('.gc-task-card__search-hit')?.textContent).toBe('失联');
			expect(hitCard.closest('.' + TreeClasses.entry)?.querySelector('.gc-tree-info')).toBeNull();
			await search('work.md');
			const fileHit = sideCards().find((el) => el.textContent?.includes('复核'))!;
			expect(fileHit).toBeDefined();
			expect(fileHit.textContent).not.toContain('work.md');
			expect(fileHit.querySelector('.gc-task-card__search-hit')).toBeNull();

			// 搜索父项时，隐藏子任务的查看按钮在卡片内，点击只展开分支而不触发卡片跳转
			await search('检索父项');
			const parentCard = sideCards().find((el) => el.textContent?.includes('检索父项'))!;
			expect(parentCard).toBeDefined();
			expect(sideCards().some((el) => el.textContent?.includes('检索子项甲'))).toBe(false);
			const reveal = parentCard.querySelector<HTMLButtonElement>('.gc-task-card__reveal')!;
			expect(reveal).not.toBeNull();
			expect(reveal.textContent).toBe('+2');
			expect(document.getElementById(reveal.getAttribute('aria-labelledby')!)?.textContent)
				.toBe(i18n.t('views.listMode.showHidden', { count: 2 }));
			expect(parentCard.closest('.' + TreeClasses.entry)?.querySelector('.gc-tree-info')).toBeNull();
			await act(async () => { reveal.click(); await jest.advanceTimersByTimeAsync(200); });
			expect(sideCards().some((el) => el.textContent?.includes('检索子项甲'))).toBe(true);
			expect(sideCards().some((el) => el.textContent?.includes('检索子项乙'))).toBe(true);
			expect(leaf.openFile).not.toHaveBeenCalled();
		} finally {
			await act(() => sidebar.onClose());
		}
	});

	test('树形列表把树线对齐父项，并在多层嵌套保留祖先延续线，末项收线', async () => {
		plugin.settings.taskViewDateRangeMode = 'week';
		act(() => useCalendarStore.getState().setStatusFilter('task', { selectedStatuses: [] }));
		await switchTo('task');
		const entries = Array.from(document.getElementsByClassName(TreeClasses.entry));
		const entryFor = (text: string) => entries.find((entry) => entry.textContent?.includes(text))!;
		const lines = (entry: Element) => Array.from(entry.getElementsByClassName(TreeClasses.line)) as HTMLElement[];
		const depths = (entry: Element) => lines(entry).map((line) => Number(line.dataset.lineDepth));

		for (const entry of entries) {
			const depth = Number((entry as HTMLElement).style.getPropertyValue('--tree-depth'));
			if (depth === 0) {
				expect(lines(entry)).toHaveLength(0);
				continue;
			}
			// 每个子项都画出当前父项连接线，并在祖先仍有后续兄弟时延续外层树线
			const rowLines = lines(entry);
			expect(rowLines.length).toBeGreaterThan(0);
			expect(depths(entry).at(-1)).toBe(depth - 1);
			for (const [index, line] of rowLines.entries()) {
				expect(line.getAttribute('aria-hidden')).toBe('true');
				expect(line.style.getPropertyValue('--tree-line-depth')).toBe(line.dataset.lineDepth);
				const current = index === rowLines.length - 1;
				expect(line.hasAttribute('data-current')).toBe(current);
				expect(line.hasAttribute('data-continuation')).toBe(!current);
				if (!current) {
					expect(line.hasAttribute('data-last')).toBe(false);
					expect(line.hasAttribute('data-leaf')).toBe(false);
				}
			}
		}

		expect(lines(entryFor('发布 1.7'))).toHaveLength(0);

		const writing = lines(entryFor('编写说明'));
		expect(writing.map((line) => Number(line.dataset.lineDepth))).toEqual([0]);
		expect(writing[0].dataset.last).toBe('false');
		expect(writing[0].hasAttribute('data-leaf')).toBe(false);

		const draft = lines(entryFor('草稿'));
		expect(draft.map((line) => Number(line.dataset.lineDepth))).toEqual([0, 1]);
		expect(draft[0].dataset.continuation).toBe('true');
		expect(draft[1].dataset.current).toBe('true');
		expect(draft[1].dataset.last).toBe('false');
		expect(draft[1].dataset.leaf).toBe('true');

		const review = lines(entryFor('复核'));
		expect(review.map((line) => Number(line.dataset.lineDepth))).toEqual([0, 1]);
		expect(review[0].dataset.continuation).toBe('true');
		expect(review[1].dataset.last).toBe('true');
		expect(review[1].dataset.leaf).toBe('true');

		const pack = lines(entryFor('打包'));
		expect(pack.map((line) => Number(line.dataset.lineDepth))).toEqual([0]);
		expect(pack[0].dataset.last).toBe('true');
		expect(pack[0].dataset.leaf).toBe('true');
	});

	test('树形几何规则共用缩进和连接线终点，序号列固定宽度且不再区分叶线宽度', () => {
		const css = readFileSync('src/styles/base.css', 'utf8') + readFileSync('src/styles/views/task-table.css', 'utf8');
		const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
		const rules = Array.from(cssWithoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)).map((match) => ({
			selector: match[1].trim(),
			body: match[2].replace(/\s+/g, ' ').replace(/:\s+/g, ':').trim(),
		}));
		const body = (selector: string) => {
			const rule = rules.find((candidate) => candidate.selector === selector);
			expect(rule).toBeDefined();
			return rule!.body;
		};

		expect(body('[data-table-frame]')).toContain('--table-number:44px');
		expect(body('[data-task-table].gc-tree-task')).toContain('--tree-leading:var(--table-number)');
		expect(body('.gc-tree-leading')).toContain('flex:0 0 var(--tree-leading, 0px)');
		expect(body('.gc-tree-leading')).toContain('width:var(--tree-leading, 0px)');
		expect(body('.gc-tree-leading')).toContain('min-width:var(--tree-leading, 0px)');
		expect(body('.gc-tree-entry')).toContain('--tree-indent:calc(var(--tree-depth) * var(--gc-step))');
		expect(body('.gc-tree-entry')).toContain('--tree-card-left:calc(var(--tree-leading, 0px) + var(--tree-indent) + var(--gc-slot))');
		expect(body('.gc-tree-content')).toContain('padding-inline-start:var(--tree-indent)');
		expect(body('.gc-tree-line')).toContain('width:calc(var(--tree-card-left) - var(--tree-line-left))');
		expect(body('.gc-tree-line')).toContain('box-sizing:border-box');
		expect(body('.gc-tree-line[data-continuation]')).toContain('width:1px');
		expect(body('.gc-tree-line[data-continuation]::after')).toContain('content:none');
		expect(css).not.toContain('.gc-tree-line[data-leaf=true]');
		expect(body('.gc-tree-mobile .gc-tree-entry')).toContain('--tree-card-left:var(--tree-indent)');
	});

	test('任务树保留跨文件祖先上下文，切换平铺与视图不丢独立折叠状态', async () => {
		plugin.settings.taskViewDateRangeMode = 'all';
		await switchTo('task');
		const branch = () => document.querySelector<HTMLElement>('.gc-tree-task .gc-tree-arrow')!;
		const contextButton = document.querySelector('.gc-tree-context')!;
		expect(contextButton.textContent).toContain('编写说明');
		expect(contextButton.parentElement?.classList.contains('gc-tree-context-row')).toBe(true);
		expect(contextButton.parentElement?.querySelector('.gc-tree-status')?.textContent).toContain('1/2');
		expect(contextButton.querySelector('.gc-tree-status')).toBeNull();
		expect(document.querySelector('.gc-tree-task')?.textContent).toContain('2/3');
		const crossFileChild = Array.from(document.getElementsByClassName(TreeClasses.entry)).find((entry) =>
			entry.textContent?.includes('复核'))!;
		expect(crossFileChild.querySelector('.gc-tree-info')).toBeNull();
		expect(crossFileChild.querySelector('[title="' + work + '"]')).toBeNull();
		expect(card('复核')).toBeDefined();
		await click(branch());
		expect(card('复核')).toBeUndefined();
		expect(useCalendarStore.getState().listPrefs.task.collapsed).toEqual(['aaaaaaaa']);
		await chooseMode('flat');
		expect(card('复核')).toBeDefined();
		await chooseMode('tree');
		await switchTo('gantt');
		expectAligned(5);
		await switchTo('task');
		expect(card('复核')).toBeUndefined();
		await click(branch());
		expect(card('复核')).toBeDefined();
		expect(host.notes).toEqual(initial);
	});

	test.each(['day', 'week', 'month', 'task'])('%s 通过快捷选择器改挂，无需完整编辑表单', async type => {
		if (type === 'task') plugin.settings.taskViewDateRangeMode = 'all';
		await switchTo(type);
		if (type === 'task') {
			await click(card('复核')!.querySelector<HTMLElement>('.' + TaskCardClasses.elements.relationships)!);
			await openGroupIfHidden('taskHierarchy.changeParent');
			await click(button(i18n.t('taskHierarchy.changeParent')));
		} else {
			await cardAction('taskHierarchy.changeParent');
		}
		expect(document.querySelector('textarea')).toBeNull();
		const parent = Array.from(document.querySelectorAll<HTMLElement>('[role=option]')).find(el => el.textContent?.includes(release));
		await click(parent!);
		await click(button(i18n.t('common.save')));
		expect(host.notes[work].split('\n')[0]).toContain('[parent:: aaaaaaaa]');
		await switchTo('gantt');
		expectProgress('2/3', '1/1');
	});

	test('两端越界时摘要向两侧延展，计划不写回，回撤后复原', async () => {
		const before = host.notes[plan];
		await editWork(initial[work].replace('12-16', '12-10').replace('12-17', '12-22'));
		expect(bar(writing)!.querySelector('rect')!.getAttribute('width')).toBe('520');
		expect(bar(writing)!.querySelectorAll('[data-plan]')).toHaveLength(0);
		const info = await details(writing);
		expect(info).toContain(i18n.t('gantt.planStart', { date: '2026-12-14' }));
		expect(info).toContain(i18n.t('gantt.planEnd', { date: '2026-12-16' }));
		expect(bar(release)!.querySelector('rect')!.getAttribute('width')).toBe('520');
		expect(host.notes[plan]).toBe(before);
		await editWork(initial[work].replace('12-17', '12-16'));
		expect(bar(writing)!.querySelectorAll('[data-plan]')).toHaveLength(0);
		expect(bar(writing)!.querySelector('rect')!.getAttribute('width')).toBe('120');
		expect(host.notes[plan]).toBe(before);
	});

	test('父项 18 日截止，子项提前、持平、推迟和回撤后右端均覆盖较晚的截止日', async () => {
		const planText = initial[plan].replace('📅 2026-12-16', '📅 2026-12-18');
		await editNote(plan, planText);
		for (const [childEnd, expectedEnd] of [[16, 18], [18, 18], [20, 20], [16, 18]]) {
			await editWork(initial[work].replace('12-17', '12-' + childEnd));
			const parent = bar(writing)!;
			const rect = parent.querySelector('rect')!;
			const reference = bar('打包')!.querySelector('rect')!;
			const endOf18 = Number(reference.getAttribute('x')) + Number(reference.getAttribute('width'));
			expect(Number(rect.getAttribute('x')) + Number(rect.getAttribute('width'))).toBe(endOf18 + (expectedEnd - 18) * 40);
			expect(parent.querySelector('[data-plan]')).toBeNull();
			expect(parent.querySelector('[data-endpoint="end"]')!.getAttribute('fill') === 'none').toBe(childEnd > 18);
			expect(host.notes[plan]).toBe(planText);
		}
	});

	test('分隔条拖动和键盘调整后切换视图仍保持偏好', async () => {
		// 挂载装置跳过插件 onload，此处桥接由 ganttSettings 单独验证的设置订阅。
		const unsubscribe = useCalendarStore.subscribe(state => { plugin.settings.ganttColumnWidth = state.ganttColumnWidth; });
		try {
			const separator = () => document.querySelector<HTMLElement>('[role="separator"]')!;
			separator().dispatchEvent(new MouseEvent('pointerdown'));
			document.dispatchEvent(new MouseEvent('pointermove', { clientX: 368 }));
			document.dispatchEvent(new MouseEvent('pointerup'));
			expect(separator().getAttribute('aria-valuenow')).toBe('368');
			separator().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
			await switchTo('day');
			await switchTo('gantt');
			expect(separator().getAttribute('aria-valuenow')).toBe('356');
			expect(host.notes).toEqual(initial);
		} finally {
			unsubscribe();
		}
	});
});

test('两个常驻侧栏页面复用实时配色，任务和滚动容器不重新挂载', async () => {
	await mount();
	const sidebar = new GCSidebarView({} as WorkspaceLeaf, plugin);
	sidebar.contentEl = document.body.createDiv();
	try {
		await act(() => sidebar.onOpen());
		const tabs = sidebar.contentEl.getElementsByClassName(SidebarClasses.elements.tabBtn);
		await click(tabs[0] as HTMLElement);
		const cards = Array.from(sidebar.contentEl.getElementsByClassName(TaskCardClasses.block))
			.filter(el => el.textContent?.includes('复核')) as HTMLElement[];
		expect(cards).toHaveLength(2);
		const variable = cards[0].style.getPropertyValue('--task-bg-color').slice(4,-1);
		plugin.settings.taskStatuses = plugin.settings.taskStatuses.map(status => status.key === 'todo'
			? { ...status, lightColors: { backgroundColor: '#989898', textColor: '#111111' } } : status);
		refreshTaskPalette(plugin.settings);
		expect(document.body.style.getPropertyValue(variable)).toBe('#989898');
		await click(tabs[1] as HTMLElement);
		for (const card of cards) {
			expect(card.isConnected).toBe(true);
			expect(card.style.getPropertyValue('--task-bg-color')).toBe('var(' + variable + ')');
		}
		expect(cards[0].querySelector('input')).not.toBeNull();
		plugin.settings.sidebarShowCheckbox = false;
		act(() => sidebar.refreshSettings());
		for (const card of cards) expect(card.querySelector('input')).toBeNull();
		expect(host.notes[work]).toBe(initial[work]);
	} finally {
		await act(() => sidebar.onClose());
	}
});
