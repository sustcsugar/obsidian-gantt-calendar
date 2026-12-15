import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (name) => JSON.parse(readFileSync('artifacts/' + name + '.json', 'utf8'));
const verification = read('verify');
const performance = read('performance');
assert.equal(verification.status, 'passed');
assert.equal(verification.freshness, 'current');
assert.deepEqual(verification.scopes, ['full']);
assert.equal(performance.run, verification.run);
assert.equal(performance.commit, verification.inputs.commit);
if (process.env.GITHUB_ACTIONS) {
	assert.equal(performance.commit, process.env.GITHUB_SHA);
	assert.equal(performance.run, process.env.GITHUB_RUN_ID + '-' + process.env.GITHUB_RUN_ATTEMPT);
}
for (const key of ['chrome', 'node', 'os', 'arch']) {
	assert(performance[key], 'missing ' + key);
	assert.equal(performance[key], verification.environment[key]);
}
for (const size of [2000, 100000, 300000]) {
	const rounds = performance.samples[size];
	assert.equal(rounds.length, 3);
	for (const key of ['nodes', 'index', 'adapt', 'total', 'mount', 'locate', 'update']) {
		const values = rounds.map((sample) => sample[key]);
		assert(values.every(Number.isFinite));
		const median = values.sort((a, b) => a - b)[1];
		assert.equal(performance.stages[size][key].median, Number(median.toFixed(2)), size + ' ' + key);
	}
}
console.log('Matched the run, commit, environment and medians of all nine samples.');
