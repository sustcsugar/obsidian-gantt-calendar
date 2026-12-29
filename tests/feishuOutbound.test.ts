/** @jest-environment jsdom */
import { requestUrl } from 'obsidian';
import { syncFeishuTasks } from '../src/commands/feishuCommands';
import { SyncManagerBridge } from '../src/managers/SyncManagerBridge';
import { FeishuOAuth } from '../src/data-layer/sources/api/providers/feishu/FeishuOAuth';
import { FeishuUserApi } from '../src/data-layer/sources/api/providers/feishu/FeishuUserApi';
import { FeishuTaskApi } from '../src/data-layer/sources/api/providers/feishu/FeishuTaskApi';
import { FeishuProvider } from '../src/data-layer/sources/api/providers/FeishuProvider';
import { createFeishuRequest, openFeishuConsent } from '../src/network/outbound';
import { API_ENDPOINTS as api } from '../src/data-layer/sources/api/providers/feishu/FeishuConstants';

jest.mock('obsidian', () => ({ ...jest.requireActual<typeof import('obsidian')>('obsidian'), requestUrl: jest.fn() }));
const http: (options: Parameters<typeof requestUrl>[0]) => Promise<Awaited<ReturnType<typeof requestUrl>>> = requestUrl;
const send = jest.mocked(http);
const headers = { Authorization: 'Bearer fixture' };
const owner = { settings: { taskSyncEnabled: true }, taskSyncSignal: new AbortController().signal };
beforeEach(() => { send.mockReset(); });
it.each(['http://open.feishu.cn', 'https://open.feishu.cn.evil.invalid', 'https://open.feishu.cn:8443',
	'https://user@open.feishu.cn', 'https://accounts.feishu.cn', 'https://evil.invalid@open.feishu.cn'])(
	'blocks untrusted origins or userinfo %s', async origin => {
		await expect(createFeishuRequest(owner)(origin + '/open-apis/task/v2/tasks', { headers })).rejects.toThrow();
		expect(send).not.toHaveBeenCalled();
	});
it('rejects credential confusion and visible redirects without replay', async () => {
	const request = createFeishuRequest(owner);
	await expect(request(api.TOKEN, { headers })).rejects.toThrow();
	await expect(request(api.TASK_LIST + '?access_token=fixture', { headers })).rejects.toThrow();
	await expect(request(api.USER_INFO, { headers: { ...headers, Cookie: 'fixture' } })).rejects.toThrow();
	expect(send).not.toHaveBeenCalled();
	send.mockResolvedValue({ status: 307, headers: { location: 'https://example.org' } } as never);
	await expect(request(api.USER_INFO, { headers })).rejects.toThrow();
	expect(send).toHaveBeenCalledTimes(1);
});
it.each(['master', 'operation'])('revokes retry on %s cancellation', async scope => {
	jest.useFakeTimers();
	const controller = new AbortController();
	const plugin = { settings: { taskSyncEnabled: true }, taskSyncSignal: controller.signal };
	const operation = new AbortController();
	const request = createFeishuRequest(plugin, operation.signal);
	send.mockResolvedValue({ status: 503 } as never);
	try {
		const result = expect(request(api.TASK_LIST, { headers })).rejects.toThrow();
		await jest.advanceTimersByTimeAsync(20);
		if (scope === 'master') {
			controller.abort();
			plugin.taskSyncSignal = new AbortController().signal;
		} else operation.abort();
		expect(jest.getTimerCount()).toBe(0);
		await jest.runAllTimersAsync();
		await result;
		await expect(request(api.USER_INFO, { headers })).rejects.toThrow();
		expect(send).toHaveBeenCalledTimes(1);
	} finally { jest.useRealTimers(); }
});

it('keeps desktop callback, grants, user, lists and task CRUD on their own routes', async () => {
	const credentials = { clientId: 'app', clientSecret: 'fixture', redirectUri: 'https://example.invalid/callback' };
	const browser = jest.spyOn(window, 'open').mockReturnValue(null);
	try {
		openFeishuConsent(owner, FeishuOAuth.getAuthUrl(credentials));
		const consent = new URL(String(browser.mock.calls[0][0]));
		expect(consent.origin).toBe('https://accounts.feishu.cn');
		expect(consent.searchParams.get('redirect_uri')).toBe(credentials.redirectUri);
		expect(consent.href).not.toContain('fixture');
		expect(consent.href).not.toContain('calendar');
	} finally { browser.mockRestore(); }
	const request = createFeishuRequest(owner);
	const task = { guid: 'r1', summary: 'Synthetic', updated_at: '123' };
	const reply = (data: unknown) => send.mockResolvedValueOnce({ status: 200, text: JSON.stringify(data) } as never);
	reply({ access_token: 'first', refresh_token: 'renew' });
	reply({ access_token: 'next' });
	reply({ code: 0, data: { user_id: 'u1' } });
	reply({ code: 0, data: { items: [{ guid: 'list' }] } });
	reply({ code: 0, data: { items: [task] } });
	reply({ code: 0, data: { items: [task] } });
	for (let i = 0; i < 4; i++) reply({ code: 0, data: { task } });
	await FeishuOAuth.exchangeCodeForToken(credentials, 'code', request);
	await FeishuOAuth.refreshAccessToken({ ...credentials, refreshToken: 'renew' }, request);
	await FeishuUserApi.getUserInfo('next', request);
	await FeishuTaskApi.getAllTaskLists('next', request);
	await FeishuTaskApi.getTasksByTaskList('next', 'list', 'List', request);
	const provider = new FeishuProvider({
		enabled: true, api: { ...credentials, provider: 'feishu', accessToken: 'next', tokenExpireAt: Date.now() + 60000 },
	} as ConstructorParameters<typeof FeishuProvider>[0], request);
	await provider.fetchAllFeishuTasks();
	await provider.createFeishuTask({ summary: 'Synthetic' });
	await provider.updateFeishuTask('r1', { summary: 'Changed' });
	await provider.deleteFeishuTask('r1');
	const calls = send.mock.calls.map(([input]) => {
		if (typeof input === 'string') throw new Error('Expected structured request');
		expect(new URL(input.url).origin).toBe('https://open.feishu.cn');
		if (input.url === api.TOKEN) expect(input.headers?.Authorization).toBeUndefined();
		else expect(input.headers?.Authorization).toBe('Bearer next');
		return input.method;
	});
	expect(calls).toEqual(['POST', 'POST', 'GET', 'GET', 'GET', 'GET', 'POST', 'GET', 'PATCH', 'DELETE']);
	const first = send.mock.calls[0][0];
	expect(typeof first === 'string' ? '' : first.body).toContain(encodeURIComponent(credentials.redirectUri));
});

it('blocks disabled calls and discards in-flight results on close', async () => {
	const settings = { taskSyncEnabled: false };
	const request = createFeishuRequest({ ...owner, settings });
	await expect(request(api.USER_INFO, { headers })).rejects.toThrow();
	expect(send).not.toHaveBeenCalled();
	settings.taskSyncEnabled = true;
	send.mockResolvedValue({ status: 200, text: 'private' } as never);
	const result = request(api.USER_INFO, { headers });
	settings.taskSyncEnabled = false;
	await expect(result).rejects.toThrow('Sync unavailable');
	expect(send).toHaveBeenCalledTimes(1);
});

it('never retries a failed grant or includes host error details', async () => {
	const request = createFeishuRequest(owner);
	send.mockResolvedValueOnce({ status: 503, text: 'secret' } as never);
	await expect(FeishuOAuth.refreshAccessToken({ clientId: 'app', clientSecret: 'secret', refreshToken: 'renew' }, request))
		.rejects.toThrow(/^HTTP 503$/);
	expect(send).toHaveBeenCalledTimes(1);
	send.mockRejectedValueOnce(new Error('sensitive host details'));
	await expect(request(api.USER_INFO, { headers })).rejects.toThrow(/^Feishu transport failed$/);
});

it('refreshes expired provider credentials and applies the new bearer to the next request', async () => {
	const provider = new FeishuProvider({
		enabled: true, api: { provider: 'feishu', clientId: 'app', clientSecret: 'fixture', refreshToken: 'old', tokenExpireAt: 1 },
	} as ConstructorParameters<typeof FeishuProvider>[0], createFeishuRequest(owner));
	const updated = jest.fn();
	provider.setConfigUpdateCallback(updated);
	send.mockResolvedValueOnce({ status: 200, text: JSON.stringify({ access_token: 'fresh', refresh_token: 'rotated' }) } as never)
		.mockResolvedValueOnce({ status: 200, text: JSON.stringify({ code: 0, data: { items: [] } }) } as never);
	await provider.fetchAllFeishuTasks();
	expect(updated).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'fresh', refreshToken: 'rotated' }));
	expect(send.mock.calls[1][0]).toMatchObject({ headers: { Authorization: 'Bearer fresh' } });
});

it.each(['microsoft-todo', 'custom'] as const)('denies %s credentials even if passed to the transport', async provider => {
	const syncConfiguration = {
		api: { provider, appId: 'fixture', accessToken: 'fixture' }, enabledSources: { api: true },
		feishuSyncTargetFile: 'synthetic.md', syncDirection: 'bidirectional', conflictResolution: 'local-win', syncInterval: 1,
	} as const;
	const plugin = { ...owner, settings: { taskSyncEnabled: true, syncConfiguration } };
	await expect(createFeishuRequest(plugin)(api.USER_INFO, { headers })).rejects.toThrow();
	expect(send).not.toHaveBeenCalled();
});

jest.mock('../src/ui/mobile/syncProgress', () => ({ showSyncProgress: () => ({ hide: jest.fn() }) }));
jest.mock('../src/ui/mobile/feedback', () => ({ notifyTask: jest.fn() }));
jest.mock('../src/data-layer/feishu-sync/syncService', () => ({
	createFeishuSyncService: (_app: unknown, provider: FeishuProvider) => ({
		async sync() {
			await provider.fetchAllFeishuTasks();
			return { errors: [], details: [] };
		},
	}),
}));

it('does not send on startup, shares the provider between manual and timer runs, and stops on pause', async () => {
	jest.useFakeTimers();
	const config = {
		api: { provider: 'feishu', clientId: 'app', clientSecret: 'fixture', accessToken: 'token', tokenExpireAt: Date.now() + 300000 },
		feishuSyncTargetFile: 'test.md', enabledSources: {}, syncInterval: 1, syncDirection: 'bidirectional', conflictResolution: 'local-win',
	} as const;
	const settings = { taskSyncEnabled: true, syncConfiguration: config };
	const plugin = { ...owner, settings, setSyncStatus: jest.fn(), clearSyncStatus: jest.fn() } as never;
	const bridge = new SyncManagerBridge(plugin);
	send.mockResolvedValue({ status: 200, text: JSON.stringify({ code: 0, data: { items: [] } }) } as never);
	try {
		bridge.initialize(config);
		await jest.advanceTimersByTimeAsync(59999);
		expect(send).not.toHaveBeenCalled();
		await syncFeishuTasks(plugin);
		expect(send).toHaveBeenCalledTimes(1);
		await jest.advanceTimersByTimeAsync(1);
		expect(send).toHaveBeenCalledTimes(2);
		settings.taskSyncEnabled = false;
		await syncFeishuTasks(plugin);
		await jest.advanceTimersByTimeAsync(120000);
		expect(send).toHaveBeenCalledTimes(2);
	} finally { bridge.destroy(); jest.useRealTimers(); }
});
