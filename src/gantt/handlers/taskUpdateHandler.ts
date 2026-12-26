/**
 * 任务更新处理器
 * 处理甘特图中的任务更新事件，同步回 Markdown 文件
 */

import { App } from 'obsidian';
import { notifyTask } from '../../ui/mobile/feedback';
import type { GCTask, IPluginContext } from '../../types';
import { getTaskDateField, resolveAnchorDateField } from '../../types';
import type { GanttChartTask, DateFieldType } from '../types';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { refreshAfterSave } from '../../tasks/refreshAfterSave';
import { TaskConflictError, updateTaskCompletion, updateTaskProperties } from '../../tasks/taskUpdater';
import { completeRecurringTask } from '../../tasks/recurringTaskCompleter';
import { settleCompletedTask } from '../../tasks/completionSettlement';
import { i18n } from '../../i18n/i18n';
import { openFileInExistingLeaf } from '../../utils/fileOpener';

function failureMessage(error: unknown): string {
	if (error instanceof TaskConflictError) return i18n.t('taskHierarchy.conflict');
	return error instanceof Error ? error.message : String(error);
}

export class TaskUpdateHandler {
	constructor(
		private app: App,
		private plugin: IPluginContext
	) {}

	private writableTask(row: GanttChartTask): GCTask {
		const source = row.sourceTask;
		if (row.isVirtual || !source?.filePath || source.lineNumber < 1) {
			throw new Error(i18n.t('gantt.taskInfoIncomplete'));
		}
		return source;
	}

	async handleDateChange(
		row: GanttChartTask, start: Date, end: Date,
		startField: DateFieldType, endField: DateFieldType
	): Promise<void> {
		let task: GCTask;
		let saved: GCTask;
		try {
			task = this.writableTask(row);
			if (row.isAggregate || row.noBarReason || !TaskUpdateHandler.validateDateChange(start, end)) {
				throw new Error(i18n.t('views.ganttView.invalidDateRange'));
			}
			// 只写实际拖动的端点。回退端被拖动时补配置字段，保留创建日。
			const updates: Partial<Record<DateFieldType, Date>> = {};
			const move = (field: DateFieldType, sourceField: DateFieldType, value: Date) => {
				const previous = getTaskDateField(task, sourceField);
				if (previous?.toDateString() === value.toDateString()) return;
				updates[field] = value;
			};
			move(startField, row.startSourceField ?? startField, start);
			move(endField, endField, end);
			if (!Object.keys(updates).length) return;
			saved = await updateTaskProperties(this.app, task, updates, this.plugin.settings.enabledTaskFormats, latest => {
				const days = { ...updates };
				const datePrecision = { ...latest.datePrecision };
				for (const field of Object.keys(days) as DateFieldType[]) {
					datePrecision[field] ??= 'day';
					days[field] = this.preserveTimeOfDay(days[field]!, getTaskDateField(latest, field), datePrecision[field]);
				}
				return { updates: { ...days, datePrecision } };
			});
		} catch (error) {
			notifyTask(i18n.t('gantt.updateFailed', { error: failureMessage(error) }));
			throw error;
		}
		if (await refreshAfterSave(this.plugin.taskCache, task.filePath, { before: task, after: saved })) {
			notifyTask(i18n.t('gantt.timeUpdated', { start: formatDate(start, 'yyyy-MM-dd'), end: formatDate(end, 'yyyy-MM-dd') }));
		}
	}

	async handleCompletion(row: GanttChartTask, completed: boolean): Promise<void> {
		let task: GCTask;
		let saved: GCTask;
		try {
			task = this.writableTask(row);
			const formats = this.plugin.settings.enabledTaskFormats;
			if (completed && task.repeat) {
				saved = await completeRecurringTask(this.app, task, formats, resolveAnchorDateField(task) ?? 'dueDate');
			} else {
				saved = await updateTaskCompletion(this.app, task, completed, formats);
			}
		} catch (error) {
			notifyTask(i18n.t('gantt.updateProgressFailed', { error: failureMessage(error) }));
			throw error;
		}
		// 写回成功且为「完成」方向：结算关联专注会话一次（取消完成不结算，失败不结算）。
		// 用写回返回的 saved（锁内最新一行）而不是渲染时的 task（复审 v4 F-1）。
		if (completed) settleCompletedTask(saved);
		if (await refreshAfterSave(this.plugin.taskCache, task.filePath, { before: task, after: saved })) {
			notifyTask(completed ? i18n.t('gantt.markedComplete') : i18n.t('gantt.markedIncomplete'));
		}
	}

	handleTaskClick(row: GanttChartTask): void {
		const source = row.sourceTask ?? row;
		if (source.filePath) void openFileInExistingLeaf(this.app, source.filePath, source.lineNumber);
	}

	/**
	 * Re-apply the original time-of-day onto a day-granular drag result.
	 * Keeps HH:mm for timed tasks; date-only tasks stay at midnight.
	 */
	private preserveTimeOfDay(newDate: Date, original: Date | undefined, precision?: 'day' | 'time'): Date {
		if (!original) return newDate;
		const isTimed = precision === 'time' ||
			original.getHours() !== 0 || original.getMinutes() !== 0;
		if (!isTimed) return newDate;

		const result = new Date(newDate);
		result.setHours(original.getHours(), original.getMinutes(), 0, 0);
		return result;
	}
	/**
	 * 验证日期变更是否有效
	 *
	 * @param newStart - 新的开始日期
	 * @param newEnd - 新的结束日期
	 * @returns 是否有效
	 */
	static validateDateChange(newStart: Date, newEnd: Date): boolean {
		return (
			newStart instanceof Date &&
			!isNaN(newStart.getTime()) &&
			newEnd instanceof Date &&
			!isNaN(newEnd.getTime()) &&
			newEnd >= newStart
		);
	}

	/**
	 * 格式化日期范围显示
	 *
	 * @param start - 开始日期
	 * @param end - 结束日期
	 * @returns 格式化的字符串
	 */
	static formatDateRange(start: Date, end: Date): string {
		const formatter = (date: Date) => formatDate(date, 'yyyy-MM-dd');
		return `${formatter(start)} → ${formatter(end)}`;
	}
}
