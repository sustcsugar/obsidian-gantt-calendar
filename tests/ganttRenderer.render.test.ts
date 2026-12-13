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

	it('进行中的任务条挂 6 个图形元素（主条 + 进度 + 左右手柄 + 左右视觉）', () => {
		// s-t2 的进度是 50，会多一条进度矩形；完成态（100）没有进度条
		const mounted = mountGantt(makeGanttTasks(2));
		try {
			const inProgress = mounted.container.querySelector('[data-task-bar="s-t2"]');
			const done = mounted.container.querySelector('[data-task-bar="s-t1"]');
			expect(inProgress!.children.length).toBe(6);
			expect(done!.children.length).toBe(5);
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
});
