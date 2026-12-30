/** @jest-environment jsdom */

import { parseTasksFromListItems } from '../src/tasks/taskParser/main';
import { assignStableIds } from '../src/data-layer/taskIdentity';
import { createCalendarStore } from '../src/ui/store/calendarStore';
import { TaskDataAdapter } from '../src/gantt/adapters/taskDataAdapter';
import { orderTasksWithHierarchy } from '../src/gantt/adapters/hierarchyOrder';
import { makeGanttTasks, mountGantt } from './harness/ganttHarness';
import { GanttClasses } from '../src/utils/bem';
import { TooltipManager } from '../src/utils/tooltipManager';
import { initializeI18n } from '../src/i18n/i18n';
import type { GanttChartTask } from '../src/gantt/types';

beforeAll(() => initializeI18n('zh'));

const [A, B] = makeGanttTasks(2);
const parent = {
	...A, name: '发布 1.7', tid: 'a', completed: false, progress: 100, isAggregate: true,
	childProgress: { done: 1, total: 1 }, hasChildren: true
};
const child = { ...B, parentId: parent.id, completed: true, progress: 100, level: 1, treeLines: [false] };
const row = (task: GanttChartTask) => document.querySelector<SVGGElement>(`[data-task-row="${task.id}"]`)!;
const check = (task: GanttChartTask) => row(task).querySelector('input')!;

it('普通任务条在最低和低优先级间切换时颜色有别', () => {
	const mounted = mountGantt([{ ...A, progress: 0, priority: 'lowest' }]);
	const fill = () => mounted.container.querySelector('[data-task-bar] rect')!.getAttribute('fill');
	try {
		expect(fill()).toContain('--priority-lowest-color');
		mounted.renderer.updateTasks([{ ...A, progress: 0, priority: 'low' }]);
		expect(fill()).toContain('--priority-low-color');
	} finally {
		mounted.dispose();
	}
});

it('分支已满时父行仍待验收，提交中只锁定自身，拒写恢复待办且可重试', async () => {
	const writes: string[] = [];
	let rejectWrite!: () => void;
	const config = {
		view_mode: 'week' as const,
		on_toggle_complete: (task: GanttChartTask, done: boolean) => {
			writes.push(`${task.id}:${done}`);
			return new Promise<void>((resolve, reject) => { rejectWrite = reject; });
		}
	};
	const mounted = mountGantt([parent, child], { config });
	try {
		expect(check(parent).checked).toBe(false);
		expect(check(parent).disabled).toBe(false);
		check(parent).click();
		check(parent).click();
		expect(check(parent).getAttribute('aria-busy')).toBe('true');
		expect(check(child).disabled).toBe(false);
		expect(writes).toEqual(['s-t1:true']);
		rejectWrite();
		await Promise.resolve();
		expect(check(parent).checked).toBe(false);
		expect(check(parent).disabled).toBe(false);
		check(parent).click();
		expect(writes).toEqual(['s-t1:true', 's-t1:true']);
	} finally {
		mounted.dispose();
	}
});

it('收起后焦点留在原按钮，筛空子项仍显示分数，菜单显示最新路径和日期来源', () => {
	let details: string[] = [];
	const config = {
		on_row_menu: (_task: GanttChartTask, _anchor: HTMLElement, lines: string[]) => { details = lines; },
		on_toggle_collapse: () => mounted.renderer.updateTasks([{ ...parent, collapsed: true }]),
	};
	const mounted = mountGantt([parent, child], { config });
	try {
		const toggle = row(parent).querySelector<HTMLButtonElement>('button[aria-expanded="true"]')!;
		expect(toggle).not.toBeNull();
		toggle.focus();
		toggle.click();
		expect(row(child)).toBeNull();
		expect(document.activeElement?.getAttribute('aria-expanded')).toBe('false');
		mounted.renderer.updateTasks([{
			...parent, hasChildren: false, hiddenByFilter: 1, latestLeafEnd: '2026-09-04',
			startDerived: true, getAncestorNames: () => ['计划']
		}]);
		expect(row(parent).querySelector('[aria-expanded]')).toBeNull();
		expect(row(parent).textContent).toContain('1/1');
		row(parent).querySelector<HTMLButtonElement>('button')!.click();
		expect(details.join(' ')).toContain('计划');
		expect(details.join(' ')).toContain('来自子任务');
		expect(details.join(' ')).toContain('超出 1 天');
		expect(details.join(' ')).toContain('筛选');
	} finally {
		mounted.dispose();
	}
});

it('摘要两端逐端区分来源，日期冲突保留空行，恢复普通条与全量渲染一致', () => {
	const mixed = { ...parent, startDerived: true, endDerived: false, progress: 50, childProgress: { done: 1, total: 2 } };
	const mounted = mountGantt([mixed, child]);
	const bar = (task: GanttChartTask) => mounted.container.querySelector(`[data-task-bar="${task.id}"]`)!;
	try {
		expect(bar(parent).querySelector('rect')?.getAttribute('height')).toBe('8');
		expect(bar(parent).querySelector('[data-endpoint="start"]')?.getAttribute('fill')).toBe('none');
		expect(bar(parent).querySelector('[data-endpoint="end"]')?.getAttribute('fill')).not.toBe('none');
		const firstLeaf = bar(child);
		mounted.renderer.updateTasks([{ ...mixed, noBarReason: 'conflict', start: '', end: '' }, child]);
		expect(bar(parent)).toBeNull();
		expect(row(parent).textContent).toContain('日期冲突');
		expect(bar(child)).toBe(firstLeaf);
		expect(bar(child).querySelector('rect')?.getAttribute('y')).toBe('48');
		const next = [A, B];
		mounted.renderer.updateTasks(next);
		const fresh = mountGantt(next);
		try {
			expect(bar(parent).outerHTML).toBe(fresh.container.querySelector('[data-task-bar]')?.outerHTML);
			expect(row(parent).outerHTML).toBe(fresh.container.querySelector('[data-task-row]')?.outerHTML);
		} finally {
			fresh.dispose();
		}
	} finally {
		mounted.dispose();
	}
});

it('拖到极窄时左栏允许内滚，标题不被绘制在视口外，恢复加宽后重用已有行', () => {
	const mounted = mountGantt([parent, child]);
	try {
		const classes = GanttClasses.elements;
		const grid = mounted.container.querySelector<HTMLElement>(`.${classes.mainGrid}`)!;
		const resize = mounted.container.querySelector<HTMLElement>(`.${classes.resizer}`)!;
		jest.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 800 } as DOMRect);
		const original = check(child);
		resize.dispatchEvent(new MouseEvent('pointerdown'));
		for (const width of [100, 240, 360]) {
			document.dispatchEvent(new MouseEvent('pointermove', { clientX: width }));
			expect(Number(row(child).ownerSVGElement?.getAttribute('width'))).toBe(Math.max(width, 180));
			expect(row(child).firstElementChild?.getAttribute('width')).toBe('100%');
			expect(check(child)).toBe(original);
		}
		document.dispatchEvent(new MouseEvent('pointerup'));
	} finally {
		mounted.dispose();
	}
});

it('筛掉父项后复用原行，悬浮、定位与菜单都使用新父链和最新行号', () => {
	jest.useFakeTimers();
	Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false }) });
	const promoted = { ...B, parentHidden: true, getAncestorNames: () => ['旧分支'] };
	let opened = 0;
	let bounds: DOMRect | undefined;
	let menu: string[] = [];
	const mounted = mountGantt([promoted], { config: {
		on_click: task => { opened = task.lineNumber!; },
		on_row_menu: (_task, _anchor, details, point) => { bounds = point; menu = details; },
	} });
	try {
		const sameInput = check(B);
		mounted.renderer.updateTasks([{ ...promoted, lineNumber: 29, getAncestorNames: () => ['新分支'] }]);
		expect(check(B)).toBe(sameInput);
		const cell = row(B).querySelector<HTMLElement>(`.${GanttClasses.elements.taskContentCell}`)!;
		const title = cell.querySelector<HTMLElement>(`.${GanttClasses.elements.taskTitle}`)!;
		expect(title.closest('[title],[aria-label]')).toBeNull();
		title.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
		jest.advanceTimersByTime(500);
		expect(document.querySelector('.gc-task-tooltip--visible')).toBeTruthy();
		sameInput.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
		jest.advanceTimersByTime(500);
		expect(document.querySelector('.gc-task-tooltip--visible')).toBeNull();
		expect(document.body.textContent).not.toContain('父任务已被筛选隐藏');
		expect(document.body.textContent).not.toContain('新分支');
		cell.querySelector<HTMLElement>(`.${GanttClasses.elements.taskTitle}`)!.click();
		expect(opened).toBe(0);
		mounted.container.querySelector<SVGGElement>('[data-task-bar]')!.dispatchEvent(new MouseEvent('click'));
		expect(opened).toBe(29);
		for (const clientX of [55, 114]) {
			title.dispatchEvent(new MouseEvent('contextmenu', { bubbles:true, clientX, clientY:82 }));
			expect(bounds).toMatchObject({left:clientX,top:82,width:0});
		}
		title.dispatchEvent(new MouseEvent('contextmenu', { bubbles:true }));
		expect(bounds).toBeUndefined();
		cell.querySelector('button')!.click();
		expect(bounds).toBeUndefined();
		expect(menu).toContain('新分支');
	} finally {
		mounted.dispose();
		expect(document.querySelector('.gc-task-tooltip')).toBeNull();
		TooltipManager.reset();
		jest.useRealTimers();
	}
});

it('已完成任务拖动时实色填充和手柄随行，拒写后恢复，预览只能定位', async () => {
	const preview = { ...B, isVirtual: true };
	let jumped = '';
	const attempted: number[] = [];
	const mounted = mountGantt([A, preview], { config: {
		on_click: t => { jumped = t.id; },
		on_date_change: async task => { attempted.push(task.lineNumber!); throw new Error('拒写'); }
	} });
	try {
		mounted.renderer.updateTasks([{ ...A, lineNumber: 30 }, preview]);
		const group = mounted.container.querySelector('[data-task-bar]')!;
		const bar = group.querySelector('rect')!;
		const start = Number(bar.getAttribute('x'));
		bar.dispatchEvent(new MouseEvent('pointerdown', { clientX: 0 }));
		document.dispatchEvent(new MouseEvent('pointermove', { clientX: 50 }));
		expect(Number(bar.getAttribute('x'))).toBe(start + 50);
		expect(Number(group.querySelector(`.${GanttClasses.elements.barProgress}`)?.getAttribute('x'))).toBe(start + 50);
		document.dispatchEvent(new MouseEvent('pointerup', { clientX: 50 }));
		await Promise.resolve();
		expect(attempted).toEqual([30]);
		expect(Number(group.querySelector('rect')!.getAttribute('x'))).toBe(start);
		expect(check(preview)).toBeNull();
		row(preview).querySelector('button')!.click();
		expect(jumped).toBe(preview.id);
	} finally {
		mounted.dispose();
	}
});

it('日期在当前范围内变化只改本行和摘要，保留无关行、时间网格与键盘焦点', () => {
	const extra = { ...makeGanttTasks(3)[2], start: '2026-09-21', end: '2026-09-23' };
	const mounted = mountGantt([parent, child, extra]);
	try {
		const grid = mounted.renderer.getSvgElement();
		const unrelated = check(extra);
		unrelated.focus();
		mounted.renderer.updateTasks([{ ...parent, end: '2026-09-10' }, { ...child, end: '2026-09-10' }, extra]);
		expect(document.activeElement).toBe(unrelated);
		expect(mounted.renderer.getSvgElement()).toBe(grid);
		check(child).focus();
		mounted.renderer.updateTasks([{ ...parent, hasChildren: false }, extra]);
		expect(document.activeElement).toBe(check(parent));
	} finally {
		mounted.dispose();
	}
});

it('跨本地夏令时切换的三天分支始终覆盖三个日期格', () => {
	const crossing = { ...parent, start: '2026-10-31', end: '2026-11-02' };
	const mounted = mountGantt([crossing]);
	try {
		const summary = mounted.container.querySelector(`.${GanttClasses.elements.taskBar}`)!;
		expect(summary.getAttribute('width')).toBe('150');
		expect(summary.getAttribute('x')).toBe('100');
	} finally {
		mounted.dispose();
	}
});

it('左栏独立横滚不会吞掉时间轴滚动，快速来回滚动两侧行保持同步', () => {
	const mounted = mountGantt(makeGanttTasks(25));
	try {
		const pane = (cls: string) => mounted.container.querySelector<HTMLElement>(`.${cls}`)!;
		const list = pane(GanttClasses.elements.tasklist);
		const chart = pane(GanttClasses.elements.chart);
		const header = pane(GanttClasses.elements.header);
		list.scrollLeft = 40;
		list.scrollTop = 160;
		list.dispatchEvent(new Event('scroll'));
		expect(chart.scrollTop).toBe(160);
		expect(chart.scrollLeft).toBe(0);
		chart.scrollLeft = 315;
		chart.scrollTop = 250;
		chart.dispatchEvent(new Event('scroll'));
		expect(header.scrollLeft).toBe(315);
		expect(list.scrollLeft).toBe(40);
		expect(list.scrollTop).toBe(250);
	} finally {
		mounted.dispose();
	}
});

function nested(path: string, prefix: string[] = []) {
	return parseTasksFromListItems({ path, basename: 'note' }, [
		...prefix, '- [ ] Same', '  - [ ] Same', '    - [ ] Leaf 🛫 2026-09-01 📅 2026-09-03',
		'- [ ] Same', '  - [ ] Leaf 🛫 2026-09-01 📅 2026-09-03',
	], undefined);
}

it('anonymous Gantt toggles hide rows and bars together and retain nested folds', () => {
	const tasks = [...nested('a.md'), ...nested('b.md')];
	const store = createCalendarStore();
	store.getState().setTasks(tasks);
	const index = store.getState().hierarchy!;
	const rows = TaskDataAdapter.toGanttChartTasksHierarchical(tasks, 'startDate', 'dueDate', index);
	expect(rows).toHaveLength(10);
	const mounted = mountGantt(rows, { config: {
		on_toggle_collapse: key => {
			store.getState().toggleGanttCollapsed(key);
			const keys = new Set(store.getState().ganttSessionCollapsed);
			mounted.renderer.updateTasks(TaskDataAdapter.projectExpandedRows(rows, keys));
		},
	} });
	const toggle = (i: number) => row(rows[i]).querySelector<HTMLButtonElement>('[aria-expanded]')!.click();
	const visible = (i: number, shown: boolean) => {
		expect(Boolean(row(rows[i]))).toBe(shown);
		expect(Boolean(mounted.container.querySelector(`[data-task-bar="${rows[i].id}"]`))).toBe(shown);
	};
	try {
		toggle(1);
		visible(2, false);
		toggle(0);
		visible(1, false);
		visible(4, true);
		visible(7, true);
		toggle(0);
		visible(1, true);
		visible(2, false);
		expect(store.getState().ganttCollapsedTids).toEqual([]);
		expect(orderTasksWithHierarchy(tasks, index, {
			collapsedTids: new Set(store.getState().ganttSessionCollapsed),
		})).toHaveLength(9);
		toggle(1);
		visible(2, true);
		expect(tasks.every(t => !t.tid && !t.parentTid)).toBe(true);
	} finally {
		mounted.dispose();
	}
});

it('session folds follow shifted rows, prune replaced parents and coexist with persisted IDs', () => {
	const store = createCalendarStore();
	const state = store.getState;
	const scan = (prefix: string[]) => {
		const tasks = nested('a.md', prefix);
		tasks[0].tid = 'explicit';
		assignStableIds(state().tasks, tasks);
		state().setTasks(tasks);
		state().pruneGanttCollapsed();
		return TaskDataAdapter.toGanttChartTasksHierarchical(tasks, 'startDate', 'dueDate', state().hierarchy!);
	};
	const rows = scan([]);
	const key = rows[1].collapseKey!;
	expect(key).toBeTruthy();
	state().toggleGanttCollapsed(key);
	state().toggleGanttCollapsed('explicit');
	const shifted = scan(['note']);
	expect(shifted[1].collapseKey).toBe(key);
	expect(TaskDataAdapter.projectExpandedRows(shifted, new Set(['explicit', key]))).toHaveLength(3);
	expect(TaskDataAdapter.projectExpandedRows(shifted, new Set([key]))).toHaveLength(4);
	expect(state().ganttSessionCollapsed).toEqual([key]);
	expect(state().ganttCollapsedTids).toEqual(['explicit']);
	state().expandGanttAncestors(new Set(['explicit', key]));
	expect(state().ganttSessionCollapsed).toEqual([]);
	expect(state().ganttCollapsedTids).toEqual([]);
	state().toggleGanttCollapsed(key);
	const replaced = state().tasks.map((t, i) => i === 1 ? { ...t, description: 'Replacement' } : t);
	state().setTasks(replaced);
	state().pruneGanttCollapsed();
	expect(state().ganttSessionCollapsed).toEqual([]);
	state().toggleGanttCollapsed(key);
	state().hydrateGanttCollapsed(['explicit']);
	expect(state().ganttSessionCollapsed).toEqual([]);
});

it('a uniform shift onto the next identical parent does not swap their folds', () => {
	const tasks = assignStableIds([], nested('a.md'));
	const moved = assignStableIds(tasks, nested('a.md', ['a', 'b', 'c']));
	expect(moved.map(t => t.stableId)).toEqual(tasks.map(t => t.stableId));
});
