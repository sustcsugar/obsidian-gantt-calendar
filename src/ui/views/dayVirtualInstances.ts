import { ANCHOR_DATE_FIELD_CHAIN, type GCTask, getTaskDateField, resolveAnchorDateField, setTaskDateField } from '../../types';
import type { DateFieldType } from '../../settings/types';
import { generateVirtualInstances, getVirtualMetadata, virtualTaskMetadata } from '../../tasks/virtualTaskGenerator';
import { getTaskInterval } from './week/timelineModel';

// 只比较本地年月日，避免夏令时切换使相邻日相差 23 或 25 小时。
function calendarDay(date: Date): number {
	return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

/** 反推可能与选中日相交的锚点窗口，每个源任务只查询一次，数量限制仍由生成器执行。 */
export function generateDayVirtualInstances(
	tasks: GCTask[], day: Date, startField: DateFieldType, endField: DateFieldType, limit: number,
): GCTask[] {
	if (limit <= 0) return [];
	const instances: GCTask[] = [];
	for (const source of tasks) {
		if (!source.repeat) continue;
		const field = resolveAnchorDateField(source);
		const base = field && getTaskDateField(source, field);
		if (!base) continue;
		const interval = getTaskInterval(source, startField, endField);
		// 时间段右端不含截止时刻，恰好结束于零点时最后覆盖的是前一天。纯日期区间含结束日。
		const first = interval?.start ?? getTaskDateField(source, startField);
		const last = interval ? new Date(interval.end.getTime() - 1) : getTaskDateField(source, endField);
		const from = new Date(day);
		const to = new Date(day);
		if (first && last && last >= first) {
			const anchor = calendarDay(base);
			from.setDate(day.getDate() + anchor - calendarDay(last));
			to.setDate(day.getDate() + anchor - calendarDay(first));
		}
		for (const instance of generateVirtualInstances([source], from, to, undefined, limit)) {
			instances.push(instance);
		}
	}
	return anchorTimedVirtualInstances(instances, startField, endField);
}

/** 生成器以出现日零点为锚。自定义起止字段（如创建日期）也要按日历日平移，但不参与选锚。 */
export function anchorTimedVirtualInstances(
	instances: GCTask[], startField: DateFieldType = 'startDate', endField: DateFieldType = 'dueDate',
): GCTask[] {
	const fields = new Set([...ANCHOR_DATE_FIELD_CHAIN, startField, endField]);
	return instances.map((instance) => {
		const meta = getVirtualMetadata(instance);
		if (!meta) return instance;
		const source = meta.sourceTask;
		const anchor = resolveAnchorDateField(source);
		if (!anchor) return instance;
		const base = getTaskDateField(source, anchor);
		if (!base) return instance;
		const days = calendarDay(meta.occurrenceDate) - calendarDay(base);
		const copy = { ...instance };
		for (const field of fields) {
			const sourceValue = getTaskDateField(source, field);
			// 不恢复生成器清除的完成、取消日期。
			if (!sourceValue || !getTaskDateField(instance, field)) continue;
			const anchored = new Date(sourceValue);
			anchored.setDate(anchored.getDate() + days);
			setTaskDateField(copy, field, anchored);
		}
		virtualTaskMetadata.set(copy, meta);
		return copy;
	});
}
