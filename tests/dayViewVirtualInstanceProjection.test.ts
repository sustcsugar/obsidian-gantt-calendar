/** @jest-environment jsdom */
import { TFile } from 'obsidian';
import { taskKey } from '../src/ui/utils/taskKey';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { generateVirtualInstances, isVirtualTask, getVirtualMetadata } from '../src/tasks/virtualTaskGenerator';
import { anchorTimedVirtualInstances, generateDayVirtualInstances } from '../src/ui/views/dayVirtualInstances';
import { taskTouchesRange, buildDayTimelineModel } from '../src/ui/views/week/timelineModel';
import { locateTaskLine, updateTaskProperties } from '../src/tasks/taskUpdater';
import type { GCTask } from '../src/types';
import type { DateFieldType } from '../src/settings/types';

/**
 * R07-05 / R07-A7：日视图投影链（与 DayView.tsx 同口径）——非基准日的定时周期虚拟实例按出现日期 + 源时刻显示、严格只读。
 */
function task(line: string): GCTask {
	const parsed = parseSingleTaskLine(line, 'notes/p.md', 'p.md', 1, ['tasks', 'dataview']);
	if (!parsed) throw new Error(`fixture is not a task: ${line}`);
	return parsed;
}
function project(tasks: GCTask[], day: Date, limit = 5, startField: DateFieldType = 'startDate', endField: DateFieldType = 'dueDate') {
	const dayEnd = new Date(day); dayEnd.setDate(dayEnd.getDate() + 1);
	const instances = generateDayVirtualInstances(tasks, day, startField, endField, limit);
	const candidates = [...tasks, ...instances].filter((t) => !t.cancelled && taskTouchesRange(t, day, dayEnd, startField, endField));
	const model = buildDayTimelineModel(candidates, day, startField, endField);
	return { instances, candidates, model, blocks: model.blocks.map((b) => b.block) };
}
const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const RECURRING = '- [ ] 站会 🔁 every day 🛫 2026-12-26 14:00 📅 2026-12-26 15:00';

it('非基准日：按实例日期 + 原时分与时长显示（今天 14:00–15:00），且保持虚拟身份与元数据', () => {
	const { instances, blocks } = project([task(RECURRING)], new Date(2026, 11, 27));
	const block = blocks.find((b) => b.task.description.includes('站会'));
	expect(block).toBeDefined();
	expect(block!.start).toEqual(new Date(2026, 11, 27, 14));
	expect(block!.end).toEqual(new Date(2026, 11, 27, 15));
	expect(isVirtualTask(block!.task)).toBe(true);
	expect(getVirtualMetadata(block!.task)?.sourceTask.description).toContain('站会');
	expect(instances).toHaveLength(1);
});

it('日视图锚定不改变生成器的零点实例或其虚拟身份', () => {
	const day = new Date(2026, 11, 27);
	const raw = generateVirtualInstances([task(RECURRING)], day, day);
	const [projected] = anchorTimedVirtualInstances(raw);
	expect(`${hm(raw[0].startDate!)}–${hm(raw[0].dueDate!)}`).toBe('23:00–00:00');
	expect(getVirtualMetadata(projected)).toBe(getVirtualMetadata(raw[0]));
});

const NIGHT = '- [ ] 夜班 🔁 every week 🛫 2026-12-25 23:00 📅 2026-12-26 01:00';
const jan = (day: number) => new Date(2027, 0, day);

it('创建→截止的每日实例按选中日投影时刻，保留源行和只读身份', () => {
	const source = task(RECURRING.replace('🛫', '➕'));
	const { instances, blocks, model } = project([source], new Date(2026, 11, 28), 5, 'createdDate');
	expect(blocks).toHaveLength(1);
	expect(model.allday).toHaveLength(0);
	expect(blocks[0].start).toEqual(new Date(2026, 11, 28, 14));
	expect(blocks[0].end).toEqual(new Date(2026, 11, 28, 15));
	expect(source.createdDate).toEqual(new Date(2026, 11, 26, 14));
	expect(getVirtualMetadata(blocks[0].task)?.sourceTask).toBe(source);
	expect(locateTaskLine([source.content], instances[0], '')).toBe(-1);
});

it('创建→截止的跨年夜班保留首尾两段，默认字段不改创建时间', () => {
	const source = task(NIGHT.replace('🛫', '➕'));
	for (const [day, startMin, endMin] of [[1, 1380, 1440], [2, 0, 60]]) {
		const { model } = project([source], jan(day), 5, 'createdDate');
		expect(model.blocks.map(({ seg }) => [seg.startMin, seg.endMin])).toEqual([[startMin, endMin]]);
	}
	expect(project([source], jan(2)).instances[0].createdDate).toEqual(source.createdDate);
});

it.each([
	['➕ 2026-12-25 📅 2026-12-26 01:00', 0],
	['➕ 2026-12-25 23:00 📅 2026-12-26', 23],
	['➕ 2026-12-25 📅 2026-12-26', 0],
] as const)('创建→截止混合或纯日期精度 %s 只覆盖计划的两天', (dates, hour) => {
	const source = task(`- [ ] 跨日 🔁 every week ${dates}`);
	for (const day of [1, 2]) {
		const { model } = project([source], jan(day), 5, 'createdDate');
		expect(model.allday).toHaveLength(1);
		expect(model.allday[0].task.createdDate).toEqual(new Date(2027, 0, 1, hour));
		expect(model.allday[0].task.datePrecision).toEqual(source.datePrecision);
	}
	expect(project([source], jan(3), 5, 'createdDate').candidates).toHaveLength(0);
});

it('开始→创建也可将创建时间设为结束字段，周期锚点仍为开始日', () => {
	const source = task(NIGHT.replace('📅', '➕'));
	const { blocks } = project([source], jan(2), 5, 'startDate', 'createdDate');
	expect(blocks).toHaveLength(1);
	expect(blocks[0].start).toEqual(new Date(2027, 0, 1, 23));
	expect(blocks[0].end).toEqual(new Date(2027, 0, 2, 1));
});

function segments(source: GCTask, day: Date, limit = 5) {
	return project([source], day, limit).model.blocks.map(({ seg, block }) =>
		[seg.startMin, seg.endMin, isVirtualTask(block.task)]);
}

it('每周跨年夜班在出现日之前显示首段，截止日显示尾段，原始两日不重影', () => {
	const source = task(NIGHT);
	expect(segments(source, jan(1))).toEqual([[1380, 1440, true]]);
	expect(segments(source, jan(2))).toEqual([[0, 60, true]]);
	expect(segments(source, jan(3))).toEqual([]);
	expect(segments(source, new Date(2026, 11, 25))).toEqual([[1380, 1440, false]]);
	expect(segments(source, new Date(2026, 11, 26))).toEqual([[0, 60, false]]);
});

it('每日夜班同日含前次尾段和本次首段，身份分离，数量上限按任务生效', () => {
	const source = task(NIGHT.replace('week', 'day'));
	const day = new Date(2026, 11, 27);
	expect(segments(source, day)).toEqual([[0, 60, true], [1380, 1440, true]]);
	const { blocks } = project([source], day);
	expect(new Set(blocks.map(b => taskKey(b.task))).size).toBe(2);
	for (const block of blocks) {
		expect(getVirtualMetadata(block.task)?.sourceTask).toBe(source);
		expect(locateTaskLine([source.content], block.task, '')).toBe(-1);
	}
	expect(segments(source, new Date(2026, 11, 26))).toEqual([[0, 60, false], [1380, 1440, true]]);
	expect(segments(source, day, 1)).toEqual([[0, 60, true]]);
	expect(segments(source, day, 0)).toEqual([]);
});

it.each([
	'🛫 2026-12-25 📅 2026-12-26 01:00',
	'🛫 2026-12-25 23:00 📅 2026-12-26',
])('跨日混合精度 %s 在首尾两日均有全天条', dates => {
	const source = task(`- [ ] 混合 🔁 every week ${dates}`);
	for (const day of [1, 2]) {
		const { model } = project([source], jan(day));
		expect(model.allday).toHaveLength(1);
		expect(isVirtualTask(model.allday[0].task)).toBe(true);
		expect(model.allday[0].task.datePrecision).toEqual(source.datePrecision);
	}
	expect(project([source], jan(3)).model.allday).toHaveLength(0);
});

it('截止零点排除尾日，首日不被数量上限挤掉', () => {
	const source = task(NIGHT.replace('01:00', '00:00'));
	expect(segments(source, jan(1))).toEqual([[1380, 1440, true]]);
	expect(segments(source, jan(2))).toEqual([]);
	expect(segments(task(NIGHT.replace('week', 'day').replace('01:00', '00:00')), jan(1), 1))
		.toEqual([[1380, 1440, true]]);
});

it('同日纯日期起点与定时截止仍为截止前一小时的点任务', () => {
	const source = task('- [ ] 混合 🔁 every day 🛫 2026-12-26 📅 2026-12-26 15:00');
	const { blocks } = project([source], new Date(2026, 11, 27));
	expect(blocks).toHaveLength(1);
	expect(blocks[0].start).toEqual(new Date(2026, 11, 27, 14));
	expect(blocks[0].end).toEqual(new Date(2026, 11, 27, 15));
	expect(blocks[0].task.datePrecision?.startDate).toBe('day');
});

it('基准日不重复：源任务当天只有本体一个块', () => {
	const { instances, blocks } = project([task(RECURRING)], new Date(2026, 11, 26));
	expect(instances).toHaveLength(0);
	expect(blocks.filter((b) => b.task.description.includes('站会'))).toHaveLength(1);
});

it('全天（日精度）周期任务不受锚定影响：实例仍为纯日期并进入全天区', () => {
	const allday = task('- [ ] 周期预览 🔁 every day 📅 2026-12-26');
	const { instances, model } = project([allday], new Date(2026, 11, 27));
	expect(instances).toHaveLength(1);
	for (const d of [instances[0].startDate, instances[0].dueDate, instances[0].scheduledDate]) { if (d) expect(hm(d)).toBe('00:00'); }
	expect(model.allday.some((a) => a.task.description.includes('周期预览'))).toBe(true);
});

it('显示数量上限 0（关闭周期显示）时不生成实例', () => {
	const { instances, model } = project([task(RECURRING)], new Date(2026, 11, 27), 0);
	expect(instances).toHaveLength(0);
	expect(model.blocks).toHaveLength(0);
});

it('普通任务无回归：非周期任务不经锚定改变时刻', () => {
	const plain = task('- [ ] 普通 🛫 2026-12-27 09:00 📅 2026-12-27 10:00');
	const { blocks } = project([plain], new Date(2026, 11, 27));
	const plain0 = blocks[0];
	expect(`${hm(plain0.start)}–${hm(plain0.end)}`).toBe('09:00–10:00');
});

it('严格只读：源任务行对象未被改写，虚拟实例经写回层被拒绝', async () => {
	const source = task(RECURRING);
	const before = { start: source.startDate!.getTime(), due: source.dueDate!.getTime(), content: source.content };
	const { instances } = project([source], new Date(2026, 11, 27));
	expect(source.startDate!.getTime()).toBe(before.start);
	expect(source.dueDate!.getTime()).toBe(before.due);
	expect(source.content).toBe(before.content);
	expect(locateTaskLine([RECURRING], source, '')).toBe(0);
	expect(locateTaskLine([RECURRING], instances[0], '')).toBe(-1);
	const file = new TFile();
	file.path = source.filePath;
	const vault = { getAbstractFileByPath: () => file, read: async () => RECURRING, modify: jest.fn() };
	const app = { vault, plugins: { getPlugin: () => null } } as unknown as Parameters<typeof updateTaskProperties>[0];
	await expect(updateTaskProperties(app, instances[0], { dueDate: new Date(2026, 11, 27, 16, 0) }, ['tasks']))
		.rejects.toThrow(/Task not found in file or ambiguous/);
	expect(vault.modify).not.toHaveBeenCalled();
});
