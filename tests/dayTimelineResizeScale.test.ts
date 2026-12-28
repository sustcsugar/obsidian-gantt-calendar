/** @jest-environment jsdom */
import { act, createElement, type PointerEvent as ReactPointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { installObsidianDom } from './harness/obsidianDom';
import { useBlockResize } from '../src/ui/views/week/useBlockResize';
import type { TimeBlock, TimeBlockSegment } from '../src/ui/views/week/timelineModel';

/**
 * R08-c 宿主缺陷：桌面日视图时间线按可缩放的 hourPx（默认 96）渲染，但上下边缘缩放仍按周视图常量 50 px/h 换算像素，
 * 导致 96 px/h 下拖 24px（应 +15 分钟）写成 +9.5 小时。缩放必须按当前 hourPx 换算，默认仍为 50 以保持周视图行为。
 */
const block = {
	task: { description: 'Resize' }, start: new Date(2026, 11, 27, 9), end: new Date(2026, 11, 27, 10),
} as TimeBlock;
const segment = { dayIndex: 0, startMin: 540, endMin: 600 } as TimeBlockSegment;
const resize = jest.fn(async () => true);
let begin: ReturnType<typeof useBlockResize>;
let column: HTMLElement;
let el: HTMLElement;
let unmount: () => void;

function mount(hourPx?: number) {
	function Harness() {
		begin = hourPx === undefined ? useBlockResize(resize) : useBlockResize(resize, hourPx);
		return null;
	}
	const root = createRoot(document.body.createDiv());
	act(() => root.render(createElement(Harness)));
	unmount = () => { act(() => root.unmount()); unmount = () => {}; };
}
function start() {
	return { pointerType: 'mouse', pointerId: 1, clientX: 5, clientY: 10, button: 0, preventDefault: jest.fn(), stopPropagation: jest.fn() } as unknown as ReactPointerEvent;
}
function send(type: string, clientY = 0, pointerId = 1) {
	document.dispatchEvent(Object.assign(new MouseEvent(type, { clientY }), { pointerId }));
}

beforeEach(() => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	jest.clearAllMocks();
	column = document.body.createDiv();
	el = column.createDiv();
});
afterEach(() => {
	unmount();
	document.body.empty();
});

it.each([96, 64, 160])('hourPx=%i：下边缘 +24px 只延长 15 分钟，预览像素与同一比例一致', hourPx => {
	const px = (min: number) => (min / 60) * hourPx;
	mount(hourPx);
	el.style.top = px(540) + 'px';
	el.style.height = px(60) + 'px';
	begin(start(), block, segment, 'bottom', column, el);
	send('pointermove', px(615));
	expect(el.style.height).toBe(px(75) + 'px');
	send('pointerup', px(615));
	expect(resize).toHaveBeenCalledTimes(1);
	expect(resize).toHaveBeenCalledWith(block, segment, 'bottom', 540, 615);
});

it('hourPx=96：上边缘 -24px 只提前 15 分钟，终点不变', () => {
	const px = (min: number) => (min / 60) * 96;
	mount(96);
	begin(start(), block, segment, 'top', column, el);
	send('pointermove', px(525));
	send('pointerup', px(525));
	expect(resize).toHaveBeenCalledWith(block, segment, 'top', 525, 600);
});

it('不传 hourPx 时沿用周视图 50 px/h（既有行为不变）', () => {
	const px = (min: number) => (min / 60) * 50;
	mount();
	begin(start(), block, segment, 'bottom', column, el);
	send('pointermove', px(615));
	send('pointerup', px(615));
	expect(resize).toHaveBeenCalledWith(block, segment, 'bottom', 540, 615);
});
