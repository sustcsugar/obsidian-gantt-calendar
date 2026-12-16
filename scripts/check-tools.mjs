import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const dest = mkdtempSync(join(tmpdir(), 'tracker-test-'));
const file = (name) => join(dest, name);
const read = (path) => readFileSync(path, 'utf8');
function invoke(script, args, ok = true, cwd = dest) {
	const r = spawnSync(process.execPath, [resolve('scripts/' + script + '.mjs'), ...args], {
		cwd,
		encoding: 'utf8',
	});
	assert.equal(r.status === 0, ok, r.stderr || script);
	if (!ok) assert(r.status > 0);
	return r.stdout.trim();
}
const tasks = (...args) => invoke('tasks', args);
const vault = (args, ok = true) => invoke('vault', args, ok, process.cwd());
let root;
try {
	// Native recursive cpSync can terminate Node 24.12 on Windows across drives.
	await cp('docs/tasks', file('docs/tasks'), { recursive: true });
	assert.equal(read(file('docs/tasks/ids.txt')), read('docs/tasks/ids.txt'));
	tasks('sync');
	const index = () => read(file('TODO.md'));
	const old = index();
	const key = tasks('new', '--title', 'Synthetic', '--slug', 'synthetic', '--area', '测试').split('\n')[0];
	assert.match(key, /^TSK-\d{3,}$/);
	const path = file('docs/tasks/' + key + '-synthetic.md');
	assert(index().includes(key));
	tasks('update', key, '--status', 'in-progress', '--note', 'start');
	tasks('archive', key, '--note', 'tested');
	assert.equal(index(), old);
	assert(read(file('docs/tasks/README.md')).includes(key));
	invoke('tasks', ['update', key, '--note', 'bypass archive'], false);
	tasks('reopen', key, '--note', 'again');
	assert(index().includes(key) && read(path).includes('tested') && read(path).includes('again'));
	const reopened = index();
	const dup = path.replace('synthetic.md', 'dup.md');
	copyFileSync(path, dup);
	invoke('tasks', ['sync'], false);
	rmSync(dup);
	for (let i = 1; i <= 100; i++) {
		const id = 'TSK-' + String(Number(key.split('-')[1]) + i).padStart(3, '0');
		writeFileSync(
			file('docs/tasks/' + id + '-old.md'),
			`# ${id} Old\nStatus: done\nPriority: P2\nArea: QA\nClosed: 2026-01-01\n`,
		);
	}
	tasks('sync');
	tasks('sync');
	assert.equal(index(), reopened);
	writeFileSync(file('TODO.md'), 'stale');
	invoke('tasks', ['check'], false);
	tasks('sync');
	tasks('check');
	assert.equal(index(), reopened);
	console.log('Archived +100, active bytes', Buffer.byteLength(reopened), Buffer.byteLength(index()));
	vault(['reset', dest], false);
	vault(['clean', dest], false);
	root = vault(['create']);
	const snapshot = () => ['plan.md', 'checks.md'].map((n) => read(join(root, n)));
	const initial = snapshot();
	vault(['install', root]);
	vault(['reset', root]);
	assert.deepEqual(snapshot(), initial);
	for (const n of [10000, 100000]) {
		vault(['reset', root, '--count', String(n)]);
		const scale = join(root, 'scale');
		assert.equal(
			readdirSync(scale).reduce((sum, f) => sum + read(join(scale, f)).split('\n').length, 10),
			n,
		);
	}
	console.log('Fixture lifecycle and scales passed');
} finally {
	if (root) vault(['clean', root]);
	rmSync(dest, { recursive: true, force: true });
}

await import('./check-tracker.mjs');
await import('./check-migration.mjs');
