/** @jest-environment jsdom */
import { FeishuTaskApi } from '../src/data-layer/sources/api/providers/feishu/FeishuTaskApi';
import { syncFeishuTasks } from '../src/commands/feishuCommands';
import { FeishuProvider } from '../src/data-layer/sources/api/providers/FeishuProvider';
import { App, TFile } from 'obsidian';
import { FeishuTaskSync } from '../src/data-layer/feishu-sync/FeishuTaskSync';
import { SyncStateManager } from '../src/data-layer/feishu-sync/syncState';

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
function fixture(direction: 'import-only' | 'export-only' | 'bidirectional', conflictStrategy: 'local-win' | 'newest-win' = 'local-win') {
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
		createFeishuTask: jest.fn(async (payload: { summary: string }) => {
			const created = { ...remote[0], ...payload, guid: 'r' + (remote.length + 1), updated_at: '2' };
			remote.push(created);
			return created;
		}),
		updateFeishuTask: jest.fn(async (guid: string, fields: object) =>
			Object.assign(remote.find(t => t.guid === guid)!, fields, { updated_at: '3' })),
	};
	const engine = (abortSignal?: AbortSignal) => new FeishuTaskSync(app, provider as never, new SyncStateManager(app), {
		targetFile: file.path, abortSignal, conflictStrategy, enabledFormats: ['tasks'], syncDirection: direction,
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
			api: { accessToken: 'fixture', clientId: 'fixture', clientSecret: 'fixture' },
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
