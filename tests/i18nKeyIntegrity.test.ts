/**
 * i18n 键完整性守卫
 *
 * 背景：`i18n.t()` 对缺失的键会原样返回键名，所以少一条翻译不会报错，
 * 只会在界面上显示 `common.open: [[路径]]` 这种字面量（2026-12-13 审查发现）。
 * 这条测试把「源码里用到的字面量键」与「两个 locale 的键集」对齐，
 * 让漏翻在 CI/本地就变红，而不是等用户看到。
 *
 * 只检查字面量调用；模板拼接的动态键（i18n.t(`modals.${x}...`)）不在检查范围。
 */

import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..');

function walk(dir: string, out: string[] = []): string[] {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (entry.name === 'node_modules' || entry.name === '__tests__' || entry.name === 'locales') continue;
			walk(full, out);
			continue;
		}
		if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
			out.push(full);
		}
	}
	return out;
}

function flattenKeys(value: unknown, prefix = '', out: Set<string> = new Set()): Set<string> {
	if (value && typeof value === 'object' && !Array.isArray(value)) {
		for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
			flattenKeys(child, prefix ? `${prefix}.${key}` : key, out);
		}
	} else {
		out.add(prefix);
	}
	return out;
}

function literalKeysInSource(files: string[]): Set<string> {
	const used = new Set<string>();
	for (const file of files) {
		const source = fs.readFileSync(file, 'utf8');
		for (const match of source.matchAll(/i18n\.t\(\s*['"]([A-Za-z0-9_.]+)['"]/g)) {
			used.add(match[1]);
		}
	}
	return used;
}

describe('i18n 键完整性', () => {
	const files = [...walk(path.join(ROOT, 'src')), path.join(ROOT, 'main.ts')];
	const used = literalKeysInSource(files);
	const locales = ['zh', 'en'] as const;

	it('源码里确实有可检查的字面量键（防止正则失效后测试假绿）', () => {
		expect(used.size).toBeGreaterThan(500);
	});

	for (const lang of locales) {
		it(`${lang}.json 覆盖源码里用到的每一个键`, () => {
			const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n/locales', `${lang}.json`), 'utf8')) as unknown;
			const available = flattenKeys(json);
			const missing = [...used].filter((key) => !available.has(key)).sort();
			expect(missing).toEqual([]);
		});
	}
});
