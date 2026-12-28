import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { snapshot, freshness } from './inputs.mjs';

const docs = ['check:tasks', 'check:docs', 'check:moves'];
// check:artifact runs right after build so the bundle is compared with the stylesheet it ships with.
const gantt = ['build', 'check:artifact', 'test', 'bench:gantt', 'test:visual', 'bench:browser'];
const full = [...docs, 'lint', 'check:rules', 'build', 'check:artifact', 'scan', 'check:tools', 'check:verify', ...gantt.slice(2)];
const suites = { docs, tracker: [...docs, 'build', 'check:tools'], gantt, full };

function impact(file) {
	if (/^(docs\/|[^/]+\.md$)/.test(file)) return 'docs';
	if (/^scripts\/(tasks|transaction|migrate)\.mjs$/.test(file)) return 'tracker';
	if (/^(src\/(gantt\/|ui\/views\/GanttView\.|styles\/views\/gantt\.)|tests\/gantt)/.test(file)) return 'gantt';
	if (/^(package(-lock)?\.json|src\/|main\.ts|tsconfig)/.test(file)) return 'shared';
	if (/^(scripts\/|\.github\/|tests\/browser\/)/.test(file)) return 'validator';
	return 'unknown';
}

function plan(request, snapshot) {
	const scopes = new Set(request === 'auto' ? [] : [request]);
	const reasons = new Set();
	if (request === 'full') reasons.add('default');
	if (process.env.CI || process.env.GITHUB_ACTIONS) reasons.add('CI');
	if (!snapshot) reasons.add('no-git');
	for (const file of snapshot?.changed ?? []) {
		const kind = impact(file);
		if (Object.hasOwn(suites, kind)) scopes.add(kind);
		else reasons.add(kind);
	}
	if (!scopes.size && !reasons.size) reasons.add('no-changes');
	return {
		request,
		scopes: reasons.size ? ['full'] : Object.keys(suites).filter((scope) => scopes.has(scope)),
		reasons: [...reasons],
	};
}

const { values } = parseArgs({ options: {
	scope: { type: 'string', default: 'full' },
	task: { type: 'string', multiple: true, default: [] },
} });
if (values.scope !== 'auto' && !Object.hasOwn(suites, values.scope))
	throw Error('Expected --scope full|auto|docs|tracker|gantt');
if (values.task.some((id) => !/^TSK-\d{3,}$/.test(id))) throw Error('Expected --task TSK-123');

const before = snapshot();
const selection = plan(values.scope, before);
const selected = full.filter((task) => selection.scopes.some((scope) => suites[scope].includes(task)));
const { GITHUB_ACTIONS, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, VERIFY_BASE } = process.env;
const attempt = GITHUB_RUN_ID + '-' + GITHUB_RUN_ATTEMPT;
const report = {
	run: GITHUB_ACTIONS && /^\d+-\d+$/.test(attempt) ? attempt : randomUUID(),
	base: GITHUB_ACTIONS && /^[a-f0-9]{40}$/.test(VERIFY_BASE) ? VERIFY_BASE : before?.inputs.commit,
	...selection,
	tasks: values.task,
	inputs: before?.inputs ?? null,
	started: new Date().toISOString(),
	environment: { node: process.version, os: process.platform, arch: process.arch, chrome: null },
	steps: Object.fromEntries(full.map((key) => [key, { status: selected.includes(key) ? 'pending' : 'skipped' }])),
};
mkdirSync('artifacts', { recursive: true });
function save(name) {
	const path = 'artifacts/' + name + '.json';
	const temp = path + '.' + process.pid + '.tmp';
	writeFileSync(temp, JSON.stringify(report, null, 2), { flag: 'wx' });
	renameSync(temp, path);
}

let current;
let interrupted;
const detached = process.platform !== 'win32';
for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => {
		interrupted = signal;
		if (!current?.pid) return;
		try {
			if (detached) process.kill(-current.pid, signal);
			else current.kill(signal);
		} catch (error) {
			if (error.code !== 'ESRCH') throw error;
		}
	});
}
function run(args) {
	const npm = process.env.npm_execpath;
	current = spawn(npm ? process.execPath : 'npm', npm ? [npm, ...args] : args, {
		stdio: 'inherit', detached,
		env: { ...process.env, VERIFY_RUN: report.run, VERIFY_COMMIT: report.inputs?.commit ?? '' },
	});
	return new Promise((resolve) => {
		current.once('error', () => resolve({ status: 1 }));
		current.once('close', (status, signal) => resolve({ status, signal }));
	});
}

console.log(selection);
report.status = 'running';
for (const task of selected) {
	console.log('▶', task);
	const start = performance.now();
	const args = ['run', task];
	if (task === 'check:moves' && GITHUB_ACTIONS && report.base)
		args.push('--', '--staged', '--base', report.base);
	if (task === 'test') args.push('--', '--runInBand', '--silent');
	report.steps[task].status = 'running';
	save('verify');
	const result = await run(args);
	current = undefined;
	if (task === 'test:visual' || task === 'bench:browser') {
		try {
			const { run, chrome } = JSON.parse(readFileSync('artifacts/browser.json', 'utf8'));
			if (run === report.run) report.environment.chrome = chrome;
		} catch {
			// A failed launch may produce no browser metadata.
		}
	}
	interrupted ||= result.signal;
	report.steps[task] = {
		status: interrupted ? 'interrupted' : result.status === 0 ? 'passed' : 'failed',
		exit: result.status, seconds: Number(((performance.now() - start) / 1000).toFixed(3)),
	};
	if (interrupted || result.status !== 0) {
		process.exitCode = interrupted ? (interrupted === 'SIGINT' ? 130 : 143) : result.status || 1;
		break;
	}
}
const after = snapshot();
report.finalInputs = after?.inputs ?? null;
report.freshness = freshness(report.inputs, after);
report.ended = new Date().toISOString();
report.status = interrupted ? 'interrupted' : process.exitCode ? 'failed' : 'passed';
if (report.freshness === 'stale' || (before && !after)) {
	if (!process.exitCode) {
		report.status = 'stale';
		process.exitCode = 1;
	}
}
if (report.status !== 'passed') {
	const rerun = new Set([...report.scopes, ...plan(values.scope, after).scopes]);
	report.rerun = rerun.has('full') ? ['full'] : [...rerun];
	console.error(report.status, 'rerun', report.rerun);
}
save('verify');
if (report.status === 'passed' && report.scopes.includes('full')) save('verify-full');
console.table(report.steps);
