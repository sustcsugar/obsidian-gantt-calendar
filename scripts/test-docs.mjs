import test from 'node:test';
import { fixtureGit, withForeignGit } from './fixture-git.mjs';
import assert from 'node:assert/strict';
import {
	mkdtempSync,
	copyFileSync,
	mkdirSync,
	writeFileSync,
	rmSync,
	readFileSync,
	renameSync,
	symlinkSync,
	unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';

function repo(t) {
	const cwd = mkdtempSync(join(tmpdir(), 'docs-test-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const { git, env: gitEnv } = fixtureGit(cwd);
	const write = (file, body) => {
		mkdirSync(dirname(join(cwd, file)), { recursive: true });
		writeFileSync(join(cwd, file), body);
	};
	const read = (file) => readFileSync(join(cwd, file), 'utf8');
	const save = () => {
		git('add', '.');
		git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
	};
	const run = (script, ...args) => {
		const result = spawnSync(process.execPath, [join(import.meta.dirname, script + '.mjs'), ...args], {
			cwd,
			env: gitEnv,
			encoding: 'utf8',
		});
		return { status: result.status, out: result.stdout + result.stderr };
	};
	write('package.json', '{"scripts":{"tasks":"node scripts/tasks.mjs"}}');
	write('.gitignore', '/artifacts/\n/node_modules/\n');
	save();
	return { cwd, gitEnv, git, write, read, save, run };
}

test('fixture git and CLI ignore inherited repository and index settings', (t) => {
	withForeignGit(() => {
		const fixture = repo(t);
		assert.equal(fixture.git('status', '--porcelain'), '');
		assert.equal(fixture.run('check-moves').status, 0);
	});
});

test('temporary Git repos ignore caller configuration even with spaces and Unicode in the path', (t) => {
	const cwd = mkdtempSync(join(tmpdir(), 'Git 验证 '));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const previous = process.env.GIT_CONFIG_GLOBAL;
	try {
		process.env.GIT_CONFIG_GLOBAL = join(cwd, 'caller.config');
		writeFileSync(process.env.GIT_CONFIG_GLOBAL, '[fixture]\n\tforeign = yes\n');
		const { git } = fixtureGit(cwd);
		assert.equal(git('config', '--default', 'no', '--get', 'fixture.foreign'), 'no');
		mkdirSync(join(cwd, '.git/hooks'), { recursive: true });
		writeFileSync(join(cwd, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
		git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'test');
		assert.equal(git('log', '-1', '--format=%s'), 'test');
	} finally {
		if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL;
		else process.env.GIT_CONFIG_GLOBAL = previous;
	}
});

test('audit locates missing archived images and new fragments, skips samples and private files', (t) => {
	const { write, run } = repo(t);
	write('docs/archive/指南.md', '# 旧\n![丢失](图.png)\n```\n[示例](skip.md)\n```');
	write('docs/plans/新 计划.md', '# 中文\n# 中文\n[错误](#过期)\n[有效](#中文-1)');
	write('extra/说明.md', '[引用][a]\n\n[a]: <../docs/plans/新 计划.md#中文>\n\n[转义](x\\(1\\).txt)');
	write('extra/x(1).txt', '');
	write('node_modules/ignored.md', '[secret](private.md)');
	write('artifacts/ignored.md', '[secret](private.md)');
	const { status, out } = run('docs', 'audit');
	assert.equal(status, 1);
	assert.match(out, /指南.md:2:1.*图.png/);
	assert.match(out, /新 计划.md:3:1.*过期/);
	assert.doesNotMatch(out, /skip.md|private.md|中文-1/);
	assert.match(out, /unclassified.*extra\/说明.md/);
	assert.match(out, /discovered=3 checked=3 .*failed=2/);
	write('docs/archive/图.png', 'image');
	write('docs/plans/新 计划.md', '# 中文\n# 中文\n[有效](#中文-1)');
	assert.equal(run('docs', 'check').status, 0);
});

test('move check separates untracked destinations from staged files and never stages changes', (t) => {
	const { cwd, git, write, save, run } = repo(t);
	write('docs/旧.md', '[图](a.png)');
	write('docs/a.png', Buffer.from([0, 255]));
	save();
	renameSync(join(cwd, 'docs/旧.md'), join(cwd, 'docs/新.md'));
	git('add', '-u');
	const state = () => git('status', '--porcelain=v1', '-z', '--untracked-files=all');
	const before = state();
	const work = run('check-moves');
	assert.equal(work.status, 0, work.out);
	assert.match(work.out, /moved.*旧.md.*新.md/);
	const index = run('check-moves', '--staged');
	assert.equal(index.status, 1);
	assert.match(index.out, /missing.*旧.md/);
	assert.equal(state(), before);
	git('add', 'docs/新.md');
	write('docs/新.md', '[图](不存在.png)');
	assert.equal(run('check-moves', '--staged').status, 0);
	const changed = run('check-moves');
	assert.equal(changed.status, 1);
	assert.match(changed.out, /不存在.png/);
});

test('edited moves must match reviewed edits, original bytes and binary attachments', (t) => {
	const { cwd, write, save, run } = repo(t);
	write('docs/old.md', '# Original\n![image](a.png)');
	write('docs/a.png', Buffer.from([0, 255]));
	save();
	rmSync(join(cwd, 'docs/old.md'));
	write('docs/new.md', '# Revised\n![image](a.png)');
	const preview = run('check-moves', '--preview', 'docs/old.md', 'docs/new.md');
	assert.equal(preview.status, 0, preview.out);
	assert.match(preview.out, /Revised/);
	write('docs/moves/first.json', preview.out);
	assert.match(run('check-moves').out, /moved and edited/);
	write('docs/new.md', '# Other\n![image](a.png)');
	assert.equal(run('check-moves').status, 1);
	write('docs/new.md', '# Revised\n![image](a.png)');
	write('docs/a.png', Buffer.from([0, 254]));
	const changed = run('check-moves');
	assert.equal(changed.status, 1);
	assert.match(changed.out, /attachment.*a.png/);
});

test('move checks use the migration parent across push ranges', (t) => {
	const { cwd, git, write, save, run } = repo(t);
	const base = git('rev-parse', 'HEAD');
	write('docs/old.md', '# Original');
	save();
	const parent = git('rev-parse', 'HEAD');
	unlinkSync(join(cwd, 'docs/old.md'));
	write('docs/new.md', '# Revised');
	const preview = run('check-moves', '--preview', 'docs/old.md', 'docs/new.md');
	assert.equal(preview.status, 0, preview.out);
	write('docs/moves/rename.json', preview.out);
	save();
	for (const start of [base, parent]) {
		const result = run('check-moves', '--staged', '--base', start);
		assert.equal(result.status, 0, result.out);
		assert.match(result.out, /moved and edited.*docs\/old\.md.*docs\/new\.md/);
	}

	unlinkSync(join(cwd, 'docs/new.md'));
	save();
	const deleted = run('check-moves', '--staged', '--base', base);
	assert.equal(deleted.status, 1, deleted.out);
	assert.match(deleted.out, /missing destination docs\/new\.md/);
});

test('a committed move with no source in its parent still fails', (t) => {
	const { git, write, save, run } = repo(t);
	const base = git('rev-parse', 'HEAD');
	write('docs/new.md', '# New');
	write('docs/moves/rename.json', JSON.stringify({ moves: [{ source: 'docs/absent.md', target: 'docs/new.md' }] }));
	save();
	const result = run('check-moves', '--staged', '--base', base);
	assert.equal(result.status, 1, result.out);
	assert.match(result.out, /missing source docs\/absent\.md/);
});

test('historical ranges use the documented boundary before move checks existed', (t) => {
	const { cwd, git, write, save, run } = repo(t);
	write('docs/legacy.md', '# Legacy');
	write('docs/current.md', '# Current');
	save();
	const base = git('rev-parse', 'HEAD');
	unlinkSync(join(cwd, 'docs/legacy.md'));
	save();
	write('scripts/check-moves.mjs', '// Move checks introduced.\n');
	save();
	const result = run('check-moves', '--staged', '--base', base);
	assert.equal(result.status, 0, result.out);
	assert.match(result.out, /move checks introduced at/);

	unlinkSync(join(cwd, 'docs/current.md'));
	save();
	const deleted = run('check-moves', '--staged', '--base', base);
	assert.equal(deleted.status, 1, deleted.out);
	assert.match(deleted.out, /missing destination docs\/current\.md/);
});

test('reviewed moves may localize text SVG while binary attachments stay byte-locked', (t) => {
	const { cwd, write, save, run } = repo(t);
	write('docs/diagram.svg', '<svg><text>旧标签</text></svg>');
	write('docs/old.md', '# 旧\n![图](diagram.svg)');
	save();
	rmSync(join(cwd, 'docs/old.md'));
	write('docs/new.md', '# New\n![Diagram](pictures/diagram.svg)');
	rmSync(join(cwd, 'docs/diagram.svg'));
	write('docs/pictures/diagram.svg', '<svg><text>New label</text></svg>');
	const preview = run(
		'check-moves',
		'--preview', 'docs/old.md', 'docs/new.md',
		'--preview', 'docs/diagram.svg', 'docs/pictures/diagram.svg',
	);
	assert.equal(preview.status, 0, preview.out);
	assert.match(preview.out, /New label/);
	write('docs/moves/svg.json', preview.out);
	const moved = run('check-moves');
	assert.equal(moved.status, 0, moved.out);
	assert.match(moved.out, /moved and edited docs\/diagram\.svg → docs\/pictures\/diagram\.svg/);
	write('docs/pictures/diagram.svg', '<svg><text>Other label</text></svg>');
	assert.equal(run('check-moves').status, 1);
});
test('ignored, duplicate and case-conflicting targets fail closed', (t) => {
	const { cwd, write, save, run } = repo(t);
	write('old.md', '# old');
	write('.gitignore', '/ignored.md');
	save();
	renameSync(join(cwd, 'old.md'), join(cwd, 'ignored.md'));
	assert.match(run('check-moves').out, /ignored.*ignored.md/);
	write('new.md', '# old');
	write('second.md', '# old');
	const ambiguous = run('check-moves');
	assert.equal(ambiguous.status, 1);
	assert.match(ambiguous.out, /duplicate/);
	renameSync(join(cwd, 'second.md'), join(cwd, 'OLD.md'));
	assert.match(run('check-moves').out, /case conflict/);
});

test('rules distinguish historical examples from current commands and task references', (t) => {
	const { write, run } = repo(t);
	write('docs/agents/new.md', '# Current\n`npm run missing`\n`src/gone.ts`');
	write('docs/archive/old.md', 'npm run obsolete\n`src/obsolete.ts`');
	write('docs/tasks/TSK-001-one.md', '# TSK-001 One\nStatus: typo\nPriority: P0\nArea: UI\n\nTSK-999');
	write('docs/plans/empty-spec.md', '# Unlinked');
	const { status, out } = run('docs', 'check');
	assert.equal(status, 1);
	assert.match(out, /new.md:2:.*missing/);
	assert.match(out, /new.md:3:.*gone.ts/);
	assert.match(out, /TSK-001-one.md:.*Invalid task/);
	assert.match(out, /TSK-001-one.md:6:.*TSK-999/);
	assert.match(out, /empty-spec.md:.*status/);
	assert.match(out, /empty-spec.md:.*task/);
	assert.doesNotMatch(out, /obsolete/);
});

const source = 'docs/plans/测试 方案.md',
	target = 'docs/archive/测试 方案.md';
const report = (gaps = '[]', status = 'implemented') =>
	[
		'---',
		'type: report',
		'status: ' + status,
		'created: 2026-10-01',
		'reviewed: 2026-12-15',
		'tasks: [TSK-001]',
		'supersededBy: null',
		'gaps: ' + gaps,
		'---',
		'# 中文',
		'- [ ] 触屏',
		'[说明](../README.md)',
		'![图][图]',
		'',
		'[图]: ../a.png',
		'',
	].join('\n');
const mapped = '[{item: 触屏, task: TSK-001}]';

function archiveRepo(t) {
	const r = repo(t);
	r.write('docs/tasks/TSK-001-touch.md', '# TSK-001 Touch\nStatus: open\nPriority: P2\nArea: QA\n');
	r.write('docs/README.md', '[原稿](<plans/测试 方案.md#中文> "标题")\n![图](a.png)');
	r.write('docs/a.png', 'img');
	r.write(source, report());
	r.save();
	return r;
}

test('inventory exposes legacy unknowns, archive requires a recorded outcome for each open item', (t) => {
	const { run, read } = archiveRepo(t);
	const inventory = JSON.parse(run('docs', 'inventory').out);
	assert.equal(inventory.documents.find((d) => d.file === 'docs/README.md').reviewed, 'unknown');
	assert.equal(inventory.documents.find((d) => d.file === source).status, 'implemented');
	const blocked = run('docs', 'archive', source, '--apply', '--expect', 'invalid');
	assert.equal(blocked.status, 1);
	assert.match(blocked.out, /unclassified.*触屏/);
	assert.equal(read(source), report());
});

test('reviewed archive retargets both directions, preserves shared bytes and replays safely', (t) => {
	const { cwd, git, read, write, run } = archiveRepo(t);
	const nested = 'docs/archive/2026/测试 方案.md';
	write(source, report(mapped));
	const args = ['archive', source, '--to', nested];
	const status = () => git('status', '--porcelain', '-z', '--untracked-files=all');
	const original = status();
	const preview = run('docs', ...args);
	assert.equal(preview.status, 0, preview.out);
	const plan = JSON.parse(preview.out);
	assert.deepEqual(plan.incoming, ['docs/README.md']);
	assert.deepEqual(plan.shared, ['docs/a.png']);
	assert.equal(status(), original);
	const apply = () => run('docs', ...args, '--apply', '--expect', plan.digest);
	write(source, report(mapped) + 'newer');
	assert.equal(apply().status, 1);
	assert.ok(read(source).endsWith('newer'));
	write(source, report(mapped));
	const applied = apply();
	assert.equal(applied.status, 0, applied.out);
	assert.match(read(nested), /status: archived/);
	assert.match(read(nested), /\.\.\/\.\.\/a.png/);
	assert.match(read('docs/README.md'), /archive\/2026\/.*#中文> "标题"/);
	assert.equal(read('docs/a.png'), 'img');
	assert.equal(run('docs', 'check').status, 0);
	const check = run('check-moves');
	assert.equal(check.status, 0, check.out);
	const after = status();
	assert.equal(apply().status, 0);
	assert.equal(status(), after);
	assert.throws(() => readFileSync(join(cwd, source)), /ENOENT/);
});

test('archive rejects stale backlinks, repository escape, symlinks and occupied destinations', (t) => {
	const { run, write, read, cwd } = archiveRepo(t);
	write(source, report(mapped));
	const args = ['archive', source];
	const { digest } = JSON.parse(run('docs', ...args).out);
	const apply = (...more) => run('docs', ...args, '--apply', '--expect', digest, ...more);
	write('docs/README.md', read('docs/README.md') + '\nadditional');
	assert.match(apply().out, /Stale/);
	assert.match(apply('--to', 'docs/archive/../../outside.md').out, /Unsafe/);
	symlinkSync(cwd, join(cwd, 'docs/archive'), 'junction');
	assert.match(apply().out, /Unsafe/);
	unlinkSync(join(cwd, 'docs/archive'));
	write(target, 'occupied');
	assert.match(apply().out, /existing/);
	assert.equal(read(target), 'occupied');
	assert.equal(read(source), report(mapped));
});

test('killed archive recovers once when retried', { timeout: 15000 }, async (t) => {
	const { fork } = await import('node:child_process');
	const { once } = await import('node:events');
	const { run, write, read, cwd, gitEnv } = archiveRepo(t);
	write(source, report(mapped));
	const args = ['archive', source];
	const { digest } = JSON.parse(run('docs', ...args).out);
	args.push('--apply', '--expect', digest);
	const child = fork(join(import.meta.dirname, 'docs.mjs'), args, {
		cwd,
		stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
		env: { ...gitEnv, TRACKER_PAUSE_AFTER: target },
	});
	t.after(() => child.kill('SIGKILL'));
	const exit = once(child, 'exit');
	assert.equal((await Promise.race([once(child, 'message'), exit]))[0], 'paused');
	child.kill('SIGKILL');
	await exit;
	assert.equal(run('docs', 'check').status, 1);
	const incoming = read('docs/README.md');
	write('docs/a.png', 'edited');
	assert.match(run('docs', ...args).out, /Conflict at docs\/a.png/);
	assert.equal(read('docs/a.png'), 'edited');
	rmSync(join(cwd, 'docs/a.png'));
	assert.match(run('tasks', 'sync').out, /Conflict at docs\/a.png/);
	assert.equal(read('docs/README.md'), incoming);
	assert.equal(read(source), report(mapped));
	write('docs/a.png', 'img');
	assert.equal(run('docs', ...args).status, 0);
	const after = read('docs/README.md');
	assert.equal(run('docs', ...args).status, 0);
	assert.equal(read('docs/README.md'), after);
	assert.equal(run('check-moves').status, 0);
});

test('status transition requires a permitted path and a current replacement', (t) => {
	const { run, write, read } = archiveRepo(t);
	write(source, report(mapped, 'draft'));
	const args = ['transition', source];
	assert.match(run('docs', ...args, 'implemented').out, /Cannot transition/);
	const apply = (...tail) => {
		const { digest } = JSON.parse(run('docs', ...args, ...tail).out);
		const result = run('docs', ...args, ...tail, '--apply', '--expect', digest);
		assert.equal(result.status, 0, result.out);
	};
	apply('current');
	assert.match(run('docs', ...args, 'superseded').out, /supersededBy/);
	apply('superseded', '--superseded-by', 'docs/README.md');
	assert.match(read(source), /status: superseded/);
	assert.match(read(source), /supersededBy: docs\/README.md/);
});

test('archived reports still require classified gaps and valid task outcomes', (t) => {
	const { read, write, run } = archiveRepo(t);
	write('docs/archive/old.md', report('[]', 'archived'));
	const { status, out } = run('docs', 'audit');
	assert.equal(status, 1);
	assert.match(out, /old.md:.*unclassified gap/);
	write('docs/archive/old.md', report('[{item: 触屏, decision: defer, reason: 缺设备}]', 'archived'));
	assert.equal(run('docs', 'check').status, 0);
	write('docs/archive/old.md', read('docs/archive/old.md').replace('缺设备', '""'));
	assert.equal(run('docs', 'check').status, 1);
});

test('archive plan accounts for automatically added navigation and task backlinks', (t) => {
	const { run, write, read } = archiveRepo(t);
	write(source, report(mapped));
	write('docs/README.md', '# 文档\n');
	write('docs/agents/task-tracker.md', '# Tracker');
	write(
		'docs/tasks/TSK-001-touch.md',
		read('docs/tasks/TSK-001-touch.md') + '[原稿](<../plans/测试 方案.md>)',
	);
	const sync = run('tasks', 'sync');
	assert.equal(sync.status, 0, sync.out);
	const preview = run('docs', 'archive', source);
	assert.equal(preview.status, 0, preview.out);
	const plan = JSON.parse(preview.out);
	assert.ok(plan.links.some((d) => d.file === 'docs/README.md'));
	const result = run('docs', 'archive', source, '--apply', '--expect', plan.digest);
	assert.equal(result.status, 0, result.out);
	assert.match(read('docs/tasks/TSK-001-touch.md'), /\.\.\/archive\//);
	assert.equal(run('tasks', 'check').status, 0);
});

test('inventory separates dated history from unknowns without traversing credentials and vault data', (t) => {
	const { write, run } = repo(t);
	write('docs/README.md', '| 2026-03-01 | 2026-03-04 | [审查](archive/report-review.md) | TSK-001 |');
	write('docs/archive/report-review.md', '# Old');
	write('docs/tasks/TSK-001-one.md', '# TSK-001 One\nStatus: open\nPriority: P2\nArea: QA\n');
	write('Private/hidden.md', '[x](private.md)');
	write('credentials.md', '[x](private.md)');
	const { status, out } = run('docs', 'inventory');
	assert.equal(status, 0, out);
	assert.doesNotMatch(out, /hidden.md|credentials.md/);
	const row = JSON.parse(out).documents.find((d) => d.file === 'docs/archive/report-review.md');
	assert.equal(row.inferred, true);
	assert.equal(row.type, 'report');
	assert.equal(row.created, 'unknown');
	assert.equal(row.timelineDate, '2026-03-01');
	assert.deepEqual(row.tasks, ['TSK-001']);
});

test('new archives join the history index without growing the project navigation', (t) => {
	const { run, write, read } = archiveRepo(t);
	const index = 'docs/archive/README.md';
	const navigation = '[历史](archive/README.md)\n';
	write('docs/README.md', navigation);
	write(index, '[现行规则](../README.md)\n');
	write(source, report(mapped));
	const args = ['archive', source];
	const preview = run('docs', ...args);
	assert.equal(preview.status, 0, preview.out);
	const { links, digest } = JSON.parse(preview.out);
	assert.ok(links.some((link) => link.file === index));
	const result = run('docs', ...args, '--apply', '--expect', digest);
	assert.equal(result.status, 0, result.out);
	assert.equal(read('docs/README.md'), navigation);
	assert.match(read(index), /测试.*方案\.md/);
	assert.equal(run('docs', 'check').status, 0);
});

test('project navigation connects current work, write safeguards and dated history in both directions', (t) => {
	const { run, write } = repo(t);
	const route = (file, ...targets) => write(file, targets.map((url) => '[入口](' + url + ')').join('\n'));
	const history = 'docs/archive/timeline-2026-12-15.md';
	route('AGENTS.md', 'docs/README.md', 'docs/agents/development.md', 'src/tasks/taskUpdater.ts');
	write('src/tasks/taskUpdater.ts', '');
	write('src/tasks/taskHierarchyUpdater.ts', '');
	write('docs/agents/development.md', '# 开发');
	write('docs/agents/validation.md', '# 验收');
	write('TODO.md', '# 任务');
	write('docs/tasks/README.md', '# 旧任务');
	write('docs/tasks/TSK-001-one.md', '# TSK-001 One\nStatus: open\nPriority: P2\nArea: QA\n');
	write('docs/plans/current-spec.md', '# TSK-001 实施规格');
	route('docs/README.md', '../AGENTS.md', '../TODO.md', 'tasks/README.md', 'archive/README.md');
	route('docs/archive/README.md', 'timeline-2026-12-15.md');
	write(history, '```\n[示例](../README.md)\n```');
	const result = run('docs', 'check');
	assert.equal(result.status, 1);
	assert.match(result.out, /AGENTS.md:.*taskHierarchyUpdater.ts/);
	assert.match(result.out, /AGENTS.md:.*validation.md/);
	assert.match(result.out, /docs\/README.md:.*current-spec.md/);
	assert.match(result.out, /timeline-2026-12-15.md:.*docs\/README.md/);
	route(
		'AGENTS.md',
		'docs/README.md',
		'docs/agents/development.md',
		'docs/agents/validation.md',
		'src/tasks/taskUpdater.ts',
		'src/tasks/taskHierarchyUpdater.ts',
	);
	route(
		'docs/README.md',
		'../AGENTS.md',
		'../TODO.md',
		'tasks/README.md',
		'archive/README.md',
		'plans/current-spec.md',
	);
	route(history, '../README.md');
	const fixed = run('docs', 'inventory');
	assert.equal(fixed.status, 0, fixed.out);
	const { documents } = JSON.parse(fixed.out);
	assert.equal(documents.find((d) => d.file === 'docs/archive/README.md').status, 'current');
	assert.equal(documents.find((d) => d.file === history).type, 'report');
});

test('archive accounts for unchecked items in numbered, quoted and spaced lists', (t) => {
	const { run, write } = archiveRepo(t);
	for (const prefix of ['1. ', '> - ', '-   ']) {
		write(source, report().replace('- [ ] 触屏', prefix + '[ ]  触屏'));
		const result = run('docs', 'archive', source);
		assert.equal(result.status, 1, result.out);
		assert.match(result.out, /unclassified gap 触屏/);
	}
	write(source, report(mapped).replace('- [ ] 触屏', '> 1. [ ] 触屏') + '\n```\n- [ ] 示例\n```\n');
	assert.equal(run('docs', 'archive', source).status, 0);
});

test('a move protects referenced attachments regardless of extension and staging', (t) => {
	const { cwd, git, write, save, run } = repo(t);
	write('docs/report.md', '[数据](a.csv)\n[包][zip]\n[CI](../.github/workflows/check.yml)\n\n[zip]: ../files/a.zip');
	write('.github/workflows/check.yml', 'name: original');
	write('docs/a.csv', '1,2');
	write('files/a.zip', Buffer.from([255, 15]));
	save();
	renameSync(join(cwd, 'docs/report.md'), join(cwd, 'docs/new.md'));
	write('.github/workflows/check.yml', 'name: updated');
	assert.equal(run('check-moves').status, 0);
	write('docs/a.csv', '1,3');
	git('add', 'docs');
	write('files/a.zip', Buffer.from([255, 16]));
	const staged = run('check-moves', '--staged');
	assert.equal(staged.status, 1, staged.out);
	assert.match(staged.out, /changed attachment docs\/a.csv/);
	assert.doesNotMatch(staged.out, /changed attachment files\/a.zip/);
	write('docs/a.csv', '1,2');
	assert.match(run('check-moves').out, /changed attachment files\/a.zip/);
});

test('example vault is classified and its links are checked', (t) => {
	const { write, run } = repo(t);
	write('example-vault/Learning Map.md', '[图](missing.svg)');
	const { status, out } = run('docs', 'audit');
	assert.equal(status, 1);
	assert.match(out, /missing.svg/);
	assert.doesNotMatch(out, /unclassified.*example-vault/);
});

test('构建同步体验库插件，保留设置和笔记，失败时保留上次产物', t => {
	const root = mkdtempSync(join(tmpdir(), 'example-build-'));
	t.after(() => rmSync(root, { recursive: true, force: true }));
	symlinkSync(join(process.cwd(), 'node_modules'), join(root, 'node_modules'), 'junction');
	copyFileSync('esbuild.config.mjs', join(root, 'esbuild.config.mjs'));
	mkdirSync(join(root, 'src/styles'), { recursive: true });
	mkdirSync(join(root, 'example-vault'));
	const plugin = join(root, 'example-vault/.obsidian/plugins/gantt-calendar');
	const build = () => execFileSync(process.execPath, ['esbuild.config.mjs', 'production'], { cwd: root, stdio: 'pipe' });
	const write = (path, value) => writeFileSync(join(root, path), value);
	write('example-vault/note.md', '保留');
	write('manifest.json', '{"id":"gantt-calendar"}');
	write('src/styles/main.css', 'body {color:red}');
	write('main.ts', 'console.log(1)');
	build();
	const read = name => readFileSync(join(plugin, name), 'utf8');
	const defaults = JSON.parse(read('data.json'));
	assert.deepEqual(defaults.enabledTaskFormats, ['tasks', 'dataview']);
	assert.equal(defaults.language, 'en');
	writeFileSync(join(plugin, 'data.json'), '{}');
	write('main.ts', 'console.log(2)');
	write('src/styles/main.css', 'body {color:blue}');
	build();
	for (const name of ['main.js', 'styles.css', 'manifest.json']) {
		assert.equal(read(name), readFileSync(join(root, name), 'utf8'));
	}
	assert.equal(read('data.json'), '{}');
	assert.equal(readFileSync(join(root, 'example-vault/note.md'), 'utf8'), '保留');
	const last = read('main.js');
	write('main.ts', 'console.log(3)');
	unlinkSync(join(root, 'src/styles/main.css'));
	assert.throws(build);
	assert.equal(read('main.js'), last);
});

test('设计决策目录纳入文档审计', (t) => {
	const { write, run } = repo(t);
	write('docs/adr/ADR-index.md', '[决定](ADR-001.md)');
	write('docs/adr/ADR-001.md', '# 决定');
	const { status, out } = run('docs', 'audit');
	assert.equal(status, 0);
	assert.doesNotMatch(out, /unclassified.*docs[\/]adr/);
});
test('digest-v1 moves authenticate every edit against Git without copying removed prose', (t) => {
	const { cwd, git, write, save, run } = repo(t);
	const source = 'docs/old.md', target = 'docs/new.md';
	const file = 'docs/moves/review.json';
	const base = git('rev-parse', 'HEAD');
	write(source, 'removed prose\nkeep\nobsolete\n');
	save();
	unlinkSync(join(cwd, source));
	write(target, 'new heading\nkeep\nnew guidance\n');
	const preview = run('check-moves', '--format', 'digest-v1', '--preview', source, target);
	assert.equal(preview.status, 0, preview.out);
	assert.doesNotMatch(preview.out, /removed prose|obsolete/);
	assert.match(preview.out, /new guidance/);
	const review = JSON.parse(preview.out);
	assert.equal(review.format, 'digest-v1');
	assert.equal(review.moves[0].edits.filter(e => e.removeSha256).length, 2);
	write(file, preview.out);
	assert.equal(run('check-moves').status, 0);
	assert.equal(run('check-moves', '--base', base, '--manifest', file).status, 1);
	for (const mutate of [
		r => { r.format = 'unknown'; },
		r => { delete r.format; },
		r => { r.moves[0].original = '0'.repeat(64); },
		r => { r.moves[0].expected = '0'.repeat(64); },
		r => { r.moves[0].edits.splice(2, 1); },
		r => { r.moves[0].edits[0].removeSha256 = '0'.repeat(64); },
		r => { r.moves[0].edits[0].line++; },
		r => { r.moves[0].edits[0].removeLines++; },
		r => { r.moves[0].edits[1].add = 'different'; },
	]) {
		const invalid = structuredClone(review);
		mutate(invalid);
		write(file, JSON.stringify(invalid));
		assert.equal(run('check-moves').status, 1, String(mutate));
	}
	write(file, preview.out);
	write(target, 'changed after review\n');
	assert.equal(run('check-moves').status, 1);
	unlinkSync(join(cwd, target));
	assert.equal(run('check-moves').status, 1);
});
