import { exclusion } from './exclusion.mjs';
import { diffLines } from 'diff';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { audit, markdown, parseDocument, worktree } from './documents.mjs';

const git = (args, input) => execFileSync('git', args, { input, maxBuffer: 128 * 1024 ** 2 });
const lines = (bytes) => bytes.toString().split('\0').filter(Boolean);
const media = /\.(?:png|jpe?g|gif|svg|pdf|webp|drawio)$/i;
const vectorText = /\.svg$/i;
const related = (file) => markdown(file) || file.startsWith('docs/') || media.test(file);

// Links to live source code, build configuration and tracker state are not archived assets.
function projectInput(file) {
	return (
		/^(?:(?:src|tests|scripts)\/.*|[^/]+)\.(?:[cm]?[jt]sx?|css|sh|py)$/.test(file) ||
		/^(?:package(?:-lock)?|tsconfig|manifest|scripts\/lint-debt)\.json$/.test(file) ||
		/^\.github\/workflows\/[^/]+\.ya?ml$/.test(file) ||
		file === 'docs/tasks/ids.txt' ||
		file === 'docs/agents/history.sha256'
	);
}
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function gitTree(base) {
	const ids = new Map(),
		blobs = new Map();
	const listing = base ? ['ls-tree', '-rz', base] : ['ls-files', '-sz'];
	for (const line of lines(git(listing))) {
		const [, mode, id, stage, file] = line.match(
			/^(\d+) (?:blob |commit )?([a-f\d]+)(?: (\d+))?\t(.*)$/s,
		);
		if (stage && stage !== '0') throw Error('Unmerged ' + file);
		if (mode.startsWith('100') && !exclusion(file)) ids.set(file, id);
	}
	// Read index blobs in one process. Never resolve an index link against the working tree.
	const files = new Set(ids.keys());
	function load(paths) {
		if (!paths.length) return;
		const bytes = git(['cat-file', '--batch'], paths.map((file) => ids.get(file)).join('\n') + '\n');
		let start = 0;
		for (const file of paths) {
			const end = bytes.indexOf(10, start);
			const size = Number(bytes.toString('ascii', start, end).split(' ')[2]);
			if (!Number.isSafeInteger(size)) throw Error('Missing blob ' + file);
			blobs.set(file, bytes.subarray(end + 1, end + 1 + size));
			start = end + 2 + size;
		}
	}
	if (!base) load([...files].filter(markdown));
	return {
		files,
		read(file) {
			if (!files.has(file)) throw Error('missing ' + file);
			if (!blobs.has(file)) load([file]);
			return blobs.get(file);
		},
	};
}

function ignored(files) {
	if (!files.length) return new Set();
	const result = spawnSync('git', ['check-ignore', '--no-index', '--stdin', '-z'], {
		input: files.join('\0') + '\0',
	});
	if (![0, 1].includes(result.status)) throw Error('Cannot inspect ignored targets');
	return new Set(lines(result.stdout));
}

export function moveRecord(before, tree, source, target, format) {
	if (format !== undefined && format !== 'digest-v1') throw Error('unknown move format');
	if (!before.files.has(source) || !related(source)) throw Error('missing source ' + source);
	if (before.files.has(target)) throw Error('target already exists ' + target);
	if (!tree.files.has(target) || !related(target)) throw Error('missing target ' + target);
	const original = before.read(source),
		result = tree.read(target);
	const edits = [];
	if (!original.equals(result)) {
		const registry =
			source === 'docs/issues/ids.txt' &&
			target === 'docs/tasks/ids.txt' &&
			original.toString().replace(/^L-/gm, 'TSK-') === result.toString();
		const reviewedText =
			(markdown(source) && markdown(target)) || (vectorText.test(source) && vectorText.test(target));
		if (!registry && !reviewedText) throw Error('changed attachment ' + target);
		let line = 1;
		for (const { value, count, added, removed } of diffLines(original.toString(), result.toString())) {
			if (removed && format === 'digest-v1')
				edits.push({ line, removeLines: count, removeSha256: digest(value) });
			else if (added || removed) edits.push({ line, [added ? 'add' : 'remove']: value });
			if (!added) line += count;
		}
	}
	return { source, target, original: digest(original), expected: digest(result), edits };
}

const manifestPath = (file) => /^docs\/moves\/[^/]+\.json$/.test(file);

export function checkMoves(before, tree, { staged = false, manifest } = {}) {
	const added = new Set([...tree.files].filter((file) => related(file) && !before.files.has(file)));
	const missing = new Set([...before.files].filter((file) => related(file) && !tree.files.has(file)));
	const { docs, errors } = audit(tree);
	const reports = [];
	const seen = new Map();
	for (const file of [...before.files, ...tree.files]) {
		if (!related(file)) continue;
		const key = file.normalize().toLowerCase();
		if (seen.has(key) && seen.get(key) !== file)
			errors.push('case conflict ' + seen.get(key) + ' / ' + file);
		seen.set(key, file);
	}
	if (!staged)
		for (const file of ignored([...added])) {
			added.delete(file);
			(missing.size ? errors : reports).push('ignored target ' + file);
		}
	const manifests = [...tree.files].filter(
		(file) =>
			manifestPath(file) && (!before.files.has(file) || !before.read(file).equals(tree.read(file))),
	);
	if (manifest && !manifests.includes(manifest)) manifests.push(manifest);
	const sources = new Set(),
		targets = new Set();
	for (const file of manifests) {
		if (!tree.files.has(file) || !manifestPath(file)) throw Error('missing manifest ' + file);
		const { moves, format } = JSON.parse(tree.read(file));
		if (!Array.isArray(moves) || !moves.length) throw Error('empty manifest ' + file);
		for (const move of moves) {
			const { source, target } = move;
			if (sources.has(source) || targets.has(target))
				throw Error('duplicate source or target ' + target);
			sources.add(source);
			targets.add(target);
			const expected = moveRecord(before, tree, source, target, format);
			if (!isDeepStrictEqual(move, expected))
				errors.push('unapproved changes ' + source + ' → ' + target);
			if (!missing.has(source) && before.read(source).equals(tree.read(source)))
				errors.push('source still present ' + source);
			missing.delete(source);
			added.delete(target);
			reports.push((expected.edits.length ? 'moved and edited ' : 'moved ') + source + ' → ' + target);
		}
	}
	for (const file of missing) {
		const hash = digest(before.read(file));
		const matches = [...added].filter((target) => digest(tree.read(target)) === hash);
		if (matches.length !== 1) {
			errors.push((matches.length ? 'duplicate targets ' : 'missing destination ') + file);
			continue;
		}
		sources.add(file);
		targets.add(matches[0]);
		reports.push('moved ' + file + ' → ' + matches[0]);
		added.delete(matches[0]);
	}
	if (sources.size || missing.size) {
		const attachments = new Set([...before.files].filter((file) => media.test(file)));
		function collect(doc) {
			for (const { target } of doc.links) {
				if (!target || markdown(target) || !before.files.has(target) || projectInput(target))
					continue;
				attachments.add(target);
			}
		}
		for (const source of sources)
			if (markdown(source)) collect(parseDocument(source, before.read(source).toString()));
		for (const target of targets)
			if (docs.has(target)) collect(docs.get(target));
		for (const file of attachments)
			if (tree.files.has(file) && !before.read(file).equals(tree.read(file)))
				errors.push('changed attachment ' + file);
	}
	for (const file of added) reports.push('added ' + file);
	return { reports, errors };
}

function checkHistory(base) {
	const head = git(['rev-parse', 'HEAD']).toString().trim();
	if (base === head) return { base: head, reports: [], errors: [] };
	const history = git(['rev-list', '--first-parent', '--reverse', '--parents', base + '..' + head])
		.toString().trim().split('\n');
	if (history[0].split(' ')[1] !== base)
		return { base, reports: [], errors: [] };

	// The first checked-in checker defines where this repository adopted move checks.
	const checker = 'scripts/check-moves.mjs';
	const adoption = git(['log', '--first-parent', '--reverse', '--diff-filter=A', '--format=%H',
		base + '..' + head, '--', checker]).toString().trim().split(/\s+/)[0];
	const reports = [], errors = [];
	let parent = base;
	let checking = !adoption || gitTree(base).files.has(checker);
	for (const entry of history) {
		const [commit] = entry.split(' ');
		if (!checking && commit === adoption) {
			reports.push('move checks introduced at ' + commit + ' (baseline ' + parent + ')');
			checking = true;
		}
		if (checking) {
			const changes = lines(git(['diff', '--name-status', '-z', '--no-renames',
				'--diff-filter=ADMT', parent, commit]));
			const hasMoveInput = changes.some((file, i) =>
				i % 2 === 1 &&
				(manifestPath(file) || (['D', 'T'].includes(changes[i - 1]) && related(file))));
			if (hasMoveInput) {
				const result = checkMoves(gitTree(parent), gitTree(commit), { staged: true });
				reports.push(...result.reports);
				errors.push(...result.errors.map((error) => commit.slice(0, 12) + ': ' + error));
			}
		}
		parent = commit;
	}
	return { base: head, reports, errors };
}

function run() {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			base: { type: 'string', default: 'HEAD' },
			staged: { type: 'boolean' },
			manifest: { type: 'string' },
			preview: { type: 'string', multiple: true },
			format: { type: 'string' },
		},
	});
	const base = git(['rev-parse', '--verify', '--end-of-options', values.base + '^{tree}'])
		.toString()
		.trim();
	const before = gitTree(base),
		tree = values.staged ? gitTree() : worktree();
	if (positionals.length !== (values.preview?.length ?? 0)) throw Error('Expected --preview SOURCE TARGET');
	if (values.preview) {
		const moves = values.preview.map((source, i) => moveRecord(before, tree, source, positionals[i], values.format));
		console.log(JSON.stringify({ format: values.format, moves }, null, 2));
		return;
	}
	if (values.format !== undefined) throw Error('--format requires --preview');
	const revision = spawnSync('git', ['rev-parse', '--verify', '--quiet', '--end-of-options',
		values.base + '^{commit}'], { encoding: 'utf8' });
	const history = revision.status === 0 && !values.manifest
		? checkHistory(revision.stdout.trim())
		: { base, reports: [], errors: [] };
	const result = checkMoves(history.base === base ? before : gitTree(history.base), tree, values);
	const reports = [...history.reports, ...result.reports];
	const errors = [...history.errors, ...result.errors];
	for (const line of reports) console.log(line);
	for (const line of errors) console.error(line);
	if (errors.length) process.exitCode = 1;
	console.log(values.staged ? 'index' : 'worktree', 'base=' + base, 'failed=' + errors.length);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	try {
		run();
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}
