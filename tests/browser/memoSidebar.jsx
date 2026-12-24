import React from 'react';
import { createRoot } from 'react-dom/client';
import moment from 'moment';
import { Component, MarkdownRenderer, TFile } from 'obsidian';
import { initializeI18n } from '../../src/i18n/i18n';
import { SidebarApp } from '../../src/ui/sidebar/SidebarApp';
import { PluginContext } from '../../src/ui/pluginContext';
import { installObsidianDom } from '../harness/obsidianDom';

installObsidianDom();
window.moment = moment;
Object.assign(Component.prototype, { load() {}, unload() {} });
MarkdownRenderer.render = async (_, text, element) => { element.textContent = text; };
const files = Array.from({ length: 40 }, (_, i) => {
	const day = moment().subtract(i, 'days').format('YYYY-MM-DD');
	return Object.assign(new TFile(), { path: 'Daily/' + day + '.md', basename: day, name: day + '.md', extension: 'md' });
});
const app = {
	loadLocalStorage() {}, saveLocalStorage() {},
	vault: {
		getFiles: () => files, getMarkdownFiles: () => files, on() {}, offref() {},
		getFileByPath: path => files.find(f => f.path === path),
		cachedRead: async file => '## memos\n- 09:00 Notes for ' + file.basename + '\n- 10:00 Another entry',
	},
};
const plugin = { app, settings: { dailyNotePath: 'Daily', dailyNoteNameFormat: 'yyyy-MM-dd' } };
initializeI18n('en').then(() => {
	createRoot(document.querySelector('main')).render(
		<PluginContext.Provider value={plugin}><SidebarApp /></PluginContext.Provider>
	);
});
