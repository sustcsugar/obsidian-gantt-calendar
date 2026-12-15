// Audit only the fixed review cohort. Future tasks, status changes and archival are independent.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ids = new Set();
for (const interval of '1-5 7-10 12 14-17 48-57 59 61 65-66 74-77 79-81 83-85 87-92 102-121 124'.split(' ')) {
	const [start, end = start] = interval.split('-').map(Number);
	for (let n = start; n <= end; n++) {
		const id = 'TSK-' + String(n).padStart(3, '0');
		assert(!ids.has(id), id);
		ids.add(id);
	}
}
assert.equal(ids.size, 65);

const files = readdirSync('docs/tasks');
const read = (file) => readFileSync(file, 'utf8');
const indexes = [read('TODO.md'), read('docs/tasks/README.md')];
const counts = new Map();
for (const id of ids) {
	const matches = files.filter((name) => name.startsWith(id + '-') && name.endsWith('.md'));
	assert.equal(matches.length, 1, id + ' 详情');
	const body = read('docs/tasks/' + matches[0]);
	const [header] = body.split('\n## ');
	assert.equal(header.match(/^Verification: /gm)?.length, 1, id + ' 验证字段');
	const closed = /^Status: (done|wontfix)$/m.test(header);
	const occurrences = indexes.map((index) => index.split('[' + id + ' ').length - 1);
	assert.deepEqual(occurrences, closed ? [0, 1] : [1, 0], id + ' 索引去向');
	const reviews = body.split('## 基线复核 · 2026-12-15\n');
	assert.equal(reviews.length, 2, id + ' 复核记录');
	const review = reviews[1].split('\n## ')[0];
	const result = review.match(/^输入 · `d6d5f09` · (verified|reproduced|unverified|obsolete|needs-regression)$/m)?.[1];
	assert(result, id + ' 基线结论');
	for (const label of ['原判断', '观察与依据', '下一步', '去重']) {
		const rows = review.split('\n').filter((line) => line.startsWith('- ' + label + ' · ') && line.split(' · ')[1]?.trim());
		assert.equal(rows.length, 1, id + ' ' + label);
	}
	counts.set(result, (counts.get(result) ?? 0) + 1);
}
console.log(`2026-12-15 · ${ids.size}/65`, Object.fromEntries(counts));
