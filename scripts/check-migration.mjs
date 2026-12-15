import { fixtureGit } from './fixture-git.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { execFileSync, fork } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const cwd = mkdtempSync(join(tmpdir(), 'task-migration-'));
const { git, env } = fixtureGit(cwd);
const read = (file) => readFileSync(join(cwd, file), 'utf8');
function write(file, body) {
	mkdirSync(dirname(join(cwd, file)), { recursive: true });
	writeFileSync(join(cwd, file), body);
}
function snapshot() {
	return readdirSync(cwd, { recursive: true, withFileTypes: true })
		.filter((f) => f.isFile() && !f.parentPath.startsWith(join(cwd, '.git')))
		.map((f) => {
			const file = join(f.parentPath, f.name);
			return file + '\n' + readFileSync(file, 'utf8');
		})
		.sort();
}
const run = (script, ...args) =>
	execFileSync(process.execPath, [resolve('scripts/' + script + '.mjs'), ...args], {
		cwd,
		env,
		encoding: 'utf8',
		stdio: 'pipe',
	});
const migrate = (...args) => run('migrate', ...args);
const ledger = 'docs/agents/history.sha256';
const old = 'docs/issues/';
const current = 'docs/tasks/';
const rows = JSON.parse(readFileSync('scripts/sources-20261215.json', 'utf8'));
const ids = readFileSync(current + 'ids.txt', 'utf8')
	.trim()
	.split('\n')
	.slice(0, 99)
	.map((f) => f.replace(/^TSK-/, 'L-'));
const first = current + 'TSK-001-writeback-base-cached-object.md';
const original = readFileSync(ledger, 'utf8').replace(/^TSK-/gm, 'L-');
function legacy() {
	write(ledger, original);
	write(old + 'ids.txt', ids.join('\n') + '\n');
	write(
		old + 'README.md',
		'# 任务归档\n\n[当前任务](../../TODO.md) · 原位归档，重开沿用原编号。由详情自动生成。\n',
	);
	let todo =
		'# 当前任务\n\n[归档](docs/issues/README.md) · [维护流程](docs/agents/issue-tracker.md) · 自动生成，请编辑详情后运行 `npm run tasks -- sync`。\n\n## 待办\n\n';
	for (const file of ids) {
		const id = file.slice(0, 5);
		const quotes = original
			.split('\n')
			.filter((s) => s.startsWith(id + ' '))
			.map((s) => {
				const key = s.split(' ')[1];
				return '> **' + key + '** ' + rows[key];
			});
		write(
			old + file,
			'# ' +
				id +
				' Synthetic\n\nStatus: open\nPriority: P0\nArea: QA\n\n## 迁移来源 · 2026-12-15\n\n' +
				quotes.join('\n>\n') +
				'\n\n## 进展\n\nPreserve this note.\n',
		);
		todo += '- [' + id + ' Synthetic](docs/issues/' + file + ') · P0 · open\n';
	}
	write('TODO.md', todo);
}

function initialMerge() {
	const source = (count, prefix = '') =>
		Array.from(
			{ length: count },
			(_, i) => rows[prefix + (i + 1)]?.replaceAll('\\|', '|') ?? '',
		).join('\n') + '\n';
	write('TODO.md', source(214));
	write(old + 'README.md', source(30, 'I'));
	for (const [i, file] of ids.slice(0, 13).entries()) {
		const status = [6, 11, 13].includes(i + 1) ? 'done' : 'open';
		write(
			old + file,
			'# ' +
				file.slice(0, 5) +
				' Synthetic\n\nStatus: ' +
				status +
				'\nPriority: P0\nArea: QA\n\nOriginal note.\n',
		);
	}
}

async function interrupt() {
	const child = fork(resolve('scripts/migrate.mjs'), ['--apply'], {
		cwd,
		env: { ...env, TRACKER_PAUSE_AFTER: first },
		stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
	});
	const exited = once(child, 'exit');
	try {
		await Promise.race([
			once(child, 'message'),
			exited.then(() => assert.fail('Did not pause during migration')),
		]);
		assert.throws(() => run('tasks', 'sync', '--timeout', '50'), /timeout/i);
	} finally {
		child.kill('SIGKILL');
		await exited;
	}
	assert.throws(() => migrate(), /interrupted/i);
	migrate('--apply', '--resume');
	const recovered = snapshot();
	migrate('--apply', '--resume');
	assert.deepEqual(snapshot(), recovered);
}

function blocked(pattern) {
	const before = snapshot();
	assert.throws(() => migrate(), pattern);
	assert.throws(() => migrate('--apply'), pattern);
	assert.deepEqual(snapshot(), before);
}

try {
	for (const name of ['README.md', 'README_zh.md']) write(name, readFileSync(name));

	initialMerge();
	const savedTodo = read('TODO.md'),
		savedIndex = read(old + 'README.md');
	write('TODO.md', savedTodo + 'modified');
	blocked(/source/i);
	write('TODO.md', savedTodo);
	const preview = snapshot();
	assert.match(migrate(), /initial/i);
	assert.deepEqual(snapshot(), preview);
	await interrupt();
	assert.match(run('tasks', 'show', 'T34'), /Original note/);
	assert.match(run('tasks', 'show', 'TSK-099'), /214/);
	run('check-history');
	console.log('Authenticated initial merge, interrupted recovery and aliases passed');
	write('TODO.md', savedTodo);
	write(current + 'README.md', savedIndex);
	rmSync(join(cwd, current + 'ids.txt'));
	assert.match(migrate('--resume'), /resume/i);
	migrate('--apply', '--resume');
	run('tasks', 'check');
	run('check-history');
	rmSync(join(cwd, 'docs'), { recursive: true });

	legacy();

	const source = read(old + ids[0]);
	write(old + ids[0], source.replace('T34', 'T340'));
	blocked(/evidence/i);
	write(old + ids[0], source);
	write(first, 'Unrelated change');
	blocked(/mixed/i);
	rmSync(join(cwd, first));
	write(ledger, original.replace('140', '141'));
	blocked(/ledger/i);
	write(ledger, original);
	console.log('Tampered ledger, changed quote and conflicting destination refused');

	for (const name of ['README.md', 'README_zh.md']) write(name, 'Outlook Microsoft To Do CalDAV');
	for (const name of [
		'assets/gantt-hierarchy/wide-row-lines.png',
		'plans/2026-12-15-gantt-hierarchy-ux-spec.md',
		'report-gantt-engine-2026-12-15.md',
		'report-gantt-hierarchy-ux-review-2026-12-15.md',
		'report-gantt-hierarchy-ux-validation-2026-12-15.md',
		'report-task-fields-2026-12-15.md',
	]) write('docs/' + name, 'Fixture');
	write('docs/agents/issue-tracker.md', '[目录](../issues/) · [归档](../issues/README.md)');
	write('docs/archive/report.md', '[L-001][task]\n\n[task]: ../issues/' + ids[0] + '#进展\n\n`[例](../issues/)`');
	write('AGENTS.md', '[流程](docs/agents/issue-tracker.md)');
	write(old + ids[0], source + '\n[流程](../agents/issue-tracker.md)\n');
	for (const conflict of ['docs/agents/task-tracker.md', 'docs/moves/legacy-tasks.json']) {
		write(conflict, 'Personal changes');
		blocked(/existing|already exists/i);
		rmSync(join(cwd, conflict));
	}
	git('add', '.');
	git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'legacy');
	const initial = snapshot();
	assert.match(migrate(), /upgrade/i);
	assert.deepEqual(snapshot(), initial);
	migrate('--apply');
	run('tasks', 'check');
	assert.match(run('tasks', 'show', 'L-001'), /Preserve this note/);
	assert.match(run('check-history'), /149 source lines, 164 mappings, 99 unique tasks/);
	assert.equal(read(ledger), readFileSync(ledger, 'utf8'));
	assert.match(run('check-moves'), /failed=0/);
	assert.equal(read('AGENTS.md'), '[流程](docs/agents/task-tracker.md)');
	assert.equal(read('docs/archive/report.md'),
		'[L-001][task]\n\n[task]: ../tasks/TSK-001-writeback-base-cached-object.md#进展\n\n`[例](../issues/)`');
	git('add', '.');
	assert.match(run('check-moves', '--staged'), /failed=0/);
	assert.equal(readdirSync(join(cwd, old)).length, 0);
	const upgraded = snapshot();
	migrate('--apply');
	assert.deepEqual(snapshot(), upgraded);
	console.log('Legacy upgrade, read-only preview and idempotent retry passed');

	const detail = read(first);
	write(first, detail.replace('](TSK-001-writeback-base-cached-object.md)', '](nested/new.md)'));
	run('check-history');
	write(first, read(first).replace('T34', 'T340'));
	assert.throws(() => run('check-history'), /evidence/i);
	blocked(/evidence/i);
	write(first, detail);
	console.log('Renamed link accepted, modified text rejected');

	rmSync(join(cwd, 'docs'), { recursive: true });
	legacy();
	write('TODO.md', savedTodo);
	write(old + 'README.md', savedIndex);
	rmSync(join(cwd, old + 'ids.txt'));
	assert.match(migrate('--resume'), /resume/i);
	migrate('--apply', '--resume');
	run('tasks', 'check');
	run('check-history');
	console.log('Pre-journal interruption recovered using authenticated input fingerprints');
} finally {
	rmSync(cwd, { recursive: true, force: true });
}
