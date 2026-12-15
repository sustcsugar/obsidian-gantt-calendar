import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, renameSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

function repo(t) {
	const cwd = mkdtempSync(join(tmpdir(), 'docs-test-'));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
	const write = (file, body) => {
		mkdirSync(dirname(join(cwd, file)), { recursive: true });
		writeFileSync(join(cwd, file), body);
	};
	const read = file => readFileSync(join(cwd, file), 'utf8');
	const save = () => {
		git('add', '.');
		git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
	};
	const run = (script, ...args) => {
		const result = spawnSync(process.execPath, [join(import.meta.dirname, script + '.mjs'), ...args], { cwd, encoding: 'utf8' });
		return { status: result.status, out: result.stdout + result.stderr };
	};
	git('init', '-q');
	write('package.json', '{"scripts":{}}');
	write('.gitignore', '/artifacts/\n/node_modules/\n');
	save();
	return { cwd, git, write, read, save, run };
}

test('audit locates missing archived images and new fragments, skips samples and private files', t => {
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

test('move check separates untracked destinations from staged files and never stages changes', t => {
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

test('edited moves must match reviewed edits, original bytes and binary attachments', t => {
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

test('ignored, duplicate and case-conflicting targets fail closed', t => {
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
