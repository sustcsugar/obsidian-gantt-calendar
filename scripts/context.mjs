import { readFileSync } from 'node:fs';
import { snapshot, freshness } from './inputs.mjs';
import { closed, inventory } from './tasks.mjs';
import { withLock } from './transaction.mjs';

const views = {
	project: { match: /./, links: ['AGENTS.md', 'docs/README.md'] },
	gantt: { match: /甘特|[Gg]antt/, links: ['src/gantt/', 'tests/calendarHierarchy.test.ts'] },
	sync: { match: /同步|飞书/, links: ['src/data-layer/sync/', 'src/data-layer/feishu-sync/'] },
	tracker: { match: /工程|文档|任务追踪/, links: ['docs/agents/task-tracker.md', 'scripts/tasks.mjs'] },
};
const view = process.argv[2] ?? 'project';
if (!Object.hasOwn(views, view) || process.argv.length > 3)
	throw Error('Expected context [gantt|sync|tracker]');

function latest(git) {
	try {
		const { scopes, status, inputs, ended } = JSON.parse(readFileSync('artifacts/verify.json', 'utf8'));
		if (Array.isArray(scopes) && status)
			return { scopes, status, ended, freshness: freshness(inputs, git) };
	} catch {
		// A missing or unreadable result cannot establish a pass.
	}
	return { status: 'unknown', freshness: 'unknown' };
}

function summary() {
	const git = snapshot();
	const { match, links } = views[view];
	const tasks = inventory();
	const active = tasks.filter(({ status }) => !closed.includes(status));
	const related = active.filter(({ area, title }) => match.test(area + ' ' + title));
	related.sort((a, b) => a.priority.localeCompare(b.priority));
	return {
		view,
		version: JSON.parse(readFileSync('manifest.json', 'utf8')).version,
		git: git && {
			branch: git.branch, commit: git.inputs.commit,
			staged: git.staged, unstaged: git.unstaged, untracked: git.untracked,
		},
		stats: { active: active.length, archived: tasks.length - active.length },
		verification: latest(git),
		tasks: related.slice(0, 10).map(({ id, title, status, priority, verification, file }) => ({
			id, title, status, priority, verification, file: 'docs/tasks/' + file,
		})),
		relatedCount: related.length,
		navigation: ['TODO.md', 'docs/agents/development.md', 'docs/agents/validation.md', ...links],
	};
}

console.log(JSON.stringify(withLock(summary, { readOnly: true }), null, 2));
