// Independent audit. Do not import the task parser or index generator here.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const read = (file) => readFileSync(file, 'utf8');
const folder = 'docs/tasks/';
const todo = read('TODO.md'),
	archive = read(folder + 'README.md');
const seen = new Set(),
	evidence = new Set(),
	sources = new Set();
for (const file of readdirSync(folder).filter((f) => f.startsWith('TSK-') && f.endsWith('.md'))) {
	const id = file.split('-').slice(0, 2).join('-');
	const body = read(folder + file);
	assert(!seen.has(id) && body.includes('# ' + id + ' '), id);
	seen.add(id);
	const done = /^Status: (done|wontfix)$/m.test(body);
	assert.equal(todo.split('](' + folder + file + ')').length, done ? 1 : 2, id);
	assert.equal(archive.split('](' + file + ')').length, done ? 2 : 1, id);
	if (!body.includes('## 迁移来源 · 2026-12-15')) continue;
	for (const [, key, text] of body.matchAll(/^> \*\*(I?\d+)\*\* (.+)$/gm)) {
		// Compare with the original migration fingerprints, before the ID and directory rename.
		const original = text
			.replaceAll('../archive/report-', '../report-')
			.replace(/TSK-(?=\d{3})/g, 'L-').replaceAll('docs/tasks/', 'docs/issues/').replaceAll('../tasks/L-', '../issues/L-');
		const row = [id, key, createHash('sha256').update(original).digest('hex')].join(' ');
		assert(!evidence.has(row), row);
		evidence.add(row);
		sources.add(key);
	}
}
const recorded = read('docs/agents/history.sha256').trim().split('\n');
assert.deepEqual([...evidence].sort(), recorded.sort(), 'Changed migration evidence');
const required = new Set();
for (const range of '13-14 16-25 27 29-30 38-49 52 55 58-64 67 70 73 76 79-83 86-92 95-97 104-108 111-112 115-117 120-122 125-128 131-147 150-168 174 176 187-188 190-191 193-194 196-198 200-203 205-206 208-214'.split(
	' ',
)) {
	const [start, end = start] = range.split('-').map(Number);
	for (let n = start; n <= end; n++) required.add(String(n));
}
for (let n = 11; n <= 30; n++) if (n <= 23 || n >= 27) required.add('I' + n);
assert.deepEqual(sources, required);
for (const path of ['README.md', 'README_zh.md']) {
	const text = read(path)
		.split(/## (?:Roadmap|开发路线图)/)
		.at(-1);
	for (const term of ['Outlook', 'Microsoft To Do', 'CalDAV']) assert(text.includes(term), term);
}
console.log(`${sources.size} source lines, ${evidence.size} mappings, ${seen.size} unique tasks`);
