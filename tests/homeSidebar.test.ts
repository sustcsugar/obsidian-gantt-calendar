/** @jest-environment jsdom */
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { installObsidianDom } from './harness/obsidianDom';
import { initializeI18n } from '../src/i18n/i18n';
import { PluginContext } from '../src/ui/pluginContext';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { DailyTimelinePanel } from '../src/ui/sidebar/DailyTimelinePanel';
import { getTodayInTimezone } from '../src/dateUtils/timezone';
import { DEFAULT_SETTINGS } from '../src/settings/constants';
import type { IPluginContext, GCTask } from '../src/types';
jest.mock('../src/ui/components/TaskCard', () => ({ TaskCard: ({ task }: { task: GCTask }) => task.description }));
jest.mock('../src/ui/views/week/DayTimelineCanvas', () => ({ DayTimelineCanvas: () => null }));
test('restored sidebar keeps all 10000 same-day tasks reachable without mounting the whole vault', async () => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	await initializeI18n('zh');
	const dueDate = getTodayInTimezone();
	dueDate.setHours(0, 0, 0, 0);
	const tasks = Array.from({ length: 10000 }, (_, i) => ({
		description: 'Item ' + i,
		filePath: 'sample.md',
		lineNumber: i + 1,
		dueDate,
		priority: 'normal',
		completed: false,
	})) as GCTask[];
	useCalendarStore.setState({ tasksReady: true, tasks });
	const host = document.body.createDiv(),
		root = createRoot(host);
	try {
		const plugin = { app: {}, settings: DEFAULT_SETTINGS } as IPluginContext;
		await act(async () => root.render(h(PluginContext.Provider, { value: plugin }, h(DailyTimelinePanel))));
		const list = host.querySelector<HTMLElement>('.gc-sidebar__timeline-allday-tasks')!;
		expect(list.textContent).toContain('Item 0');
		expect(list.querySelectorAll('.gc-sidebar__timeline-allday-item').length).toBeLessThan(50);
		await act(async () => {
			list.scrollTop = 599900;
			list.dispatchEvent(new Event('scroll'));
		});
		expect(list.textContent).toContain('Item 9999');
	} finally {
		act(() => root.unmount());
		host.remove();
	}
});
