// Build-artifact consistency and read-only delivery verification.
//
// Two concerns share one script because they share one failure class: the
// deployed bundle and the deployed stylesheet come from different builds, so a
// CSS rule that targets a data attribute the JavaScript never emits silently
// does nothing. That is how the memo sidebar lost its wheel scroll: the old
// main.js had no data-sidebar-panel=memo wrapper while the new styles.css
// sized the panel through that selector.
//
//   Default (inside verify, after build): confirm that every data-sidebar-panel
//   selector key in styles.css is emitted by the freshly built main.js, and that
//   the example-vault copy is byte-identical to the build. Reads only.
//
//   --target DIR --against DIR: compare the three delivered files in DIR with
//   the trusted build in DIR by SHA-256 and exit non-zero on any missing file
//   or mismatch. Both directories are only read; nothing is copied, synced or
//   rebuilt. Comparing a directory with itself is rejected so a self-check can
//   never pass by construction.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const files = ['main.js', 'styles.css', 'manifest.json'];
const selector = /\.gc-sidebar__content\s*>\s*div\[data-sidebar-panel=([$\w-]+)\]/g;
const emitted = /"data-sidebar-panel":\s*"([$\w-]+)"/g;
const keys = (source, pattern) => new Set([...source.matchAll(pattern)].map(([, key]) => key));

function sha256(bytes) {
	return createHash('sha256').update(bytes).digest('hex');
}

function requireFile(path) {
	const stat = lstatSync(path, { throwIfNoEntry: false });
	if (!stat) throw Error('Missing file: ' + path);
	if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Not a regular file: ' + path);
	return readFileSync(path);
}

function buildConsistency() {
	const js = requireFile('main.js').toString('utf8');
	const css = requireFile('styles.css').toString('utf8');
	const manifest = JSON.parse(requireFile('manifest.json').toString('utf8'));
	if (manifest.id !== 'gantt-calendar') throw Error('Unexpected plugin ID in manifest.json');

	const selectors = keys(css, selector);
	const attributes = keys(js, emitted);
	if (!selectors.size) throw Error('styles.css defines no data-sidebar-panel selector; the check has nothing to compare');
	const orphaned = [...selectors].filter((key) => !attributes.has(key));
	if (orphaned.length) {
		throw Error('styles.css targets data-sidebar-panel=' + orphaned.join(',') + ' but main.js never emits it');
	}

	const synced = 'example-vault/.obsidian/plugins/' + manifest.id;
	for (const name of files) {
		const built = requireFile(name);
		const copied = lstatSync(synced + '/' + name, { throwIfNoEntry: false })
			? requireFile(synced + '/' + name)
			: null;
		if (!copied || sha256(copied) !== sha256(built)) throw Error('example-vault copy differs from build: ' + name);
	}
	console.log('Build consistent: main.js emits data-sidebar-panel for ' + [...selectors].sort().join(', ') + '; example-vault copy matches.');
}

function directory(value, label) {
	if (!value) throw Error('Expected --' + label + ' DIR');
	const path = realpathSync(resolve(value));
	const stat = lstatSync(path);
	if (!stat.isDirectory()) throw Error('Not a directory: ' + path);
	return path;
}

function delivery(target, against) {
	if (target === against) throw Error('--target and --against resolve to the same directory; a self-comparison cannot verify anything');
	const id = JSON.parse(requireFile(against + '/manifest.json').toString('utf8')).id;
	if (id !== 'gantt-calendar') throw Error('Unexpected plugin ID in trusted manifest.json');
	if (!lstatSync(target + '/main.js', { throwIfNoEntry: false })) throw Error('Target is not a plugin directory with main.js: ' + target);

	const rows = [];
	let mismatches = 0;
	for (const name of files) {
		const expected = sha256(requireFile(against + '/' + name));
		let actual = null;
		try {
			actual = sha256(requireFile(target + '/' + name));
		} catch (error) {
			actual = 'MISSING (' + error.message + ')';
		}
		const status = actual === expected ? 'match' : 'DIFFERENT';
		if (status !== 'match') mismatches++;
		rows.push({ file: name, status, expected, actual });
	}
	const width = Math.max(...rows.map((row) => row.actual.length));
	for (const row of rows) console.log(row.status.padEnd(10) + ' ' + row.file.padEnd(13) + ' expected ' + row.expected + '  actual ' + row.actual.padEnd(width));
	console.log('target   ' + target);
	console.log('against  ' + against);
	if (mismatches) throw Error(mismatches + ' of ' + files.length + ' delivered files are missing or differ from the trusted build');
	console.log('All ' + files.length + ' delivered files match the trusted build.');
}

const { values } = parseArgs({ options: {
	target: { type: 'string' },
	against: { type: 'string' },
} });
if (values.target || values.against) delivery(directory(values.target, 'target'), directory(values.against, 'against'));
else buildConsistency();
