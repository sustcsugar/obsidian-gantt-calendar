import { parse as tokenize, postprocess, preprocess } from 'micromark';
import { readdirSync, readFileSync } from 'node:fs';
import { posix as path } from 'node:path';
import GithubSlugger from 'github-slugger';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toString } from 'mdast-util-to-string';
import { exclusion } from './exclusion.mjs';

export const markdown = (file) => /\.(?:md|markdown)$/i.test(file);

export function worktree() {
	const files = new Set(),
		excluded = {};
	function walk(dir) {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const file = path.join(dir, entry.name);
			const reason = exclusion(file) || (entry.isSymbolicLink() && 'symlink');
			if (reason) excluded[reason] = (excluded[reason] || 0) + 1;
			else if (entry.isDirectory()) walk(file);
			else if (entry.isFile()) files.add(file);
		}
	}
	walk('.');
	return { files, excluded, read: (file) => readFileSync(file) };
}

function destination(file, url) {
	if (/^(?:[a-z][a-z+\d.-]*:|\/\/)/i.test(url)) return;
	try {
		const pathname = decodeURIComponent(url.split(/[?#]/, 1)[0]);
		const target = pathname
			? path.join(pathname.startsWith('/') ? '.' : path.dirname(file), pathname)
			: file;
		if (/^\.\.(\/|$)|[\\\0]/.test(target)) return { error: 'outside repository' };
		return {
			target: target.replace(/\/$/, ''),
			anchor: url.includes('#') ? decodeURIComponent(url.slice(url.indexOf('#') + 1)) : '',
		};
	} catch {
		return { error: 'invalid encoding' };
	}
}

export function parseDocument(file, text) {
	const slugger = new GithubSlugger(),
		headings = new Set(),
		links = [];
	const samples = [],
		unchecked = [];
	function visit(node) {
		if (node.type === 'listItem' && node.children[0]?.type === 'paragraph') {
			const { start, end } = node.children[0].position;
			const line = text.slice(start.offset, end.offset).split('\n', 1)[0].trimEnd();
			const match = /^\[[ \t]\](?:[ \t]+|$)(.*)/.exec(line);
			if (match) unchecked.push(match[1].trim());
		}
		if (node.type === 'code') samples.push(node.position);
		if (node.type === 'heading') headings.add(slugger.slug(toString(node)));
		if (node.url) {
			const result = destination(file, node.url);
			if (result) links.push({ ...result, url: node.url, position: node.position });
		}
		node.children?.forEach(visit);
	}
	const header = text.match(/^---\r?\n([\s\S]*?)^---(?:\r?\n|$)/m);
	let prose =
		header?.index === 0 ? header[0].replace(/[^\r\n]/g, ' ') + text.slice(header[0].length) : text;
	visit(fromMarkdown(prose));
	for (const { start, end } of samples.reverse()) {
		prose =
			prose.slice(0, start.offset) +
			prose.slice(start.offset, end.offset).replace(/[^\r\n]/g, ' ') +
			prose.slice(end.offset);
	}
	return { file, text, links, headings, prose, unchecked, header: header?.index === 0 ? header[1] : undefined };
}

export function audit(tree) {
	const docs = new Map(),
		paths = new Set(tree.files),
		errors = [],
		warnings = [];
	for (const file of tree.files) {
		for (let dir = path.dirname(file); !paths.has(dir); dir = path.dirname(dir)) paths.add(dir);
		if (markdown(file)) docs.set(file, parseDocument(file, tree.read(file).toString()));
	}
	for (const { file, links } of docs.values()) {
		if (
			!/^(?:docs\/(?:archive|agents|tasks|plans|adr)\/|tests\/|example-vault\/|(?:docs\/)?README|AGENTS\.md|TODO\.md)/.test(
				file,
			)
		)
			warnings.push('unclassified ' + file);
		for (const {
			url,
			target,
			anchor,
			error,
			position: { start },
		} of links) {
			const issue =
				error ||
				(!paths.has(target) && 'missing') ||
				(anchor && docs.has(target) && !docs.get(target).headings.has(anchor) && 'unknown fragment');
			if (issue)
				errors.push(file + ':' + start.line + ':' + start.column + ' → ' + url + ' (' + issue + ')');
		}
	}
	return { docs, errors, warnings };
}

// Micromark gives the exact raw URL span, including escape sequences but not title or delimiters.
export function destinationRanges(text) {
	const events = postprocess(
		tokenize()
			.document()
			.write(preprocess()(text, undefined, true)),
	);
	const ranges = [];
	for (const [event, { type, start, end }] of events) {
		if (
			event === 'enter' &&
			(type === 'resourceDestinationString' || type === 'definitionDestinationString')
		)
			ranges.push({ start: start.offset, end: end.offset });
	}
	return ranges;
}

export const urlPath = (file) =>
	file
		.split('/')
		.map((part) => encodeURIComponent(part).replaceAll('(', '%28').replaceAll(')', '%29'))
		.join('/');

export function retarget(doc, moves) {
	const from = path.dirname(moves.get(doc.file) ?? doc.file);
	const relocating = from !== path.dirname(doc.file);
	const links = doc.links.filter((link) => relocating || moves.has(link.target));
	if (!links.length) return doc.text;
	const ranges = destinationRanges(doc.prose);
	const edits = [];
	for (const link of links) {
		const { start, end } = link.position;
		const range = ranges.findLast((r) => start.offset <= r.start && r.end <= end.offset);
		if (!range) throw Error('Missing link destination in ' + doc.file);
		const to = moves.get(link.target) ?? link.target;
		const relative = path.relative(from, to) || '.';
		const raw = doc.text.slice(range.start, range.end);
		if (/^[#?]/.test(raw)) continue;
		const pathname = raw.split(/[?#]/, 1)[0];
		const suffix = raw.slice(pathname.length);
		edits.push({ ...range, url: urlPath(relative) + (pathname.endsWith('/') ? '/' : '') + suffix });
	}
	let text = doc.text;
	for (const { start, end, url } of edits.sort((a, b) => b.start - a.start))
		text = text.slice(0, start) + url + text.slice(end);
	return text;
}

export function projected(tree, changes) {
	const files = new Set(tree.files);
	for (const [file, value] of changes) {
		if (value === null) files.delete(file);
		else files.add(file);
	}
	return { files, read: (file) => (changes.has(file) ? Buffer.from(changes.get(file)) : tree.read(file)) };
}
