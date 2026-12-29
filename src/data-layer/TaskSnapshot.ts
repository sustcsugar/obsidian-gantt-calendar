import type { App, TFile } from 'obsidian';

const KEY = 'gantt-calendar:task-lines';
const OFF = KEY + ':disabled';
export type Row = [number, string, number?];
type Entry = [string, Row[]];

export function revision(file: TFile): string {
	return [file.stat.mtime, file.stat.ctime, file.stat.size].join('/');
}

// Detect accidental damage, including a syntactically valid truncated task list.
function checksum(text: string): number {
	let hash = 0;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash, 31) + text.charCodeAt(i) | 0;
	return hash;
}

/** Obsidian scopes these keys to the current vault on this device. */
export class TaskSnapshot {
	private entries = new Map<string, Entry>();
	private key = '';
	// The vault snapshot outlives popouts. Schedule and cancel on the main window.
	private timer?: number;
	private enabled = false;

	constructor(private app: App) {}

	start(config: string): void {
		this.stop();
		this.key = '2/' + config;
		try {
			this.enabled = !this.app.loadLocalStorage(OFF);
			if (!this.enabled) return;
			const saved = this.app.loadLocalStorage(KEY) as { data: string; sum: number } | null;
			if (!saved || typeof saved.data !== 'string' || checksum(saved.data) !== saved.sum) return;
			const [key, entries] = JSON.parse(saved.data) as [string, [string, Entry][]];
			if (key === this.key) this.entries = new Map(entries);
		} catch {
			this.entries.clear();
		}
	}

	get(file: TFile): Row[] | undefined {
		const entry = this.entries.get(file.path);
		if (!Array.isArray(entry) || entry[0] !== revision(file) || !Array.isArray(entry[1])) return;
		let last = 0;
		for (const row of entry[1]) {
			if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || row[0] <= last || typeof row[1] !== 'string') return;
			if (row.length > 2 && (!Number.isSafeInteger(row[2]) || !row[2] || row[2] >= row[0])) return;
			last = row[0];
		}
		return entry[1];
	}

	update(path: string, entry?: Entry): void {
		if (!this.enabled) return;
		if (entry && this.entries.get(path)?.[1] === entry[1]) return;
		if (entry) this.entries.set(path, entry);
		else if (!this.entries.delete(path)) return;
		if (this.timer === undefined) this.timer = window.setTimeout(() => this.flush(), 250);
	}

	prune(paths: Set<string>): void {
		for (const path of this.entries.keys()) if (!paths.has(path)) this.update(path);
	}

	private flush(): void {
		if (this.timer === undefined) return;
		window.clearTimeout(this.timer);
		this.timer = undefined;
		try {
			const data = JSON.stringify([this.key, [...this.entries]]);
			this.app.saveLocalStorage(KEY, { data, sum: checksum(data) });
		} catch {
			// Storage may be unavailable or full. The repository remains authoritative.
			this.enabled = false;
			this.entries.clear();
		}
	}

	setEnabled(enabled: boolean): void {
		if (!enabled) this.app.saveLocalStorage(KEY, null);
		this.app.saveLocalStorage(OFF, !enabled);
		this.enabled = enabled;
		if (!enabled) {
			if (this.timer !== undefined) window.clearTimeout(this.timer);
			this.timer = undefined;
			this.entries.clear();
		}
	}

	stop(): void {
		this.flush();
		this.entries.clear();
		this.enabled = false;
	}
}
