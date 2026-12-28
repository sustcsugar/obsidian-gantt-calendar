import React from 'react';
import { createRoot } from 'react-dom/client';
import moment from 'moment';
import { Component, MarkdownRenderer, TFile } from 'obsidian';
import { initializeI18n } from '../../src/i18n/i18n';
import { MemoView } from '../../src/memo/View';
import { PluginContext } from '../../src/ui/pluginContext';
import { installObsidianDom } from '../harness/obsidianDom';

// Synthetic Memo feed for the mask regression. Mixed Chinese/English, hard line
// breaks, short, long and rich-text records; no real vault is involved.
installObsidianDom();
window.moment = moment;
Object.assign(Component.prototype, { load() {}, unload() {} });
// Stand-in for Obsidian's renderer: paragraphs with inline nodes so the rich
// samples produce real line boxes and inline links.
MarkdownRenderer.render = async (_, text, element) => {
	for (const line of String(text).split('\n')) {
		if (!line.trim()) continue;
		const p = document.createElement('p');
		p.innerHTML = line
			.replace(/`(.+?)`/g, '<code>$1</code>')
			.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
			.replace(/\[\[(.+?)\]\]/g, '<a class="internal-link">$1</a>')
			.replace(/\[(.+?)\]\((.+?)\)/g, '<a class="external-link" href="$2">$1</a>');
		element.append(p);
	}
};

const samples = window.memoMaskSamples ?? [];
const files = Array.from(new Set(samples.map(s => s.day))).map(day =>
	Object.assign(new TFile(), { path: 'Daily/' + day + '.md', basename: day, name: day + '.md', extension: 'md' })
);
const byDay = Object.fromEntries(files.map(f => [f.basename, []]));
for (const s of samples) byDay[s.day].push(s);
const app = {
	loadLocalStorage() {}, saveLocalStorage() {},
	vault: {
		getFiles: () => files, getMarkdownFiles: () => files, on() {}, offref() {},
		getFileByPath: path => files.find(f => f.path === path),
		cachedRead: async file => '## memos\n' + byDay[file.basename].map(s => '- ' + s.time + ' ' + s.body.replaceAll('\n', '\n    ')).join('\n'),
	},
};
const plugin = { app, settings: { dailyNotePath: 'Daily', dailyNoteNameFormat: 'yyyy-MM-DD', memo: { layout: 'list' } } };
initializeI18n('en').then(() => {
	createRoot(document.querySelector('main')).render(
		<PluginContext.Provider value={plugin}><MemoView sidebar={window.memoMaskSidebar === true} /></PluginContext.Provider>
	);
});
