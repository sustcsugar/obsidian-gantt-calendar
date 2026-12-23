import { MINUTES_PER_DAY, SNAP_MINUTES, type DayTimelineModel } from './week/timelineModel';

type Load = 'free' | 'busy' | 'overlap';

/** The canvas supplies clipped segments in ascending order. Count the union, including point blocks. */
export function dayPlan({ blocks }: DayTimelineModel, after: number, duration: number): { occupied: number; clash: number | null; hours: Load[]; free: number | null } {
	const hours = Array<Load>(24).fill('free');
	let occupied = 0;
	let through = 0;
	let clash: number | null = null;
	let free: number | null = null;
	let cursor = Math.max(8 * 60, after);
	const findWindow = (until: number) => {
		const start = Math.ceil(cursor / SNAP_MINUTES) * SNAP_MINUTES;
		if (free === null && start + duration <= Math.min(until, 20 * 60)) free = start;
	};
	for (const { seg } of blocks) {
		const start = Math.max(0, seg.startMin);
		const end = Math.min(MINUTES_PER_DAY, seg.endMin);
		if (end <= start) continue;
		findWindow(start);
		cursor = Math.max(cursor, end);
		if (start < through && clash === null) clash = start;
		occupied += Math.max(0, end - Math.max(start, through));
		for (let hour = Math.floor(start / 60); hour * 60 < end; hour++) {
			if (Math.max(hour * 60, start) < through) hours[hour] = 'overlap';
			else if (hours[hour] === 'free') hours[hour] = 'busy';
		}
		through = Math.max(through, end);
	}
	findWindow(MINUTES_PER_DAY);
	return { occupied, clash, hours, free };
}
