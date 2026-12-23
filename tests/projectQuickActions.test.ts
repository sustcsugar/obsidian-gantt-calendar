/** @jest-environment jsdom */
import type { GCTask, IPluginContext } from '../src/types';
import { projectIndex } from '../src/projects/model';
import { beginMove } from '../src/projects/actions';
import { moveTask } from '../src/projects/move';
import { openPicker } from '../src/projects/Picker';
import { showConfirmDialog } from '../src/ui/modals/ConfirmDialog';
import { notifyTask } from '../src/ui/mobile/feedback';
import { taskUndo } from '../src/tasks/taskUndo';

jest.mock('../src/projects/move', () => ({ moveTask: jest.fn() }));
jest.mock('../src/projects/Picker', () => ({ openPicker: jest.fn() }));
jest.mock('../src/ui/mobile/feedback', () => ({ notifyTask: jest.fn() }));
jest.mock('../src/ui/modals/ConfirmDialog', () => ({ showConfirmDialog: jest.fn() }));
jest.mock('../src/tasks/taskUndo', () => ({ taskUndo: { registerMove: jest.fn() } }));

const project = { id: 'ship', path: 'Launch.md', status: 'active' };
const task = { filePath: 'Daily.md', metadataFields: [{ key: 'gc-project', value: 'ship' }] } as GCTask;
const plugin = {
	projects: { snapshot: () => projectIndex([project]) },
	app: { vault: {
		getFileByPath: () => ({ path: project.path }),
		read: async () => '---\ngc-project-id: ship\n---',
	} },
	settings: {},
} as unknown as IPluginContext;

beforeEach(() => { jest.clearAllMocks(); });

test('moving a bound task uses its owner without opening either dialog and registers undo', async () => {
	const undo = jest.fn();
	jest.mocked(moveTask).mockResolvedValue(undo);
	await beginMove(plugin, task);
	expect(openPicker).not.toHaveBeenCalled();
	expect(showConfirmDialog).not.toHaveBeenCalled();
	expect(moveTask).toHaveBeenCalledWith(plugin, task, project);
	expect(taskUndo).toHaveProperty('registerMove');
	expect(jest.spyOn(taskUndo, 'registerMove')).toHaveBeenCalledWith(undo, expect.any(String));
});

test('moving an unbound task prompts for its project before any writes', async () => {
	const unbound = { ...task, metadataFields: [] };
	await beginMove(plugin, unbound);
	expect(notifyTask).toHaveBeenCalled();
	expect(moveTask).not.toHaveBeenCalled();
	jest.mocked(showConfirmDialog).mockResolvedValue(true);
	jest.mocked(openPicker).mock.calls[0][2]!(project);
	await new Promise(resolve => setTimeout(resolve, 0));
	expect(moveTask).toHaveBeenCalledWith(plugin, unbound, project);
});

test('project-local task and missing project both avoid accidental reassignment', async () => {
	await beginMove(plugin, { ...task, filePath: project.path });
	await beginMove(plugin, { ...task, metadataFields: [{ key: 'gc-project', value: 'lost' }] });
	expect(notifyTask).toHaveBeenCalledTimes(2);
	expect(moveTask).not.toHaveBeenCalled();
	expect(openPicker).not.toHaveBeenCalled();
});
