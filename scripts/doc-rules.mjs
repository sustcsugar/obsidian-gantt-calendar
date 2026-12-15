import assert from 'node:assert/strict';
import { audit } from './documents.mjs';
import { parse } from './tasks.mjs';
import { parse as yaml } from 'yaml';

const commands = (s) =>
	Array.from(s.matchAll(/\bnpm (?:run ([\w:-]+)|(test))\b/g), (m) => m[1] || m[2]).sort();

function roadmap(en, zh) {
	const progress = (text) =>
		[
			...text
				.split(/## (?:Roadmap|开发路线图)/)
				.at(-1)
				.matchAll(/^- \[([ x])\]/gm),
		].map((m) => m[1]);
	assert.deepEqual(commands(en), commands(zh), 'README commands differ');
	assert.deepEqual(progress(en), progress(zh), 'Roadmap states differ');
	for (const text of [en, zh]) {
		assert(
			/^- \[x\] (Explicit parent|跨笔记显式父子)/m.test(text) &&
				/^- \[ \] (Infer subtasks|根据 Markdown 缩进)/m.test(text),
			'Hierarchy status',
		);
		for (const key of [
			'verify',
			'test:visual',
			'bench:gantt',
			'bench:browser',
			'check:tasks',
			'check:docs',
			'vault',
		])
			assert(commands(text).includes(key), key);
	}
}

const taskName = /^docs\/tasks\/(TSK-\d+)-.*\.md$/;
function chronology(docs) {
	const history = new Map();
	for (const doc of docs.values()) {
		if (doc.file !== 'docs/README.md' && !doc.file.startsWith('docs/archive/')) continue;
		const lines = doc.prose.split('\n');
		let lastLine;
		for (const {
			target,
			position: {
				start: { line },
			},
		} of doc.links) {
			if (line === lastLine) continue;
			lastLine = line;
			const row = lines[line - 1];
			const date = row.match(/^\| (\d{4}-\d\d-\d\d) \| \d{4}-\d\d-\d\d \| /)?.[1];
			if (date && !history.has(target))
				history.set(target, { date, tasks: row.match(/\bTSK-\d+\b/g) ?? [] });
		}
	}
	return history;
}

export const historyIndex = 'docs/archive/README.md';
const snapshotPath = /^docs\/archive\/timeline-\d{4}-\d{2}-\d{2}\.md$/;

function infer({ file, prose, timeline }, incoming) {
	const archived = file !== historyIndex && file.startsWith('docs/archive/');
	const spec = file.startsWith('docs/plans/') && file.endsWith('-spec.md');
	const guide = file === historyIndex ||
		/^(?:AGENTS.md|README(?:_zh)?.md|docs\/(?:agents\/.*|README.md)|tests\/.*)$/.test(file);
	let status = 'unknown';
	if (archived || /^> 历史手测清单/m.test(prose)) status = 'archived';
	else if (guide || /实施规格|状态：待实现/.test(prose)) status = 'current';
	else if (/状态：\**已实[现施]|·\s*done\s*·/.test(prose)) status = 'implemented';
	const tasks = [
		...new Set([...incoming, ...(timeline?.tasks ?? []), ...(prose.match(/\bTSK-\d+\b/g) ?? [])]),
	];
	let type = 'unknown';
	if (spec || file.includes('/specs/') || file.endsWith('-spec.md')) type = 'spec';
	else if (guide || /guide|DESIGN-/.test(file)) type = 'guide';
	else if (file.includes('/plans/') || file.includes('/plan-')) type = 'plan';
	else if (file.includes('validation')) type = 'validation';
	else if (file.includes('research')) type = 'research';
	else if (snapshotPath.test(file) || /report|review|analysis|audit|perf-/.test(file)) type = 'report';
	const created = file.match(/\d{4}-\d\d-\d\d/)?.[0] ?? 'unknown';
	return {
		type,
		status,
		created,
		timelineDate: timeline?.date,
		reviewed: 'unknown',
		tasks,
		supersededBy: 'unknown',
		inferred: true,
	};
}

function metadata(doc, incoming, ids, fail) {
	const inferred = infer(doc, incoming);
	if (!doc.header || !/^(?:type|status|gaps):/m.test(doc.header)) return inferred;
	let meta;
	try {
		meta = yaml(doc.header);
	} catch (error) {
		fail('invalid YAML ' + error.message);
		return inferred;
	}
	if (!['guide', 'report', 'research', 'validation', 'spec', 'plan'].includes(meta?.type))
		fail('invalid type');
	if (!['draft', 'current', 'implemented', 'superseded', 'archived'].includes(meta?.status))
		fail('invalid status');
	for (const key of ['created', 'reviewed']) {
		const date = meta[key];
		if (
			date !== 'unknown' &&
			(!/^\d{4}-\d\d-\d\d$/.test(date) ||
				isNaN(Date.parse(date)) ||
				new Date(date).toISOString().slice(0, 10) !== date)
		)
			fail('invalid date ' + key);
	}
	if (!Array.isArray(meta.tasks) || new Set(meta.tasks).size !== meta.tasks.length)
		fail('tasks must be a unique list');
	else for (const id of meta.tasks) if (!ids.has(id)) fail('unknown task ' + id);
	if (!Object.hasOwn(meta, 'supersededBy')) fail('missing supersededBy');
	if (!Array.isArray(meta.gaps)) fail('missing gaps');
	if (doc.file.startsWith('docs/archive/') !== (meta.status === 'archived'))
		fail('archive path/status mismatch');
	return { ...meta, inferred: false };
}

export function checkGaps(doc, docs) {
	const tasks = new Map(
		[...docs.values()].filter((d) => d.meta?.type === 'task').map((d) => [d.meta.id, d]),
	);
	const items = new Set();
	for (const gap of doc.meta.gaps) {
		const { item, task, decision, reason } = gap;
		if (typeof item !== 'string' || !item.trim() || items.has(item))
			throw Error('missing or duplicate gap ' + item);
		items.add(item);
		if (
			task &&
			!decision &&
			doc.meta.tasks.includes(task) &&
			tasks.has(task) &&
			!/^Duplicate-Of:/m.test(tasks.get(task).text)
		)
			continue;
		if (!task && ['drop', 'defer'].includes(decision) && typeof reason === 'string' && reason.trim())
			continue;
		throw Error('unclassified gap ' + item);
	}
	for (const [, item] of doc.prose.matchAll(/^\s*[-*+] \[ \] (.+)$/gm))
		if (!items.has(item.trim())) throw Error('unclassified gap ' + item.trim());
}

function checkNavigation(docs, errors) {
	const home = 'docs/README.md';
	function requireLinks(file, ...targets) {
		const links = new Set(docs.get(file)?.links.map((link) => link.target));
		for (const target of targets) {
			if (!links.has(target)) errors.push(file + ':1:1 → missing navigation link to ' + target);
		}
	}
	requireLinks(
		'AGENTS.md',
		home,
		'docs/agents/development.md',
		'docs/agents/validation.md',
		'src/tasks/taskUpdater.ts',
		'src/tasks/taskHierarchyUpdater.ts',
	);
	requireLinks(home, 'AGENTS.md', 'TODO.md', 'docs/tasks/README.md', historyIndex);
	const snapshots = [...docs.keys()].filter((file) => snapshotPath.test(file));
	if (!snapshots.length) errors.push(historyIndex + ':1:1 → missing dated timeline');
	requireLinks(historyIndex, ...snapshots);
	for (const snapshot of snapshots) requireLinks(snapshot, home);
	for (const { file, meta } of docs.values()) {
		if (meta?.type === 'spec' && meta.status === 'current') requireLinks(home, file);
	}
}

export function inspect(tree, requireRoadmap = false) {
	const result = audit(tree);
	const { docs, errors } = result;
	const scripts = tree.files.has('package.json')
		? (JSON.parse(tree.read('package.json')).scripts ?? {})
		: {};
	const ids = new Set(),
		incoming = new Map();
	const history = chronology(docs);
	for (const { file, links } of docs.values()) {
		const id = file.match(taskName)?.[1];
		if (!id) continue;
		ids.add(id);
		for (const { target } of links) {
			if (!incoming.has(target)) incoming.set(target, new Set());
			incoming.get(target).add(id);
		}
	}
	for (const doc of docs.values()) {
		const { file, text, prose } = doc;
		doc.timeline = history.get(file);
		function fail(reason, offset = 0) {
			const lines = prose.slice(0, offset).split('\n');
			errors.push(file + ':' + lines.length + ':' + (lines.at(-1).length + 1) + ' → ' + reason);
		}
		if (taskName.test(file)) {
			try {
				const task = parse(file.slice('docs/tasks/'.length), text);
				doc.meta = { type: 'task', status: task.status, id: task.id };
			} catch (error) {
				fail(error.message);
			}
		} else if (file === 'TODO.md' || file === 'docs/tasks/README.md') doc.meta = { type: 'index' };
		else doc.meta = metadata(doc, incoming.get(file) ?? [], ids, fail);
		const { type, status, tasks } = doc.meta ?? {};
		if (type === 'spec' && !(status === 'archived' && doc.meta.inferred)) {
			if (status === 'unknown') fail('missing spec status');
			if (!tasks?.length) fail('missing spec task');
		}
		if (taskName.test(file) || type === 'spec') {
			for (const m of prose.matchAll(/\bTSK-\d+\b/g))
				if (!ids.has(m[0])) fail('unknown task ' + m[0], m.index);
		}
		if (status !== 'current' && type !== 'index') continue;
		for (const m of prose.matchAll(/\bnpm (?:run ([\w:-]+)|(test))\b/g)) {
			if (!Object.hasOwn(scripts, m[1] || m[2])) fail('unknown command ' + m[0], m.index);
		}
		for (const m of prose.matchAll(/`((?:src|tests|scripts)\/[\w./-]+)`/g))
			if (
				!tree.files.has(m[1]) &&
				![...tree.files].some((name) => name.startsWith(m[1].replace(/\/$/, '') + '/'))
			)
				fail('missing source ' + m[1], m.index);
		for (const m of prose.matchAll(/CLAUDE\.md/g))
			if (!/git show [a-f0-9]{7,40}:$/.test(prose.slice(0, m.index)))
				fail('obsolete CLAUDE.md', m.index);
	}
	for (const doc of docs.values()) {
		const { file, meta } = doc;
		if (meta?.status === 'archived' && !meta.inferred) {
			try {
				checkGaps(doc, docs);
			} catch (error) {
				errors.push(file + ':1:1 → ' + error.message);
			}
		}
		if (!meta || meta.inferred || (!meta.supersededBy && meta.status !== 'superseded')) continue;
		if (docs.get(meta.supersededBy)?.meta?.status !== 'current' || meta.supersededBy === file)
			errors.push(file + ':1:1 → missing current supersededBy ' + meta.supersededBy);
	}
	if (requireRoadmap || docs.has('AGENTS.md')) checkNavigation(docs, errors);
	if (requireRoadmap || (docs.has('README.md') && docs.has('README_zh.md'))) {
		try {
			roadmap(docs.get('README.md')?.text ?? '', docs.get('README_zh.md')?.text ?? '');
		} catch (error) {
			errors.push('README.md:1:1 → README_zh.md ' + error.message);
		}
	}
	return result;
}
