/**
 * 窗口预筛等价性守卫：视图在排序前用 taskTouchesRange 裁剪候选集，
 * 必须与"全库直接建模"产出完全一致的模型（块/全天条/分段数）。
 *
 * 这是性能优化（全库排序+建模 → 窗内排序+建模）的正确性契约：
 * 只要本用例绿，预筛就只是少算了不可见任务，不改变可见结果。
 */

import {
	buildWeekTimelineModel,
	buildDayTimelineModel,
	buildMonthTimelineModel,
	taskTouchesRange,
} from '../src/ui/views/week/timelineModel';
import type { GCTask } from '../src/types';

const START = 'startDate' as const;
const END = 'dueDate' as const;

function rand(seed: number): () => number {
	let s = seed;
	return () => {
		s = (s * 1664525 + 1013904223) % 4294967296;
		return s / 4294967296;
	};
}

function makeTasks(n: number): GCTask[] {
	const r = rand(42);
	const base = new Date(2026, 5, 1);
	const tasks: GCTask[] = [];
	for (let i = 0; i < n; i++) {
		const day = new Date(base);
		day.setDate(day.getDate() + Math.floor(r() * 90) - 30);
		const shape = i % 7;
		const mk = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, (i % 4) * 15);
		const task: GCTask = {
			filePath: `f${i % 7}.md`,
			fileName: `f${i % 7}.md`,
			lineNumber: i + 1,
			content: `- [ ] 任务 ${i}`,
			description: `任务 ${i}`,
			completed: i % 4 === 0,
			priority: 'normal',
			status: 'todo',
		};

		if (shape === 0) {
			task.startDate = mk(day);
			task.dueDate = mk(day);
			task.datePrecision = { startDate: 'time', dueDate: 'time' };
		} else if (shape === 1) {
			task.startDate = new Date(day);
			task.dueDate = new Date(day);
			task.datePrecision = { startDate: 'day', dueDate: 'day' };
		} else if (shape === 2) {
			const end = new Date(day);
			end.setDate(end.getDate() + 5);
			task.startDate = new Date(day);
			task.dueDate = end;
			task.datePrecision = { startDate: 'day', dueDate: 'day' };
		} else if (shape === 3) {
			const end = new Date(day);
			end.setDate(end.getDate() + 1);
			end.setHours(3, 0, 0, 0);
			task.startDate = mk(day);
			task.startDate.setHours(22, 0, 0, 0);
			task.dueDate = end;
			task.datePrecision = { startDate: 'time', dueDate: 'time' };
		} else if (shape === 4) {
			task.scheduledDate = mk(day);
			task.datePrecision = { scheduledDate: 'time' };
		} else if (shape === 5) {
			task.dueDate = new Date(day);
			task.datePrecision = { dueDate: 'day' };
		} else {
			// 无日期任务：两个模型都应收纳为零可见项
			task.tags = ['x'];
		}
		tasks.push(task);
	}
	return tasks;
}

function ids(list: Array<{ task: GCTask }>): string[] {
	return list.map((x) => `${x.task.filePath}:${x.task.lineNumber}`).sort();
}

describe('taskTouchesRange 预筛等价性', () => {
	const tasks = makeTasks(400);

	it('周模型：预筛后与全库建模结果一致', () => {
		for (let w = 0; w < 10; w++) {
			const weekStart = new Date(2026, 4, 4 + w * 7);
			const weekEnd = new Date(weekStart);
			weekEnd.setDate(weekEnd.getDate() + 7);

			const all = buildWeekTimelineModel(tasks, weekStart, START, END);
			const candidates = tasks.filter((t) => taskTouchesRange(t, weekStart, weekEnd, START, END));
			const pruned = buildWeekTimelineModel(candidates, weekStart, START, END);

			expect(ids(pruned.allday)).toEqual(ids(all.allday));
			expect(ids(pruned.blocks)).toEqual(ids(all.blocks));
			expect(pruned.days.map((d) => d.length)).toEqual(all.days.map((d) => d.length));
		}
	});

	it('日模型：预筛后与全库建模结果一致', () => {
		for (let d = 0; d < 14; d++) {
			const day = new Date(2026, 5, 1 + d * 3);
			const dayEnd = new Date(day);
			dayEnd.setDate(dayEnd.getDate() + 1);

			const all = buildDayTimelineModel(tasks, day, START, END);
			const candidates = tasks.filter((t) => taskTouchesRange(t, day, dayEnd, START, END));
			const pruned = buildDayTimelineModel(candidates, day, START, END);

			expect(ids(pruned.allday)).toEqual(ids(all.allday));
			expect(pruned.blocks.map((d) => `${d.block.task.filePath}:${d.block.task.lineNumber}`).sort())
				.toEqual(all.blocks.map((d) => `${d.block.task.filePath}:${d.block.task.lineNumber}`).sort());
		}
	});

	it('月模型：预筛后与全库建模结果一致', () => {
		const weeks = Array.from({ length: 6 }, (_, w) => ({
			days: Array.from({ length: 7 }, (_, i) => ({ date: new Date(2026, 4, 4 + w * 7 + i) })),
		}));
		const rangeStart = new Date(2026, 4, 4);
		const rangeEnd = new Date(2026, 5, 15);

		const all = buildMonthTimelineModel(tasks, weeks, START, END);
		const candidates = tasks.filter((t) => taskTouchesRange(t, rangeStart, rangeEnd, START, END));
		const pruned = buildMonthTimelineModel(candidates, weeks, START, END);

		expect(pruned.length).toBe(all.length);
		pruned.forEach((week, i) => {
			expect(ids(week.spanBars)).toEqual(ids(all[i].spanBars));
			expect([...week.cells.keys()].sort()).toEqual([...all[i].cells.keys()].sort());
			for (const key of week.cells.keys()) {
				expect(ids((week.cells.get(key) ?? []).map((task) => ({ task })))).toEqual(
					ids((all[i].cells.get(key) ?? []).map((task) => ({ task }))),
				);
			}
		});
	});
});
