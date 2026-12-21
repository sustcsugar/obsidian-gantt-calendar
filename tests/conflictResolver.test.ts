import { ConflictResolver } from '../src/data-layer/sync/conflictResolver';
import type { GCTaskWithSync } from '../src/data-layer/sync/syncTypes';

function createTask(overrides: Partial<GCTaskWithSync> = {}): GCTaskWithSync {
	return {
		filePath: 'sync.md',
		fileName: 'sync.md',
		lineNumber: 1,
		content: '- [ ] Local',
		description: 'Local',
		completed: false,
		priority: 'normal',
		...overrides,
	};
}

describe('ConflictResolver.mergeFields', () => {
	it('applies field winners without mutating the local task', () => {
		const localDueDate = new Date('2026-12-20T00:00:00.000Z');
		const local = createTask({
			description: 'Local',
			priority: 'normal',
			completed: false,
			dueDate: localDueDate,
			datePrecision: { dueDate: 'day' },
			lastModified: new Date('2026-12-20T01:00:00.000Z'),
		});
		const remote = createTask({
			description: 'Remote',
			priority: 'high',
			completed: true,
			dueDate: new Date('2026-12-20T00:00:00.000Z'),
			datePrecision: { dueDate: 'day' },
			lastModified: new Date('2026-12-20T02:00:00.000Z'),
		});
		const resolver = new ConflictResolver('local-win', [
			{ field: 'description', winner: 'remote' },
			{ field: 'priority', winner: 'local' },
			{ field: 'completed', winner: 'newest' },
			{ field: 'dueDate', winner: 'remote' },
		]);

		const merged = resolver.mergeFields(local, remote);

		expect(merged.description).toBe('Remote');
		expect(merged.priority).toBe('normal');
		expect(merged.completed).toBe(true);
		expect(merged.dueDate).toBe(localDueDate);
		expect(local.description).toBe('Local');
		expect(local.completed).toBe(false);
	});
});
