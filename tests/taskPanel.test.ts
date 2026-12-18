/** @jest-environment jsdom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from 'obsidian';
import { TaskFormModal } from '../src/ui/modals/TaskFormModal';
import { installObsidianDom } from './harness/obsidianDom';
import type { IPluginContext } from '../src/types';
import { createTaskInDailyNote } from '../src/utils/dailyNoteHelper';
import { getOccurrencesInRange, parseRepeatRule } from '../src/tasks/recurrenceCalculator';

jest.mock('../src/utils/dailyNoteHelper', () => ({ createTaskInDailyNote: jest.fn() }));
jest.mock('../src/tasks/taskUpdater', () => ({ ...jest.requireActual<typeof import('../src/tasks/taskUpdater')>('../src/tasks/taskUpdater'), refreshTaskView: jest.fn() }));

test('compact capture guards draft and continues with fresh receipt', async () => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true, matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }) });
	const host = document.body.createDiv();
	const root = createRoot(host);
	const submit = jest.mocked(createTaskInDailyNote);
	submit.mockResolvedValue({ filePath: 'sample.md' } as NonNullable<Awaited<ReturnType<typeof createTaskInDailyNote>>>);
	const plugin = { settings: { enableTaskHierarchy: false } } as IPluginContext;
	const click = async (action: string) => act(async () => { document.querySelector<HTMLElement>('[data-action="' + action + '"]')!.click(); });
	try {
		await act(async () => root.render(createElement(TaskFormModal, { app: new App(), plugin, mode: 'create', onSuccess: jest.fn(), onClose: jest.fn() })));
		const title = document.querySelector('textarea')!;
		expect(title).toBeTruthy();
		expect(document.querySelector('[data-action="expand"]')).toBeTruthy();
		const type = (v: string) => act(() => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(title, v);
			title.dispatchEvent(new Event('input', { bubbles: true }));
		});
		type('first');
		await click('cancel');
		await click('resume');
		expect(title.value).toBe('first');
		await click('continue');
		expect(title.value).toBe('');
		type('second');
		await click('continue');
		expect(submit.mock.calls.map(call => call[1].description)).toEqual(['first', 'second']);
		expect(submit.mock.calls[0][1].receipt).not.toBe(submit.mock.calls[1][1].receipt);
		type('third #design');
		await click('tag-token');
		await click('continue');
		expect(submit.mock.calls[2][1]).toMatchObject({ description: 'third', tags: ['design'] });
		act(() => {
			const paste = new Event('paste', { bubbles: true, cancelable: true });
			Object.assign(paste, { clipboardData: { getData: () => 'fourth\nfifth' } });
			title.dispatchEvent(paste);
		});
		expect(submit).toHaveBeenCalledTimes(3);
		const created = { filePath: 'sample.md' } as NonNullable<Awaited<ReturnType<typeof createTaskInDailyNote>>>;
		submit.mockResolvedValueOnce(created).mockResolvedValueOnce(null);
		await click('save');
		expect(submit.mock.calls.slice(3).map(call => call[1].description)).toEqual(['fourth', 'fifth']);
		expect(title.value).toBe('fifth');
		await click('continue');
		expect(submit.mock.calls.slice(3).map(call => call[1].description)).toEqual(['fourth', 'fifth', 'fifth']);
	} finally {
		act(() => root.unmount());
		host.remove();
	}
});

test.each([
	['every day for 5 times (3/5)', 2],
	['every day for 5 times (5/5)', 0],
	['every day until 2026-12-23', 3],
] as const)('range forecast respects %s', (text, count) => {
	const rule = parseRepeatRule(text);
	expect(rule).not.toBeNull();
	const base = new Date(2026, 11, 20);
	expect(getOccurrencesInRange(rule!, base, base, new Date(2027, 0, 1))).toHaveLength(count);
});
