import { dayPlan } from '../src/ui/views/dayPlan';
import type { DayTimelineModel } from '../src/ui/views/week/timelineModel';

function schedule(...pairs: number[][]): DayTimelineModel {
	return {
		blocks: pairs.map(([startMin, endMin]) => ({ seg: { startMin, endMin }, block: { task: {} } })),
		allday: [],
	} as unknown as DayTimelineModel;
}

test('counts overlapping minutes once, flags exact conflicts and finds a real gap', () => {
	const result = dayPlan(schedule([480, 600], [495, 540], [510, 615], [660, 750]), 485, 30);
	expect(result.occupied).toBe(225);
	expect(result.clash).toBe(495);
	expect(result.free).toBe(615);
	expect(result.hours[8]).toBe('overlap');
	expect(result.hours[10]).toBe('busy');
	expect(result.hours[13]).toBe('free');
});

test('adjacent blocks are conflict-free, suggestions start on a quarter hour and stop at 20:00', () => {
	expect(dayPlan(schedule([500, 600], [600, 678]), 514, 60)).toMatchObject({ clash: null, free: 690 });
	expect(dayPlan(schedule(), 1171, 30).free).toBeNull();
	expect(dayPlan(schedule(), 0, 60).free).toBe(480);
	expect(dayPlan(schedule([0, 1440]), 480, 30).free).toBeNull();
});
