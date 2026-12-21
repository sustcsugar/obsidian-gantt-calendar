import type { App } from 'obsidian';
import { TaskStore } from '../src/TaskStore';
import type { GCTask, IPluginContext } from '../src/types';
import { Logger } from '../src/utils/logger';

function createStore(): TaskStore {
	return new TaskStore({} as App);
}

function readTasksFromMainView(store: TaskStore): GCTask[] {
	return store.getAllTasks('GCMainView.cacheUpdateListener');
}

function readTasksFromSidebar(store: TaskStore): GCTask[] {
	return store.getAllTasks();
}

function setDebugMode(enabled: boolean): void {
	Logger.init({ settings: { enableDebugMode: enabled } } as unknown as IPluginContext);
}

describe('TaskStore cache caller logs', () => {
	let debugSpy: jest.SpyInstance<void, unknown[]>;

	beforeEach(() => {
		debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => {});
		setDebugMode(true);
	});

	afterEach(() => {
		debugSpy.mockRestore();
		setDebugMode(false);
	});

	function messages(): string[] {
		return debugSpy.mock.calls.map(call => call.map(String).join(' '));
	}

	test('uses the explicit caller label for cache miss and cache hit', () => {
		const store = createStore();

		readTasksFromMainView(store);
		readTasksFromMainView(store);

		expect(messages()).toContain('[GanttCalendar][TaskStore] Cache miss, rebuilding... (caller: GCMainView.cacheUpdateListener)');
		expect(messages()).toContain('[GanttCalendar][TaskStore] Returning cached tasks 0 (caller: GCMainView.cacheUpdateListener)');
	});

	test('falls back to the call stack when no caller label is supplied', () => {
		const store = createStore();
		store.getAllTasks();

		readTasksFromSidebar(store);

		const allMessages = messages();
		expect(allMessages[allMessages.length - 1]).toMatch(/Returning cached tasks 0 \(caller: .*readTasksFromSidebar/);
	});

	test('does not emit cache caller logs or capture a stack when debug mode is disabled', () => {
		setDebugMode(false);
		const captureSpy = jest.spyOn(Logger, 'captureCaller');
		try {
			const store = createStore();

			readTasksFromMainView(store);
			readTasksFromMainView(store);

			expect(debugSpy).not.toHaveBeenCalled();
			expect(captureSpy).not.toHaveBeenCalled();
		} finally {
			captureSpy.mockRestore();
		}
	});
});