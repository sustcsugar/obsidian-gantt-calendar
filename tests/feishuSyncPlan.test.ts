import { hashTask, matchTasks, planChanges, planPendingRecovery, type TaskMatch } from '../src/data-layer/feishu-sync/syncPlan';
import type { GCTask } from '../src/types';
import type { FeishuTaskRaw } from '../src/data-layer/sources/api/providers/feishu/FeishuTypes';
import type { SyncRecord } from '../src/data-layer/feishu-sync/syncState';

const local = { description: 'Alpha', filePath: 'p.md', completed: false, priority: 'normal' } as GCTask;
const remote = { guid: 'r1', summary: 'Alpha', updated_at: '10', completed_at: '0' } as FeishuTaskRaw;
const record: SyncRecord = {
    lastSyncAt: '2026-12-18T00:00:00Z', obsidianTaskId: 'p.md:1',
    feishuUpdatedAt: '10', lastSyncedContent: hashTask(local), feishuCompleted: false,
};

it.each([
    ['import-only', ['pull-create']],
    ['export-only', ['push-create']],
    ['bidirectional', ['pull-create', 'push-create']],
] as const)('FS-03 plans %s deterministically without mutating snapshots', (syncDirection, expected) => {
    const matches: readonly TaskMatch[] = Object.freeze([
        Object.freeze({ matchType: 'feishu-only', feishuTask: remote }),
        Object.freeze({ matchType: 'obsidian-only', obsidianTask: local }),
        Object.freeze({ matchType: 'orphaned', obsidianTask: { ...local, feishuGuid: 'old' } }),
    ]);
    const original = JSON.stringify(matches);
    const records = new Map<string, SyncRecord>();
    const plan = planChanges(matches, { syncDirection }, records);
    expect(plan.map(action => action.type)).toEqual(expected);
    expect(planChanges(matches, { syncDirection }, records)).toEqual(plan);
    expect(JSON.stringify(matches)).toBe(original);
    expect(records.size).toBe(0);
});

it('FS-03 same baseline is quiet and simultaneous changes produce one conflict', () => {
    const records = new Map([['r1', Object.freeze(record)]]);
    const options = { syncDirection: 'bidirectional' as const };
    expect(planChanges([{ matchType: 'guid', feishuTask: remote, obsidianTask: local }], options, records)).toEqual([]);
    const matches: TaskMatch[] = [{ matchType: 'guid', feishuTask: { ...remote, updated_at: '11' }, obsidianTask: { ...local, description: 'Local' } }];
    expect(planChanges(matches, options, records)).toMatchObject([{ type: 'conflict' }]);
    expect(records.get('r1')).toEqual(record);
});

it('FS-03 reports missing locations without mutating a persisted association', () => {
	const exported = Object.freeze({ ...record, exportedTitle: 'Alpha' });
	const records = new Map([['r1', exported]]);
	const result = matchTasks([remote], [], records, new Set(), { syncDirection: 'export-only' });
	expect(result.missingLocal).toEqual(['r1']);
	expect(exported).not.toHaveProperty('missingLocal');
	expect(matchTasks([remote], [], records, new Set(['p.md']), { syncDirection: 'export-only' }).missingLocal).toEqual([]);
});

it('FS-03 recovery plan confirms only a uniquely attributable new GUID', () => {
	const pending = { ...record, exportedTitle: 'Alpha', pending: { summary: 'Alpha', existingGuids: [] } };
	expect(planPendingRecovery(pending, [local], [remote], new Map(), {}, false)).toMatchObject({
		status: 'confirmed', task: local, target: remote,
	});
	expect(planPendingRecovery({ ...pending, pending: { summary: 'Alpha', existingGuids: ['r1'] } }, [local], [remote], new Map(), {}, false)).toMatchObject({ status: 'rejected' });
	expect(planPendingRecovery(pending, [local], [remote], new Map(), {}, true)).toMatchObject({ status: 'rejected' });
});
