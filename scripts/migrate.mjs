import { existsSync, readdirSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dir, idOf, read, sync, write } from './tasks.mjs';

const input = existsSync(dir) ? dir : 'docs/issues/';
const normalize = text => text.replace(/(?<![A-Za-z])L-(?=\d{3})/g, 'TSK-').replaceAll('docs/issues/', 'docs/tasks/').replaceAll('../issues/', '../tasks/');
const apply = process.argv.includes('--apply');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const ledger = 'docs/agents/history.sha256';
const lines = (s) => s.trimEnd().split('\n');
const entries = lines(read('scripts/migration-20261215.txt')).slice(1);
const report = () =>
	console.log(
		'保留原数字并统一为 TSK-001 至 TSK-013，合并重复记录，按行拆分 T21、T23、#43 及候选，179–181 归 Roadmap。需复核 T20 排序次数、#43 回填、#46 级联、#47 授权与宿主验收。',
	);
report();
if (existsSync(ledger)) {
	if (apply && process.argv.includes('--resume')) sync();
	else sync(true);
	console.log('Already migrated');
} else {
	const todo = read('TODO.md'),
		index = read(input + 'README.md');
	if (
		hash(todo) !== 'cd0c8768f638062d7a0d84cf3d3ae0f536543a65f267160ab34d9649927dd9be' ||
		hash(index) !== '413c0aa81dd7b867abcab0ab621337a163921286ba23e037f73dc15386e2d2a9'
	)
		throw Error('Source changed. Reconcile line mapping before migration.');
	const old = lines(todo),
		internal = lines(index);
	const files = readdirSync(input).map(normalize);
	const planned = new Map(),
		fingerprints = [];
	for (const [i, entry] of entries.entries()) {
		const [refs, slug, state, alias, priority, area, title, note] = entry.split('|');
		const id = idOf(i + 1),
			existing = i < 13;
		const path = existing ? files.find((f) => f.startsWith(id + '-')) : id + '-' + slug + '.md';
		if (!path || (existing && Number(slug) !== i + 1)) throw Error('ID conflict ' + id);
		const source = refs.split(',').flatMap((part) => {
			if (part.startsWith('I')) return [part];
			const [a, b = a] = part.split('-').map(Number);
			return Array.from({ length: b - a + 1 }, (_, j) => String(a + j));
		});
		if (existing) source.push('I' + (i + 11));
		const quotes = source.map((key) => {
			const internalRow = key.startsWith('I');
			let line = (internalRow ? internal[Number(key.slice(1)) - 1] : old[Number(key) - 1])?.trim();
			if (!line) throw Error('Missing source ' + key);
			line = line
				.replace(/\/Users\/[^`]+/g, '<旧独立检出>')
				.replaceAll('](docs/', '](../')
				.replaceAll('CLAUDE.md', '旧代理指引')
				.replace(/^- \[[ x]\] /, '')
				.replace(/^### /, '')
				.replaceAll('|', '\\|');
			fingerprints.push([id, key, hash(line)].join(' '));
			return `> **${key}** ${normalize(line)}`;
		});
		const closed = /^!?(?:\d\d-\d\d|unknown)$/.test(state);
		const status = closed ? (state.startsWith('!') ? 'wontfix' : 'done') : state;
		const date = state === 'unknown' ? 'unknown' : '2026-' + state.replace('!', '');
		const legacy = input + path.replace(/^TSK-/, 'L-');
		const previous = existsSync(input + path) ? normalize(read(input + path)) : existsSync(legacy) ? normalize(read(legacy)) : '';
		const marker = '\n## 迁移来源 · 2026-12-15\n';
		let body = existing
			? previous.split(marker)[0].trimEnd()
			: `# ${id} ${title}\n\nStatus: ${status}\nPriority: ${priority || 'unknown'}\nArea: ${area}`;
		if (existing) {
			body = body
				.replace(/^(Aliases|Closed): .+\n/gm, '')
				.replace(/- CLAUDE.md .+\n- TODO 待开/, '- [缓存键与渲染身份](../agents/development.md)')
				.replace('TODO T20 / T22（已完成）', 'T20 阶段交付与 T22 完成')
				.replace('- TODO：T33（真正增量插入，见 spec）', '- 旧编号 T33（增量插入，见规格）')
				.replace('见 [TODO](../../TODO.md)', '见 [TSK-017](TSK-017-tree-qa.md)')
				.replaceAll('TODO T', '旧编号 T')
				.trimEnd();
		}
		const meta = (alias ? '\nAliases: ' + alias : '') + (closed ? '\nClosed: ' + date : '');
		body = body.replace(/^Area: .+$/m, '$&' + meta);
		if (!existing) {
			const plan =
				Number(source[0]) >= 104 && Number(source[0]) <= 128
					? '\n\n[原改进计划](../plans/2026-10-12-full-improvement.md)'
					: '';
			const group =
				Number(source[0]) >= 95 && Number(source[0]) <= 97
					? '原分组为 2026-10-12 及更早，确切日期未详。'
					: '';
			const step = closed
				? group
				: state === 'needs-triage'
					? '先按下方记录复现并补充影响范围与验收条件。'
					: source.includes('214')
						? '[检查步骤与交付证据](../archive/report-project-2026-12-15.md)'
						: '按下方目标核对行为与验收条件，记录复现或验证结果。';
			body += (closed ? (step ? '\n\n' + step : '') : '\n\n## 下一步与验收\n\n' + step) + plan;
		}
		body += '\n' + marker + '\n' + (note ? note + '\n\n' : '') + quotes.join('\n>\n') + '\n';
		if (previous && (!existing || previous.includes(marker)) && previous !== body)
			throw Error('Conflicting record ' + path);
		if (files.some((f) => f.startsWith(id + '-') && f !== path)) throw Error('Duplicate ' + id);
		planned.set(dir + path, body);
		if (!apply) console.log(source.join(',') + ' → ' + path);
	}
	if (apply) {
		if (input !== dir) renameSync(input, dir);
		for (const name of readdirSync(dir)) {
			if (normalize(name) !== name) {
				if (existsSync(dir + normalize(name))) throw Error('Duplicate ' + name);
				renameSync(dir + name, dir + normalize(name));
			}
		}
		for (const [path, body] of planned) write(path, body);
		write(ledger, fingerprints.join('\n') + '\n', true);
		sync();
	}
}
