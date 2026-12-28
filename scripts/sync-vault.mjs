// Run via npm so production builds use the same npm CLI on Windows and Unix.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
	renameSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const files = ['main.js', 'styles.css', 'manifest.json'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const stat = path => lstatSync(path, { throwIfNoEntry: false });
const inside = (parent, path) => {
	const rel = relative(parent, path);
	return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
};

function directory(path) {
	if (!stat(path)?.isDirectory() || relative(path, realpathSync(path))) {
		throw Error('Expected a real directory without redirects: ' + path);
	}
}

function snapshot(dir) {
	directory(dir);
	return Object.fromEntries(files.map(name => {
		const path = join(dir, name);
		const info = stat(path);
		if (!info?.isFile() || info.nlink !== 1) throw Error('Expected a regular, unlinked file: ' + path);
		const bytes = readFileSync(path);
		return [name, { bytes, digest: hash(bytes), mode: info.mode }];
	}));
}

function verify(path, expected) {
	if (!stat(path)?.isFile() || hash(readFileSync(path)) !== expected.digest) {
		throw Error('Unexpected or concurrent change: ' + path);
	}
}

function save(path, entry) {
	writeFileSync(path, entry.bytes, { flag: 'wx', mode: entry.mode });
	verify(path, entry);
}

function manifest(entry) {
	const metadata = JSON.parse(entry.bytes.toString('utf8'));
	if (metadata.id !== 'gantt-calendar') throw Error('Unexpected plugin ID: ' + metadata.id);
	return metadata;
}

function run(...args) {
	execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
}

function sync() {
	const { values } = parseArgs({ options: { target: { type: 'string' }, backup: { type: 'string' } } });
	if (![values.target, values.backup].every(p => p && isAbsolute(p))) {
		throw Error('Use npm run sync:vault -- --target ABSOLUTE_PLUGIN_DIR --backup ABSOLUTE_BACKUP_ROOT');
	}
	const target = resolve(values.target);
	const backupRoot = resolve(values.backup);
	const plugins = dirname(target);
	const vault = dirname(dirname(plugins));
	if (basename(plugins) !== 'plugins' || basename(dirname(plugins)) !== '.obsidian' ||
		inside(root, target) || inside(target, root)) throw Error('Invalid or self target: ' + target);
	if (inside(vault, backupRoot) || inside(root, backupRoot)) throw Error('Choose a backup outside the vault and build');
	let ancestor = backupRoot;
	while (!stat(ancestor)) {
		if (dirname(ancestor) === ancestor) throw Error('No accessible backup parent');
		ancestor = dirname(ancestor);
	}
	directory(ancestor);
	const before = snapshot(target);
	manifest(before['manifest.json']);
	manifest({ bytes: readFileSync(join(root, 'manifest.json')) });
	console.log('Target:', target);
	run(process.env.npm_execpath, 'run', 'build');
	const built = snapshot(root);
	run('scripts/check-artifact.mjs');
	const version = manifest(built['manifest.json']).version;
	console.log('gantt-calendar', version);
	const changed = files.filter(name => before[name].digest !== built[name].digest);
	const applied = new Set();
	function check() {
		directory(target);
		for (const name of files) {
			verify(join(root, name), built[name]);
			verify(join(target, name), applied.has(name) ? built[name] : before[name]);
		}
	}
	function audit() {
		check();
		run('scripts/check-artifact.mjs', '--target', target, '--against', root);
	}
	check();
	if (!changed.length) {
		audit();
		console.log('Unchanged. No backup or replacement needed.');
		return;
	}
	mkdirSync(backupRoot, { recursive: true });
	directory(backupRoot);
	const backup = mkdtempSync(join(backupRoot, 'gantt-calendar-' + Date.now() + '-'));
	console.log('Backup:', backup);
	for (const name of files) {
		save(join(backup, name), before[name]);
		console.log('Backed up', name, before[name].digest);
	}

	check();
	const stage = mkdtempSync(join(target, '.sync-'));
	const stageInfo = stat(stage);
	function checkStage() {
		directory(target);
		directory(stage);
		const current = stat(stage);
		if (stageInfo.dev !== current.dev || stageInfo.ino !== current.ino) throw Error('Staging directory changed');
	}
	try {
		for (const name of changed) {
			checkStage();
			save(join(stage, name), built[name]);
			save(join(stage, name + '.old'), before[name]);
		}
		for (const name of changed) {
			checkStage();
			check();
			verify(join(stage, name), built[name]);
			renameSync(join(stage, name), join(target, name));
			applied.add(name);
			console.log('Replaced', name);
		}
		audit();
	} catch (error) {
		for (const name of [...applied].reverse()) {
			try {
				checkStage();
				verify(join(stage, name + '.old'), before[name]);
				verify(join(target, name), built[name]);
				renameSync(join(stage, name + '.old'), join(target, name));
				verify(join(target, name), before[name]);
				console.error('Rolled back', name);
			} catch (rollback) {
				console.error('Manual recovery required:', name, backup, rollback.message);
			}
		}
		throw error;
	} finally {
		try {
			checkStage();
			for (const name of changed) {
				for (const suffix of ['', '.old']) {
					const path = join(stage, name + suffix);
					if (stat(path)) unlinkSync(path);
				}
			}
			rmdirSync(stage);
		} catch (error) {
			console.warn('Inspect staging directory:', stage, error.message);
		}
	}
}

try {
	sync();
} catch (error) {
	console.error('Sync failed:', error.message);
	process.exitCode = 1;
}
