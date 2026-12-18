/** @jest-environment jsdom */
import { act } from 'react';
import { TFile } from 'obsidian';
import { getDailyNote } from 'obsidian-daily-notes-interface';
import { openGanttRowMenu } from '../src/gantt/ganttRowMenu';
import { initModalHost, destroyModalHost } from '../src/ui/modals/modalHost';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { taskUndo } from '../src/tasks/taskUndo';
import type { GCTask, IPluginContext } from '../src/types';
import { installObsidianDom } from './harness/obsidianDom';
import { i18n } from '../src/i18n/i18n';

jest.mock('obsidian-daily-notes-interface', () => ({ getDailyNote: jest.fn() }));
jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'),
	Menu: class {
		addItem(configure: (item: unknown) => void) {
			const button = createEl('button');
			const item = {
				setTitle: (title: string) => { button.textContent = title; return item; },
				setIcon: () => item,
				setDisabled: (value: boolean) => { button.disabled = value; return item; },
				onClick: (action: () => void) => { button.onclick = action; return item; },
			};
			configure(item);
			document.body.appendChild(button);
			return this;
		}
		addSeparator() { return this; }
		showAtPosition() { return this; }
		onHide() { return this; }
	},
}));

const button = (key: string) => Array.from(document.querySelectorAll('button')).find(el => el.textContent === i18n.t(key))!;

it('G09 · 真实菜单与表单预选父任务，取消零写入，连点只创建一条，撤销关联保留新任务', async () => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	Object.assign(window, { moment: () => ({}) });
	const file = Object.assign(new TFile(), { path: 'today.md', name: 'today.md' });
	(getDailyNote as jest.Mock).mockReturnValue(file);
	let text = '- [ ] 发布';
	const tasks = () => text.split('\n').flatMap((line, i) => parseSingleTaskLine(line, file.path, file.name, i + 1) ?? []);
	const parent = tasks()[0];
	const plugin = {
		app: {
			vault: {
				getAbstractFileByPath: () => file,
				read: async () => text,
				modify: async (_file: TFile, content: string) => { text = content; },
			},
			plugins: { getPlugin: () => plugin },
		},
		settings: { enableTaskHierarchy: true, followObsidianDailyNote: true, enabledTaskFormats: ['tasks'] },
		dailyNoteIndex: { getIndex: () => ({}) },
		taskCache: { getAllTasks: tasks, refreshFile: async () => {} },
	} as unknown as IPluginContext;
	const created: GCTask[] = [];
	const open = async () => {
		await act(async () => { initModalHost(); });
		openGanttRowMenu(plugin, { sourceTask: parent, name: '发布', id: 'P', progress: 0, start: '', end: '' },
			createEl('button'), ['发布'], task => created.push(task));
		await act(async () => button('taskHierarchy.addChild').click());
		// Quick capture shows the preselected parent in the trigger before the selector opens.
		const selected = document.querySelector<HTMLButtonElement>('button[data-action="parent"]');
		expect(selected?.textContent).toContain('发布');
		expect(selected?.getAttribute('aria-label')).toContain(i18n.t('taskForm.parentTask'));
	};
	await open();
	await act(async () => button('common.cancel').click());
	await act(async () => destroyModalHost());
	expect(text).toBe('- [ ] 发布');
	document.body.replaceChildren();
	await open();
	const input = document.querySelector('textarea')!;
	await act(async () => {
		Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, '复核');
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await act(async () => {
		const save = button('common.add');
		save.click();
		save.click();
	});
	expect(created).toHaveLength(1);
	expect(tasks()).toHaveLength(2);
	expect(created[0].parentTid).toBeTruthy();
	expect(tasks()[1].parentTid).toBe(tasks()[0].tid);
	await act(async () => { expect(await taskUndo.undo()).toBe(true); });
	expect(tasks()[1].description).toBe('复核');
	expect(tasks()[1].parentTid).toBeUndefined();
	await act(async () => destroyModalHost());
	document.body.replaceChildren();
	text += '\n- [ ] 审核 %%[tid:: A]%%\n- [a] 交付 %%[parent:: A]%%';
	await act(async () => { initModalHost(); });
	const source = tasks()[3];
	openGanttRowMenu(plugin, { sourceTask: source, name: '交付', id: 'D', progress: 0, start: '', end: '' },
		createEl('button'), ['交付'], () => {});
	await act(async () => button('taskHierarchy.changeParent').click());
	const option = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=option]')).find(el => el.textContent?.includes('发布'))!;
	await act(async () => option.click());
	text += ' #新标签';
	await act(async () => button('common.save').click());
	expect(tasks()[3]).toMatchObject({ parentTid: tasks()[0].tid, checkboxSymbol: 'a', tags: ['新标签'] });
	await act(async () => { expect(await taskUndo.undo()).toBe(true); });
	expect(tasks()[3].parentTid).toBe('A');
	await act(async () => destroyModalHost());
});
