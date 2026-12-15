import { once } from 'node:events';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFile, fork } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
} finally {
	rmSync(cwd, { recursive: true, force: true });
}
