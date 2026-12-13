/**
 * 任务排序性能基准（非 jest 用例，node 直跑）
 *
 * 背景（2026-12-13 审查）：`taskSorter` 的每个比较器都调用
 * `localeCompare(desc, 'zh-CN', { numeric: true })`。这个 API 每次调用都会
 * 重新构造 ICU collator，代价落在每一次比较上——2000 条标题排序在 node 里
 * 实测约 92ms（纯描述排序，最坏情况）。
 *
 * 本基准锁两件事：
 * 1. 纯描述排序（最坏情况，每次比较都走 collator）；
 * 2. 优先级排序（主值相同的任务用描述做二级比较，真实数据里大量并列）。
 *
 * 运行：npm run bench
 */

import { sortTasks } from '../../src/tasks/taskSorter';
import type { GCTask, SortState } from '../../src/types';

const WORDS = ['修复', '重构', '评审', '部署', '设计', '联调', '回归', '梳理'];

/** 生成带数字后缀的中文标题：numeric 排序行为被真实触发 */
function makeTasks(n: number): GCTask[] {
	const tasks: GCTask[] = [];
	for (let i = 0; i < n; i++) {
		const word = WORDS[i % WORDS.length];
		const description = `${word}第 ${i % 97} 项任务`;
		tasks.push({
			filePath: `f${Math.floor(i / 200)}.md`,
			fileName: `f${Math.floor(i / 200)}.md`,
			lineNumber: i,
			content: `- [ ] ${description}`,
			description,
			completed: i % 4 === 0,
			priority: i % 5 === 0 ? 'high' : 'normal',
			status: 'todo',
		});
	}
	return tasks;
}

function bench(name: string, fn: () => unknown, iterations: number): { name: string; avgMs: number } {
	fn(); // 预热（JIT / 内联缓存）
	const t0 = process.hrtime.bigint();
	for (let i = 0; i < iterations; i++) fn();
	const totalMs = Number(process.hrtime.bigint() - t0) / 1e6;
	return { name, avgMs: totalMs / iterations };
}

function main(): void {
	const N = Number(process.argv[2] ?? 2000);
	const ITER = 20;
	const tasks = makeTasks(N);

	const byDescription: SortState = { field: 'description', order: 'asc' };
	const byPriority: SortState = { field: 'priority', order: 'asc' };

	console.log(`taskSorter bench — ${N} tasks × ${ITER} iterations\n`);

	const rows = [
		bench('sortTasks(description)  ', () => sortTasks(tasks, byDescription), ITER),
		bench('sortTasks(priority)     ', () => sortTasks(tasks, byPriority), ITER),
	];

	for (const r of rows) {
		console.log(`${r.name}  avg ${r.avgMs.toFixed(2)}ms`);
	}

	// 参考阈值：单次排序应在一帧（16.7ms）内，且视图每次刷新会排两次
	const BUDGET_MS = 8;
	const descriptionAvg = rows[0].avgMs;
	const verdict = descriptionAvg <= BUDGET_MS ? 'PASS' : 'FAIL';
	console.log(`\ndescription sort ${descriptionAvg.toFixed(2)}ms vs budget ${BUDGET_MS}ms → ${verdict}`);
	if (verdict === 'FAIL') process.exit(1);
}

main();
