import { RegularExpressions as patterns } from '../utils/RegularExpressions';
import { requestUrl } from 'obsidian';
import type GanttCalendarPlugin from '../../main';
import { API_ENDPOINTS } from '../data-layer/sources/api/providers/feishu/FeishuConstants';
import type { FetchFunction } from '../data-layer/sources/api/providers/feishu/FeishuTypes';
import { allowsFeishu, taskSyncEnabled } from '../settings/taskSync';

type Owner = Pick<GanttCalendarPlugin, 'taskSyncSignal'> & {
	settings: Pick<GanttCalendarPlugin['settings'], 'taskSyncEnabled' | 'syncConfiguration'>;
};

function check(owner: Owner, signal: AbortSignal, operation?: AbortSignal): void {
	if (operation?.aborted || signal.aborted || owner.taskSyncSignal !== signal || !taskSyncEnabled(owner.settings) ||
		!allowsFeishu(owner.settings.syncConfiguration)) throw new Error('Sync unavailable');
}

function checkedUrl(raw: string, origin: string): URL {
	let url: URL;
	try { url = new URL(raw); } catch { throw new Error('Invalid destination'); }
	if (url.origin !== origin || url.protocol !== 'https:' || url.username || url.password || url.hash ||
		!raw.startsWith(origin + '/') || raw !== url.href) throw new Error('Invalid destination');
	return url;
}

// Browser consent uses a separate origin. The callback is a parameter, never an HTTP destination.
export function openFeishuConsent(owner: Owner, raw: string): void {
	check(owner, owner.taskSyncSignal);
	const url = checkedUrl(raw, 'https://accounts.feishu.cn');
	if (url.origin + url.pathname !== API_ENDPOINTS.AUTH ||
		Array.from(url.searchParams.keys()).some(key => !['app_id', 'redirect_uri', 'scope', 'state'].includes(key))) {
		throw new Error('Invalid consent request');
	}
	window.open(url.href, '_blank', 'noopener,noreferrer');
}

function checkBody(token: boolean, body?: string): void {
	if (!body) throw new Error('Missing request body');
	if (token) {
		const form = new URLSearchParams(body);
		const grant = form.get('grant_type');
		const fields = ['client_id', 'client_secret', 'grant_type'];
		if (grant === 'authorization_code') fields.push('code', 'redirect_uri');
		else if (grant === 'refresh_token') fields.push('refresh_token');
		else throw new Error('Invalid grant');
		if (Array.from(form.keys()).length !== fields.length || fields.some(key => !form.has(key))) {
			throw new Error('Invalid token fields');
		}
	} else {
		try {
			const payload: unknown = JSON.parse(body);
			if (payload && typeof payload === 'object' && !Array.isArray(payload) &&
				Object.keys(payload).every(key => !['code', 'client_secret', 'access_token', 'refresh_token'].includes(key))) return;
		} catch { /* Never propagate parser diagnostics containing request data. */ }
		throw new Error('Invalid task body');
	}
}

function wait(ms: number, signal: AbortSignal, operation?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		const cleanup = () => {
			signal.removeEventListener('abort', cancel);
			operation?.removeEventListener('abort', cancel);
		};
		const cancel = () => {
			cleanup();
			window.clearTimeout(timer);
			reject(new Error('Sync cancelled'));
		};
		const timer = window.setTimeout(() => {
			cleanup();
			resolve();
		}, ms);
		signal.addEventListener('abort', cancel, { once: true });
		operation?.addEventListener('abort', cancel, { once: true });
	});
}

// Capture the lifetime once so turning sync back on cannot revive an old operation.
export function createFeishuRequest(owner: Owner, operation?: AbortSignal): FetchFunction {
	const signal = owner.taskSyncSignal;
	return async (raw, options = {}) => {
		check(owner, signal, operation);
		const url = checkedUrl(raw, 'https://open.feishu.cn');
		const { method = 'GET', body, headers = {} } = options;
		const token = raw === API_ENDPOINTS.TOKEN;
		const route = url.pathname.slice('/open-apis/task/v2/'.length);
		const task = url.pathname.startsWith('/open-apis/task/v2/');
		const read = method === 'GET' && (raw === API_ENDPOINTS.USER_INFO ||
			(task && patterns.feishuRead.test(route)));
		const create = method === 'POST' && raw === API_ENDPOINTS.TASK_LIST;
		const write = task && !url.search && ((method === 'POST' && patterns.feishuAddList.test(route)) ||
			(['PATCH', 'DELETE'].includes(method) && patterns.feishuTask.test(route)));
		if ((!read && !create && !write && !(token && method === 'POST')) ||
			Array.from(url.searchParams.keys()).some(k => !['page_size', 'page_token', 'user_id_type'].includes(k)) ||
			Object.keys(headers).some(k => k !== 'Content-Type' && k !== 'Authorization') ||
			(token ? headers.Authorization !== undefined : !patterns.feishuBearer.test(headers.Authorization ?? '') || ['Bearer undefined', 'Bearer null'].includes(headers.Authorization)) ||
			((read || method === 'DELETE') && body !== undefined)) throw new Error('Invalid Feishu request');

		if (!read && method !== 'DELETE') checkBody(token, body);
		const safeHeaders: Record<string, string> = {
			'Content-Type': token ? 'application/x-www-form-urlencoded' : 'application/json',
		};
		if (!token) safeHeaders.Authorization = headers.Authorization;
		// Never replay a token exchange or a create whose outcome is unknown.
		for (let attempt = 0; ; attempt++) {
			check(owner, signal, operation);
			let response;
			try {
				response = await requestUrl({ url: url.href, method, headers: safeHeaders, body, throw: false });
			} catch { throw new Error('Feishu transport failed'); }
			check(owner, signal, operation);
			const { status } = response;
			// Obsidian exposes neither redirect policy nor AbortSignal. Do not follow visible 3xx.
			if (status >= 300 && status < 400) throw new Error('Feishu redirect rejected');
			if (status >= 500 && !create && !token && attempt < 2) {
				await wait(1000 * (attempt + 1), signal, operation);
				continue;
			}
			return { status, text: response.text, headers: {} };
		}
	};
}
