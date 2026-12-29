import { test } from 'node:test';
import { fixtureGit, withForeignGit } from './fixture-git.mjs';
import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const docs = ['check:tasks', 'check:docs', 'check:moves'];
const gantt = ['build', 'check:artifact', 'test', 'bench:gantt', 'test:visual', 'bench:browser'];
const full = [...docs, 'lint', 'check:rules', 'build', 'check:artifact', 'scan', 'check:tools', 'check:verify', ...gantt.slice(2)];

function project(t, scripts = {}) {
	const cwd = mkdtempSync(join(tmpdir(), 'verify-project-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const write = (path, data) => {
		const file = join(cwd, path);
		mkdirSync(resolve(file, '..'), { recursive: true });
		writeFileSync(file, data);
	};
	const read = (path) => readFileSync(join(cwd, path), 'utf8');
	const { git, env: gitEnv } = fixtureGit(cwd);
	write('.gitignore', 'artifacts/\n');
	write('manifest.json', '{"version":"1.2.3"}');
	write('package.json', JSON.stringify({
		scripts: {
			...Object.fromEntries(full.map((key) => [key, 'node stage.cjs'])),
			...scripts,
		},
	}));
	write('stage.cjs', "require('fs').appendFileSync('artifacts/steps', process.env.npm_lifecycle_event + '\\n')");
	git('add', '.');
	git('-c', 'user.email=local@example.invalid', '-c', 'user.name=Test', 'commit', '-qm', 'base');
	function run(script, args = [], env = {}) {
		return spawnSync(process.execPath, [resolve('scripts', script + '.mjs'), ...args], {
			cwd, encoding: 'utf8',
			env: { ...gitEnv, CI: '', GITHUB_ACTIONS: '', VERIFY_BASE: '', ...env },
		});
	}
	function verify(scope, env, expected = 0) {
		write('artifacts/steps', '');
		const result = run('verify', scope ? ['--scope', scope, '--task', 'TSK-125'] : [], env);
		assert.equal(result.status, expected, result.stdout + result.stderr);
		return JSON.parse(read('artifacts/verify.json'));
	}
	return { cwd, gitEnv, write, read, git, verify, run, steps: () => read('artifacts/steps').trim().split('\n') };
}

test('fixture git and CLI ignore inherited repository and index settings', (t) => {
	withForeignGit(() => {
		const fixture = project(t);
		assert.equal(fixture.git('status', '--porcelain'), '');
		fixture.write('docs/tasks/TSK-001-demo.md', '# TSK-001 Demo\nStatus: open\nPriority: P1\nArea: QA\n');
		assert.ok(JSON.parse(fixture.run('context').stdout).git);
	});
});

test('untracked docs select only documentation checks and identify the exact inputs', (t) => {
	const p = project(t);
	p.write('docs/计划 A.md', '# A');
	const result = p.verify('auto');
	assert.deepEqual(p.steps(), docs);
	assert.deepEqual(result.tasks, ['TSK-125']);
	assert.equal(result.inputs.commit, p.git('rev-parse', 'HEAD'));
	assert.match(result.inputs.index, /^[a-f0-9]{64}$/);
	assert.match(result.inputs.worktree, /^[a-f0-9]{64}$/);
	assert.equal(result.status, 'passed');
	assert.equal(result.steps.build.status, 'skipped');
});

test('staged gantt plus unstaged documentation and tracker work use their union', (t) => {
	const p = project(t);
	p.write('src/gantt/demo.ts', 'export {}');
	p.git('add', 'src/gantt/demo.ts');
	p.write('docs/agents/validation.md', 'help');
	p.write('scripts/tasks.mjs', 'export {}');
	const result = p.verify('docs');
	assert.deepEqual(p.steps(), [...docs, 'build', 'check:artifact', 'check:tools', ...gantt.slice(2)]);
	assert.deepEqual(result.scopes, ['docs', 'tracker', 'gantt']);
	assert.equal(result.steps.lint.status, 'skipped');
});

test('artifact check follows build in every scope that builds and fails the run on a stale pair', (t) => {
	const p = project(t, { 'check:artifact': 'node -e "process.exit(7)"' });
	const result = p.verify('gantt', {}, 7);
	// The failing step exits before stage.cjs can log it; build passing and the rest pending fixes the order.
	assert.deepEqual(p.steps(), ['build']);
	assert.equal(result.steps.build.status, 'passed');
	assert.equal(result.steps['check:artifact'].status, 'failed');
	assert.equal(result.steps['check:artifact'].exit, 7);
	assert.equal(result.steps.test.status, 'pending');
	assert.deepEqual(result.rerun, ['gantt']);
});

test('full verification propagates scanner failure after artifact validation', (t) => {
	const p = project(t, { scan: 'node -e "process.exit(2)"' });
	const result = p.verify('full', {}, 2);
	assert.deepEqual(p.steps(), full.slice(0, full.indexOf('scan')));
	assert.equal(result.steps.scan.status, 'failed');
	assert.equal(result.steps.scan.exit, 2);
	assert.equal(result.steps['check:tools'].status, 'pending');
});

for (const [reason, change, scope, env] of [
	['default', 'docs/new.md'],
	['CI', 'docs/new.md', 'auto', { CI: 'true' }],
	['shared', 'package-lock.json', 'docs'],
	['unknown', 'new-tool.rb', 'auto'],
	['validator', 'scripts/verify.mjs', 'auto'],
]) {
	test(reason + ' requires full verification and records why', (t) => {
		const p = project(t);
		p.write(change, 'change');
		const report = p.verify(scope, env);
		assert.deepEqual(p.steps(), full);
		assert.deepEqual(report.scopes, ['full']);
		assert(report.reasons.includes(reason));
		assert.equal(report.environment.node, process.version);
		assert.equal(report.environment.os, process.platform);
		assert(Date.parse(report.ended) >= Date.parse(report.started));
		assert(report.steps.build.seconds > 0);
		assert.deepEqual(JSON.parse(p.read('artifacts/verify-full.json')), report);
	});
}

test('mid-run changes invalidate a passing subset and preserve the last full result', (t) => {
	const p = project(t, { 'check:docs': "node -e \"require('fs').writeFileSync('docs/plan.md','new')\"" });
	p.write('docs/plan.md', 'new');
	p.verify();
	const previous = p.read('artifacts/verify-full.json');
	p.write('docs/plan.md', 'old');
	const result = p.verify('docs', {}, 1);
	assert.equal(result.status, 'stale');
	assert.deepEqual(result.rerun, ['docs']);
	assert.notEqual(result.inputs.worktree, result.finalInputs.worktree);
	assert.equal(p.read('artifacts/verify-full.json'), previous);
});

test('failure preserves completed steps without treating pending work as passed', (t) => {
	const p = project(t, { 'check:docs': 'node -e "process.exit(9)"' });
	const result = p.verify('docs', {}, 9);
	assert.equal(result.status, 'failed');
	assert.equal(result.steps['check:tasks'].status, 'passed');
	assert.equal(result.steps['check:docs'].exit, 9);
	assert.equal(result.steps['check:moves'].status, 'pending');
	assert.deepEqual(result.rerun, ['docs']);
});

async function stopVerification(t, force) {
	const p = project(t, { 'check:docs': 'node -e "console.log(12345678);setTimeout(()=>{},1200)"' });
	const relay = process.platform === 'win32' && !force;
	// Windows child.kill() always terminates the process. Deliver the console interrupt
	// event inside the fixture so the real verifier can finish writing its report.
	if (relay) {
		p.write('artifacts/interrupt.cjs', "process.once('message', () => process.emit('SIGINT')); process.channel.unref()");
	}
	const child = fork(resolve('scripts/verify.mjs'), ['--scope', 'docs'], {
		execArgv: relay ? ['--require', './artifacts/interrupt.cjs'] : [],
		stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
		cwd: p.cwd, env: { ...p.gitEnv, CI: '', GITHUB_ACTIONS: '' },
	});
	createInterface({ input: child.stdout }).on('line', (line) => {
		if (line.trim() !== '12345678') return;
		if (relay) child.send('interrupt');
		else child.kill(force ? 'SIGKILL' : 'SIGTERM');
	});
	const code = await new Promise((resolve) => child.once('close', resolve));
	assert.notEqual(code, 0);
	const report = JSON.parse(p.read('artifacts/verify.json'));
	assert.equal(report.steps['check:tasks'].status, 'passed');
	assert.equal(report.steps['check:moves'].status, 'pending');
	return { code, report };
}

test('interrupting a running verification records the interrupted step', async (t) => {
	const { code, report } = await stopVerification(t, false);
	assert.equal(code, process.platform === 'win32' ? 130 : 143);
	assert.equal(report.status, 'interrupted');
	assert.equal(report.steps['check:docs'].status, 'interrupted');
});

test('force killing a running verification leaves only an incomplete report', async (t) => {
	const { report } = await stopVerification(t, true);
	assert.equal(report.status, 'running');
	assert.equal(report.steps['check:docs'].status, 'running');
});

test('context summarizes three project areas read-only and distinguishes stale inputs from private data', (t) => {
	const p = project(t);
	for (const [id, area] of [['001', '甘特'], ['002', '同步'], ['003', '工程'], ['004', '文档']]) {
		const status = id === '004' ? 'done\nClosed: 2026-01-01' : 'open';
		p.write('docs/tasks/TSK-' + id + '-demo.md',
			'# TSK-' + id + ' Demo\nStatus: ' + status + '\nPriority: P1\nArea: ' + area + '\n');
	}
	p.git('add', 'docs');
	const ctx = (...args) => {
		const r = p.run('context', args);
		assert.equal(r.status, 0, r.stderr);
		assert.doesNotMatch(r.stdout, /do-not-print/);
		return JSON.parse(r.stdout);
	};
	const initial = ctx();
	assert.equal(initial.version, '1.2.3');
	assert.equal(initial.git.staged.length, 4);
	assert.deepEqual(initial.stats, { active: 3, archived: 1 });
	assert.equal(initial.verification.freshness, 'unknown');
	const original = p.git('status', '--porcelain');
	for (const [area, id] of [['gantt', '001'], ['sync', '002'], ['tracker', '003']]) {
		const summary = ctx(area);
		assert.deepEqual(summary.tasks.map((task) => task.id), ['TSK-' + id]);
		assert(summary.navigation.length > 0);
	}
	assert.equal(p.git('status', '--porcelain'), original);
	p.verify('docs');
	p.write('.env', 'do-not-print');
	p.write('config/.npmrc.local', 'do-not-print');
	p.write('data.json', 'do-not-print');
	p.write('.obsidian/private.md', 'do-not-print');
	p.write('artifacts/private.txt', 'do-not-print');
	p.write('vault/个人笔记.md', 'do-not-print');
	p.write('notes/private.md', 'do-not-print');
	p.write('private/auth.json', 'do-not-print');
	assert.equal(ctx().verification.freshness, 'current');
	p.write('docs/new.md', 'do-not-print');
	p.write('docs/tasks/TSK-001-demo.md', p.read('docs/tasks/TSK-001-demo.md') + '\ndo-not-print');
	const changed = ctx('gantt');
	assert.equal(changed.git.untracked, 8);
	assert.equal(changed.git.unstaged.length, 1);
	assert.equal(changed.verification.freshness, 'stale');
	rmSync(join(p.cwd, '.git'), { recursive: true });
	assert.equal(ctx().git, null);
	assert.equal(ctx().verification.freshness, 'unknown');
});

test('Actions checks the staged tree against the supplied base and links the report to a run attempt', (t) => {
	const p = project(t, { 'check:moves': 'node moves.cjs' });
	p.write('moves.cjs', "require('fs').writeFileSync('artifacts/args',JSON.stringify(process.argv.slice(2)))");
	const base = p.git('rev-parse', 'HEAD');
	const report = p.verify('auto', {
		GITHUB_ACTIONS: 'true', GITHUB_RUN_ID: '81', GITHUB_RUN_ATTEMPT: '2', VERIFY_BASE: base,
	});
	assert.equal(report.run, '81-2');
	assert.equal(report.base, base);
	assert.deepEqual(JSON.parse(p.read('artifacts/args')), ['--staged', '--base', base]);
});

// Synthetic plugin directories for check-artifact. The bundle and stylesheet are
// minimal stand-ins that keep the shapes the real check reads: a JSX attribute
// object with "data-sidebar-panel" keys, a sidebar selector with the same key,
// and a plugin id used to locate the example-vault copy.
const bundleWith = (keys) => '/*banner*/(0,jsx)("div",{' + keys.map((k) => `"data-sidebar-panel":"${k}"`).join(',') + ',hidden:!1});';
const cssWith = (keys) => '.gc-sidebar__content{flex:1}' + keys.map((k) => `.gc-sidebar__content > div[data-sidebar-panel=${k}]{height:100%}`).join('');
const manifestText = '{"id":"gantt-calendar","version":"9.9.9"}';

function pluginFixture(t) {
	const cwd = mkdtempSync(join(tmpdir(), 'artifact-fixture-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const dir = (name) => join(cwd, name);
	const write = (root, path, data) => {
		mkdirSync(resolve(join(root, path), '..'), { recursive: true });
		writeFileSync(join(root, path), data);
	};
	const build = dir('build');
	const synced = join(build, 'example-vault/.obsidian/plugins/gantt-calendar');
	const complete = (root, js = bundleWith(['memo', 'taskList']), css = cssWith(['memo', 'taskList'])) => {
		for (const [name, data] of [['main.js', js], ['styles.css', css], ['manifest.json', manifestText]]) {
			write(root, name, data);
		}
	};
	complete(build);
	for (const name of ['main.js', 'styles.css', 'manifest.json']) write(synced, name, readFileSync(join(build, name)));
	const run = (args = [], cwd = build) => spawnSync(process.execPath, [resolve('scripts/check-artifact.mjs'), ...args], {
		cwd, encoding: 'utf8',
	});
	return { cwd, build, synced, dir, write, complete, run };
}

test('artifact check passes when the bundle emits every selector key and the example-vault copy matches', (t) => {
	const f = pluginFixture(t);
	const result = f.run();
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /Build consistent: main\.js emits data-sidebar-panel for memo, taskList/);
});

test('artifact check rejects a stylesheet that targets a wrapper the bundle never emits', (t) => {
	const f = pluginFixture(t);
	// Old JavaScript (no memo wrapper) paired with the new stylesheet that sizes it.
	f.complete(f.build, bundleWith(['taskList']), cssWith(['memo', 'taskList']));
	for (const name of ['main.js', 'styles.css']) f.write(f.synced, name, readFileSync(join(f.build, name)));
	const result = f.run();
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /styles\.css targets data-sidebar-panel=memo but main\.js never emits it/);
});

test('artifact check rejects an example-vault copy that lags the build', (t) => {
	const f = pluginFixture(t);
	f.write(f.synced, 'styles.css', 'stale');
	const result = f.run();
	assert.notEqual(result.status, 0);
	assert.match(result.stderr, /example-vault copy differs from build: styles\.css/);
});

test('delivery comparison passes only for an identical set of three files', (t) => {
	const f = pluginFixture(t);
	const vault = f.dir('vault-plugin');
	f.complete(vault);
	const ok = f.run(['--target', vault, '--against', f.build]);
	assert.equal(ok.status, 0, ok.stderr);
	assert.match(ok.stdout, /All 3 delivered files match the trusted build\./);
});

test('delivery comparison names each missing or tampered file and exits non-zero', (t) => {
	const f = pluginFixture(t);
	const vault = f.dir('vault-plugin');
	f.complete(vault);
	f.write(vault, 'main.js', bundleWith(['taskList']));
	rmSync(join(vault, 'styles.css'));
	const result = f.run(['--target', vault, '--against', f.build]);
	assert.equal(result.status, 1);
	assert.match(result.stdout, /DIFFERENT\s+main\.js\s+expected [a-f0-9]{64}\s+actual [a-f0-9]{64}/);
	assert.match(result.stdout, /DIFFERENT\s+styles\.css\s+expected [a-f0-9]{64}\s+actual MISSING \(Missing file:/);
	assert.match(result.stdout, /match\s+manifest\.json/);
	assert.match(result.stderr, /2 of 3 delivered files are missing or differ/);
	// The trusted build and the target are untouched by a failed comparison.
	assert.equal(readFileSync(join(f.build, 'styles.css'), 'utf8'), cssWith(['memo', 'taskList']));
	assert.equal(lstatSync(join(vault, 'styles.css'), { throwIfNoEntry: false }), undefined);
});

test('delivery comparison refuses to compare a directory with itself', (t) => {
	const f = pluginFixture(t);
	const result = f.run(['--target', f.build, '--against', join(f.build, '.')]);
	assert.equal(result.status, 1);
	assert.match(result.stderr, /self-comparison cannot verify anything/);
	const partial = f.run(['--target', f.build]);
	assert.equal(partial.status, 1);
	assert.match(partial.stderr, /Expected --against DIR/);
});
