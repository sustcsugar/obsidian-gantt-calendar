import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { devNull } from 'node:os';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

export function fixtureGit(cwd) {
	const env = Object.fromEntries(
		Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)),
	);
	// Git for Windows cannot open Node's device path. These paths are private to the empty fixture.
	env.GIT_CONFIG_GLOBAL = join(cwd, '.git', 'disabled-global-config');
	env.GIT_CONFIG_NOSYSTEM = '1';
	const hooks = join(cwd, '.git', 'disabled-hooks');
	const git = (...args) =>
		execFileSync('git', ['-c', 'core.hooksPath=' + hooks, '-c', 'commit.gpgsign=false', ...args], {
			cwd,
			env,
			encoding: 'utf8',
		}).trimEnd();
	git('init', '-q', '--template=');
	assert.equal(realpathSync(git('rev-parse', '--show-toplevel')), realpathSync(cwd));
	return { git, env };
}

export function withForeignGit(run) {
	const names = ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE'];
	const env = { ...process.env };
	try {
		for (const name of names) process.env[name] = devNull;
		run();
	} finally {
		for (const name of names) {
			if (env[name] === undefined) delete process.env[name];
			else process.env[name] = env[name];
		}
	}
}
