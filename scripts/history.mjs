import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { destinationRanges } from './documents.mjs';

// Standalone audit inputs. Never derive a baseline from the current task directory.
export const ledger = 'docs/agents/history.sha256';
export const marker = '## 迁移来源 · 2026-12-15';
export const hash = (text) => createHash('sha256').update(text).digest('hex');
const frozen = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
export const sources = JSON.parse(frozen('sources-20261215.json'));
const table = frozen('migration-20261215.txt');
if (hash(table) !== '1038f9a7102b0377d636def2ea88623f946c8df9b6ba9af788c5b0b2bd692fe8')
	throw Error('Changed migration-20261215.txt');
export function currentNames(text) {
	return text
		.replace(/(?<![A-Za-z])L-(?=\d{3})/g, 'TSK-')
		.replaceAll('docs/issues/', 'docs/tasks/')
		.replaceAll('../issues/', '../tasks/');
}

function expand(part) {
	if (part.startsWith('I')) return [part];
	const [a, b = a] = part.split('-').map(Number);
	return Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
}

export const entries = table
	.trimEnd()
	.split('\n')
	.slice(1)
	.map((entry, i) => {
		const [refs, slug, state, alias, priority, area, title, note] = entry.split('|');
		const keys = refs.split(',').flatMap(expand);
		if (i < 13) keys.push('I' + (11 + i));
		return {
			id: 'L-' + String(i + 1).padStart(3, '0'),
			keys,
			slug,
			state,
			alias,
			priority,
			area,
			title,
			note,
		};
	});
const rows = entries.flatMap(({ id, keys }) =>
	keys.map((key) => [id, key, hash(sources[key])].join(' ')),
);
export const original = rows.join('\n') + '\n';
// Exact 7f2f32b ledger, including each task, source key and sanitized SHA-256 in order.
if (
	hash(original) !== 'c8e97b3c7ebe5435b3330e14d9ab46bb95a2a670df7b6989d458334cb289370a' ||
	Object.keys(sources).length !== 149 ||
	rows.length !== 164 ||
	new Set(entries.flatMap((e) => e.keys)).size !== 149
)
	throw Error('Changed 2026-12-15 migration snapshot or mapping');
export const upgraded = currentNames(original);

function withoutTargets(text) {
	for (const { start, end } of destinationRanges(text).reverse())
		text = text.slice(0, start) + '\0' + text.slice(end);
	return text;
}

export function checkQuotes(details, legacy = false) {
	const expected = new Map(entries.map((e) => [legacy ? e.id : currentNames(e.id), e.keys]));
	for (const [file, body] of details) {
		const id = file.match(/^(?:TSK|L)-\d+/)?.[0];
		const keys = expected.get(id);
		const quotes = [...body.matchAll(/^> \*\*(I?\d+)\*\* (.+)$/gm)];
		if (!keys && !quotes.length && !body.includes(marker)) continue;
		if (!keys || body.split('\n' + marker + '\n').length !== 2 || quotes.length !== keys.length)
			throw Error('Missing or extra migration evidence ' + file);
		const section = body.split('\n' + marker + '\n')[1].split(/\n## /)[0];
		for (const [i, [line, key, text]] of quotes.entries()) {
			const source = sources[key];
			if (
				keys[i] !== key ||
				!section.includes(line) ||
				(legacy ? text !== source : withoutTargets(text) !== withoutTargets(currentNames(source)))
			)
				throw Error('Changed migration evidence ' + file + ' ' + key);
		}
		expected.delete(id);
	}
	if (expected.size) throw Error('Missing migration evidence ' + [...expected.keys()].join(', '));
}
