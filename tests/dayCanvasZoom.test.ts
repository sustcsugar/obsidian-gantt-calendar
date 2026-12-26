/**
 * @jest-environment jsdom
 *
 * TSK-219 接入回归：日画布按可选 hourPx 渲染并换算交互坐标。
 *
 * 守住两件事：
 * 1. 不传 hourPx 时与改动前逐像素一致 —— 周视图与宿主侧栏共用同一组件，行为不得改变；
 * 2. 传入 hourPx 后，块位置、画布高度、拖放落点与悬停换算全部按同一比例，
 *    「同一时刻」在任何缩放下对应同一像素行（R07-06 / R07-A5）。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DayTimelineCanvas } from '../src/ui/views/week/DayTimelineCanvas';
import { DayViewConfig } from '../src/components/TaskCard';
import { PluginContext } from '../src/ui/pluginContext';
import { TooltipProvider } from '../src/ui/components/TooltipProvider';
import { buildDayTimelineModel, HOUR_PX } from '../src/ui/views/week/timelineModel';
import { installObsidianDom } from './harness/obsidianDom';
import type { GCTask, IPluginContext } from '../src/types';

const DAY = new Date(2026, 11, 25);

const plugin = {
	app: { workspace: { rootSplit: {} }, vault: { getAbstractFileByPath: () => null } },
	settings: { ganttStartField: 'startDate', ganttEndField: 'dueDate', enabledTaskFormats: ['tasks'] },
	taskCache: { refreshFile: async () => {} },
} as unknown as IPluginContext;

function task(line: number, startHour: number, endHour: number): GCTask {
	return {
		filePath: 'plan.md', fileName: 'plan.md', lineNumber: line,
		content: `- [ ] Task ${line}`, description: `Task ${line}`,
		priority: 'normal', status: 'todo', completed: false, tags: [],
		startDate: new Date(2026, 11, 25, startHour, 0),
		dueDate: new Date(2026, 11, 25, endHour, 0),
		datePrecision: { startDate: 'time', dueDate: 'time' },
	};
}

let container: HTMLDivElement;
let root: Root;

async function mount(hourPx?: number) {
	// 两个互不重叠的任务：几何断言看第 1 个（09:00–10:00，DOM 中首个块），拖放用例拖第 2 个
	const tasks = [task(1, 9, 10), task(2, 11, 12)];
	const model = buildDayTimelineModel(tasks, DAY, 'startDate', 'dueDate');
	container = document.createElement('div');
	(document.body as unknown as { empty: () => void }).empty?.();
	document.body.appendChild(container);
	root = createRoot(container);
	await act(async () => {
		// 与 App.tsx 一致：画布内卡片依赖外层 TooltipProvider
		root.render(createElement(PluginContext.Provider, { value: plugin },
			createElement(TooltipProvider, null,
				createElement(DayTimelineCanvas, { day: DAY, model, config: { ...DayViewConfig, variant: 'timeline' }, tasks, refresh: () => {}, hourPx }))));
	});
	return model;
}

const canvas = () => container.querySelector<HTMLElement>('[data-day-idx="0"]')!;
const block = () => container.querySelector<HTMLElement>('.gc-day-canvas__block')!;

beforeAll(() => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
});

afterEach(async () => {
	await act(async () => root.unmount());
	container.remove();
});

describe('DayTimelineCanvas zoom', () => {
	test('without hourPx the geometry is byte-for-byte the legacy 50px/hour layout', async () => {
		await mount();
		expect(canvas().style.height).toBe(`${HOUR_PX * 24}px`);
		expect(block().style.top).toBe(`${9 * HOUR_PX}px`);
		expect(block().style.height).toBe(`${1 * HOUR_PX}px`);
	});

	test('hourPx scales the canvas height and block geometry by the same factor', async () => {
		await mount(96);
		expect(canvas().style.height).toBe(`${24 * 96}px`);
		expect(block().style.top).toBe(`${9 * 96}px`);
		expect(block().style.height).toBe(`${1 * 96}px`);
		// 每小时像素挂在画布与时间沟槽的共同父容器上，两者共用同一比例
		const body = container.querySelector<HTMLElement>('.gc-day-canvas__body')!;
		expect(body.style.getPropertyValue('--gc-tl-hour-h')).toBe(`96px`);
	});

	// 回归来源：浏览器实测发现缩放后时间刻度全部堆在顶部。变量原挂在画布上，
	// 而沟槽是画布的兄弟节点，读不到它，只能用 50px 回退值。
	test('the hour gutter scales with the canvas so labels stay aligned to the grid', async () => {
		await mount(112);
		const labels = [...container.querySelectorAll<HTMLElement>('.gc-day-canvas__time-label')];
		expect(labels).toHaveLength(24);
		// jsdom 不做布局：这里守住变量位于沟槽与画布的共同父容器（真实对齐由浏览器验收覆盖）
		const body = container.querySelector<HTMLElement>('.gc-day-canvas__body')!;
		expect(body.contains(labels[0])).toBe(true);
		expect(body.contains(canvas())).toBe(true);
		expect(body.style.getPropertyValue('--gc-tl-hour-h')).toBe(`112px`);
		expect(canvas().style.height).toBe(`${24 * 112}px`);
	});

	test('the current-time marker follows the same scale', async () => {
		jest.useFakeTimers();
		jest.setSystemTime(new Date(2026, 11, 25, 12, 0));
		try {
			await mount(96);
			const marker = container.querySelector<HTMLElement>('.gc-day-canvas__current-time');
			expect(marker).toBeTruthy();
			expect(marker!.style.top).toBe(`${12 * 96}px`);
		} finally {
			jest.useRealTimers();
		}
	});

	// R07-A5：画布端点和拖动落点在不同缩放下仍对应相同时间
	test.each([64, 96, 128, 160])('an external drop at the 10:00 pixel row lands on 10:00 at %i px/hour', async (hourPx) => {
		await mount(hourPx);
		const rect = { top: 100, left: 0, width: 400, height: 24 * hourPx, right: 400, bottom: 100 + 24 * hourPx, x: 0, y: 100, toJSON: () => ({}) };
		canvas().getBoundingClientRect = () => rect;
		const persist = jest.spyOn(require('../src/tasks/taskUpdater'), 'updateTaskProperties').mockResolvedValue(undefined);
		try {
			const dataTransfer = { getData: () => 'plan.md:2', setData: jest.fn(), dropEffect: 'move' };
			await act(async () => {
				// jsdom 没有 DragEvent：用通用 Event 并挂上 dataTransfer / clientY
				const drop = Object.assign(new Event('drop', { bubbles: true, cancelable: true }), { clientY: 100 + 10 * hourPx, dataTransfer });
				canvas().dispatchEvent(drop);
			});
			// 源任务 11:00–12:00 的上边缘落到 10:00 → 写回 10:00–11:00
			expect(persist).toHaveBeenCalledTimes(1);
			const updates = persist.mock.calls[0][2] as Record<string, Date>;
			expect(updates.startDate.getHours()).toBe(10);
			expect(updates.dueDate.getHours()).toBe(11);
		} finally {
			persist.mockRestore();
		}
	});
});
