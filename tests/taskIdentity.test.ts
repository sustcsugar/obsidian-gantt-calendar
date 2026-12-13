/**
 * 稳定身份匹配：插行、编辑、删除
 *
 * 这组测试锁的是「身份不该跟着位置走」这一条：上方插一行时，
 * 下面任务的 stableId 必须原样沿用，否则 React 会卸载重挂、甘特会整图重建。
 */

import { assignStableIds, resetStableIdSequence } from '../src/data-layer/taskIdentity';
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
