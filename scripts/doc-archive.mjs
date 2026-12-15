import { posix as path } from 'node:path';
import { lstatSync } from 'node:fs';
import { diffLines } from 'diff';
import { parseDocument } from 'yaml';
import { destinationRanges, markdown, exclusion } from './documents.mjs';
import { historyIndex, inspect } from './doc-rules.mjs';
import { checkMoves, digest, gitTree, moveRecord } from './check-moves.mjs';
import { commit } from './transaction.mjs';
import { planIndexes } from './tasks.mjs';

const urlPath = (file) =>
	file
		.split('/')
		.map((part) => encodeURIComponent(part).replaceAll('(', '%28').replaceAll(')', '%29'))
		.join('/');

function retarget(doc, source, target) {
	const moving = doc.file === source;
	const links = doc.links.filter((link) => moving || link.target === source);
	if (!links.length) return doc.text;
	const ranges = destinationRanges(doc.prose);
	const edits = [];
	for (const link of links) {
		const { start, end } = link.position;
		const range = ranges.findLast((r) => start.offset <= r.start && r.end <= end.offset);
		if (!range) throw Error('Missing link destination in ' + doc.file);
		const from = path.dirname(moving ? target : doc.file);
		const to = link.target === source ? target : link.target;
		const relative = path.relative(from, to) || '.';
		if (moving && link.target !== source && path.dirname(source) === from) continue;
		const raw = doc.text.slice(range.start, range.end);
		if (/^[#?]/.test(raw)) continue;
		const suffix = raw.slice(raw.split(/[?#]/, 1)[0].length);
		edits.push({ ...range, url: urlPath(relative) + suffix });
	}
	let text = doc.text;
	for (const { start, end, url } of edits.sort((a, b) => b.start - a.start))
		text = text.slice(0, start) + url + text.slice(end);
	return text;
}

function checkNewPath(file) {
	if (
		!file ||
		file !== path.normalize(file) ||
		path.isAbsolute(file) ||
		exclusion(file) ||
		file.split('/').some((s) => !s || s === '..' || s.startsWith('.') || /[\\:\0]/.test(s))
	)
		throw Error('Unsafe path ' + file);
	let part = '';
	for (const name of file.split('/')) {
		part = path.join(part, name);
		const stat = lstatSync(part, { throwIfNoEntry: false });
		if (stat && (part === file || !stat.isDirectory())) throw Error('Unsafe or existing target ' + part);
	}
}

function projected(tree, changes) {
	const files = new Set(tree.files);
	for (const [file, value] of changes) {
		if (value === null) files.delete(file);
		else files.add(file);
	}
	return { files, read: (file) => (changes.has(file) ? Buffer.from(changes.get(file)) : tree.read(file)) };
}

function replaceFields(text, header, values) {
	const yaml = parseDocument(header);
	const ranges = Object.entries(values).map(([key, value]) => {
		const field = yaml.get(key, true);
		if (!field?.range) throw Error('Missing ' + key);
		const [start, end] = field.range;
		return { start, end, value };
	});
	const offset = text.indexOf('\n') + 1;
	for (const { start, end, value } of ranges.sort((a, b) => b.start - a.start))
		text = text.slice(0, offset + start) + value + text.slice(offset + end);
	return text;
}

export function transition({ doc, tree, id, input }) {
	const { source, status, replacement } = input;
	const allowed = { draft: ['current'], current: ['implemented', 'superseded'] };
	if (!allowed[doc.meta.status]?.includes(status))
		throw Error('Cannot transition ' + doc.meta.status + ' → ' + status);
	if ((status === 'superseded') !== Boolean(replacement))
		throw Error('supersededBy must name a current document only for superseded');
	const updates = { status };
	if (replacement) {
		if (!/^[\p{L}\p{N}./ _-]+$/u.test(replacement)) throw Error('Invalid supersededBy');
		updates.supersededBy = replacement;
	}
	const after = replaceFields(doc.text, doc.header, updates);
	const { errors } = inspect(projected(tree, new Map([[source, after]])));
	if (errors.length) throw Error(errors.join('\n'));
	const changes = [{ file: source, before: doc.text, after }];
	const plan = {
		source,
		status,
		replacement,
		digest: digest(JSON.stringify(changes)),
		diff: diffLines(doc.text, after).filter((part) => part.added || part.removed),
	};
	if (!input.apply) return plan;
	if (input.expect !== plan.digest)
		throw Error('Stale or missing --expect digest. Review a fresh preview.');
	return commit(changes, { id, input, result: plan });
}

export function archive({ docs, tree, doc, id, input }) {
	const { source, to: target = 'docs/archive/' + path.basename(source) } = input;
	if (
		!source.startsWith('docs/') ||
		/^docs\/(?:agents|tasks|archive)\/|^docs\/README\.md$/.test(source) ||
		!target.startsWith('docs/archive/') ||
		!markdown(target)
	)
		throw Error('Invalid archive path');
	checkNewPath(target);
	const { type, status } = doc.meta;
	if (!['implemented', 'superseded'].includes(status) && !['research', 'validation'].includes(type))
		throw Error('Cannot archive ' + status + ' ' + type);

	const changes = new Map(),
		incoming = [];
	const outgoing = [...new Set(doc.links.map((link) => link.target))];
	const resources = outgoing.filter((file) => tree.files.has(file) && !markdown(file));
	const shared = resources.filter((file) =>
		[...docs.values()].some((d) => d !== doc && d.links.some((link) => link.target === file)),
	);
	for (const d of docs.values()) {
		const body = retarget(d, source, target);
		if (d === doc) {
			const updated = replaceFields(body, doc.header, { status: 'archived' });
			if (updated === body) throw Error('Missing status');
			changes.set(target, updated);
		} else if (body !== d.text) {
			incoming.push(d.file);
			changes.set(d.file, body);
		}
	}
	const index = docs.has(historyIndex) ? historyIndex : 'docs/README.md';
	if (!changes.has(index)) {
		const prefix = docs.get(index)?.text ?? '# 文档导航\n';
		const url = urlPath(path.relative(path.dirname(index), target));
		changes.set(index, prefix + '\n- [' + path.basename(source) + '](' + url + ')\n');
	}

	if (incoming.some((file) => file.startsWith('docs/tasks/'))) {
		const details = new Map();
		for (const d of docs.values())
			if (d.meta.type === 'task') details.set(path.basename(d.file), changes.get(d.file) ?? d.text);
		for (const [file, body] of planIndexes(details))
			if (!tree.files.has(file) || !tree.read(file).equals(Buffer.from(body)))
				throw Error('Stale index, run npm run tasks -- sync: ' + file);
	}
	changes.set(source, null);
	const before = gitTree('HEAD');
	const move = moveRecord(before, projected(tree, changes), source, target);
	const manifest = 'docs/moves/' + digest(JSON.stringify(move)) + '.json';
	checkNewPath(manifest);
	changes.set(manifest, JSON.stringify({ moves: [move] }, null, 2) + '\n');
	const after = projected(tree, changes);
	const { errors } = checkMoves(before, after);
	if (errors.length) throw Error(errors.join('\n'));
	const checked = inspect(after);
	if (checked.errors.length) throw Error(checked.errors.join('\n'));

	const writes = [...changes].map(([file, after]) => ({
		file,
		before: docs.get(file)?.text ?? null,
		after,
	}));
	const plan = {
		source,
		target,
		original: digest(doc.text),
		incoming,
		outgoing,
		shared,
		manifest,
		move,
		links: [...new Set([...incoming, index])].map((file) => ({
			file,
			diff: diffLines(docs.get(file)?.text ?? '', changes.get(file)).filter(
				(h) => h.added || h.removed,
			),
		})),
	};
	const inputs = resources.map((file) => ({ file, before: tree.read(file) }));
	plan.digest = digest(JSON.stringify([writes, inputs.map(({ file, before }) => [file, digest(before)])]));
	if (!input.apply) return plan;
	if (input.expect !== plan.digest)
		throw Error('Stale or missing --expect digest. Review a fresh preview.');
	const result = { source, target, manifest, digest: plan.digest };
	commit([...writes, ...inputs.map((item) => ({ ...item, after: item.before }))], { id, input, result });
	return result;
}
