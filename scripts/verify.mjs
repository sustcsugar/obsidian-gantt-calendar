import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('artifacts', { recursive: true });
const timings = {};
for (const task of [
	'check:tasks',
	'check:docs',
	'lint',
	'check:rules',
	'build',
	'check:tools',
	'test',
	'bench:gantt',
	'test:visual',
	'bench:browser',
]) {
	console.log('▶', task);
	const start = performance.now();
	const args = ['run', task];
	if (task === 'test') args.push('--', '--runInBand', '--silent');
	const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' });
	timings[task] = { seconds: Number(((performance.now() - start) / 1000).toFixed(2)), exit: result.status };
	writeFileSync('artifacts/verify.json', JSON.stringify(timings, null, 2));
	if (result.status !== 0) {
		console.error(result.error || 'Failed: ' + task);
		process.exit(result.status || 1);
	}
}
console.table(timings);
