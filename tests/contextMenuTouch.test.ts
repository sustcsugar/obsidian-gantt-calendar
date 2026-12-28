/** @jest-environment jsdom */
import { act, createElement, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { ContextMenuTrigger } from '../src/ui/components/ContextMenu';
import { TaskCardClasses } from '../src/utils/bem';

// 只跳过退场动画，保留真实 portal、捕获监听与按钮处理。
jest.mock('motion/react', () => ({
	AnimatePresence: ({ children }: { children: unknown }) => children,
	motion: { div: ({ children, className, style, ref }: ComponentProps<'div'>) =>
		jest.requireActual<typeof import('react')>('react').createElement('div', { className, style, ref }, children) },
}));

describe('TSK-229 context menu touch release', () => {
	let root: ReturnType<typeof createRoot>;
	let card: HTMLElement;
	const openNote = jest.fn();
	const choose = jest.fn();
	const menu = () => document.querySelector('[data-menu-root]');
	const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
	const pointer = (el: Element, type: string, x = 40, pointerType = 'touch') => act(() => {
		el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 40 }), { pointerType }));
	});
	// Chromium 触摸抬起后补发兼容鼠标事件，其间没有第二个 pointerdown。
	const compatibilityClick = (el: Element) => {
		for (const type of ['mousedown', 'mouseup', 'click']) act(() => {
			el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 }));
		});
	};
	const tap = (el: Element) => {
		pointer(el, 'pointerdown');
		pointer(el, 'pointerup');
		compatibilityClick(el);
	};
	beforeEach(() => {
		jest.useFakeTimers();
		jest.clearAllMocks();
		const host = document.body.appendChild(document.createElement('div'));
		root = createRoot(host);
		act(() => root.render(createElement(ContextMenuTrigger, {
			sections: [{ items: [{ key: 'priority', title: 'Priority', children: [
				{ key: 'highest', title: 'Highest', onClick: choose },
			] }] }],
			children: createElement('div', { className: TaskCardClasses.block, onClick: openNote }, 'Alpha'),
		})));
		card = host.querySelector<HTMLElement>('.' + TaskCardClasses.block)!;
	});
	afterEach(() => {
		act(() => root.unmount());
		document.body.innerHTML = '';
		jest.useRealTimers();
	});

	it.each([700, 1250])('keeps the menu open after %i ms, then accepts the next tap exactly once', ms => {
		pointer(card, 'pointerdown');
		advance(ms);
		expect(menu()).toBeTruthy();
		pointer(card, 'pointerup');
		compatibilityClick(card);
		expect(openNote).not.toHaveBeenCalled();
		expect(menu()).toBeTruthy();
		tap(document.querySelector('[data-menu-key=priority]')!);
		tap(document.querySelector('[data-gc-submenu-popup] button')!);
		expect(choose).toHaveBeenCalledTimes(1);
		expect(menu()).toBeNull();
	});

	it('accepts an immediate tap when no compatibility click was sent', () => {
		pointer(card, 'pointerdown');
		advance(500);
		pointer(card, 'pointerup');
		tap(document.querySelector('[data-menu-key=priority]')!);
		expect(document.querySelector('[data-gc-submenu-popup]')).toBeTruthy();
	});

	it('allows a short tap and cancels a scroll or pointer cancellation', () => {
		pointer(card, 'pointerdown');
		advance(100);
		pointer(card, 'pointerup');
		compatibilityClick(card);
		advance(600);
		expect(openNote).toHaveBeenCalledTimes(1);
		expect(menu()).toBeNull();
		for (const type of ['pointermove', 'pointercancel']) {
			pointer(card, 'pointerdown');
			pointer(card, type, 56);
			advance(600);
			expect(menu()).toBeNull();
		}
	});

	it.each(['touch', 'mouse'])('closes on the next outside %s press', pointerType => {
		pointer(card, 'pointerdown');
		advance(550);
		pointer(card, 'pointerup');
		expect(menu()).toBeTruthy();
		pointer(document.body, 'pointerdown', 10, pointerType);
		expect(menu()).toBeNull();
	});
});
