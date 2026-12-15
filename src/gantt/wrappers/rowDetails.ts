import { i18n } from '../../i18n/i18n';
import type { GanttChartTask } from '../types';

export function fraction(task: GanttChartTask): string {
	const p = task.childProgress;
	return p?.total ? `${p.done}/${p.total}` : i18n.t('gantt.unavailable');
}

export function progressDescription(task: GanttChartTask): string {
	return task.childProgress?.total ? i18n.t('gantt.progress', { fraction: fraction(task) }) : fraction(task);
}

export function scheduleStatus(task: GanttChartTask): string {
	if (task.isVirtual) return i18n.t('gantt.preview');
	if (task.noBarReason === 'conflict') return i18n.t('gantt.conflict');
	if (task.noBarReason === 'unscheduled') return i18n.t('gantt.unscheduled');
	return '';
}

// 日期字符串已经是本地日历日。只比较日序，避免夏令时切换造成 23/25 小时的一天。
export function overruns(task: GanttChartTask): string[] {
	const warnings: string[] = [];
	const { earliestLeafStart, latestLeafEnd } = task;
	const start = task.plannedStart ?? (!task.startDerived && task.start);
	const end = task.plannedEnd ?? (!task.endDerived && task.end);
	if (start && earliestLeafStart && earliestLeafStart < start) {
		warnings.push(i18n.t('gantt.early', {
			date: earliestLeafStart, count: (Date.parse(start) - Date.parse(earliestLeafStart)) / 86400000
		}));
	} else if (task.startDerived && start && earliestLeafStart === start) {
		warnings.push(i18n.t('gantt.earlyTime'));
	}
	if (end && latestLeafEnd && latestLeafEnd > end) {
		warnings.push(i18n.t('gantt.late', {
			date: latestLeafEnd, count: (Date.parse(latestLeafEnd) - Date.parse(end)) / 86400000
		}));
	} else if (task.endDerived && end && latestLeafEnd === end) {
		warnings.push(i18n.t('gantt.lateTime'));
	}
	return warnings;
}

/** 仅查看排期详情时求完整路径，避免深链渲染为每行复制所有祖先。 */
export function rowDetails(task: GanttChartTask): string[] {
	const lines = [task.name];
	const ancestors = task.getAncestorNames?.() ?? [];
	if (ancestors.length) lines.push(ancestors.join(' › '));
	if (task.parentHidden) lines.push(i18n.t('gantt.hiddenParent'));
	if (task.hierarchyIssue) lines.push(task.hierarchyIssue);
	if (task.isAggregate) {
		lines.push(progressDescription(task));
		if (task.cancelledLeaves) lines.push(i18n.t('gantt.cancelled', { count: task.cancelledLeaves }));
		if (task.hiddenByFilter) lines.push(i18n.t('gantt.filtered', { count: task.hiddenByFilter }));
		if (task.hiddenByDate) lines.push(i18n.t('gantt.undated', { count: task.hiddenByDate }));
	}
	const status = scheduleStatus(task);
	if (status) lines.push(status);
	for (const side of ['start', 'end'] as const) {
		const date = task[side];
		if (!date) continue;
		const derived = side === 'start' ? task.startDerived : task.endDerived;
		const field = side === 'start' ? task.startSourceField : task.endSourceField;
		const source = task.isVirtual ? status : derived ? i18n.t('gantt.derived') :
			[i18n.t('gantt.explicit'), field && i18n.t(`common.dateFields.${field}`)].filter(Boolean).join(' · ');
		const label = side === 'start' ? i18n.t('taskCard.start') : i18n.t('taskCard.due');
		lines.push(`${label} ${date} · ${source}`);
	}
	if (task.startDerived && task.plannedStart) lines.push(i18n.t('gantt.planStart', { date: task.plannedStart }));
	if (task.endDerived && task.plannedEnd) lines.push(i18n.t('gantt.planEnd', { date: task.plannedEnd }));
	if (task.timeLabel) lines.push(task.timeLabel);
	lines.push(...overruns(task));
	if (task.filePath) lines.push(task.filePath);
	return lines;
}
