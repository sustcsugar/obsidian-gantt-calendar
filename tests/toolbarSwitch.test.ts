/** @jest-environment jsdom */
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../src/ui/App';
import { PluginContext } from '../src/ui/pluginContext';
import { ToolbarSlot } from '../src/ui/components/ToolbarSlot';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import type { IPluginContext } from '../src/types';

// Leave Motion, the navigation buttons, menu portals and the actual slot lifecycle intact.
jest.mock('../src/ui/views/home/HomeView', () => ({
	HomeView: () => h(ToolbarSlot, { children: 'home tools' }),
}));
jest.mock('../src/ui/views/WeekView', () => ({
	WeekView: () => h(ToolbarSlot, { children: 'week tools' }),
}));

test('only the current view owns toolbar portals, including during indexing and interrupted exits', async () => {
	Object.assign(window, {
		IS_REACT_ACT_ENVIRONMENT: true,
		matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
	});
	const plugin = { settings: { taskStatuses: [] }, taskCache: { getAllTasks: () => [] } } as unknown as IPluginContext;
	useCalendarStore.setState({ viewType: 'home', tasksReady: false, currentDate: new Date(2026, 11, 30) });
	const host = document.body.appendChild(document.createElement('div'));
	const root = createRoot(host);
	const tools = () => host.querySelector('[data-view-tools]')?.textContent;
	const click = async (selector: string) => act(async () => host.querySelector<HTMLButtonElement>(selector)!.click());
	const navigate = async (view: string, expected: string) => {
		await click(`[data-view="${view}"]`);
		expect(Array.from(host.querySelectorAll('[data-view][aria-pressed=true]'), el => el.getAttribute('data-view'))).toEqual([view]);
		expect(tools()).toBe(expected);
		expect(host.querySelectorAll('.calendar-content:not([inert])')).toHaveLength(1);
	};
	try {
		await act(async () => root.render(h(PluginContext.Provider, { value: plugin }, h(App))));
		expect(tools()).toBe('home tools');
		await navigate('day', '');
		expect(host.querySelector('.gc-toolbar__title-display')?.textContent).toBe('12/30');
		await navigate('week', '');
		await navigate('home', 'home tools');
		await act(async () => useCalendarStore.getState().setTasks([]));
		expect(tools()).toBe('home tools');
		await navigate('week', 'week tools');
		await click('.gc-toolbar__right > :last-child button');
		expect(document.querySelector('[role=menu]')).not.toBeNull();
		await navigate('home', 'home tools');
		expect(document.querySelector('[role=menu]')).toBeNull();
		await navigate('week', 'week tools');
		await act(async () => useCalendarStore.getState().bumpSettings());
		expect(tools()).toBe('week tools');
	} finally {
		await act(async () => root.unmount());
		host.remove();
	}
});
