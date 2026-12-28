import { captureText } from './preferences';
import { Platform, Setting, type ButtonComponent } from 'obsidian';
import type GanttCalendarPlugin from '../../main';
import { tr } from './model';
import { destination, now, settings, storeFor, today } from './service';

const host = '127.0.0.1';
const limit = 32768;
type Plugin = GanttCalendarPlugin;

/**
 * Structural view of the Node `http` pieces this module uses. Declared locally so the plugin's
 * type-check never depends on `@types/node` (Obsidian's review environment has none), while the
 * runtime module stays external and is loaded only on desktop.
 */
type LocalAddress = { port: number };
type LocalServer = {
	listen(port: number, host: string, onListening: () => void): void;
	close(): void;
	closeAllConnections?(): void;
	on(event: 'error', listener: (error: unknown) => void): void;
	address(): LocalAddress | string | null;
	requestTimeout?: number;
	maxConnections?: number;
};
/** Mirrors Node's `IncomingHttpHeaders`: well-known single-value headers are strings, others may be repeated. */
type LocalHeaders = Record<string, string | string[] | undefined> & {
	host?: string;
	origin?: string;
	authorization?: string;
	'content-type'?: string;
	'content-length'?: string;
};
type LocalRequest = {
	method?: string;
	url?: string;
	headers: LocalHeaders;
	[Symbol.asyncIterator](): AsyncIterableIterator<Uint8Array>;
};
type LocalResponse = {
	writeHead(code: number, headers: Record<string, string>): void;
	end(): void;
};
type LocalHttp = { createServer(handler: (request: LocalRequest, response: LocalResponse) => void): LocalServer };

type Session = {
	server?: LocalServer;
	token?: string;
	requests: Map<string, { text: string; result: Promise<number> }>;
};
const sessions = new WeakMap<Plugin, Session>();

/** Only the desktop app runs under Electron with Node available; mobile and browser have no `require`. */
const isDesktop = () => Platform.isDesktopApp && !Platform.isMobile;

/**
 * Resolve Node's `http` module at runtime behind a desktop guard. It is never bundled (Node builtins
 * stay external) and never requested on mobile, so mobile startup has no Node dependency. The loaded
 * value is narrowed from `unknown` by a runtime shape check before use.
 */
function loadHttp(): LocalHttp | undefined {
	if (!isDesktop()) return undefined;
	const loader = (window as { require?: unknown }).require;
	if (typeof loader !== 'function') return undefined;
	const loaded: unknown = loader.call(window, 'http');
	if (!loaded || typeof loaded !== 'object') return undefined;
	const { createServer } = loaded as Partial<LocalHttp>;
	return typeof createServer === 'function' ? { createServer } : undefined;
}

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
	if (!isDesktop() || sessions.has(plugin)) return;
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

async function receive(plugin: Plugin, session: Session, request: LocalRequest, response: LocalResponse) {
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
		const chunks: Uint8Array[] = [];
		let size = 0;
		for await (const chunk of request) {
			size += chunk.byteLength;
			if (size > limit) return finish(413);
			chunks.push(chunk);
		}
		if (token !== session.token) return finish(403);
		const data = JSON.parse(chunkBytes(chunks)) as { text?: unknown; id?: unknown };
		finish(await capture(plugin, session, data.text, data.id));
	} catch {
		finish(400);
	}
}

/**
 * `Buffer` is a real global in Electron's renderer and in the test runtime, but its type lives in
 * `@types/node`, which Obsidian's review environment lacks. Read it from the global object and narrow
 * to just the slice we use so this file type-checks anywhere; mobile never reaches here.
 */
type BufferLike = { concat(list: readonly Uint8Array[]): { toString(encoding: string): string } };
function chunkBytes(chunks: Uint8Array[]): string {
	const buffer = (window as { Buffer?: unknown }).Buffer;
	if (!buffer || typeof (buffer as Partial<BufferLike>).concat !== 'function') throw new Error('Buffer unavailable');
	return (buffer as BufferLike).concat(chunks).toString('utf8');
}

export function renderLocalCapture(el: HTMLElement, plugin: Plugin) {
	if (!isDesktop()) return;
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
			const http = loadHttp();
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
