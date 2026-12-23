import { taskUndo } from '../../src/tasks/taskUndo';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Platform } from 'obsidian';
import { initializeI18n } from '../../src/i18n/i18n';
import { MobileWorkspace } from '../../src/ui/mobile/MobileWorkspace';
import { PluginContext } from '../../src/ui/pluginContext';
import { useCalendarStore } from '../../src/ui/store/calendarStore';
import { initModalHost } from '../../src/ui/modals/modalHost';
import { installObsidianDom } from '../harness/obsidianDom';

installObsidianDom();
Object.assign(Platform, { isMobile: true, isPhone: true });
const hierarchy = document.body.hasAttribute('data-hierarchy');
const names = ['Early', 'Late'];
if (hierarchy) names.push(...Array.from({ length: 10 }, (_, i) => 'Project ' + i));
const tasks = names.map((description, i) => ({
	filePath: 'demo.md', fileName: 'demo', lineNumber: i + 1, description,
	content: '- [ ] ' + description, completed: false, priority: i ? 'high' : 'low',
	dueDate: new Date(2027, 0, i + 1),
}));
useCalendarStore.setState({ tasksReady: true, tasks, viewType: 'task', listPrefs: {} });
const plugin = { app: {}, settings: { enableTaskHierarchy: hierarchy, startOnMonday: true, enabledTaskFormats: ['tasks'] } };
initializeI18n('zh').then(() => {
	initModalHost();
	createRoot(document.querySelector('main')).render(
		<PluginContext.Provider value={plugin}><MobileWorkspace sidebar={document.body.hasAttribute('data-sidebar')} /></PluginContext.Provider>,
	);
});

window.showUndoSample = message => taskUndo.registerDeletedLine({
	app: {}, filePath: 'demo.md', lineIndex: 0, line: '- [ ] Plan', onRefresh() {},
}, message);

window.setSampleLanguage = initializeI18n;
