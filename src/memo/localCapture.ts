import { captureText } from './preferences';
import type { IncomingMessage, Server, ServerResponse } from 'http';
import { Platform, Setting, type ButtonComponent } from 'obsidian';
import type GanttCalendarPlugin from '../../main';
import { tr } from './model';
import { destination, now, settings, storeFor, today } from './service';

const host = '127.0.0.1';
const limit = 32768;
type Plugin = GanttCalendarPlugin;
type Session = {
	server?: Server;
	token?: string;
	requests: Map<string, { text: string; result: Promise<number> }>;
};
const sessions = new WeakMap<Plugin, Session>();

async function write(plugin: Plugin, text: string) {
	try {
		const config = settings(plugin);
		const day = today();
		const time = config.seconds || config.destination === 'notes' ? now() : now().slice(0, 5);
		const path = destination(plugin, config.destination, day, time);
		await storeFor(plugin).capture(captureText(text,config,true), day, time, config.destination, config.checkbox, path);
		return 201;
	} catch {
		return 500;
	}
}

async function capture(plugin: Plugin, session: Session, text: unknown, id: unknown) {
	if (sessions.get(plugin) !== session || plugin.settings.disabledViews?.includes('memo')) return 403;
	if (typeof text !== 'string' || !text.trim() || text.includes('\0') || text.length > limit ||
		typeof id !== 'string' || !id.trim() || id.length > 128) return 400;
	const previous = session.requests.get(id);
	if (previous) return previous.text === text ? previous.result : 409;
	// Bound the in-memory retry window. Never store text, credentials or IDs in synced settings.
	if (session.requests.size >= 256) session.requests.delete(session.requests.keys().next().value!);
	const result = write(plugin, text);
	session.requests.set(id, { text, result });
	return result;
}

function stop(session: Session) {
	const server = session.server;
	session.server = undefined;
	session.token = undefined;
	server?.close();
	server?.closeAllConnections?.();
}

export function registerLocalCapture(plugin: Plugin) {
	if (!Platform.isDesktopApp || Platform.isMobile || sessions.has(plugin)) return;
	const session: Session = { requests: new Map() };
	sessions.set(plugin, session);
	plugin.register(() => {
		stop(session);
		session.requests.clear();
		sessions.delete(plugin);
	});
	plugin.registerCliHandler?.('gantt-calendar:memo', tr('本地速记', 'Capture memo'), {
		text: { value: '<text>', description: tr('正文', 'Text'), required: true },
		id: { value: '<id>', description: tr('请求标识，用于去重', 'Request ID for retries') },
	}, async params => {
		const code = await capture(plugin, session, params.text, params.id ?? crypto.randomUUID());
		return code === 201 ? 'OK' : 'Error ' + code;
	});
}

function endpoint(session: Session) {
	const address = session.server?.address();
	return address && typeof address !== 'string' ? host + ':' + address.port : '';
}

async function receive(plugin: Plugin, session: Session, request: IncomingMessage, response: ServerResponse) {
	const finish = (code: number) => {
		response.writeHead(code, { Connection: 'close', 'Cache-Control': 'no-store' });
		response.end();
	};
	const token = session.token;
	const h = request.headers;
	if (!token || h.origin !== undefined || h.host !== endpoint(session) ||
		h.authorization !== 'Bearer ' + token) return finish(403);
	if (request.method !== 'POST' || request.url !== '/memo') return finish(404);
	if (h['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') return finish(415);
	if (Number(h['content-length']) > limit) return finish(413);
	try {
		const chunks: Buffer[] = [];
		let size = 0;
		for await (const chunk of request as AsyncIterable<Buffer>) {
			size += chunk.length;
			if (size > limit) return finish(413);
			chunks.push(chunk);
		}
		if (token !== session.token) return finish(403);
		const data = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { text?: unknown; id?: unknown };
		finish(await capture(plugin, session, data.text, data.id));
	} catch {
		finish(400);
	}
}

export function renderLocalCapture(el: HTMLElement, plugin: Plugin) {
	const session = sessions.get(plugin);
	if (!session) return;
	const row = new Setting(el).setName(tr('本机速记接口', 'Local memo capture'));
	const idle = tr('仅本次启动有效。仅允许本机使用临时令牌写入。', 'Session only. Requires a temporary token on this computer.');
	const failure = tr('本机接口不可用', 'Local capture unavailable');
	const refresh = (error = false) => {
		const address = endpoint(session);
		row.setDesc(error ? failure : address ? 'POST http://' + address + '/memo · JSON {text, id} · Authorization: Bearer …' : idle);
		toggle.setButtonText(session.server ? tr('停止', 'Stop') : tr('启动', 'Start'));
		copy.setDisabled(!address);
	};
	let toggle!: ButtonComponent, copy!: ButtonComponent;
	row.addButton(button => { toggle = button; }).addButton(button => { copy = button; });
	toggle.onClick(() => {
		if (session.server) {
			stop(session);
			refresh();
			return;
		}
		try {
			const http = (window as Window & { require?: (name: string) => typeof import('http') }).require?.('http');
			if (!http || sessions.get(plugin) !== session) return refresh(true);
			session.token = crypto.randomUUID();
			const server = http.createServer((req, res) => void receive(plugin, session, req, res));
			session.server = server;
			server.requestTimeout = 10000;
			server.maxConnections = 8;
			server.on('error', () => {
				if (session.server !== server) return;
				stop(session);
				refresh(true);
			});
			server.listen(0, host, () => refresh());
			refresh();
		} catch {
			stop(session);
			refresh(true);
		}
	});
	copy.setButtonText(tr('复制令牌', 'Copy token')).onClick(() => {
		if (session.token) void navigator.clipboard.writeText(session.token).catch(() => row.setDesc(failure));
	});
	refresh();
}
