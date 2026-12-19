/**
 * 稳定身份匹配：插行、编辑、删除
 *
 * 这组测试锁的是「身份不该跟着位置走」这一条：上方插一行时，
 * 下面任务的 stableId 必须原样沿用，否则 React 会卸载重挂、甘特会整图重建。
 */

import { assignStableIds, fingerprintTask, resetStableIdSequence } from '../src/data-layer/taskIdentity';
import type { GCTask } from '../src/types';

function task(lineNumber: number, description: string): GCTask {
	return {
		filePath: 'notes/p.md',
		fileName: 'p.md',
		lineNumber,
		content: `- [ ] ${description}`,
		description,
		completed: false,
		priority: 'normal',
	};
}

function ids(tasks: GCTask[]): string[] {
	return tasks.map((t) => t.stableId ?? '<none>');
}

describe('assignStableIds', () => {
	beforeEach(() => resetStableIdSequence());

	it('首次解析给每个任务分配唯一身份', () => {
		const tasks = assignStableIds([], [task(1, '甲'), task(2, '乙')]);
		expect(ids(tasks)).toEqual(['t1', 't2']);
	});

	it('上方插一行：下方任务沿用原身份', () => {
		const first = assignStableIds([], [task(1, '甲'), task(2, '乙')]);
		const second = assignStableIds(first, [task(2, '甲'), task(3, '乙')]);
		expect(ids(second)).toEqual(ids(first));
	});

	it('就地改内容：身份不变', () => {
		const first = assignStableIds([], [task(1, '甲'), task(2, '乙')]);
		const second = assignStableIds(first, [task(1, '甲（改）'), task(2, '乙')]);
		expect(second[0].stableId).toBe(first[0].stableId);
		expect(second[1].stableId).toBe(first[1].stableId);
	});

	it('插行 + 改内容：没动的任务不换身份，改动的任务保留自己的', () => {
		const first = assignStableIds([], [task(1, '甲'), task(2, '乙'), task(3, '丙')]);
		const second = assignStableIds(first, [
			task(1, '新插入'),
			task(2, '甲'),
			task(3, '乙（改）'),
			task(4, '丙'),
		]);
		expect(second[0].stableId).not.toBeUndefined();
		expect(second[0].stableId).not.toBe(first[0].stableId); // 新任务
		expect(second[1].stableId).toBe(first[0].stableId); // 甲只是下移
		expect(second[3].stableId).toBe(first[2].stableId); // 丙只是下移
		// 乙被就地改了内容，仍应认领自己的身份（不被甲/丙抢走）
		expect(ids(second)[2]).toBe(first[1].stableId);
	});

	it('任务被删除后，其身份不再出现', () => {
		const first = assignStableIds([], [task(1, '甲'), task(2, '乙')]);
		const second = assignStableIds(first, [task(1, '甲')]);
		expect(ids(second)).toEqual([first[0].stableId]);
	});

	it('内容完全相同的两条任务各自保持身份（不会被合并）', () => {
		const first = assignStableIds([], [task(1, '甲'), task(2, '甲')]);
		const second = assignStableIds(first, [task(1, '甲'), task(2, '甲')]);
		expect(ids(second)).toEqual(ids(first));
		expect(new Set(ids(second)).size).toBe(2);
	});
});

/**
 * TSK-154 · 指纹必须覆盖消费者实际读取的字段
 *
 * 增量发布靠指纹判断"有没有变"。`[X]` 与 `[x]` 业务状态相同（都是 done），
 * 但甘特适配器、撤销校验和同名定位都读原文 checkboxSymbol；指纹不显式覆盖它，
 * 一旦 content 被规范化或消费者改读独立字段，变化就会静默丢失。
 */
describe('fingerprintTask · TSK-154', () => {
	it('复选框原文符号不同即指纹不同，即使业务状态与正文都相同', () => {
		const base = { ...task(1, '甲'), completed: true, status: 'done' as const };
		expect(fingerprintTask({ ...base, checkboxSymbol: 'X' }))
			.not.toBe(fingerprintTask({ ...base, checkboxSymbol: 'x' }));
	});

	it('标签、父子引用、飞书身份、时间精度与隐藏元数据变化都会改变指纹', () => {
		const base = { ...task(1, '甲'), dueDate: new Date(2026, 11, 19) };
		const print = fingerprintTask(base);
		expect(fingerprintTask({ ...base, tags: ['a'] })).not.toBe(print);
		expect(fingerprintTask({ ...base, tid: 't1' })).not.toBe(print);
		expect(fingerprintTask({ ...base, parentTid: 'p1' })).not.toBe(print);
		expect(fingerprintTask({ ...base, feishuGuid: 'g1' })).not.toBe(print);
		expect(fingerprintTask({ ...base, datePrecision: { dueDate: 'time' } })).not.toBe(print);
		expect(fingerprintTask({ ...base, metadataFields: [{ key: 'custom', value: 'x' }] })).not.toBe(print);
	});

	it('仅改复选框符号的行内编辑仍沿用 stableId', () => {
		const first = assignStableIds([], [{ ...task(1, '甲'), completed: true, status: 'done', checkboxSymbol: 'X' }, task(2, '乙')]);
		const second = assignStableIds(first, [{ ...task(1, '甲'), completed: true, status: 'done', checkboxSymbol: 'x' }, task(2, '乙')]);
		expect(ids(second)).toEqual(ids(first));
	});
});
