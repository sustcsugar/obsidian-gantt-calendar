/** @jest-environment jsdom */
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from 'obsidian';
import { installObsidianDom } from './harness/obsidianDom';
import { initializeI18n } from '../src/i18n/i18n';
import { PluginContext } from '../src/ui/pluginContext';
import { getTodayInTimezone } from '../src/dateUtils/timezone';
import { openFileInExistingLeaf } from '../src/utils/fileOpener';
import { IndexingTasks } from '../src/ui/components/IndexingTasks';
import type { GCTask, IPluginContext } from '../src/types';

jest.mock('../src/utils/fileOpener', () => ({ openFileInExistingLeaf: jest.fn() }));

test('preview only opens source, daily rows respect dates and never present incomplete totals', async () => {
	installObsidianDom();
	await initializeI18n('en');
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	const today = getTodayInTimezone();
	const tomorrow = new Date(today);
	tomorrow.setDate(today.getDate() + 1);
	const app = new App();
	const plugin = { app, settings: {} } as unknown as IPluginContext;
	const task: GCTask = { filePath: 'test.md', fileName: 'test', lineNumber: 8, description: 'Current',
		content: '- [!] Current', checkboxSymbol: '!', completed: false, priority: 'normal', dueDate: today };
	const tasks = [task, { ...task, description: 'Future', lineNumber: 9, dueDate: tomorrow },
		{ ...task, description: 'Cancelled', lineNumber: 10, cancelled: true }];
	const host = document.body.createDiv();
	const root = createRoot(host);
	try {
		for (const todayOnly of [false, true]) {
			await act(async () => root.render(h(PluginContext.Provider, { value: plugin }, h(IndexingTasks, { tasks, todayOnly }))));
			expect(host.querySelector('[role=status]')?.textContent).toContain('Partial');
			expect(host.querySelectorAll('[data-record]')).toHaveLength(todayOnly ? 1 : 3);
			expect(host.querySelector('input, [data-review], [draggable=true]')).toBeNull();
			await act(async () => host.querySelector<HTMLButtonElement>('[data-record]')!.click());
			expect(openFileInExistingLeaf).toHaveBeenLastCalledWith(app, 'test.md', 8);
		}
	} finally {
		await act(async () => root.unmount());
		host.remove();
	}
});
