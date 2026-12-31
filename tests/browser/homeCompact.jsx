import React from 'react';
import { TooltipProvider } from '../../src/ui/components/TooltipProvider';
import { ToolbarTarget } from '../../src/ui/components/ToolbarSlot';
import { createRoot } from 'react-dom/client';
import { initializeI18n } from '../../src/i18n/i18n';
import { projectIndex } from '../../src/projects/model';
import { DEFAULT_SETTINGS } from '../../src/settings/constants';
import { Pomodoro } from '../../src/tasks/pomodoro';
import { PluginContext } from '../../src/ui/pluginContext';
import { useCalendarStore } from '../../src/ui/store/calendarStore';
import { HomeView } from '../../src/ui/views/home/HomeView';
import { installObsidianDom } from '../harness/obsidianDom';
import { initModalHost } from '../../src/ui/modals/modalHost';
import { widgetMinimum } from '../../src/ui/views/home/widgetMinimum';

installObsidianDom();
window.widgetMinimum = widgetMinimum;
const projects = projectIndex(
	['WeeklyReviewWithoutSpacesAndWithVeryLongNames', '超长项目名称与进度展示验收'].map((name, i) => ({
		id: String(i),
		path: name + '.md',
		status: 'active',
	})),
);
const app = {
	vault: { on: () => ({}), offref() {}, getFiles: () => [], getMarkdownFiles: () => [] },
	loadLocalStorage: () => ({
		mode: 'focus',
		sessions: window.fixtureSessions ?? [{ label: 'Example', day: '2026-12-23', minutes: 25, end: Date.now() }],
	}),
	saveLocalStorage() {},
};
const desktop = ['focus', 'projects'].map((kind, i) => ({
	kind,
	id: kind,
	x: i * 4,
	y: 0,
	w: i ? 8 : 4,
	h: 6,
	follow: true,
}));
const plugin = {
	app,
	settings: {
		...DEFAULT_SETTINGS,
		homeLayouts: window.fixtureLayout ?? { version: 1, fineGrid: true, desktop },
	},
	projects: { snapshot: () => projects, subscribe: () => () => {} },
	pomodoro: new Pomodoro(app, () => {}),
	async saveHomeLayouts(value) {
		plugin.settings.homeLayouts = value;
		window.persistHome?.(value);
		useCalendarStore.getState().bumpSettings();
	},
};
const tasks = [...projects.byPath.keys()].flatMap((filePath) =>
	Array.from({ length: 120 }, (_, i) => ({
		filePath,
		fileName: filePath,
		description: 'Example ' + i,
		content: 'Example ' + i,
		lineNumber: i + 1,
		completed: i < 105,
		completionDate: new Date(),
		tags: [],
		priority: 'normal',
	})),
);
useCalendarStore.setState({ tasksReady: true, tasks: window.fixtureTasks ?? tasks, viewType: 'home' });
initializeI18n(document.documentElement.lang).then(() => {
	initModalHost();
	createRoot(document.querySelector('main')).render(
		<PluginContext.Provider value={plugin}>
			<ToolbarTarget.Provider value={document.querySelector('[data-fixture-toolbar]')}>
				<TooltipProvider>
					<HomeView />
				</TooltipProvider>
			</ToolbarTarget.Provider>
		</PluginContext.Provider>,
	);
});
