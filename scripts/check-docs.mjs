import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import assert from 'node:assert/strict';

const read = (file) => readFileSync(file, 'utf8');
const { scripts } = JSON.parse(read('package.json'));
const files = ['README.md', 'README_zh.md', 'AGENTS.md', 'TODO.md', 'docs/README.md', 'docs/archive/report-project-2026-12-15.md'];
for (const dir of ['docs/tasks', 'docs/agents']) {
	for (const name of readdirSync(dir)) if (name.endsWith('.md')) files.push(join(dir, name));
}
const commands = (s) =>
	Array.from(s.matchAll(/\bnpm (?:run ([\w:-]+)|(test))\b/g), (m) => m[1] || m[2]).sort();
const slug = (text) =>
	text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s_-]/gu, '')
		.replace(/ /g, '-');
for (const file of files) {
	const content = read(file);
	for (const [, url] of content.matchAll(/\]\(([^)\s]+)\)/g)) {
		if (/^(https?:|mailto:)/.test(url)) continue;
		const [path, anchor] = decodeURIComponent(url).split('#');
		const target = path ? join(dirname(file), path) : file;
		assert(existsSync(target), file + ' → ' + url);
		if (anchor && target.endsWith('.md'))
			assert(
				[...read(target).matchAll(/^#+ (.+)$/gm)].some((m) => slug(m[1]) === anchor),
				file + ' → ' + url,
			);
	}
	if (file.includes('tasks/') || file.includes('tasks\\')) continue;
	assert(!content.replace(/git show [a-f0-9]{7,40}:CLAUDE\.md/g, '').includes('CLAUDE.md'), file + ' has obsolete instructions');
	for (const cmd of commands(content)) assert(Object.hasOwn(scripts, cmd), file + ' → ' + cmd);
	for (const [, path] of content.matchAll(/`((?:src|tests|scripts)\/[\w./-]+)`/g))
		assert(existsSync(path), file + ' → ' + path);
}
const [en, zh] = files.slice(0, 2).map(read);
const progress = (text) =>
	[
		...text
			.split(/## (?:Roadmap|开发路线图)/)
			.at(-1)
			.matchAll(/^- \[([ x])\]/gm),
	].map((m) => m[1]);
assert.deepEqual(commands(en), commands(zh), 'README commands differ');
assert.deepEqual(progress(en), progress(zh), 'Roadmap states differ');
for (const text of [en, zh]) {
	assert(
		/^- \[x\] (Explicit parent|跨笔记显式父子)/m.test(text) &&
			/^- \[ \] (Infer subtasks|根据 Markdown 缩进)/m.test(text),
		'Hierarchy status',
	);
	for (const key of [
		'verify',
		'test:visual',
		'bench:gantt',
		'bench:browser',
		'check:tasks',
		'check:docs',
		'vault',
	])
		assert(commands(text).includes(key), key);
}
console.log(files.length, 'documents checked');
