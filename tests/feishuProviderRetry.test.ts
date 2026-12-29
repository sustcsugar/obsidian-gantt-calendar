/** @jest-environment jsdom */
import { createFeishuRequest } from '../src/network/outbound';

import { requestUrl } from 'obsidian';
import { FeishuProvider } from '../src/data-layer/sources/api/providers/FeishuProvider';

jest.mock('obsidian', () => ({ ...jest.requireActual<typeof import('obsidian')>('obsidian'), requestUrl: jest.fn() }));

it.each([503, 429])('S01 创建请求收到 %i 不自动重复 POST', async status => {
	const provider = new FeishuProvider({
		enabled: true, syncDirection: 'bidirectional', conflictResolution: 'local-win',
		api: { clientId: 'fixture', clientSecret: 'fixture', accessToken: 'fixture', tokenExpireAt: Date.now() + 60000 },
	} as ConstructorParameters<typeof FeishuProvider>[0], createFeishuRequest({ settings: { taskSyncEnabled: true }, taskSyncSignal: new AbortController().signal }));
	const created: string[] = [];
	const http: (options: Parameters<typeof requestUrl>[0]) => Promise<Awaited<ReturnType<typeof requestUrl>>> = requestUrl;
	const send = jest.mocked(http);
	send.mockReset().mockImplementation(async options => {
		if (typeof options === 'string' || options.method !== 'POST') throw new Error('unexpected request');
		if (typeof options.body !== 'string') throw new Error('missing POST body');
		if (status === 503) created.push(options.body);
		return { status, json: {}, headers: {}, text: 'unavailable', arrayBuffer: new ArrayBuffer(0) };
	});
	const creation = provider.createFeishuTask({ summary: 'One' });
	await expect(creation).rejects.toThrow(String(status));
	if (status === 429) await expect(creation).rejects.toMatchObject({ creationRejected: true });
	expect(send).toHaveBeenCalledTimes(1);
	expect(created).toHaveLength(status === 503 ? 1 : 0);
});

it.each(['recover', 'fail', 'business'])('TSK-116 清单加入 %s 只重试清单，不重发建单', async scenario => {
	const provider = new FeishuProvider({
		enabled: true, syncDirection: 'bidirectional', conflictResolution: 'local-win',
		api: { clientId: 'fixture', clientSecret: 'fixture', accessToken: 'fixture', tokenExpireAt: Date.now() + 60000 },
	} as ConstructorParameters<typeof FeishuProvider>[0], createFeishuRequest({ settings: { taskSyncEnabled: true }, taskSyncSignal: new AbortController().signal }));
	const http: (options: Parameters<typeof requestUrl>[0]) => Promise<Awaited<ReturnType<typeof requestUrl>>> = requestUrl;
	let creates = 0;
	let joins = 0;
	jest.mocked(http).mockReset().mockImplementation(async options => {
		if (typeof options === 'string') throw new Error('invalid request');
		const join = options.url.endsWith('/r2/add_tasklist');
		if (join) joins++;
		else if (options.method === 'POST') creates++;
		const status = join && (scenario === 'fail' || (scenario === 'recover' && joins === 1)) ? 503 : 200;
		const code = join && scenario === 'business' ? 123 : 0;
		return { status, json: { code, data: { task: { guid: 'r2' } } }, headers: {}, text: JSON.stringify({ code, data: { task: { guid: 'r2' } } }), arrayBuffer: new ArrayBuffer(0) };
	});
	jest.useFakeTimers();
	try {
		const creation = provider.createFeishuTask({ summary: 'One' }, 'target');
		const assertion = scenario === 'recover' ? expect(creation).resolves.toMatchObject({ guid: 'r2' })
			: expect(creation).rejects.toThrow('r2');
		await jest.runAllTimersAsync();
		await assertion;
		expect(creates).toBe(1);
		expect(joins).toBe(scenario === 'recover' ? 2 : scenario === 'fail' ? 3 : 1);
	} finally { jest.useRealTimers(); }
});
