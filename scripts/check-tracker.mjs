import { once } from 'node:events';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFile, fork } from 'node:child_process';
import {
	mkdtempSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
	symlinkSync,
	renameSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const cwd = mkdtempSync(join(tmpdir(), 'task-cli-'));
const cli = resolve('scripts/tasks.mjs');
const read = (file) => readFileSync(join(cwd, file), 'utf8');
const run = async (...args) =>
	(await promisify(execFile)(process.execPath, [cli, ...args], { cwd })).stdout.trim();
async function race(start) {
	const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => start(i)));
	const failed = results.filter((r) => r.status === 'rejected');
	assert.equal(failed.length, 0, failed[0]?.reason.message);
	return results.map((r) => r.value);
}

// Inject only into the isolated CLI child, leaving the real filesystem and writer checks in place.
async function withWriterReadFailure(count, ...args) {
	const preload = `
		import fs from 'node:fs';
		import { syncBuiltinESMExports } from 'node:module';
		const read = fs.readdirSync;
		let remaining = ${count};
		fs.readdirSync = (path, ...options) => {
			if (path === 'artifacts/tracker/writer' && remaining-- > 0) {
				throw Object.assign(new Error('writer scandir EPERM'), { code: 'EPERM' });
			}
			return read(path, ...options);
		};
		syncBuiltinESMExports();
	`;
	const url = 'data:text/javascript,' + encodeURIComponent(preload);
	return promisify(execFile)(process.execPath, ['--import', url, cli, ...args], { cwd });
}

async function interrupt(args, path) {
	const child = fork(cli, args, {
		cwd,
		stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
		env: { ...process.env, TRACKER_PAUSE_AFTER: path },
	});
	const done = once(child, 'exit');
	try {
		await Promise.race([
			once(child, 'message'),
			done.then(() => {
				throw Error('No interruption point');
			}),
		]);
		await assert.rejects(withWriterReadFailure(100, 'sync', '--timeout', '100'), /writer scandir EPERM/);
		await assert.rejects(run('sync', '--timeout', '50'), /timeout.*sync/i);
		await assert.rejects(run('check'), /busy/i);
	} finally {
		child.kill('SIGKILL');
		await done;
	}
}
try {
	mkdirSync(join(cwd, 'docs/tasks'), { recursive: true });
	const create = (slug) => ['new', '--title', slug, '--slug', slug, '--area', 'QA'];
	const keys = await race((i) => run(...create('job-' + i)));
	assert.equal(new Set(keys.map((key) => key.split('\n')[0])).size, 20);
	assert.equal(read('docs/tasks/ids.txt').trim().split('\n').length, 20);
	await run('check');
	const first = 'TSK-001';
	const page = 'docs/tasks/' + read('docs/tasks/ids.txt').split('\n')[0];
	await race((i) => run('update', first, '--note', 'parallel-' + i + '!'));
	for (let i = 0; i < 20; i++) assert.equal(read(page).split('parallel-' + i + '!').length, 2);
	await run('check');
	console.log('20 concurrent creates and 20 appends passed');
	await withWriterReadFailure(1, 'update', first, '--note', 'retry-writer-read!');
	assert.equal(read(page).split('retry-writer-read!').length, 2);
	await run('check');
	const retry = [...create('recover'), '--operation-id', 'recover-1'];
	await interrupt(retry, 'docs/tasks/TSK-021-recover.md');
	await assert.rejects(run('check'), /sync/);
	await run('sync');
	await run('sync');
	assert.match(await run(...retry), /^TSK-021/);
	await assert.rejects(run(...create('other'), '--operation-id', 'recover-1'), /conflict/i);
	assert.equal(read('docs/tasks/ids.txt').trim().split('\n').length, 21);
	const archive = ['archive', first, '--note', 'closed!', '--operation-id', 'archive-1'];
	await interrupt(archive, 'TODO.md');
	await run(...archive);
	await run(...archive);
	assert.equal(read(page).split('closed!').length, 2);
	assert(read('docs/tasks/README.md').includes(first));
	await run('check');
	console.log('Lock timeout, interrupted detail/index and idempotent recovery passed');
	await run('reopen', first, '--note', 'restart');
	const revision = () => createHash('sha256').update(read(page)).digest('hex');
	const expected = ['--expected-version', revision()];
	const edits = await Promise.allSettled([
		run('archive', first, '--note', 'finish', ...expected),
		run('update', first, '--note', 'adjust', '--priority', 'P1', ...expected),
	]);
	assert.equal(edits.filter((e) => e.status === 'fulfilled').length, 1);
	await assert.rejects(
		run('update', first, '--note', 'overwrite', '--title', 'stale', ...expected),
		/conflict/i,
	);
	assert(!read(page).includes('overwrite'));
	const next = [...create('guard'), '--operation-id', 'guard-1'];
	await interrupt(next, 'docs/tasks/TSK-022-guard.md');
	const original = read('TODO.md');
	writeFileSync(join(cwd, 'TODO.md'), 'other changes');
	await assert.rejects(run('sync'), /Conflict at TODO.md/);
	assert.equal(read('TODO.md'), 'other changes');
	writeFileSync(join(cwd, 'TODO.md'), original);
	await run(...next);
	await run('check');
	console.log('Competing edits and recovery conflicts passed');
	const sample = 'TSK-002';
	assert.match(read('TODO.md'), /TSK-002 .* · unverified/);
	const edit = (id, ...args) => run('update', id, '--note', 'record', ...args);
	await edit(sample, '--verification', 'needs-regression', '--priority', 'P0');
	assert.match(read('TODO.md'), /TSK-002 .* · needs-regression/);
	await assert.rejects(edit(sample, '--verification', 'passed'), /Invalid/);
	await run('check');
	const query = async (...args) => JSON.parse(await run(...args, '--json'));
	const filters = [
		'--area',
		'QA',
		'--verification',
		'needs-regression',
		'--priority',
		'P0',
		'--status',
		'needs-triage',
	];
	assert.deepEqual(
		(await query('list', ...filters)).map((t) => t.id),
		[sample],
	);
	assert.equal((await query('stats', ...filters)).total, 1);
	assert.equal((await query('list', '--all'))[0].id, sample);
	const samplePath = 'docs/tasks/' + read('docs/tasks/ids.txt').split('\n')[1];
	const details = read(samplePath).replace('Area: QA', 'Area: QA\nAliases: T77.1');
	writeFileSync(
		join(cwd, samplePath),
		details +
			'\n## 历史问题\n\n50ms 内又在日历\n\n## 历史证据\n\n旧代码行\n' +
			'\n## 复核前进展\n\n旧进度\n\n## 进展\n\n新进度\n' +
			'\n## 迁移来源 · 2026-12-15\n\n> **1** historical-only\n',
	);
	await run('sync');
	assert.equal((await query('show', 'T77.1')).id, sample);
	assert.equal(
		(await query('show', sample)).version,
		createHash('sha256').update(read(samplePath)).digest('hex'),
	);
	assert.deepEqual((await query('search', 'historical-only'))[0].matches, ['history']);
	assert.deepEqual((await query('search', 'record'))[0].matches, ['current']);
	await run('archive', sample, '--note', 'ready');
	for (const term of ['50ms 内又在日历', '旧代码行', '旧进度'])
		assert.deepEqual((await query('search', term, '--all'))[0].matches, ['history']);
	assert.deepEqual((await query('search', '新进度', '--all'))[0].matches, ['current']);
	assert(!(await query('list')).some((t) => t.id === sample));
	assert((await query('list', '--all')).some((t) => t.id === sample));
	assert.equal((await query('show', 'T77.1')).status, 'done');
	await run('reopen', sample, '--note', 'reassess');
	console.log('Combined queries, alias and historical search passed');
	const peer = 'TSK-003',
		main = 'TSK-004';
	await edit(sample, '--depends-on', peer, '--related', main);
	assert.deepEqual((await query('show', main)).related, [sample]);
	await edit(main, '--related', sample);
	await assert.rejects(edit(sample, '--related', sample), /self/i);
	await assert.rejects(edit(sample, '--related', 'TSK-543'), /missing/i);
	await assert.rejects(edit(peer, '--depends-on', sample), /cycle/i);
	assert.deepEqual((await query('show', peer)).dependsOn, []);
	await run('archive', peer, '--duplicate-of', main, '--note', 'same case');
	assert.equal((await query('show', peer)).duplicateOf, main);
	assert((await query('show', peer)).body.includes('](TSK-004-'));
	await assert.rejects(edit(main, '--duplicate-of', sample), /chain/i);
	await assert.rejects(edit(sample, '--duplicate-of', peer), /chain/i);
	await edit(sample, '--depends-on', 'none');
	assert.deepEqual((await query('show', sample)).dependsOn, []);
	await run('check');
	console.log('Relationship and cycle checks passed');
	const saved = read(samplePath);
	// Unprivileged Windows accounts can create directory junctions but not file symlinks.
	const linked = join(cwd, process.platform === 'win32' ? 'docs/tasks' : samplePath);
	const privatePath = join(cwd, 'private-target');
	renameSync(linked, privatePath);
	symlinkSync(privatePath, linked, process.platform === 'win32' ? 'junction' : 'file');
	await assert.rejects(run('show', sample), /unsafe/i);
	await assert.rejects(edit(sample, '--title', 'overwrite'), /unsafe/i);
	assert.equal(read(samplePath), saved);
} finally {
	rmSync(cwd, { recursive: true, force: true });
}
