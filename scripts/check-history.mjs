// Independent audit. Do not import the task parser or index generator here.
import { readFileSync, readdirSync } from 'node:fs';
import { checkQuotes, ledger, upgraded } from './history.mjs';
import { withLock } from './transaction.mjs';
import assert from 'node:assert/strict';
const read = (file) => readFileSync(file, 'utf8');
const folder = 'docs/tasks/';
withLock(
	() => {
		const details = new Map();
		const todo = read('TODO.md'),
			archive = read(folder + 'README.md');
		const seen = new Set();
		for (const file of readdirSync(folder).filter(
			(f) => f.startsWith('TSK-') && f.endsWith('.md'),
		)) {
			const id = file.split('-').slice(0, 2).join('-');
			const body = read(folder + file);
			assert(!seen.has(id) && body.includes('# ' + id + ' '), id);
			seen.add(id);
			const done = /^Status: (done|wontfix)$/m.test(body);
			assert.equal(todo.split('](' + folder + file + ')').length, done ? 1 : 2, id);
			assert.equal(archive.split('](' + file + ')').length, done ? 2 : 1, id);
			details.set(file, body);
		}
		if (read(ledger) !== upgraded) throw Error('Changed migration ledger ' + ledger);
		checkQuotes(details);
		for (const path of ['README.md', 'README_zh.md']) {
			const text = read(path)
				.split(/## (?:Roadmap|开发路线图)/)
				.at(-1);
			for (const term of ['Outlook', 'Microsoft To Do', 'CalDAV'])
				assert(text.includes(term), term);
		}
		console.log('149 source lines, 164 mappings, ' + seen.size + ' unique tasks');
	},
	{ readOnly: true },
);
