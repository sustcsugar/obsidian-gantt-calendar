import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';

function git(...args) {
	return execFileSync('git', ['--no-optional-locks', ...args], {
		encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024,
	});
}
const paths = (...args) => git(...args).split('\0').filter(Boolean);
const ignored = new Set([
	'node_modules', 'dist', 'build', 'coverage', 'artifacts', '.cache', '.worktrees', '.zcode',
	'.codex', '.claude', '.obsidian', '.vscode', '.idea', '.npmrc', 'data.json', 'vault', 'notes', 'private',
]);
function include(path) {
	if (path === 'main.js' || path === 'styles.css') return false;
	return !path.toLowerCase().split('/').some((part) =>
		ignored.has(part) || /^(?:\.env|\.netrc)|secret|credential|private[-_]key|\.(?:key|pem|tmp|log|bak|map)$/.test(part),
	);
}
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// Never follow a substituted source directory into a vault outside this checkout.
function fingerprint(file) {
	let path = '';
	for (const part of file.split('/')) {
		path = path ? path + '/' + part : part;
		const stat = lstatSync(path, { throwIfNoEntry: false });
		if (!stat) return 'missing';
		if (path === file && stat.isFile()) return [stat.mode & 0o111, sha(readFileSync(path))];
		if (stat.isSymbolicLink()) return ['symlink', sha(readlinkSync(path))];
		if (!stat.isDirectory()) return 'unsupported';
	}
	return 'directory';
}

export function snapshot() {
	try {
		if (git('rev-parse', '--show-prefix').trim()) return null;
		const commit = git('rev-parse', '--verify', 'HEAD').trim();
		const index = paths('ls-files', '--stage', '-z')
			.map((line) => [line.slice(0, line.indexOf('\t')), line.slice(line.indexOf('\t') + 1)])
			.filter(([, path]) => include(path));
		const untracked = paths('ls-files', '--others', '--exclude-standard', '-z');
		const files = [...new Set([...index.map(([, path]) => path), ...untracked.filter(include)])].sort();
		const content = files.map((path) => [path, fingerprint(path)]);
		const diff = (...args) => paths('diff', '--no-renames', '--name-only', '-z', ...args).filter(include);
		const staged = diff('--cached');
		const unstaged = diff();
		return {
			inputs: { commit, index: sha(JSON.stringify(index)), worktree: sha(JSON.stringify(content)) },
			branch: git('rev-parse', '--abbrev-ref', 'HEAD').trim(),
			staged, unstaged, untracked: untracked.length,
			changed: [...new Set([...staged, ...unstaged, ...untracked.filter(include)])],
		};
	} catch {
		return null;
	}
}

export function freshness(inputs, current) {
	if (!inputs || !current) return 'unknown';
	return ['commit', 'index', 'worktree'].every((key) => inputs[key] === current.inputs[key])
		? 'current' : 'stale';
}
