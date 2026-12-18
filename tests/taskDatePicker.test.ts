/** @jest-environment jsdom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { DateTimePicker } from '../src/ui/components/DateTimePicker';
import { DateTimePickerClasses as css } from '../src/utils/bem';
import { installObsidianDom } from './harness/obsidianDom';

test('picker isolates range draft, cancels Escape and confirms once with time on original date', () => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	const host = document.body.createDiv();
	const root = createRoot(host);
	const change = jest.fn();
	const dueDate = new Date(2026, 11, 8, 14, 37);
	const click = (selector: string) => act(() => document.querySelector<HTMLElement>(selector)!.click());
	try {
		act(() => root.render(createElement(DateTimePicker, {
			value: dueDate, onChange: change, selection: { field: 'dueDate', phase: 'first', implicit: false, locked: false,
				dates: { dueDate }, precision: { dueDate: 'time' } },
		})));
		click('.' + css.elements.input);
		click('[aria-label="2026-12-20"]');
		click('[aria-label="2026-12-25"]');
		act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
		expect(document.querySelector('[role="dialog"]')).toBeNull();
		expect(change).not.toHaveBeenCalled();
		click('.' + css.elements.input);
		click('[aria-label="2026-12-20"]');
		click('[aria-label="2026-12-25"]');
		click('.' + css.elements.okButton);
		expect(change).toHaveBeenCalledTimes(1);
		expect(change).toHaveBeenCalledWith(expect.objectContaining({
			dates: { startDate: new Date(2026, 11, 20, 14, 37), dueDate: new Date(2026, 11, 25) },
			precision: { startDate: 'time', dueDate: 'day' },
		}));
	} finally {
		act(() => root.unmount());
		host.remove();
	}
});
