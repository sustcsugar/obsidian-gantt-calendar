import { readdirSync, readFileSync } from 'node:fs';
import { posix as path } from 'node:path';
import GithubSlugger from 'github-slugger';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { toString } from 'mdast-util-to-string';

const ignored = {
	'.git': 'git', node_modules: 'dependencies', dist: 'build', build: 'build',
	coverage: 'build', artifacts: 'tool', '.cache': 'tool', '.worktrees': 'tool',
	'.zcode': 'tool', '.codex': 'tool', '.claude': 'tool', '.idea': 'tool',
	'.obsidian': 'personal', '.env': 'personal', 'data.json': 'personal',
	vault: 'personal', notes: 'personal', private: 'personal', '.vscode': 'personal',
};
export const markdown = file => /\.(?:md|markdown)$/i.test(file);
export const exclusion = file => file.split('/').map(p => Object.hasOwn(ignored, p) && ignored[p]).find(Boolean);

export function worktree() {
	const files = new Set(), excluded = {};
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
	return { files, excluded, read: file => readFileSync(file) };
}

function destination(file, url) {
	if (/^(?:[a-z][a-z+\d.-]*:|\/\/)/i.test(url)) return;
	try {
		const pathname = decodeURIComponent(url.split(/[?#]/, 1)[0]);
		const target = pathname ? path.join(pathname.startsWith('/') ? '.' : path.dirname(file), pathname) : file;
		if (/^\.\.(\/|$)|[\\\0]/.test(target)) return { error: 'outside repository' };
		return { target: target.replace(/\/$/, ''), anchor: url.includes('#') ? decodeURIComponent(url.slice(url.indexOf('#') + 1)) : '' };
	} catch {
		return { error: 'invalid encoding' };
	}
}

function parse(file, text) {
	const slugger = new GithubSlugger(), headings = new Set(), links = [];
	function visit(node) {
		if (node.type === 'heading') headings.add(slugger.slug(toString(node)));
		if (node.url) {
			const result = destination(file, node.url);
			if (result) links.push({ ...result, url: node.url, position: node.position });
		}
		node.children?.forEach(visit);
	}
	visit(fromMarkdown(text));
	return { file, text, links, headings };
}

export function audit(tree) {
	const docs = new Map(), paths = new Set(tree.files), errors = [], warnings = [];
	for (const file of tree.files) {
		for (let dir = path.dirname(file); !paths.has(dir); dir = path.dirname(dir)) paths.add(dir);
		if (markdown(file)) docs.set(file, parse(file, tree.read(file).toString()));
	}
	for (const { file, links } of docs.values()) {
		if (!/^(?:docs\/(?:archive|agents|tasks|plans)\/|tests\/|(?:docs\/)?README|AGENTS\.md|TODO\.md)/.test(file))
			warnings.push('unclassified ' + file);
		for (const { url, target, anchor, error, position: { start } } of links) {
			const issue = error || (!paths.has(target) && 'missing') ||
				(anchor && docs.has(target) && !docs.get(target).headings.has(anchor) && 'unknown fragment');
			if (issue) errors.push(file + ':' + start.line + ':' + start.column + ' → ' + url + ' (' + issue + ')');
		}
	}
	return { docs, errors, warnings };
}
