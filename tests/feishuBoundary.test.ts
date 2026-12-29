import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function sources(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return sources(path);
		return /\.tsx?$/.test(path) && !path.endsWith('.test.ts') ? [path] : [];
	});
}

it('keeps host requests in a single module and rejects alternate sync transports', () => {
	const gateway = join('src', 'network', 'outbound.ts');
	const files = [...sources('src'), 'main.ts'];
	const hits: string[] = [];
	for (const file of files) {
		const code = readFileSync(file, 'utf8');
		if (/\brequestUrl\b/.test(code)) hits.push(file);
		if (file.includes('data-layer') || /feishuCommands|SyncSettingsBuilder|SyncManagerBridge|outbound/.test(file)) {
			expect(code).not.toMatch(/(?<![.\w])(?<!static async )fetch\s*\(|\bXMLHttpRequest\b|\b(?:window|globalThis)\.fetch\s*\(|\b(?:axios|node:https?)\b|\brequest\s*[,}].*from ['"]obsidian/);
		}
	}
	expect(hits).toEqual([gateway]);
	expect(readFileSync(gateway, 'utf8').match(/\brequestUrl\s*\(/g)).toHaveLength(1);
});
