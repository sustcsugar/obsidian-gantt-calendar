/** @jest-environment jsdom */

import { TaskUndoService } from '../src/tasks/taskUndo';

describe('TaskUndoService default undo button', () => {
	afterEach(() => {
		delete (globalThis as { createEl?: unknown }).createEl;
	});

	it('uses Obsidian createEl for the default button', () => {
		const button = document.createElement('button');
		const createEl = jest.fn(() => button);
		Object.assign(globalThis, { createEl });
		const noticeEl = document.createElement('div');
		const service = new TaskUndoService(() => ({ noticeEl }));

		service.registerDeletedLine({
			app: {} as never,
			filePath: 'synthetic.md',
			lineIndex: 0,
			line: '- [ ] synthetic',
			onRefresh: jest.fn(),
		}, 'deleted');

		expect(createEl).toHaveBeenCalledWith('button');
		expect(noticeEl.firstElementChild).toBe(button);
	});
});
