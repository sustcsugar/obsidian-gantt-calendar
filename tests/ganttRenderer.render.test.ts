/**
 * @jest-environment jsdom
 *
 * 甘特渲染装置的第一组行为测试
 *
 * 装置本体在 `tests/harness/`：把 Obsidian 的 DOM 全局装进 jsdom，直接挂载
 * `SvgGanttRenderer`。这里只锁三条最容易被后续重构弄坏的行为：
 * 1. 一条任务一行一条 bar；
 * 2. 增量更新只移动该动的条，其余不动；
 * 3. 销毁后容器里不留 SVG。
 */

import { mountGantt, makeGanttTasks, barX } from './harness/ganttHarness';
import { GanttClasses } from '../src/utils/bem';

describe('甘特渲染装置', () => {
	it('N 条任务渲染出 N 行任务列表与 N 条 bar', () => {
		const mounted = mountGantt(makeGanttTasks(5));
		try {
			expect(mounted.container.querySelectorAll('[data-task-row]')).toHaveLength(5);
			expect(mounted.container.querySelectorAll('[data-task-bar]')).toHaveLength(5);
		} finally {
			mounted.dispose();
		}
	});

	it('进度填充：0 < progress ≤ 100 都画且盖在主条之上，完成态填满整条，进度 0 不画', () => {
		// s-t1 进度 100、s-t2 进度 50、s-t3 进度 0。
		// 旧实现只在 <100 时画进度矩形且先于主条 append，被主条盖住永远看不见（父子关系分支修通）。
		const mounted = mountGantt(makeGanttTasks(3));
		try {
			const done = mounted.container.querySelector('[data-task-bar="s-t1"]')!;
			const inProgress = mounted.container.querySelector('[data-task-bar="s-t2"]')!;
			const none = mounted.container.querySelector('[data-task-bar="s-t3"]')!;

			// 主条 + 进度 + 左右手柄 + 左右视觉 = 6；进度 0 没有进度矩形 = 5
			expect(done.children.length).toBe(6);
			expect(inProgress.children.length).toBe(6);
			expect(none.children.length).toBe(5);

			const idx = (group: Element, cls: string) =>
				Array.from(group.children).findIndex((c) => c.classList.contains(cls));
			expect(idx(done, 'task-progress')).toBeGreaterThan(idx(done, 'task-bar'));
			expect(idx(inProgress, 'task-progress')).toBeGreaterThan(idx(inProgress, 'task-bar'));

			const widthOf = (group: Element, cls: string) =>
				Number(group.querySelector(`.${cls}`)!.getAttribute('width'));
			expect(widthOf(done, 'task-progress')).toBeCloseTo(widthOf(done, 'task-bar'), 5);
			expect(widthOf(inProgress, 'task-progress')).toBeCloseTo(widthOf(inProgress, 'task-bar') * 0.5, 5);
		} finally {
			mounted.dispose();
		}
	});

	it('增量更新只改被修改任务的坐标，其他条保持不动', () => {
		const tasks = makeGanttTasks(4);
		const mounted = mountGantt(tasks);
		try {
			const before = tasks.map((t) => barX(mounted.container, t.id));

			// 只把第 2 条整体后移两天
			const updated = tasks.map((t, i) =>
				i === 1 ? { ...t, start: '2026-09-20', end: '2026-09-22' } : t
			);
			mounted.renderer.updateTasks(updated);

			const after = tasks.map((t) => barX(mounted.container, t.id));
			expect(after[1]).not.toBe(before[1]);
			expect(after[0]).toBe(before[0]);
			expect(after[2]).toBe(before[2]);
			expect(after[3]).toBe(before[3]);
		} finally {
			mounted.dispose();
		}
	});

	it('重复全量渲染不叠加 SVG 图层', () => {
		const mounted = mountGantt(makeGanttTasks(3));
		try {
			const baseline = mounted.container.querySelectorAll('svg').length;
			expect(baseline).toBeGreaterThan(0);
			mounted.renderer.refresh(makeGanttTasks(3));
			expect(mounted.container.querySelectorAll('svg').length).toBe(baseline);
		} finally {
			mounted.dispose();
		}
	});

	it('改一条任务的代价与任务总数无关（不做逐任务全文档查询）', () => {
		const measure = (n: number): number => {
			const tasks = makeGanttTasks(n);
			const mounted = mountGantt(tasks);
			const spy = jest.spyOn(Element.prototype, 'querySelector');
			try {
				const updated = tasks.map((t, i) =>
					i === 1 ? { ...t, start: '2026-09-20', end: '2026-09-22' } : t
				);
				mounted.renderer.updateTasks(updated);
				return spy.mock.calls.length;
			} finally {
				spy.mockRestore();
				mounted.dispose();
			}
		};

		const small = measure(100);
		const large = measure(400);
		// 现状是 3N 次查询（100 行 308 次、400 行 1208 次）；
		// 有索引后应与 N 无关
		expect(large).toBe(small);
		expect(large).toBeLessThan(20);
	});

	it('删掉一条任务后，行与条同步减少（索引不留残项）', () => {
		const tasks = makeGanttTasks(4);
		const mounted = mountGantt(tasks);
		try {
			mounted.renderer.updateTasks(tasks.slice(1));
			expect(mounted.container.querySelectorAll('[data-task-row]')).toHaveLength(3);
			expect(mounted.container.querySelectorAll('[data-task-bar]')).toHaveLength(3);
			expect(mounted.container.querySelector('[data-task-bar="s-t1"]')).toBeNull();
		} finally {
			mounted.dispose();
		}
	});

	it('新增一条任务后，行与条同步增加', () => {
		const tasks = makeGanttTasks(3);
		const mounted = mountGantt(tasks);
		try {
			const extra = { ...tasks[0], id: 's-new', name: '新增', lineNumber: 99 };
			mounted.renderer.updateTasks([...tasks, extra]);
			expect(mounted.container.querySelectorAll('[data-task-bar]')).toHaveLength(4);
			expect(mounted.container.querySelector('[data-task-bar="s-new"]')).not.toBeNull();
		} finally {
			mounted.dispose();
		}
	});

	it('中间插入一条任务时，既有行与条是同一批 DOM 节点（只搬家，不重建）', () => {
		const tasks = makeGanttTasks(6);
		const mounted = mountGantt(tasks);
		try {
			const rowBefore = mounted.container.querySelector('[data-task-row="s-t5"]');
			const barBefore = mounted.container.querySelector('[data-task-bar="s-t5"]');
			const yBefore = rowBefore!.querySelector('foreignObject')!.getAttribute('y');

			// 在第 2 个位置插入一条新任务：s-t5 从索引 4 挪到索引 5
			const inserted = { ...tasks[0], id: 's-new', name: '插进来的' };
			mounted.renderer.updateTasks([tasks[0], inserted, ...tasks.slice(1)]);

			const rowAfter = mounted.container.querySelector('[data-task-row="s-t5"]');
			const barAfter = mounted.container.querySelector('[data-task-bar="s-t5"]');
			expect(rowAfter).toBe(rowBefore);
			expect(barAfter).toBe(barBefore);

			const yAfter = rowAfter!.querySelector('foreignObject')!.getAttribute('y');
			expect(Number(yAfter)).toBe(Number(yBefore) + 40);
		} finally {
			mounted.dispose();
		}
	});

	it('dispose 把容器从文档里摘掉（测试之间不互相污染）', () => {
		const mounted = mountGantt(makeGanttTasks(2));
		const container = mounted.container;
		expect(container.isConnected).toBe(true);
		mounted.dispose();
		expect(container.isConnected).toBe(false);
	});
	it('只改层级派生字段（挂父/取消父）也必须重排行结构，不能被增量 diff 吞掉', () => {
		// 用「父任务选择器」给已有任务挂父级时只改元数据：start/end/progress/name 等都不变。
		// 视图层 tasksSignature 已含层级字段会调用 updateTasks，但渲染器若只按 7 个字段 diff，
		// added/removed/modified 全空 → 缩进/箭头/徽标停留在旧状态。
		const tasks = makeGanttTasks(2);
		const mounted = mountGantt(tasks);
		try {
			const toggleOf = (id: string) =>
				mounted.container.querySelector(`[data-task-row="${id}"] .${GanttClasses.elements.collapseToggle}`);
			const childCellOf = (id: string) =>
				mounted.container.querySelector(`[data-task-row="${id}"] .${GanttClasses.modifiers.childRow}`);
			expect(toggleOf('s-t1')).toBeNull();
			expect(childCellOf('s-t2')).toBeNull();

			const linked = tasks.map((t) =>
				t.id === 's-t1'
					? { ...t, hasChildren: true, childProgress: { done: 0, total: 1 } }
					: { ...t, level: 1 }
			);
			mounted.renderer.updateTasks(linked);

			expect(toggleOf('s-t1')).not.toBeNull();
			expect(childCellOf('s-t2')).not.toBeNull();

			// 取消父子关系：层级字段回到平铺，行结构必须跟着回去
			mounted.renderer.updateTasks(tasks.map((t) => ({ ...t, level: 0 })));
			expect(toggleOf('s-t1')).toBeNull();
			expect(childCellOf('s-t2')).toBeNull();
		} finally {
			mounted.dispose();
		}
	});
});
