import { initialMerge, knownIndex } from './initial-merge.mjs';
import { existsSync, readdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { commit, safePath, withLock } from './transaction.mjs';
import { dir, read, planIndexes, inventory, checkIndexes } from './tasks.mjs';
import { checkQuotes, currentNames, ledger, original, upgraded } from './history.mjs';

const {
	values: { apply, resume, timeout },
} = parseArgs({
	options: {
		apply: { type: 'boolean' },
		resume: { type: 'boolean' },
		timeout: { type: 'string' },
	},
});
const old = 'docs/issues/';
function files(folder) {
	safePath(folder + 'README.md');
	return existsSync(folder) ? readdirSync(folder) : [];
}

function checkCurrent(recover = false) {
	const tasks = inventory();
	const details = new Map(tasks.map((t) => [t.file, t.body]));
	checkQuotes(details);
	if (recover) {
		const changes = [];
		for (const [file, after] of planIndexes(details)) {
			const before = existsSync(file) ? read(file) : undefined;
			if (before === after) continue;
			if (
				!knownIndex(file.replace(/^docs\/tasks\//, ''), before) &&
				before !== after.replace(/ · unverified$/gm, '')
			)
				throw Error('Unknown interrupted index ' + file);
			changes.push({ file, before: before ?? null, after });
		}
		if (changes.length) {
			console.log('Resume indexes', changes.map((change) => change.file).join(', '));
			if (!apply) return;
			commit(changes);
		}
	}
	console.log('Already migrated, ' + checkIndexes(tasks));
}

function upgradeLegacy(input) {
	const pages = new Map([...input].filter(([file]) => file.startsWith('L-')));
	checkQuotes(pages, true);
	const output = new Map(
		[...pages].map(([file, body]) => [currentNames(file), currentNames(body)]),
	);
	const indexes = planIndexes(output);
	for (const name of ['ids.txt', 'README.md', 'TODO.md']) {
		const target = name === 'TODO.md' ? name : dir + name;
		if (resume && knownIndex(name, input.get(name))) continue;
		const projected = currentNames(input.get(name) ?? '').replace(
			'docs/agents/issue-tracker.md',
			'docs/agents/task-tracker.md',
		);
		if (projected !== indexes.get(target).replace(/ · unverified$/gm, ''))
			throw Error(
				'Conflict in legacy index ' +
					name +
					'. Check the source. Use --resume only for interrupted initial indexes.',
			);
	}
	return output;
}

function migrate() {
	const legacy = files(old),
		current = files(dir);
	safePath(ledger);
	const recorded = existsSync(ledger) ? read(ledger) : null;
	if (legacy.length && current.length)
		throw Error('Mixed task directories, preserve both and inspect before migration');
	if (recorded === upgraded && current.length) {
		checkCurrent(resume);
		return;
	}
	if (!legacy.length || (recorded !== original && recorded !== null))
		throw Error('Unknown migration state or changed ledger');
	if (legacy.some((name) => !/^(?:L-\d+-[a-z0-9-]+\.md|README\.md|ids\.txt)$/.test(name)))
		throw Error('Unknown legacy file');
	const input = new Map(legacy.map((name) => [name, read(old + name)]));
	input.set('TODO.md', read('TODO.md'));
	const details = recorded === null ? initialMerge(input) : upgradeLegacy(input);
	checkQuotes(details);
	const indexes = planIndexes(details);
	const changes = [
		...[...details].map(([name, after]) => ({ file: dir + name, before: null, after })),
		...[...indexes].map(([file, after]) => ({
			file,
			before: file === 'TODO.md' ? input.get(file) : null,
			after,
		})),
		{ file: ledger, before: recorded, after: upgraded },
		...legacy.map((name) => ({ file: old + name, before: input.get(name), after: null })),
	];
	console.log(
		recorded === null ? 'Initial merge' : resume ? 'Resume upgrade' : 'Upgrade',
		'docs/issues/ → docs/tasks/, 149 source lines, 164 mappings',
	);
	if (!apply) {
		for (const file of details.keys()) console.log(dir + file);
		return;
	}
	commit(changes);
	checkCurrent();
}

withLock(migrate, { readOnly: !apply, timeout: Number(timeout ?? 30000) });
