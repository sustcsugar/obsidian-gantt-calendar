import { currentNames, entries, hash, marker, sources } from './history.mjs';

// The complete worktree input was never committed. Recognize its recorded hashes
// or the sparse, sanitized replay with every non-mapped line blank.
const inputs = new Map([
	[
		'cd0c8768f638062d7a0d84cf3d3ae0f536543a65f267160ab34d9649927dd9be',
		'413c0aa81dd7b867abcab0ab621337a163921286ba23e037f73dc15386e2d2a9',
	],
	[
		'4ab304c6215b798c0b57c46070e4010d92ca16d6e27ebc147b7a07581248769f',
		'ce0175aba9a535b7942187cd62f7b8c61494e650af73ec90067caabc6f2664c8',
	],
]);

export function knownIndex(name, text) {
	if (name === 'ids.txt') return text === undefined;
	if (!text) return false;
	return name === 'TODO.md' ? inputs.has(hash(text)) : [...inputs.values()].includes(hash(text));
}

export function initialMerge(input) {
	const todo = input.get('TODO.md'),
		index = input.get('README.md');
	if (!index || inputs.get(hash(todo)) !== hash(index) || input.has('ids.txt'))
		throw Error('Unknown initial source or incomplete ledger. Reconcile before migration.');
	const old = todo.split('\n'),
		internal = index.split('\n');
	for (const [key, expected] of Object.entries(sources)) {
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
		if (line !== expected) throw Error('Changed initial source ' + key);
	}

	const planned = new Map();
	for (const {
		id: legacy,
		keys: source,
		slug,
		state,
		alias,
		priority,
		area,
		title,
		note,
	} of entries) {
		const id = currentNames(legacy);
		const existing = Number(legacy.slice(2)) <= 13;
		const name = existing
			? sources[source.at(-1)].match(/\]\((L-[a-z0-9-]+\.md)\)/)?.[1]
			: legacy + '-' + slug + '.md';
		if (!name || !name.startsWith(legacy + '-')) throw Error('Unknown source path ' + legacy);
		const path = currentNames(name);
		const previous = currentNames(input.get(name) ?? '');
		if (existing && !previous) throw Error('Missing source ' + name);
		const quotes = source.map((key) => '> **' + key + '** ' + currentNames(sources[key]));
		const closed = /^!?(?:\d\d-\d\d|unknown)$/.test(state);
		const status = closed ? (state.startsWith('!') ? 'wontfix' : 'done') : state;
		const date = state === 'unknown' ? 'unknown' : '2026-' + state.replace('!', '');
		let body = existing
			? previous.split('\n' + marker + '\n')[0].trimEnd()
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
		body += '\n\n' + marker + '\n\n' + (note ? note + '\n\n' : '') + quotes.join('\n>\n') + '\n';
		if (input.has(name) && (!existing || previous.includes(marker)) && previous !== body)
			throw Error('Conflicting record ' + name);
		planned.set(path, body);
	}
	for (const name of input.keys()) {
		if (!['README.md', 'TODO.md'].includes(name) && !planned.has(currentNames(name)))
			throw Error('Unknown initial task ' + name);
	}
	return planned;
}
