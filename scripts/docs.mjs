import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { checkGaps, inspect } from './doc-rules.mjs';
import { worktree } from './documents.mjs';
import { archive, transition } from './doc-archive.mjs';
import { withLock, completed } from './transaction.mjs';

function scan(requireRoadmap) {
	const tree = worktree();
	const { docs, errors, warnings } = inspect(tree, requireRoadmap);
	const excluded = Object.values(tree.excluded).reduce((sum, n) => sum + n, 0);
	const summary = {
		discovered: docs.size,
		checked: docs.size,
		excluded,
		reasons: tree.excluded,
		failed: errors.length,
	};
	return { docs, errors, warnings, tree, summary };
}

export function check(requireRoadmap = false, inventory = false) {
	const { docs, errors, warnings, summary } = withLock(() => scan(requireRoadmap), { readOnly: true });
	if (inventory) {
		const documents = Array.from(docs.values(), ({ file, meta }) => ({ ...meta, file }));
		console.log(JSON.stringify({ summary, documents, warnings, errors }, null, 2));
	} else {
		for (const message of [...warnings, ...errors]) console.error(message);
		console.log(
			'discovered=' + summary.discovered,
			'checked=' + summary.checked,
			'excluded=' + summary.excluded,
			summary.reasons,
			'failed=' + summary.failed,
		);
	}
	if (errors.length) process.exitCode = 1;
}

function run() {
	const { positionals, values } = parseArgs({
		allowPositionals: true,
		options: {
			'superseded-by': { type: 'string' },
			apply: { type: 'boolean' },
			expect: { type: 'string' },
			to: { type: 'string' },
		},
	});
	const [command, source, status] = positionals;
	if (
		['audit', 'check', 'inventory'].includes(command) &&
		positionals.length === 1 &&
		!Object.keys(values).length
	)
		return check(false, command === 'inventory');
	const archiving = command === 'archive' && positionals.length === 2 && !values['superseded-by'];
	const transitioning = command === 'transition' && positionals.length === 3 && !values.to;
	if (!archiving && !transitioning)
		throw Error('Expected inventory, audit, check, archive FILE or transition FILE STATUS');
	const plan = withLock(
		() => {
			const id = values.apply ? 'docs-' + values.expect : undefined;
			const input = {
				command,
				source,
				status,
				to: values.to,
				replacement: values['superseded-by'],
				apply: values.apply,
				expect: values.expect,
			};
			const receipt = completed(id, input);
			if (receipt) return receipt.result;
			const { docs, errors, tree } = scan();
			if (errors.length) throw Error(errors.join('\n'));
			const doc = docs.get(source);
			if (doc?.meta?.inferred !== false) throw Error('Explicit metadata required ' + source);
			if (command === 'transition') return transition({ doc, tree, id, input });
			checkGaps(doc, docs);
			return archive({ docs, tree, doc, id, input });
		},
		{ readOnly: !values.apply },
	);
	console.log(JSON.stringify(plan, null, 2));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	try {
		run();
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}
