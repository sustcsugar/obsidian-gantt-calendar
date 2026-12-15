import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';

const {
	positionals: [cmd, path],
	values: { count },
} = parseArgs({ allowPositionals: true, options: { count: { type: 'string' } } });
const base = realpathSync(tmpdir());
const prefix = 'gc-synthetic-';
const marker = '.gc-fixture-v1';
const size = Number(count ?? 10);
if (
	!['create', 'clean', 'install', 'reset'].includes(cmd) ||
	(cmd === 'create' ? path : !path) ||
	![10, 10000, 100000].includes(size)
)
	throw Error('create [--count 10000|100000] or install|reset|clean PATH');
const root = cmd === 'create' ? mkdtempSync(join(base, prefix)) : resolve(path);
if (
	dirname(root) !== base ||
	!new RegExp('^' + prefix + '[a-zA-Z0-9]{6}$').test(basename(root)) ||
	lstatSync(root).isSymbolicLink() ||
	realpathSync(root) !== root
)
	throw Error('Not a synthetic vault');
const tag = join(root, marker);
if (cmd !== 'create' && (!lstatSync(tag).isFile() || readFileSync(tag, 'utf8') !== root))
	throw Error('Missing fixture marker');
if (cmd === 'clean') {
	rmSync(root, { recursive: true });
} else {
	if (cmd === 'create') writeFileSync(tag, root, { flag: 'wx' });
	const id = JSON.parse(readFileSync('manifest.json')).id;
	if (id !== 'gantt-calendar') throw Error('Unexpected plugin ID');
	const dest = '.obsidian/plugins/' + id;
	const files = ['main.js', 'manifest.json', 'styles.css'].map((name) => [
		dest + '/' + name,
		readFileSync(name),
	]);
	if (cmd !== 'install') {
		files.push(
			['.obsidian/community-plugins.json', JSON.stringify([id])],
			[
				dest + '/data.json',
				JSON.stringify({
					defaultView: 'gantt',
					enabledTaskFormats: ['tasks', 'dataview'],
					globalTaskFilter: '',
					enableTaskHierarchy: true,
				}),
			],
			[
				'plan.md',
				[
					'- [ ] Launch 🛫 2026-12-12 📅 2026-12-18 %%[tid:: aaaaaaaa]%%',
					'- [ ] Docs 🛫 2026-12-13 📅 2026-12-16 %%[tid:: bbbbbbbb]%% %%[parent:: aaaaaaaa]%%',
					'- [ ] Standup 🔁 every week 📅 2026-12-15',
					'- [ ] Same 📅 2026-12-17',
					'- [ ] Same 📅 2026-12-17',
				].join('\n'),
			],
			[
				'checks.md',
				[
					'- [ ] Review 🛫 2026-12-14 📅 2026-12-16 %%[parent:: bbbbbbbb]%%',
					'- [ ] Ship [start:: 2026-12-15] [due:: 2026-12-17] %%[parent:: aaaaaaaa]%%',
					'- [ ] Orphan %%[parent:: ffffffff]%%',
					'- [ ] Cycle one %%[tid:: cccccccc]%% %%[parent:: dddddddd]%%',
					'- [ ] Cycle two %%[tid:: dddddddd]%% %%[parent:: cccccccc]%%',
				].join('\n'),
			],
		);
		for (let i = 10; i < size; i += 500) {
			const lines = Array.from(
				{ length: Math.min(500, size - i) },
				(_, k) => `- [ ] Item ${i + k} 🛫 2026-12-12 📅 2026-12-18`,
			);
			files.push(['scale/' + i + '.md', lines.join('\n')]);
		}
	}
	if (cmd === 'reset') {
		for (const name of ['.obsidian', 'plan.md', 'checks.md', 'scale'])
			rmSync(join(root, name), { recursive: true, force: true });
	}
	for (const [name, content] of files) {
		const target = join(root, name);
		for (let p = target; p !== root; p = dirname(p)) {
			const stat = lstatSync(p, { throwIfNoEntry: false });
			if (stat && (stat.isSymbolicLink() || (p === target && stat.nlink !== 1)))
				throw Error('Unsafe fixture link');
		}
		mkdirSync(dirname(target), { recursive: true });
		if (dirname(target) !== root && !realpathSync(dirname(target)).startsWith(root + sep))
			throw Error('Outside fixture');
		if (existsSync(target)) rmSync(target);
		writeFileSync(target, content, { flag: 'wx' });
	}
	console.log(root);
}
