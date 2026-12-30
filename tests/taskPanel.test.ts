/** @jest-environment jsdom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from 'obsidian';
import { projectIndex } from '../src/projects/model';
import { TaskFormModal } from '../src/ui/modals/TaskFormModal';
import { installObsidianDom } from './harness/obsidianDom';
import type { GCTask, IPluginContext } from '../src/types';
import { createTaskInDailyNote } from '../src/utils/dailyNoteHelper';
import { updateTaskProperties } from '../src/tasks/taskUpdater';
import { getOccurrencesInRange, parseRepeatRule } from '../src/tasks/recurrenceCalculator';

jest.mock('../src/utils/dailyNoteHelper', () => ({ createTaskInDailyNote: jest.fn() }));
jest.mock('../src/tasks/taskUpdater', () => ({
	...jest.requireActual<typeof import('../src/tasks/taskUpdater')>('../src/tasks/taskUpdater'),
	refreshTaskView: jest.fn(),
	updateTaskProperties: jest.fn(),
}));

function installFormDom(): void {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true, matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }) });
}

function formTask(overrides: Partial<GCTask> = {}): GCTask {
	return {
		fileName: 'plan.md', filePath: 'plan.md', lineNumber: 1, content: '- [ ] Parent',
		description: 'Parent', completed: false, priority: 'normal', ...overrides,
	};
}

async function typeEach(textarea: HTMLTextAreaElement, values: string[]): Promise<void> {
	for (const value of values) {
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, value);
			textarea.dispatchEvent(new Event('input', { bubbles: true }));
		});
	}
}

test('selected project and destination appear once above the description', async () => {
	installFormDom();
	const host = document.body.createDiv();
	const root = createRoot(host);
	const project = { id: 'launch', path: 'Projects/Launch.md', status: 'active' } as const;
	const index = projectIndex([project]);
	const plugin = { settings: {}, projects: { snapshot: () => index } } as unknown as IPluginContext;
	try {
		await act(async () => root.render(createElement(TaskFormModal, {
			app: Object.assign(new App(), { vault: {} }), plugin, mode: 'create', project, onSuccess: jest.fn(), onClose: jest.fn(),
		})));
		expect(document.querySelector('[data-project-id=launch]')?.getAttribute('aria-pressed')).toBe('true');
		expect(document.querySelector('[data-project-fields] [data-project-target]')?.getAttribute('aria-label')).toContain('Launch');
		expect(document.querySelector('[data-project-preview]')).toBeNull();
	} finally {
		await act(async () => root.unmount());
		host.remove();
	}
});

test('compact capture guards draft and continues with fresh receipt', async () => {
	installFormDom();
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

test('typing in create form does not re-read the task cache or persist before save', async () => {
	installFormDom();
	const host = document.body.createDiv();
	const root = createRoot(host);
	const submit = jest.mocked(createTaskInDailyNote);
	submit.mockClear();
	submit.mockResolvedValue({ filePath: 'sample.md' } as NonNullable<Awaited<ReturnType<typeof createTaskInDailyNote>>>);
	const getAllTasks = jest.fn(() => [formTask()]);
	const plugin = {
		settings: { enableTaskHierarchy: true, defaultTaskPriority: 'normal', enabledTaskFormats: ['tasks'] },
		taskCache: { getAllTasks, refreshFile: jest.fn() },
	} as unknown as IPluginContext;
	try {
		await act(async () => root.render(createElement(TaskFormModal, { app: new App(), plugin, mode: 'create', onSuccess: jest.fn(), onClose: jest.fn() })));
		const title = document.querySelector('textarea')!;
		const readsAfterMount = getAllTasks.mock.calls.length;
		expect(readsAfterMount).toBeLessThanOrEqual(1);
		await typeEach(title, ['a', 'ab', 'abc', 'abcd']);
		expect(getAllTasks).toHaveBeenCalledTimes(readsAfterMount);
		expect(submit).not.toHaveBeenCalled();
		await act(async () => { document.querySelector<HTMLButtonElement>('[data-action="save"]')!.click(); });
		expect(submit).toHaveBeenCalledTimes(1);
		expect(submit.mock.calls[0][1].description).toBe('abcd');
	} finally {
		act(() => root.unmount());
		host.remove();
	}
});

test('typing in edit form does not re-read the task cache before save', async () => {
	installFormDom();
	const host = document.body.createDiv();
	const root = createRoot(host);
	const task = formTask({ tid: 't-parent' });
	const child = formTask({ lineNumber: 2, content: '- [ ] Child', description: 'Child', parentTid: 't-parent' });
	const update = jest.mocked(updateTaskProperties);
	update.mockReset();
	update.mockResolvedValue(task);
	const getAllTasks = jest.fn(() => [task, child]);
	const plugin = {
		settings: { enableTaskHierarchy: true, defaultTaskPriority: 'normal', enabledTaskFormats: ['tasks'] },
		taskCache: { getAllTasks, refreshFile: jest.fn() },
	} as unknown as IPluginContext;
	try {
		await act(async () => root.render(createElement(TaskFormModal, { app: new App(), plugin, mode: 'edit', task, allowEditContent: true, enabledFormats: ['tasks'], onSuccess: jest.fn(), onClose: jest.fn() })));
		const title = document.querySelector('textarea')!;
		const readsAfterMount = getAllTasks.mock.calls.length;
		expect(readsAfterMount).toBeLessThanOrEqual(1);
		expect(document.body.textContent).toContain('Child');
		await typeEach(title, ['Parent ', 'Parent a', 'Parent ab', 'Parent abc']);
		expect(getAllTasks).toHaveBeenCalledTimes(readsAfterMount);
		expect(update).not.toHaveBeenCalled();
		const save = document.querySelector<HTMLButtonElement>('[data-action="save"]')!;
		expect(save.disabled).toBe(false);
		await act(async () => { save.click(); });
		expect(update).toHaveBeenCalledTimes(1);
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

test('desktop task editor shows semantic status icons, restores focus and saves the chosen status',async()=>{
	installFormDom();
	const host=document.body.createDiv();
	const root=createRoot(host);
	const {ALL_BUILTIN_STATUSES}=await import('../src/tasks/taskStatus');
	const statuses=[...ALL_BUILTIN_STATUSES,{...ALL_BUILTIN_STATUSES[0],key:'waiting',name:'Waiting',symbol:'w'}];
	const plugin={settings:{enableTaskHierarchy:false,taskStatuses:statuses}} as IPluginContext;
	const task=formTask();
	const update=jest.mocked(updateTaskProperties);
	update.mockReset().mockResolvedValue(task);
	try{
		await act(async()=>root.render(createElement(TaskFormModal,{app:new App(),plugin,mode:'edit',task,allowEditContent:true,enabledFormats:['tasks'],onSuccess:jest.fn(),onClose:jest.fn()})));
		const trigger=document.querySelector<HTMLButtonElement>('.gc-edit-task-modal__headline [data-choice=status]');
		expect(trigger).toBeTruthy();
		act(()=>trigger!.click());
		const items=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-choice-menu=status] [role=menuitemradio]'));
		expect(items.map(item=>item.textContent)).toEqual(statuses.map(s=>s.name));
		expect(items.map(item=>item.querySelector<HTMLElement>('[data-choice-icon]')?.dataset.choiceIcon))
			.toEqual(['circle','check-circle','star','ban','clock','help-circle','play-circle','bookmark']);
		expect(items[0].getAttribute('aria-checked')).toBe('true');
		act(()=>items[1].click());
		expect(trigger!.querySelector('[data-choice-icon="check-circle"]')).toBeTruthy();
		expect(document.activeElement).toBe(trigger);
		expect(update).not.toHaveBeenCalled();
		await act(async()=>document.querySelector<HTMLButtonElement>('[data-action=save]')!.click());
		expect(update.mock.calls[0][2]).toMatchObject({status:'done',completed:true,cancelled:false});
		expect(update.mock.calls[0][2].completionDate).toBeInstanceOf(Date);
	}finally{act(()=>root.unmount());host.remove();}
});
