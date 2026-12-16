/** @jest-environment jsdom */
import { act, createElement, type PointerEvent as ReactPointerEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { WeekViewClasses } from '../src/utils/bem';
import { installObsidianDom } from './harness/obsidianDom';
import { useCanvasTouchDrag } from '../src/ui/views/week/useCanvasTouchDrag';
import { isBlockResizing, useBlockResize } from '../src/ui/views/week/useBlockResize';
import { HOUR_PX, type TimeBlock, type TimeBlockSegment } from '../src/ui/views/week/timelineModel';

const block = {
	task: { description: 'Review' }, start: new Date(2026, 11, 16, 9), end: new Date(2026, 11, 16, 10),
} as TimeBlock;
const segment = { dayIndex: 0, startMin: 540, endMin: 600 } as TimeBlockSegment;
const move = jest.fn();
const resize = jest.fn(async () => true);
const preview = jest.fn();
let press: ReturnType<typeof useCanvasTouchDrag>;
let begin: ReturnType<typeof useBlockResize>;
let column: HTMLElement;
let el: HTMLElement;
let unmount: () => void;
function Harness() {
	press = useCanvasTouchDrag({ onCommit: move, setPreview: preview, columnSelector: '[data-day-idx]' });
	begin = useBlockResize(resize);
	return null;
}

beforeEach(() => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	jest.useFakeTimers();
	jest.clearAllMocks();
	const root = createRoot(document.body.createDiv());
	act(() => root.render(createElement(Harness)));
	unmount = () => { act(() => root.unmount()); unmount = () => {}; };
	column = document.body.createDiv();
	column.dataset.dayIdx = '2';
	el = column.createDiv();
	el.style.top = 9 * HOUR_PX + 'px';
	el.style.height = HOUR_PX + 'px';
	Object.assign(document, { elementFromPoint: () => column });
});

afterEach(() => {
	unmount();
	document.body.empty();
	jest.useRealTimers();
});

function start() {
	return { pointerType: 'touch', pointerId: 1, clientX: 5, clientY: 10, button: 0, preventDefault: jest.fn(), stopPropagation: jest.fn() } as unknown as ReactPointerEvent;
}
function send(type: string, clientY = 0, pointerId = 1) {
	document.dispatchEvent(Object.assign(new MouseEvent(type, { clientY }), { pointerId }));
}

it('长按跨日移动，预览保留一小时，抬手仅提交一次', () => {
	press(start(), block, el);
	jest.advanceTimersByTime(500);
	send('pointermove', 11 * HOUR_PX + 10);
	expect(preview).toHaveBeenLastCalledWith({ dayIndex: 2, startMin: 660, endMin: 720 });
	send('pointerup');
	send('pointerup');
	expect(move).toHaveBeenCalledTimes(1);
	expect(move).toHaveBeenCalledWith(block.task, 2, 660);
	expect(preview).toHaveBeenLastCalledWith(null);
	expect(el.style.opacity).toBe('');
});

it.each(['scroll', 'pointercancel', 'unmount'])('%s 取消拖动，不写回', reason => {
	press(start(), block, el);
	if (reason === 'scroll') send('pointermove', 23);
	jest.advanceTimersByTime(500);
	send('pointermove', 400);
	if (reason === 'unmount') unmount();
	if (reason === 'pointercancel') send(reason);
	send('pointerup');
	expect(move).not.toHaveBeenCalled();
	expect(el.style.opacity).toBe('');
	expect(document.body.textContent).toBe('');
});

it('第二指抬起不能提交第一指的拖动', () => {
	press(start(), block, el);
	jest.advanceTimersByTime(500);
	send('pointermove', 400);
	send('pointerup', 0, 2);
	expect(move).not.toHaveBeenCalled();
	send('pointerup');
	expect(move).toHaveBeenCalledTimes(1);
});

it.each(['pointercancel', 'return', 'unmount'])('调整结束时间后 %s 恢复原始预览，不写回', reason => {
	begin(start(), block, segment, 'bottom', column, el);
	send('pointermove', 11 * HOUR_PX);
	expect(el.style.height).toBe(2 * HOUR_PX + 'px');
	if (reason === 'pointercancel') send(reason);
	if (reason === 'return') send('pointermove', 10 * HOUR_PX);
	if (reason === 'unmount') unmount();
	send('pointerup');
	expect(resize).not.toHaveBeenCalled();
	expect(el.style.height).toBe(HOUR_PX + 'px');
	expect(isBlockResizing()).toBe(false);
});

it('端点缩放保留最短 15 分钟，释放后不会重复提交', () => {
	begin(start(), block, segment, 'top', column, el);
	send('pointermove', 11 * HOUR_PX);
	send('pointerup');
	send('pointerup');
	expect(resize).toHaveBeenCalledTimes(1);
	expect(resize).toHaveBeenCalledWith(block, segment, 'top', 585, 600);
});

it('拒绝写入后恢复原始起止时间和样式', async () => {
	const label = el.createDiv(WeekViewClasses.elements.timeBlockTime);
	label.textContent = '09:00 – 10:00';
	resize.mockResolvedValueOnce(false);
	begin(start(), block, segment, 'bottom', column, el);
	send('pointermove', 11 * HOUR_PX);
	expect(label.textContent).toBe('09:00 – 11:00');
	send('pointerup');
	await Promise.resolve();
	expect(resize).toHaveBeenCalledTimes(1);
	expect(el.style.height).toBe(HOUR_PX + 'px');
	expect(label.textContent).toBe('09:00 – 10:00');
});

it('F14 10:05 非网格端点回到按下位置，不得误写 10:00', () => {
	const y = 605 * HOUR_PX / 60;
	begin({ ...start(), clientY: y }, block, { ...segment, endMin: 605 }, 'bottom', column, el);
	send('pointermove', 11 * HOUR_PX);
	send('pointermove', y);
	send('pointerup', y);
	expect(resize).not.toHaveBeenCalled();
	expect(el.style.height).toBe(HOUR_PX + 'px');
});

it('F14 另一块开始并取消手势后，先前异步失败仍要回滚原块', async () => {
	let finish!: (ok: boolean) => void;
	resize.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve; }));
	begin(start(), block, segment, 'bottom', column, el);
	send('pointermove', 11 * HOUR_PX);
	send('pointerup');
	const second = column.createDiv();
	begin(start(), { ...block }, segment, 'bottom', column, second);
	send('pointercancel');
	finish(false);
	await Promise.resolve();
	expect(el.style.height).toBe(HOUR_PX + 'px');
	expect(second.style.height).toBe('');
});

it('TSK-137 整块 09:05 长按拖出再回同列原像素，不吸附到 09:00', () => {
	const y = 545 * HOUR_PX / 60;
	const offGrid = { ...block, start: new Date(2026, 11, 16, 9, 5) };
	jest.spyOn(el, 'getBoundingClientRect').mockReturnValue({ top: y } as DOMRect);
	press({ ...start(), clientY: y + 10 }, offGrid, el);
	jest.advanceTimersByTime(500);
	send('pointermove', 11 * HOUR_PX);
	send('pointermove', y + 10);
	send('pointerup', y + 10);
	expect(move).not.toHaveBeenCalled();
	expect(preview).toHaveBeenLastCalledWith(null);
	expect(el.style.opacity).toBe('');
});

it('TSK-137 同块再次按下并取消后首次拒写仍恢复高度和标签', async () => {
	const label = el.createDiv(WeekViewClasses.elements.timeBlockTime);
	label.textContent = '09:00 – 10:00';
	let finish!: (ok: boolean) => void;
	resize.mockImplementationOnce(() => new Promise<boolean>(resolve => { finish = resolve; }));
	begin(start(), block, segment, 'bottom', column, el);
	send('pointermove', 11 * HOUR_PX);
	send('pointerup');
	begin(start(), block, segment, 'bottom', column, el);
	send('pointercancel');
	finish(false);
	await Promise.resolve();
	expect(resize).toHaveBeenCalledTimes(1);
	expect(el.style.height).toBe(HOUR_PX + 'px');
	expect(label.textContent).toBe('09:00 – 10:00');
});
