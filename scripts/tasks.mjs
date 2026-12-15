import { createHash } from 'node:crypto';
import { withLock, completed, commit, safePath } from './transaction.mjs';
import {
	existsSync,
	readFileSync,
	readdirSync,
	renameSync,
	writeFileSync,
	linkSync,
	unlinkSync,
} from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

export const dir = 'docs/tasks/';
export function read(file) {
	safePath(file);
	return readFileSync(file, 'utf8');
}
function taskFiles() {
	safePath(registry);
	return readdirSync(dir);
}
export const idOf = (n) => 'TSK-' + String(n).padStart(3, '0');
export const closed = ['done', 'wontfix'];
const groups = [
	['进行中', ['in-progress', 'partial']],
	['待办', ['ready-for-agent', 'ready-for-human', 'open']],
	['待确认', ['needs-triage', 'needs-info']],
];
const active = groups.flatMap(([, states]) => states);
const field = (body, key) => body.match(new RegExp('^' + key + ': (.+)$', 'm'))?.[1];
const conclusions = ['unverified', 'reproduced', 'needs-regression', 'verified', 'obsolete'];
const metadata = ['Verification', 'Related', 'Depends-On', 'Duplicate-Of'];
function applyFields(body, options) {
	for (const key of metadata) {
		const value = options[key.toLowerCase()];
		if (value === undefined) continue;
		body = body.replace(new RegExp('^' + key + ': .*\\n', 'm'), '');
		if (value === 'none' && key !== 'Verification') continue;
		body = body.replace(/^Area: .+$/m, (line) => line + '\n' + key + ': ' + value);
	}
	return body;
}
const version = (body) => createHash('sha256').update(body).digest('hex');
const registry = dir + 'ids.txt';
export function write(file, content, create = false) {
	if (!create && existsSync(file) && read(file) === content) return;
	const temp = file + '.' + process.pid + '.tmp';
	writeFileSync(temp, content, { flag: 'wx' });
	if (create) {
		try {
			linkSync(temp, file);
		} finally {
			unlinkSync(temp);
		}
	} else renameSync(temp, file);
}
export function parse(file, body) {
	const [, id, title] = body.match(/^# (TSK-\d+) (.+)$/m) || [];
	const status = field(body, 'Status'),
		priority = field(body, 'Priority'),
		area = field(body, 'Area');
	const date = field(body, 'Closed');
	const related = field(body, 'Related')?.split(/,\s*/) ?? [];
	const dependsOn = field(body, 'Depends-On')?.split(/,\s*/) ?? [];
	const duplicateOf = field(body, 'Duplicate-Of');
	const verification = field(body, 'Verification') ?? 'unverified';
	const aliases = field(body, 'Aliases')?.split(', ') ?? [];
	if (
		!id ||
		!file.startsWith(id + '-') ||
		!/^[a-z0-9-]+\.md$/.test(file.slice(id.length + 1)) ||
		![...closed, ...active].includes(status) ||
		!/^(P[012]|unknown)$/.test(priority) ||
		!conclusions.includes(verification) ||
		!area?.trim() ||
		!title?.trim() ||
		/[\[\]]/.test(title) ||
		aliases.some((t) => !/^T\d+(?:\.\d+|[a-z])?$/.test(t)) ||
		closed.includes(status) !== !!date ||
		(date &&
			date !== 'unknown' &&
			(!/^\d{4}-\d\d-\d\d$/.test(date) ||
				isNaN(Date.parse(date)) ||
				new Date(date).toISOString().slice(0, 10) !== date))
	)
		throw Error('Invalid task header ' + file);
	for (const key of ['Status', 'Priority', 'Area', 'Aliases', 'Closed', ...metadata]) {
		const entries = body.split('\n').filter((line) => line.startsWith(key + ':'));
		if (entries.length && !field(body, key)?.trim()) throw Error('Invalid ' + key + ' ' + id);
		if (entries.length > 1) throw Error('Duplicate ' + key + ' ' + id);
	}
	return {
		file,
		body,
		id,
		title,
		status,
		priority,
		area,
		date,
		aliases,
		verification,
		related,
		dependsOn,
		duplicateOf,
	};
}
function validateRelations(tasks) {
	const byId = new Map(tasks.map((t) => [t.id, t]));
	for (const t of tasks) {
		for (const id of [...t.dependsOn, ...t.related, ...(t.duplicateOf ? [t.duplicateOf] : [])]) {
			if (id === t.id) throw Error('Self-reference ' + id);
			if (!byId.has(id)) throw Error('Missing task ' + id + ' from ' + t.id);
		}
		if (t.duplicateOf && byId.get(t.duplicateOf).duplicateOf)
			throw Error('Duplicate chain from ' + t.id);
		for (const id of t.related) {
			const peer = byId.get(id);
			if (!peer.related.includes(t.id)) peer.related.push(t.id);
		}
	}
	const visiting = new Set(),
		done = new Set();
	function visit(id) {
		if (done.has(id)) return;
		if (visiting.has(id)) throw Error('Dependency cycle at ' + id);
		visiting.add(id);
		byId.get(id).dependsOn.forEach(visit);
		visiting.delete(id);
		done.add(id);
	}
	for (const t of tasks) visit(t.id);
}
function detailsOnDisk() {
	const files = taskFiles().filter((f) => f.endsWith('.md') && f !== 'README.md');
	return new Map(files.map((file) => [file, read(dir + file)]));
}
export function inventory(details = detailsOnDisk(), validateRegistry = true) {
	const tasks = Array.from(details, ([file, body]) => parse(file, body)).sort(
		(a, b) => Number(a.id.split('-')[1]) - Number(b.id.split('-')[1]),
	);
	const keys = new Set();
	for (const [i, t] of tasks.entries()) {
		if (t.id !== idOf(i + 1)) throw Error('Duplicate or missing ID before ' + t.file);
		for (const alias of t.aliases) {
			if (keys.has(alias)) throw Error('Alias conflict ' + alias);
			keys.add(alias);
		}
	}
	validateRelations(tasks);
	const previous = validateRegistry && existsSync(registry) ? read(registry).trim().split('\n') : [];
	previous.forEach((file, i) => {
		if (tasks[i]?.file !== file) throw Error('Lost or replaced task ' + file);
	});
	return tasks;
}
export function planIndexes(details) {
	return indexes(inventory(details, false));
}
function indexes(tasks) {
	const lines = [
		'# 当前任务',
		'',
		'[归档](docs/tasks/README.md) · [维护流程](docs/agents/task-tracker.md) · 自动生成，请编辑详情后运行 `npm run tasks -- sync`。',
	];
	const history = [
		'# 任务归档',
		'',
		'[当前任务](../../TODO.md) · 原位归档，重开沿用原编号。由详情自动生成。',
	];
	const entry = (t, prefix) =>
		`- [${t.id} ${t.title}](${prefix}${t.file}) · ${t.priority} · ${t.status} · ${t.verification}`;
	for (const [label, states] of groups) {
		const rows = tasks
			.filter((t) => states.includes(t.status))
			.sort((a, b) => a.priority.localeCompare(b.priority, 'en'));
		if (rows.length) lines.push('', '## ' + label, '', ...rows.map((t) => entry(t, dir)));
	}
	const past = tasks
		.filter((t) => t.date)
		.sort((a, b) =>
			(b.date === 'unknown' ? '' : b.date).localeCompare(a.date === 'unknown' ? '' : a.date, 'en'),
		);
	for (const month of new Set(past.map((t) => t.date.slice(0, 7))).values()) {
		history.push(
			'',
			'## ' + (month === 'unknown' ? '日期未详' : month),
			'',
			...past.filter((t) => t.date.startsWith(month)).map((t) => entry(t, '')),
		);
	}
	return new Map(
		[
			[registry, tasks.map((t) => t.file)],
			['TODO.md', lines],
			[dir + 'README.md', history],
		].map(([file, rows]) => [file, rows.join('\n') + '\n']),
	);
}
export function checkIndexes(tasks) {
	for (const [file, content] of indexes(tasks)) {
		if (!existsSync(file) || read(file) !== content)
			throw Error('Stale ' + file + ' — npm run tasks -- sync');
	}
	return tasks.length + ' tasks, ' + tasks.filter((t) => t.date).length + ' archived';
}
function changes(tasks) {
	return Array.from(indexes(tasks), ([file, after]) => ({
		file,
		before: existsSync(file) ? read(file) : null,
		after,
	}));
}
export function sync(check = false) {
	if (!check) commit(changes(inventory()));
	console.log(checkIndexes(inventory()));
}
const filters = ['priority', 'area', 'status', 'verification'];
function searchMatches(body, text) {
	const hits = new Set();
	let section = 'current';
	for (const line of body.split('\n')) {
		if (/^## /.test(line)) section = /^## 迁移来源/.test(line) ? 'history' : 'current';
		if (line.toLowerCase().includes(text.toLowerCase())) hits.add(section);
	}
	return [...hits];
}

function query(cmd, term, options) {
	const tasks = inventory();
	checkIndexes(tasks);
	if ((cmd === 'show' || cmd === 'search') !== Boolean(term?.trim()))
		throw Error(cmd + ' requires a task number or search string');
	const rows = tasks
		.filter((t) =>
			cmd === 'show'
				? t.id === term || t.aliases.includes(term) || t.id.replace(/^TSK-/, 'L-') === term
				: options.all || !t.date,
		)
		.filter((t) => filters.every((key) => !options[key] || t[key] === options[key]))
		.sort((a, b) => a.priority.localeCompare(b.priority, 'en'));
	if (cmd === 'show') {
		const task = rows[0];
		if (!task) throw Error('Task not found: ' + term);
		const revision = version(task.body);
		return options.json
			? JSON.stringify({ ...task, version: revision })
			: task.body +
					'\nVersion: ' +
					revision +
					'\nRelated (both directions): ' +
					task.related.join(', ');
	}
	if (cmd === 'stats') {
		const stats = { total: rows.length };
		for (const key of filters) {
			const counts = Object.create(null);
			for (const task of rows) counts[task[key]] = (counts[task[key]] ?? 0) + 1;
			stats[key] = counts;
		}
		return JSON.stringify(stats, null, options.json ? 0 : 2);
	}
	const matches = [];
	for (const { body, ...summary } of rows) {
		if (cmd === 'search') {
			summary.matches = searchMatches(body, term);
			if (!summary.matches.length) continue;
		}
		matches.push(summary);
	}
	if (options.json) return JSON.stringify(matches);
	return matches
		.map((t) =>
			[t.id, t.priority, t.area, t.status, t.verification, t.title, t.matches?.join('+')]
				.filter(Boolean)
				.join(' · '),
		)
		.join('\n');
}
function run() {
	const {
		values: v,
		positionals: [cmd, id, ...rest],
	} = parseArgs({
		allowPositionals: true,
		options: {
			all: { type: 'boolean' },
			json: { type: 'boolean' },
			...Object.fromEntries(
				[
					'title',
					'slug',
					'priority',
					'status',
					'area',
					'note',
					'source',
					'accept',
					...metadata.map((key) => key.toLowerCase()),
					'operation-id',
					'timeout',
					'expected-version',
					'expected-status',
				].map((k) => [k, { type: 'string' }]),
			),
		},
	});
	if (rest.length) throw Error('Unexpected positional arguments');
	if (['list', 'search', 'show', 'stats'].includes(cmd)) {
		const result = withLock(() => query(cmd, id, v), { readOnly: true });
		console.log(result);
		return;
	}
	if (v.json || v.all) throw Error('--json and --all are query options');
	const timeout = Number(v.timeout ?? 30000);
	delete v.timeout;
	const op = v['operation-id'];
	delete v['operation-id'];
	const input = [cmd, id, Object.entries(v).sort()];
	if (op !== undefined && !op.trim()) throw Error('Empty operation ID');
	// Legacy overwrites use the version visible when the command entered the queue.
	// A note alone can merge with the latest active detail.
	let expected = v['expected-version'];
	if (
		!expected &&
		!v['expected-status'] &&
		/^TSK-\d+$/.test(id) &&
		(cmd === 'archive' ||
			cmd === 'reopen' ||
			(cmd === 'update' && Object.keys(v).some((k) => k !== 'note')))
	) {
		const file = taskFiles().find((name) => name.startsWith(id + '-') && name.endsWith('.md'));
		if (file) expected = version(read(dir + file));
	}
	const result = withLock(
		() => {
			if (cmd === 'check') return checkIndexes(inventory());
			const prior = completed(op, input);
			if (prior) {
				checkIndexes(inventory());
				return prior.result;
			}
			const details = detailsOnDisk();
			const tasks = inventory(details);
			if (cmd === 'sync') {
				commit(changes(tasks));
				return checkIndexes(inventory());
			}
			let change, output;
			const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

			if (Object.values(v).some((value) => /[\r\n]/.test(value) || !value.trim()))
				throw Error('Provide nonempty single-line fields');
			if (cmd === 'new') {
				if (id || v.status || !v.title || !/^[a-z0-9-]+$/.test(v.slug || '') || !v.area)
					throw Error('new --title TITLE --slug SLUG --area AREA');
				const key = idOf(tasks.length + 1);
				const file = key + '-' + v.slug + '.md';
				const body = applyFields(
					`# ${key} ${v.title}

Status: needs-triage
Priority: ${v.priority || 'unknown'}
Area: ${v.area}
Verification: unverified

## 目标与来源

${v.note || v.title}

来源 · ${v.source || '待补充'}

## 验收

${v.accept || '待确认验收范围与复现步骤'}

## 进展

- ${date} 登记。
`,
					v,
				);
				parse(file, body);
				details.set(file, body);
				change = { file: dir + file, before: null, after: body };
				output = key;
			} else {
				const t = tasks.find((t) => t.id === id);
				if (!t || !v.note || !['update', 'archive', 'reopen'].includes(cmd))
					throw Error('update|archive|reopen TSK-xxx --note TEXT');
				if (
					(expected && expected !== version(t.body)) ||
					(v['expected-status'] && v['expected-status'] !== t.status)
				)
					throw Error(
						'Conflict at ' +
							t.file +
							', latest status ' +
							t.status +
							', version ' +
							version(t.body),
					);
				if (!!t.date !== (cmd === 'reopen')) throw Error('Invalid transition from ' + t.status);
				const next =
					v.status || (cmd === 'archive' ? 'done' : cmd === 'reopen' ? 'open' : t.status);
				if (!(cmd === 'archive' ? closed : active).includes(next))
					throw Error('Invalid status ' + next);
				let body = t.body.replace(/^Status: .+$/m, 'Status: ' + next).replace(/^Closed: .+\n/m, '');
				if (v.priority) body = body.replace(/^Priority: .+$/m, 'Priority: ' + v.priority);
				if (v.title) body = body.replace(/^# TSK-\d+ .+$/m, () => '# ' + id + ' ' + v.title);
				if (v.area) body = body.replace(/^Area: .+$/m, () => 'Area: ' + v.area);
				if (cmd === 'archive') body = body.replace(/^Area: .+$/m, '$&\nClosed: ' + date);
				if (!body.includes('\n## 进展\n')) body = body.trimEnd() + '\n\n## 进展';
				body = body.trimEnd() + `\n\n- ${date} · ${t.status} → ${next} · ${v.note}\n`;
				body = applyFields(body, v);
				const duplicate = field(body, 'Duplicate-Of');
				if (cmd === 'archive' && duplicate) {
					const main = tasks.find((t) => t.id === duplicate);
					if (!main) throw Error('Missing task ' + duplicate);
					body = body.trimEnd() + ' · 主任务 [' + main.id + '](' + main.file + ')\n';
				}
				parse(t.file, body);
				details.set(t.file, body);
				change = { file: dir + t.file, before: t.body, after: body };
				output = t.id;
			}
			commit([change, ...changes(inventory(details))], { id: op, input, result: output });
			checkIndexes(inventory());
			return output;
		},
		{ timeout, readOnly: cmd === 'check' },
	);
	console.log(result);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run();
