/** @jest-environment jsdom */
import { SyncManager } from '../src/data-layer/sync/syncManager';
import { EventBus } from '../src/data-layer/EventBus';
import type { IDataSource } from '../src/data-layer/IDataSource';
import type { GCTask } from '../src/types';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { FeishuTaskApi } from '../src/data-layer/sources/api/providers/feishu/FeishuTaskApi';
import { syncFeishuTasks } from '../src/commands/feishuCommands';
import { FeishuProvider } from '../src/data-layer/sources/api/providers/FeishuProvider';
import { App, TFile } from 'obsidian';
import { FeishuSyncCoordinator } from '../src/data-layer/sync/feishuSyncCoordinator';
import { FeishuTaskSync, type FeishuSyncOptions } from '../src/data-layer/feishu-sync/FeishuTaskSync';
import { SyncStateManager, type SyncRecord } from '../src/data-layer/feishu-sync/syncState';

jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'),
	normalizePath: (path: string) => path,
	Notice: class {
		messageEl = {
			createEl: () => ({ style: { setProperty: jest.fn() }, setCssStyles: jest.fn() }),
			empty: jest.fn(),
			createSpan: jest.fn(),
		};
		hide = jest.fn();
	},
}));

jest.mock('../src/data-layer/sources/api/providers/FeishuProvider', () => ({ FeishuProvider: jest.fn() }));
jest.mock('../src/ui/modals/SyncResultDialog', () => ({ showSyncResultModal: jest.fn() }));

const date = { timestamp: String(new Date(2026, 11, 17).getTime()), is_all_day: true };
const original = '- [ ] Alpha 📅 2026-12-17';
function fixture(direction: 'import-only' | 'export-only' | 'bidirectional', conflictStrategy: 'local-win' | 'remote-win' | 'newest-win' = 'local-win', candidate = true) {
	const file = Object.assign(new TFile(), { path: 'p.md', basename: 'p' });
	const notes = { text: original };
	const remote = [{ guid: 'r1', summary: 'Beta', updated_at: '1', due: date, completed_at: '0' }];
	const disk = new Map<string, string>();
	const adapter = {
		exists: async (p: string) => disk.has(p),
		read: async (p: string) => disk.get(p)!,
		write: jest.fn(async (p: string, data: string) => { disk.set(p, data); }),
		rename: jest.fn(async (from: string, to: string) => {
			if (disk.has(to) || !disk.has(from)) throw new Error('cannot rename');
			disk.set(to, disk.get(from)!);
			disk.delete(from);
		}),
		remove: async (p: string) => { disk.delete(p); },
	};
	const process = jest.fn(async (_: TFile, edit: (s: string) => string) => {
		notes.text = edit(notes.text);
		return notes.text;
	});
	const app = {
		vault: { getMarkdownFiles: () => [file], getAbstractFileByPath: () => file, read: async () => notes.text, process, adapter },
		metadataCache: { getFileCache: () => ({
			listItems: notes.text.split('\n').map((_, line) => ({ position: { start: { line } } })),
		}) },
	} as unknown as App;
	const provider = {
		fetchAllFeishuTasks: jest.fn(async () => [...remote]),
		fetchFeishuTask: jest.fn(async (guid: string) => ({ ...remote.find(t => t.guid === guid)! })),
		createFeishuTask: jest.fn(async (payload: { summary: string }) => {
			const created = { ...remote[0], ...payload, guid: 'r' + (remote.length + 1), updated_at: '2' };
			remote.push(created);
			return created;
		}),
		updateFeishuTask: jest.fn(async (guid: string, fields: object) =>
			Object.assign(remote.find(t => t.guid === guid)!, fields, { updated_at: '3' })),
	};
	const engine = (abortSignal?: AbortSignal, pushFilter?: FeishuSyncOptions['pushFilter']) => new (candidate ? FeishuSyncCoordinator : FeishuTaskSync)(app, provider as never, new SyncStateManager(app), {
		targetFile: file.path, abortSignal, pushFilter, conflictStrategy, enabledFormats: ['tasks'], syncDirection: direction,
	});
	return { engine, notes, provider, process, remote, disk, adapter, app };
}

it.each(['sync', 'testSync'] as const)('TSK-066 %s 只导入，重启后不重复，也不推送本地独有任务', async run => {
	const { engine, notes, provider, process } = fixture('import-only');
	expect(await engine()[run]()).toMatchObject({ pushed: 0, pulled: 1, errors: [] });
	expect(notes.text).toContain(original);
	expect(notes.text).toContain('Beta');
	expect(notes.text).toContain('%%[guid:: r1]%%');
	expect(await engine()[run]()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(process).toHaveBeenCalledTimes(1);
});

it.each(['sync', 'testSync'] as const)('TSK-066 %s 只导出，不改笔记，不重复创建', async run => {
	const { engine, notes, process, provider } = fixture('export-only');
	expect(await engine()[run]()).toMatchObject({ pushed: 1, pulled: 0, errors: [] });
	expect(await engine()[run]()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(process).not.toHaveBeenCalled();
	expect(notes.text).toBe(original);
});

it('TSK-056 双向新增、远端完成及清空日期后，重启无二次写入', async () => {
	const { engine, provider, notes, remote, process } = fixture('bidirectional');
	expect(await engine().sync()).toMatchObject({ pushed: 1, pulled: 1, errors: [] });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	Object.assign(remote[0], { completed_at: date.timestamp, updated_at: '4', due: undefined });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 1, errors: [] });
	const line = notes.text.split('\n').find(l => l.includes('Beta'));
	expect(line).toContain('[x]');
	expect(line).not.toContain('📅');
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(process).toHaveBeenCalledTimes(3);
});

it('TSK-066 单端删除后停止同步该关联，连续两轮不复活、不删对端', async () => {
	const { engine, provider, notes, remote } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.split('\n')[0];
	remote.pop();
	const saved = notes.text;
	for (let i = 0; i < 2; i++) {
		expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
		expect(notes.text).toBe(saved);
	}
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
});

it('TSK-066 已有状态写入中断时报告错误，保留可读的旧状态', async () => {
	const { adapter, disk, engine } = fixture('import-only');
	await engine().sync();
	const previous = disk.get('.feishu-sync-state.json');
	expect(previous).toBeTruthy();
	adapter.write.mockImplementationOnce(async p => { disk.set(p, '{'); throw new Error('disk full'); });
	expect((await engine().sync()).errors).toContain('disk full');
	expect(disk.get('.feishu-sync-state.json')).toBe(previous);
});

it('TSK-066 手动命令遵守仅导入设置', async () => {
	const { app, notes, provider } = fixture('import-only');
	const validateAuth = jest.fn(async () => {});
	jest.mocked(FeishuProvider).mockImplementationOnce(() =>
		({ ...provider, validateAuth, setConfigUpdateCallback: jest.fn() }) as unknown as FeishuProvider);
	await syncFeishuTasks({
		app, settings: { syncConfiguration: {
			syncDirection: 'import-only', feishuSyncTargetFile: 'p.md',
			api: { provider: 'feishu', accessToken: 'fixture', clientId: 'fixture', clientSecret: 'fixture' },
		} }, setSyncStatus: jest.fn(), clearSyncStatus: jest.fn(),
	} as never);
	expect(validateAuth).toHaveBeenCalledTimes(1);
	expect(provider.fetchAllFeishuTasks).toHaveBeenCalledTimes(1);
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
	expect(notes.text).toContain('Beta');
});

it('TSK-116 手动和定时同时进入时，只发起一次创建', async () => {
	const { engine, provider } = fixture('bidirectional');
	const results = await Promise.all([engine().sync(), engine().testSync()]);
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
	expect(results.reduce((n, r) => n + r.pushed, 0)).toBe(1);
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it.each(['timeout', 'HTTP 503'])('TSK-116 %s 响应丢失后下一轮认出远端记录，不重复创建', async reason => {
	const { engine, provider, remote } = fixture('bidirectional');
	provider.createFeishuTask.mockImplementationOnce(async payload => {
		remote.push({ ...remote[0], ...payload, guid: 'created' });
		throw new Error(reason);
	});
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(await engine().sync()).toMatchObject({ pushed: 0, errors: [] });
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
});

it('TSK-117 同名任务无法唯一匹配时不得覆盖任一原文或推送副本', async () => {
	const { engine, notes, provider } = fixture('bidirectional');
	const before = '- [ ] Beta 📅 2026-12-01\n- [ ] Beta 📅 2026-12-02';
	notes.text = before;
	const result = await engine().sync();
	expect(notes.text).toBe(before);
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
	expect(result.errors.length + result.skipped).toBeGreaterThan(0);
});

it('TSK-118 本地清空日期并完成，远端收到显式清空和完成值，重启不重发', async () => {
	const { engine, provider, notes } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('[ ] Alpha', '[x] Alpha').replace('📅 2026-12-17', '✅ 2026-12-18');
	expect(await engine().sync()).toMatchObject({ pushed: 1, pulled: 0, errors: [] });
	expect(provider.updateFeishuTask).toHaveBeenCalledWith('r2', expect.objectContaining({ due: null, completed_at: String(new Date(2026, 11, 18).getTime()) }));
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it('TSK-066 轮换时中断可恢复上次成功状态，损坏状态阻止同步', async () => {
	const { engine, disk, adapter, provider } = fixture('import-only');
	await engine().sync();
	const path = '.feishu-sync-state.json';
	await adapter.rename(path, path + '.bak');
	expect(await engine().sync()).toMatchObject({ errors: [], pulled: 0 });
	disk.set(path, '{');
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(provider.fetchAllFeishuTasks).toHaveBeenCalledTimes(2);
	expect(disk.get(path)).toBe('{');
});

it('TSK-116 任务列表分页传递游标，限流时拒绝返回不完整的任务列表', async () => {
	const fetchPage = jest.fn(async (url: string) => {
		const token = new URL(url).searchParams.get('page_token');
		const data = { items: [{ guid: token || 'first', summary: 'Review' }], has_more: !token, page_token: 'next' };
		return { status: 200, headers: {}, text: JSON.stringify({ code: 0, data }) };
	});
	const read = () => FeishuTaskApi.getTasksByTaskList('fixture', 'list', 'Inbox', fetchPage);
	expect((await read()).map(t => t.task_guid)).toEqual(['first', 'next']);
	expect(fetchPage).toHaveBeenCalledTimes(2);
	fetchPage.mockResolvedValueOnce({ status: 429, headers: {}, text: 'rate limit' });
	await expect(read()).rejects.toThrow('429');
	expect(fetchPage).toHaveBeenCalledTimes(3);
});

it('TSK-066 仅导出任务移动行号后重启不创建副本', async () => {
	const { engine, notes, provider } = fixture('export-only');
	await engine().sync();
	notes.text = '# Heading\n' + original;
	expect(await engine().sync()).toMatchObject({ pushed: 0, errors: [] });
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
	expect(notes.text).toBe('# Heading\n' + original);
});

it('TSK-066 只导入时双方同时改动，只应用远端值', async () => {
	const { engine, notes, provider, remote } = fixture('import-only');
	await engine().sync();
	notes.text = notes.text.replace('Beta', 'Local');
	Object.assign(remote[0], { summary: 'Remote', updated_at: '4' });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 1, errors: [] });
	expect(notes.text).toContain('Remote');
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
});

it('TSK-117 两条同名远端不能任意认领一个本地任务', async () => {
	const { engine, notes, remote, provider } = fixture('bidirectional');
	notes.text = '- [ ] Beta';
	remote.push({ ...remote[0], guid: 'r3' });
	const result = await engine().sync();
	expect(notes.text).toBe('- [ ] Beta');
	expect(result.errors.length + result.skipped).toBeGreaterThan(0);
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
});

it('TSK-117 仅导出且标题相似时不应静默丢弃本地任务', async () => {
	const { engine, notes, provider } = fixture('export-only');
	notes.text = '- [ ] Beta 2';
	expect(await engine().sync()).toMatchObject({ pushed: 1, pulled: 0, errors: [] });
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
});

it('TSK-118 只改标签不触发推送，恢复待办明确清除完成时间', async () => {
	const { engine, notes, provider } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Alpha', '#work Alpha');
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	notes.text = notes.text.replace('[ ] #work', '[x] #work').replace('📅 2026-12-17', '📅 2026-12-17 ✅ 2026-12-18');
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	notes.text = notes.text.replace('[x] #work', '[ ] #work').replace(' ✅ 2026-12-18', '');
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	expect(provider.updateFeishuTask).toHaveBeenLastCalledWith('r2', expect.objectContaining({ completed_at: '0' }));
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(provider.updateFeishuTask).toHaveBeenCalledTimes(2);
});

it('TSK-066 两端均有同一 GUID 且首次仅导出，推送本地任务更新', async () => {
	const { engine, notes, provider } = fixture('export-only');
	notes.text = '- [ ] Alpha %%[guid:: r1]%% 📅 2026-12-17';
	expect(await engine().sync()).toMatchObject({ pushed: 1, pulled: 0, errors: [] });
	expect(provider.updateFeishuTask).toHaveBeenCalledWith('r1', expect.objectContaining({ summary: 'Alpha' }));
	expect(await engine().sync()).toMatchObject({ pushed: 0, errors: [] });
});

it('TSK-117 跨文件同名不按扫描顺序选择匹配对象', async () => {
	const { app, provider, notes, engine, process } = fixture('bidirectional');
	notes.text = '- [ ] Beta';
	const other = Object.assign(new TFile(), { path: 'q.md', basename: 'q' });
	const [first] = app.vault.getMarkdownFiles();
	app.vault.getMarkdownFiles = () => [first, other];
	const result = await engine().sync();
	expect(result.errors).toHaveLength(1);
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
	expect(process).not.toHaveBeenCalled();
});

it.each([
	[1, 2, 'push'], [2, 1, 'pull'], [2, 2, 'conflict'], [-1, 2, 'conflict'], [0, 1, 'conflict'],
] as const)('TSK-117 远端偏移 %d、本地偏移 %d，预期 %s', async (cloud, local, expected) => {
	const { app, notes, remote, engine, provider, process, disk } = fixture('bidirectional', 'newest-win');
	await engine().sync();
	const file = app.vault.getMarkdownFiles()[0];
	const state = JSON.parse(disk.get('.feishu-sync-state.json')!) as Record<string, { lastSyncAt: string }>;
	const start = Date.parse(state.r1.lastSyncAt);
	Object.assign(file, { stat: { mtime: start + local * 60000 } });
	notes.text = notes.text.replace('Beta', 'Local');
	const saved = notes.text;
	Object.assign(remote[0], { summary: 'Remote', updated_at: cloud ? String(start + cloud * 60000) : '0' });
	process.mockClear();
	const result = await engine().sync();
	if (expected === 'conflict') {
		expect(result.errors).toHaveLength(1);
		expect(provider.updateFeishuTask).not.toHaveBeenCalled();
		expect(process).not.toHaveBeenCalled();
		expect(notes.text).toBe(saved);
	} else {
		expect(result.errors).toEqual([]);
		expect(result.details).toMatchObject([{ type: 'conflict', conflictResolution: expected }]);
		expect(notes.text).toContain(expected === 'pull' ? 'Remote' : 'Local');
		expect(remote[0].summary).toBe(expected === 'pull' ? 'Remote' : 'Local');
	}
});

it('F01 删除后同路径同名不同 tid 不能接管旧 GUID', async () => {
	const { engine, notes, provider } = fixture('export-only');
	notes.text = original + ' %%[tid:: one]%%';
	expect((await engine().sync()).pushed).toBe(1);
	notes.text = '';
	await engine().sync();
	notes.text = original.replace('[ ]', '[x]') + ' %%[tid:: two]%%';
	expect((await engine().sync()).errors).not.toHaveLength(0);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
});

it('F02 创建等待期间本地改期，下一轮推送新日期且不回滚', async () => {
	const { engine, notes, provider } = fixture('bidirectional');
	const create = provider.createFeishuTask.getMockImplementation()!;
	provider.createFeishuTask.mockImplementationOnce(payload => {
		notes.text = original.replace('12-17', '12-22');
		return create(payload);
	});
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	expect(await engine().sync()).toMatchObject({ pushed: 1, pulled: 0, errors: [] });
	expect(notes.text).toContain('2026-12-22');
	expect(provider.updateFeishuTask).toHaveBeenCalledWith('r2', expect.objectContaining({
		due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) },
	}));
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it.each(['timeout', 'save'])('S02 仅导出创建成功后 %s，重启能同步后续完成', async reason => {
	const { engine, notes, provider, adapter } = fixture('export-only');
	const create = provider.createFeishuTask.getMockImplementation()!;
	provider.createFeishuTask.mockImplementationOnce(async payload => {
		const created = await create(payload);
		if (reason === 'timeout') throw new Error('timeout');
		adapter.write.mockRejectedValueOnce(new Error('disk full'));
		return created;
	});
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(await engine().sync()).toMatchObject({ pushed: 0, errors: [] });
	notes.text = original.replace('[ ]', '[x]');
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	const [guid, update] = provider.updateFeishuTask.mock.calls[0];
	expect(guid).toBe('r2');
	expect(Number((update as { completed_at: string }).completed_at)).toBeGreaterThan(0);
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
	expect(notes.text).toBe(original.replace('[ ]', '[x]'));
});

it('F04 创建响应丢失后按出站标题恢复，保留 Markdown 链接', async () => {
	const { engine, provider, remote, notes } = fixture('bidirectional');
	notes.text = original.replace('Alpha', 'See [Alpha](https://example.org)');
	const create = provider.createFeishuTask.getMockImplementation()!;
	provider.createFeishuTask.mockImplementationOnce(async payload => {
		await create(payload);
		throw new Error('timeout');
	});
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 1, errors: [], details: [{ type: 'pull-update' }] });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(remote.map(t => t.summary)).toEqual(['Beta', 'See Alpha']);
	expect(notes.text).toContain('See [Alpha](https://example.org)');
	expect(notes.text).toContain('%%[guid:: r2]%%');
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
});

it.each(['sync', 'testSync'] as const)('F07 %s 仅导出同笔记同名时先拒绝创建', async run => {
	const { engine, provider, notes } = fixture('export-only');
	notes.text = original + '\n' + original.replace('12-17', '12-18');
	for (let i = 0; i < 2; i++) expect((await engine()[run]()).errors.length).toBeGreaterThan(0);
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
});

it('F05 未知来源的同名远端不能静默跳过或认领', async () => {
	const { engine, provider, notes } = fixture('export-only');
	notes.text = original.replace('Alpha', 'Beta');
	expect((await engine().sync()).errors.length).toBeGreaterThan(0);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
});

it('S01 明确拒绝的创建请求可以在下一轮重试', async () => {
	const { engine, provider } = fixture('export-only');
	provider.createFeishuTask.mockRejectedValueOnce(Object.assign(new Error('429'), { creationRejected: true }));
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(2);
});

it('F06 未闭合围栏中不能追加任务，两轮均保持原文', async () => {
	const { engine, notes, app } = fixture('import-only');
	const before = '~~~md\ntext';
	notes.text = before;
	app.metadataCache.getFileCache = () => ({ listItems: [] });
	for (let i = 0; i < 2; i++) {
		expect((await engine().sync()).errors.length).toBeGreaterThan(0);
		expect(notes.text).toBe(before);
	}
});

it.each(['en', 'zh'])('S06 %s 两类确认文案都显示当前方向与真实写入上限', async language => {
	const { setLanguage, i18n } = await import('../src/i18n/i18n');
	setLanguage(language);
	try {
		const { syncConfirmation } = await import('../src/data-layer/feishu-sync/syncOptions');
		for (const [direction, key, total] of [
			['export-only', 'exportOnly', 5], ['import-only', 'importOnly', 5], ['bidirectional', 'bidirectional', 10],
		] as const) {
			const message = syncConfirmation(direction, true);
			const label = i18n.t('settings.sync.direction.options.' + key);
			expect(message).toContain(label);
			expect(message).toContain('5');
			expect(message.includes('10')).toBe(total === 10);
			expect(syncConfirmation(direction, false)).toContain(label);
		}
	} finally { setLanguage('system'); }
});

it('F04 未确认的请求无远端候选时只隔离该任务，其他任务可同步', async () => {
	const { engine, provider, notes } = fixture('export-only');
	provider.createFeishuTask.mockRejectedValueOnce(new Error('timeout'));
	await engine().sync();
	notes.text += '\n- [ ] Other';
	const result = await engine().sync();
	expect(result.errors).toHaveLength(1);
	expect(result.pushed).toBe(1);
	expect(provider.createFeishuTask.mock.calls.map(([p]) => p.summary)).toEqual(['Alpha', 'Other']);
});

it('F04 未确认的链接标题与第二个候选冲突时不能串写', async () => {
	const { engine, provider, notes } = fixture('bidirectional');
	notes.text = original.replace('Alpha', '[Alpha](https://example.org)');
	const create = provider.createFeishuTask.getMockImplementation()!;
	provider.createFeishuTask.mockImplementationOnce(async payload => {
		await create(payload);
		throw new Error('timeout');
	});
	await engine().sync();
	notes.text += '\n' + original;
	const before = notes.text;
	expect((await engine().sync()).errors.length).toBeGreaterThan(0);
	expect(notes.text).toBe(before);
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
});

it.each(['export-only', 'bidirectional'] as const)('TSK-117 %s 链接标题与已有远端冲突，禁止创建和认领', async direction => {
	const { engine, notes, provider, remote } = fixture(direction);
	notes.text = original.replace('Alpha', '[Beta](https://example.org)');
	provider.createFeishuTask.mockRejectedValueOnce(new Error('timeout'));
	for (let i = 0; i < 2; i++) {
		expect((await engine().sync()).errors.length).toBeGreaterThan(0);
		notes.text = notes.text.replace('[ ]', '[x]');
	}
	expect(remote[0].completed_at).toBe('0');
	expect(notes.text).not.toContain('guid::');
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
});

it.each(['export-only', 'bidirectional'] as const)('TSK-116 %s 超时后同 tid 改名不得再次创建', async direction => {
	const { engine, notes, provider, remote } = fixture(direction);
	notes.text += ' %%[tid:: one]%%';
	const create = provider.createFeishuTask.getMockImplementation()!;
	provider.createFeishuTask.mockImplementationOnce(async payload => {
		await create(payload);
		throw new Error('timeout');
	});
	expect((await engine().sync()).errors).toHaveLength(1);
	notes.text = notes.text.replace('Alpha', 'Alfa');
	expect(await engine().sync()).toMatchObject({ pushed: 0, errors: [expect.stringContaining('Cannot confirm')] });
	expect(remote.map(t => t.summary)).toEqual(['Beta', 'Alpha']);
	expect(notes.text).not.toContain('guid:: r2');
});

it.each(['existing', 'midnight'])('TSK-117 未确认请求不得认领改名的旧 GUID 或午夜定时任务 %s', async kind => {
	const { engine, notes, provider, remote } = fixture('export-only');
	provider.createFeishuTask.mockRejectedValueOnce(new Error('timeout'));
	await engine().sync();
	remote[0] = { ...remote[0], summary: 'Alpha', guid: kind === 'existing' ? 'r1' : 'new',
		due: { ...date, is_all_day: kind === 'existing' } };
	notes.text = original.replace('[ ]', '[x]');
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(remote[0].completed_at).toBe('0');
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
});

it.each(['index', 'read'])('TSK-066 无 tid 导出后 %s 暂时不可用，重启仍能更新原任务', async failure => {
	const { app, engine, notes, remote, provider } = fixture('export-only');
	await engine().sync();
	if (failure === 'index') jest.spyOn(app.metadataCache, 'getFileCache').mockReturnValueOnce(null);
	else jest.spyOn(app.vault, 'read').mockRejectedValueOnce(new Error('busy'));
	const during = await engine().sync();
	notes.text = original.replace('[ ]', '[x]');
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	expect(await engine().sync()).toMatchObject({ pushed: 0, errors: [] });
	expect(remote[1].completed_at).not.toBe('0');
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
	if (failure === 'read') expect(during.errors.join()).toContain('busy');
});

it('TSK-056 取消同步后不回写待确认 GUID，下一轮恢复并计入拉取', async () => {
	const { engine, notes, provider, process } = fixture('bidirectional');
	const create = provider.createFeishuTask.getMockImplementation()!;
	provider.createFeishuTask.mockImplementationOnce(async payload => {
		await create(payload);
		throw new Error('timeout');
	});
	await engine().sync();
	const before = notes.text;
	process.mockClear();
	const stop = new AbortController();
	stop.abort();
	expect((await engine(stop.signal).sync()).errors.join()).toContain('停止');
	expect(notes.text).toBe(before);
	expect(process).not.toHaveBeenCalled();
	expect(await engine().sync()).toMatchObject({ pulled: 1, errors: [], details: [{ success: true }] });
	expect(notes.text).toContain('guid:: r2');
});

it.each(['empty', 'race'])('TSK-056 %s 追加前重新检查正文中的 GUID，保护已有内容', async scenario => {
	const { app, engine, notes, process } = fixture('import-only');
	const saved = '- [ ] Local %%[guid:: r1]%%';
	if (scenario === 'empty') {
		notes.text = saved;
		app.metadataCache.getFileCache = () => ({ listItems: [] });
	} else {
		const apply = process.getMockImplementation()!;
		process.mockImplementationOnce((file, edit) => {
			notes.text = saved;
			return apply(file, edit);
		});
	}
	expect((await engine().sync()).pulled).toBe(0);
	expect(notes.text).toBe(saved);
});

it('TSK-004 旧索引指向嵌套代码时，飞书不能导出示例', async () => {
	const { engine, notes, remote } = fixture('export-only');
	notes.text = '- > ~~~\n  > - [ ] Code\n  > ~~~\n- [ ] Real';
	expect(await engine().sync()).toMatchObject({ errors: [], pushed: 1 });
	expect(remote.map(t => t.summary)).toEqual(['Beta', 'Real']);
});

it('TSK-117 链接碰撞只隔离相关任务，其他新任务仍能推送', async () => {
	const { engine, notes, remote } = fixture('bidirectional');
	notes.text = '- [ ] [Beta](https://example.org)\n- [ ] Other';
	const result = await engine().sync();
	expect(result.errors).toHaveLength(1);
	expect(result).toMatchObject({ pushed: 1, pulled: 0 });
	expect(remote.map(t => t.summary)).toEqual(['Beta', 'Other']);
	expect(notes.text).toBe('- [ ] [Beta](https://example.org)\n- [ ] Other %%[guid:: r2]%%');
});

it('TSK-066 已删除任务的同名替代项有冲突时仍可同步其他任务', async () => {
	const { engine, notes, remote, provider } = fixture('export-only');
	await engine().sync();
	notes.text = '';
	await engine().sync();
	notes.text = original.replace('[ ]', '[x]') + '\n- [ ] Other';
	const result = await engine().sync();
	expect(result.errors).toHaveLength(1);
	expect(result.pushed).toBe(1);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(remote.map(t => t.summary)).toEqual(['Beta', 'Alpha', 'Other']);
});

it.each(['sync', 'testSync'] as const)('FS-01 %s mixed precision is skipped without a successful detail', async run => {
	const { engine, notes, provider } = fixture('export-only');
	notes.text = '- [ ] Alpha 🛫 2026-12-16 📅 2026-12-17 13:00';
	const result = await engine()[run]();
	expect(provider.createFeishuTask).not.toHaveBeenCalled();
	expect(result).toMatchObject({ pushed: 0, pulled: 0, skipped: 1, errors: [] });
	expect(result.details).toHaveLength(1);
	expect(result.details[0]).toMatchObject({ type: 'push-create', success: false });
});

it('FS-01 mixed precision update is skipped without a successful detail', async () => {
	const { engine, notes, provider } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Alpha', 'Alpha 🛫 2026-12-16').replace('📅 2026-12-17', '📅 2026-12-17 13:00');
	const result = await engine().sync();
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(result).toMatchObject({ pushed: 0, pulled: 0, skipped: 1, errors: [] });
	expect(result.details).toHaveLength(1);
	expect(result.details[0]).toMatchObject({ type: 'push-update', success: false });
});

it('FS-02 rejects a concurrent edit of the target field before pull writeback', async () => {
	const { engine, notes, remote, process } = fixture('import-only');
	await engine().sync();
	Object.assign(remote[0], { due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '4' });
	let concurrentText = '';
	process.mockImplementationOnce(async (_, edit) => {
		const lines = notes.text.split('\n');
		notes.text = lines.map(line => line.includes('Beta') ? line.replace('2026-12-17', '2026-12-19') : line).join('\n');
		concurrentText = notes.text;
		notes.text = edit(notes.text);
		return notes.text;
	});
	const result = await engine().sync();
	expect(concurrentText).toContain('Beta');
	expect(result.pulled).toBe(0);
	expect(result.errors).toHaveLength(1);
	expect(notes.text).toBe(concurrentText);
});

it('FS-01 skipped conflict does not count as resolved', async () => {
	const { engine, notes, remote, provider } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.split('\n').map(line => line.includes('Beta') ? line.replace('📅 2026-12-17', '🛫 2026-12-16 📅 2026-12-17 13:00') : line).join('\n');
	Object.assign(remote[0], { summary: 'Cloud Beta', updated_at: '4' });
	const result = await engine().sync();
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(result).toMatchObject({ pushed: 0, pulled: 0, skipped: 1, conflicted: 0, errors: [] });
	expect(result.details).toMatchObject([{ type: 'conflict', success: false, skippedReason: 'mixed-date-precision' }]);
});

it('FS-02 imported task baseline describes the committed line, not an edit after the append', async () => {
	const { engine, notes, process, provider, remote } = fixture('bidirectional');
	process.mockImplementationOnce(async (_, edit) => {
		notes.text = edit(notes.text);
		notes.text = notes.text.replace('Beta', 'Local Beta');
		return notes.text;
	});
	const first = await engine().sync();
	expect(first.errors).toEqual([]);
	expect(notes.text).toContain('Local Beta');
	expect(await engine().sync()).toMatchObject({ pushed: 1, errors: [] });
	expect(provider.updateFeishuTask).toHaveBeenCalledWith(remote[0].guid, expect.objectContaining({ summary: 'Local Beta' }));
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it('FS-04 persists confirmed field snapshots and rejects an unsupported snapshot version', async () => {
	const { engine, disk, provider } = fixture('bidirectional');
	await engine().sync();
	const path = '.feishu-sync-state.json';
	const state = JSON.parse(disk.get(path)!) as Record<string, SyncRecord>;
	expect(state.r1.fields).toMatchObject({ version: 1, local: { title: 'Beta' }, remote: { title: 'Beta' } });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	const malformed = { ...state.r1, fields: { ...state.r1.fields, version: 999 } };
	const invalidState = { ...state, r1: malformed };
	disk.set(path, JSON.stringify(invalidState));
	provider.fetchAllFeishuTasks.mockClear();
	expect((await engine().sync()).errors).toHaveLength(1);
	expect(provider.fetchAllFeishuTasks).not.toHaveBeenCalled();
	expect(JSON.parse(disk.get(path)!) as unknown).toMatchObject({ r1: { fields: { version: 999 } } });
});

it('FS-04 merges independent title and due changes, then restarts without repeating writes', async () => {
	const { engine, notes, remote, provider } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Beta', 'Local Beta');
	Object.assign(remote[0], { due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '4' });
	const result = await engine().sync();
	expect(result).toMatchObject({ pushed: 1, pulled: 1, conflicted: 1, errors: [] });
	expect(notes.text).toContain('Local Beta');
	expect(notes.text.split('\n').find(line => line.includes('Local Beta'))).toContain('2026-12-22');
	expect(remote[0]).toMatchObject({ summary: 'Local Beta', due: { timestamp: String(new Date(2026, 11, 22).getTime()) } });
	expect(provider.updateFeishuTask).toHaveBeenLastCalledWith('r1', { summary: 'Local Beta' });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it('FS-04 partial merge resumes the remaining pull without repeating a confirmed push', async () => {
	const { engine, notes, remote, provider, process } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Beta', 'Local Beta');
	Object.assign(remote[0], { due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '4' });
	process.mockRejectedValueOnce(new Error('write interrupted'));
	const failed = await engine().sync();
	expect(failed).toMatchObject({ pushed: 1, pulled: 0 });
	expect(failed.errors).toHaveLength(1);
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 1, errors: [] });
	expect(notes.text.split('\n').find(line => line.includes('Local Beta'))).toContain('2026-12-22');
	expect(provider.updateFeishuTask).toHaveBeenCalledTimes(1);
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it('FS-04 local-win applies only to the overlapping title and retains the remote independent due date', async () => {
	const { engine, notes, remote } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Beta', 'Local Beta');
	Object.assign(remote[0], { summary: 'Remote Beta', due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '4' });
	expect(await engine().sync()).toMatchObject({ pushed: 1, pulled: 1, conflicted: 1, errors: [] });
	expect(notes.text.split('\n').find(line => line.includes('Local Beta'))).toContain('2026-12-22');
	expect(remote[0].summary).toBe('Local Beta');
});

it('FS-04 remote-only due changes preserve unchanged Markdown links in the title', async () => {
	const { engine, notes, remote } = fixture('bidirectional');
	notes.text = '- [ ] [Alpha](https://example.invalid/a) 📅 2026-12-17';
	await engine().sync();
	const alpha = remote.find(task => task.summary === 'Alpha')!;
	Object.assign(alpha, { due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '9' });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 1, errors: [] });
	expect(notes.text).toContain('[Alpha](https://example.invalid/a)');
	expect(notes.text).toContain('2026-12-22');
});

it('FS-04 upgrades an unchanged legacy record only from confirmed equivalent snapshots', async () => {
	const { engine, disk, provider } = fixture('bidirectional');
	await engine().sync();
	const path = '.feishu-sync-state.json';
	const legacy = JSON.parse(disk.get(path)!) as Record<string, SyncRecord>;
	delete legacy.r1.fields;
	disk.set(path, JSON.stringify(legacy));
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(JSON.parse(disk.get(path)!) as unknown).toMatchObject({ r1: { fields: { version: 1, local: { title: 'Beta' }, remote: { title: 'Beta' } } } });
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
});

it('FS-02 rejects a stale remote update after a new remote version appears', async () => {
	const { engine, notes, remote, provider } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Alpha', 'Local Alpha');
	provider.fetchFeishuTask.mockImplementationOnce(async guid => {
		const index = remote.findIndex(task => task.guid === guid);
		remote[index] = { ...remote[index], summary: 'Concurrent remote', updated_at: 'new-version' };
		return { ...remote[index] };
	});
	const result = await engine().sync();
	expect(result).toMatchObject({ pushed: 0, pulled: 0 });
	expect(result.errors).toHaveLength(1);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
	expect(notes.text).toContain('Local Alpha');
	expect(remote.find(task => task.summary === 'Concurrent remote')).toBeDefined();
});

it('FS-05 shared service replays manual and settings sync with one persisted state', async () => {
	const { app, engine, provider, notes } = fixture('bidirectional');
	const { createFeishuSyncService } = await import('../src/data-layer/feishu-sync/syncService');
	const settings = { enabledTaskFormats: ['tasks'] } as never;
	const config = { syncDirection: 'bidirectional', conflictResolution: 'local-win', feishuSyncTargetFile: 'p.md' } as never;
	const service = () => createFeishuSyncService(app, provider as never, settings, config, new AbortController().signal);
	expect(await service().testSync()).toMatchObject({ pushed: 1, pulled: 1, errors: [] });
	expect(await engine().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(await service().sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
	expect(notes.text).toContain('Beta');
	expect(provider.createFeishuTask).toHaveBeenCalledTimes(1);
});

it('FS-03 push filter blocks an already associated outbound update', async () => {
	const { engine, notes, provider } = fixture('bidirectional');
	await engine().sync();
	notes.text = notes.text.replace('Alpha', 'Local Alpha');
	const result = await engine(undefined, { enabled: true, paths: ['other.md'], completionStatus: 'all', sinceDate: '' }).sync();
	expect(result).toMatchObject({ pushed: 0, skipped: 1, errors: [] });
	expect(result.details).toMatchObject([{ success: false, skippedReason: 'push-filter' }]);
	expect(provider.updateFeishuTask).not.toHaveBeenCalled();
});

it.each(['import-only', 'export-only', 'bidirectional'] as const)('FS-05 %s service replay is equivalent to the previous direct entry', async syncDirection => {
	const previous = fixture(syncDirection, 'local-win', false);
	const next = fixture(syncDirection);
	const { createFeishuSyncService } = await import('../src/data-layer/feishu-sync/syncService');
	const settings = { enabledTaskFormats: ['tasks'] } as never;
	const config = { syncDirection, conflictResolution: 'local-win', feishuSyncTargetFile: 'p.md' } as never;
	const service = () => createFeishuSyncService(next.app, next.provider as never, settings, config, new AbortController().signal);
	for (const run of ['testSync', 'sync', 'sync'] as const) {
		expect(await service()[run]()).toEqual(await previous.engine()[run]());
		expect(next.notes.text).toEqual(previous.notes.text);
		expect(next.remote).toEqual(previous.remote);
	}
	const withoutClock = (disk: Map<string, string>) => JSON.parse(disk.get('.feishu-sync-state.json')!, (key: string, value: unknown) => key === 'lastSyncAt' ? undefined : value) as unknown;
	expect(withoutClock(next.disk)).toEqual(withoutClock(previous.disk));
	expect(next.provider.createFeishuTask.mock.calls).toEqual(previous.provider.createFeishuTask.mock.calls);
	expect(next.provider.updateFeishuTask.mock.calls).toEqual(previous.provider.updateFeishuTask.mock.calls);
});

it.each(['import-only', 'export-only', 'bidirectional'] as const)('TSK-057 Feishu and generic migration replay %s on independent fixtures', async syncDirection => {
    const legacy = fixture(syncDirection);
    const makeTask = (id: string, title: string): GCTask => ({
        sourceId: id, filePath: 'p.md', fileName: 'p', lineNumber: 1, description: title,
        content: title, completed: false, priority: 'normal', dueDate: new Date(2026, 11, 17),
    });
    const localTasks = [makeTask('l1', 'Alpha')];
    const remoteTasks = [makeTask('r1', 'Beta')];
    const endpoint = (sourceId: string, tasks: GCTask[]) => ({
        sourceId, isReadOnly: false, sourceName: sourceId,
        getTasks: async () => tasks.map(task => ({ ...task })),
        createTask: jest.fn(async (input: GCTask) => {
            const sourceId = 'created:' + tasks.length;
            tasks.push({ ...input, sourceId });
            return sourceId;
        }),
        updateTask: jest.fn(), onChange: jest.fn(),
    });
    const local = endpoint('markdown', localTasks);
    const remote = endpoint('api-fixture', remoteTasks);
    let saved: string | undefined;
    const storage = { load: async () => saved, save: async (value: string) => { saved = value; } };
    const generic = () => {
        const manager = new SyncManager(new EventBus(), { enabledSources: {}, syncDirection, syncInterval: 0, conflictResolution: 'local-win' }, storage);
        manager.registerDataSource(local as unknown as IDataSource);
        manager.registerDataSource(remote as unknown as IDataSource);
        return manager;
    };
    for (let round = 0; round < 2; round++) {
        const legacyResult = await legacy.engine().sync();
        const result = await generic().sync();
        expect(result.success).toBe(true);
        expect(result.stats.created).toBe(legacyResult.pushed + legacyResult.pulled);
        const legacyLocal = legacy.notes.text.split('\n').map(line => parseSingleTaskLine(line, 'p.md')?.description).filter(Boolean).sort();
        expect(localTasks.map(task => task.description).sort()).toEqual(legacyLocal);
        expect(remoteTasks.map(task => task.description).sort()).toEqual(legacy.remote.map(task => task.summary).sort());
    }
    expect(local.createTask).toHaveBeenCalledTimes(legacy.notes.text.includes('Beta') ? 1 : 0);
    expect(remote.createTask).toHaveBeenCalledTimes(legacy.provider.createFeishuTask.mock.calls.length);
});

describe('TSK-057 independent legacy and unified coordinator replay', () => {
    const callOrder = (f: ReturnType<typeof fixture>) => [
        ...Object.entries(f.provider), ...Object.entries(f.adapter), ['process', f.process] as const,
    ].flatMap(([name, mock]) => jest.isMockFunction(mock) ? mock.mock.invocationCallOrder.map(order => ({ name, order })) : [])
        .sort((a, b) => a.order - b.order).map(item => item.name);
    const persisted = (disk: Map<string, string>) => JSON.parse(disk.get('.feishu-sync-state.json') ?? '{}',
        (key: string, value: unknown) => key === 'lastSyncAt' ? undefined : value) as unknown;

    it.each(['import-only', 'export-only', 'bidirectional'] as const)('%s compares changes, conflicts, cancellation, retry and rollback', async direction => {
        const legacy = fixture(direction, 'local-win', false);
        const unified = fixture(direction, 'local-win', true);
        const assertSame = async (run: 'sync' | 'testSync' = 'sync', signal?: AbortSignal) => {
            expect(await unified.engine(signal)[run]()).toEqual(await legacy.engine(signal)[run]());
            expect(unified.notes.text).toBe(legacy.notes.text);
            expect(unified.remote).toEqual(legacy.remote);
            expect(persisted(unified.disk)).toEqual(persisted(legacy.disk));
            expect(unified.provider.createFeishuTask.mock.calls).toEqual(legacy.provider.createFeishuTask.mock.calls);
            expect(unified.provider.updateFeishuTask.mock.calls).toEqual(legacy.provider.updateFeishuTask.mock.calls);
            expect(unified.process.mock.calls.length).toEqual(legacy.process.mock.calls.length);
            expect(callOrder(unified)).toEqual(callOrder(legacy));
        };
        await assertSame('testSync');
        await assertSame();
        for (const f of [legacy, unified]) {
            f.notes.text = f.notes.text.replace('Alpha', 'Local Alpha');
            const beta = f.remote.find(task => task.summary === 'Beta')!;
            Object.assign(beta, { due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '4' });
        }
        await assertSame();
        for (const f of [legacy, unified]) {
            f.notes.text += '\n- [ ] Gamma 📅 2026-12-19';
            f.remote.push({ guid: 'r99', summary: 'Delta', due: date, updated_at: '5', completed_at: '0' });
        }
        const canceled = new AbortController();
        canceled.abort();
        await assertSame('sync', canceled.signal);
        await assertSame();
        await assertSame('testSync');
        const rollback = new FeishuTaskSync(unified.app, unified.provider as never, new SyncStateManager(unified.app), {
            targetFile: 'p.md', enabledFormats: ['tasks'], conflictStrategy: 'local-win', syncDirection: direction,
        });
        expect(await rollback.sync()).toEqual(await legacy.engine().sync());
        expect(unified.notes.text).toBe(legacy.notes.text);
        expect(persisted(unified.disk)).toEqual(persisted(legacy.disk));
    });

    it('compares response loss, pending recovery and partial merge checkpoints after restart', async () => {
        const legacy = fixture('bidirectional', 'local-win', false);
        const unified = fixture('bidirectional', 'local-win', true);
        const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
        try {
            for (const f of [legacy, unified]) {
                f.provider.createFeishuTask.mockImplementationOnce(async payload => {
                    f.remote.push({ ...f.remote[0], ...payload, guid: 'r2', updated_at: '2' });
                    throw new Error('lost response');
                });
            }
            const replay = async () => {
                expect(await unified.engine().sync()).toEqual(await legacy.engine().sync());
                expect(unified.notes.text).toBe(legacy.notes.text);
                expect(unified.remote).toEqual(legacy.remote);
                expect(persisted(unified.disk)).toEqual(persisted(legacy.disk));
                expect(callOrder(unified)).toEqual(callOrder(legacy));
            };
            await replay();
            await replay();
            for (const f of [legacy, unified]) {
                f.notes.text = f.notes.text.replace('Beta', 'Local Beta');
                Object.assign(f.remote[0], { due: { ...date, timestamp: String(new Date(2026, 11, 22).getTime()) }, updated_at: '4' });
                f.process.mockRejectedValueOnce(new Error('local write interrupted'));
            }
            await replay();
            await replay();
            await replay();
        } finally {
            now.mockRestore();
        }
    });
});

it('TSK-057 old and migrated entry share the same vault exclusion lock', async () => {
    const f = fixture('bidirectional', 'local-win', true);
    let release!: () => void;
    const barrier = new Promise<void>(resolve => { release = resolve; });
    f.provider.fetchAllFeishuTasks.mockImplementationOnce(async () => { await barrier; return [...f.remote]; });
    const old = new FeishuTaskSync(f.app, f.provider as never, new SyncStateManager(f.app), {
        targetFile: 'p.md', enabledFormats: ['tasks'], conflictStrategy: 'local-win', syncDirection: 'bidirectional',
    });
    const first = f.engine().sync();
    expect(await old.testSync()).toMatchObject({ pushed: 0, pulled: 0, skipped: 1, errors: [] });
    release();
    expect(await first).toMatchObject({ pushed: 1, pulled: 1, errors: [] });
    expect(f.provider.createFeishuTask).toHaveBeenCalledTimes(1);
    expect(await old.sync()).toMatchObject({ pushed: 0, pulled: 0, errors: [] });
});

it('TSK-057 compares overlapping conflict and a failed state rotation on independent engines', async () => {
    const previous = fixture('bidirectional', 'local-win', false);
    const candidate = fixture('bidirectional', 'local-win', true);
    const state = (f: ReturnType<typeof fixture>) => JSON.parse(f.disk.get('.feishu-sync-state.json') ?? '{}',
        (key: string, value: unknown) => key === 'lastSyncAt' ? undefined : value) as unknown;
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
    for (const f of [previous, candidate]) {
        f.notes.text = f.notes.text.replace('Beta', 'Local wins');
        Object.assign(f.remote[0], { summary: 'Remote title', updated_at: '7' });
    }
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
    expect(candidate.remote[0].summary).toBe('Local wins');
    expect(candidate.notes.text).toBe(previous.notes.text);
    expect(state(candidate)).toEqual(state(previous));
    for (const f of [previous, candidate]) f.adapter.rename.mockRejectedValueOnce(new Error('state rotation failed'));
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
    expect(state(candidate)).toEqual(state(previous));
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
    expect(state(candidate)).toEqual(state(previous));
});

it.each(['remote-win', 'newest-win'] as const)('TSK-057 %s overlapping title conflict replays on both coordinators', async strategy => {
    const previous = fixture('bidirectional', strategy, false);
    const candidate = fixture('bidirectional', strategy, true);
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
    const now = Date.now() + 60_000;
    for (const f of [previous, candidate]) {
        const file = f.app.vault.getMarkdownFiles()[0];
        Object.assign(file, { stat: { mtime: now, ctime: now, size: 100 } });
        f.notes.text = f.notes.text.replace('Beta', 'Local title');
        Object.assign(f.remote[0], { summary: 'Remote title', updated_at: String(now + 60_000) });
    }
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
    expect(candidate.notes.text).toContain('Remote title');
    expect(candidate.notes.text).toBe(previous.notes.text);
    expect(candidate.remote).toEqual(previous.remote);
    expect(await candidate.engine().sync()).toEqual(await previous.engine().sync());
});

it.each(['sync','testSync'] as const)('TSK-211 %s skips remote reads and writes until a move is recovered',async method=>{
 const {app,engine,provider,process}=fixture('bidirectional');
 Object.assign(app,{loadLocalStorage:()=>({add:{path:'A.md'},remove:{path:'B.md'},offset:0,size:1})});
 expect(await engine()[method]()).toMatchObject({skipped:1,pushed:0,pulled:0});
 expect(provider.fetchAllFeishuTasks).not.toHaveBeenCalled();
 expect(process).not.toHaveBeenCalled();
});

it('TSK-211 restart after both writes repairs changed locations without altering synchronization baselines',async()=>{
 const {app,provider}=fixture('bidirectional');
 const {remapMovedTasks}=await import('../src/projects/journal');
 const state=new SyncStateManager(app);
 await state.load();
 state.setRecord('r1',{obsidianTaskId:'old.md:5',lastSyncAt:'now',feishuUpdatedAt:'1',lastSyncedContent:'saved'});
 await state.save();
 await remapMovedTasks({app,settings:{globalTaskFilter:''}} as import('../src/types').IPluginContext,
  [{path:'A.md',after:'# Tasks\n- [ ] Test %%[guid:: r1]%%'}]);
 await state.load();
 expect(state.getRecord('r1')).toMatchObject({obsidianTaskId:'A.md:2',lastSyncedContent:'saved'});
 expect(provider.fetchAllFeishuTasks).not.toHaveBeenCalled();
});

it('TSK-151 blocks manual and automatic sync and ignores authorization after a toggle', async () => {
	const { app, provider } = fixture('import-only');
	const lifetime = new AbortController();
	const settings = { taskSyncEnabled: false, syncConfiguration: {
		api: { provider: 'feishu', accessToken: 'fixture', clientId: 'fixture', clientSecret: 'fixture' },
	} };
	const plugin = { app, settings, taskSyncSignal: lifetime.signal, setSyncStatus: jest.fn() };
	const validateAuth = jest.fn(async () => {});
	jest.mocked(FeishuProvider).mockImplementationOnce(() =>
		({ ...provider, validateAuth, setConfigUpdateCallback: jest.fn() }) as unknown as FeishuProvider);
	await syncFeishuTasks(plugin as never);
	await syncFeishuTasks(plugin as never, { isAutoSync: true });
	expect(validateAuth).not.toHaveBeenCalled();
	settings.taskSyncEnabled = true;
	const pending = syncFeishuTasks(plugin as never);
	lifetime.abort();
	await pending;
	expect(validateAuth).toHaveBeenCalledTimes(1);
	expect(provider.fetchAllFeishuTasks).not.toHaveBeenCalled();
	expect(plugin.setSyncStatus).not.toHaveBeenCalled();
});
