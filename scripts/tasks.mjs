import { createHash } from 'node:crypto';
import { withLock, completed, commit } from './transaction.mjs';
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
export const read = (file) => readFileSync(file, 'utf8');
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
const metadata = ['Verification'];
function applyFields(body, options) {
	for (const key of metadata) {
		const value = options[key.toLowerCase()];
		if (value === undefined) continue;
		body = body.replace(new RegExp('^' + key + ': .*\\n', 'm'), '');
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
	return { file, body, id, title, status, priority, area, date, aliases, verification };
}
function detailsOnDisk() {
	const files = readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');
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
function checkIndexes(tasks) {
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
function run() {
	const {
		values: v,
		positionals: [cmd, id],
	} = parseArgs({
		allowPositionals: true,
		options: Object.fromEntries(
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
	});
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
		const file = readdirSync(dir).find((name) => name.startsWith(id + '-') && name.endsWith('.md'));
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
