/**
 * 周期任务完成处理器
 *
 * 处理周期任务的完成流程：标记原始任务完成 + 在下一行插入新任务。
 * 使用单次文件写入避免竞态条件。
 */

import { App } from 'obsidian';
import { GCTask, getTaskDateField } from '../types';
import type { DateFieldType } from '../settings/types';
import { updateTaskProperties } from './taskUpdater';
import { removeMetadataField } from './taskMetadata';
import type { TaskUpdates } from './taskSerializer';
import { parseRepeatRule, getNextOccurrence } from './recurrenceCalculator';

/**
 * 完成周期任务
 *
 * 流程：
 * 1. 解析 repeat 规则，失败则回退到普通完成
 * 2. 计算下一个出现日期
 * 3. 将原始任务标记为完成
 * 4. 在原始任务下一行插入新的未完成任务（带推进的日期）
 */
export async function completeRecurringTask(
    app: App,
    task: GCTask,
    enabledFormats: string[],
    dateField: string
): Promise<GCTask> {
    const updates: TaskUpdates = { completed: true, status: 'done', completionDate: new Date() };
    return updateTaskProperties(app, task, updates, enabledFormats, latest => {
        if (latest.completed) return null;
        const rule = latest.repeat && parseRepeatRule(latest.repeat);
        if (!rule) return { updates };
        const base = rule.whenDone ? new Date() : getTaskDateField(latest, dateField as DateFieldType);
        if (!base || isNaN(base.getTime())) return { updates };

        const next = getNextOccurrence(rule, base);
        const nextOccurrence: TaskUpdates = {
            completed: false,
            status: 'todo',
            completionDate: null,
            createdDate: new Date(),
            metadataFields: removeMetadataField(latest.metadataFields, 'tid'),
            feishuGuid: null,
            [dateField]: next,
            datePrecision: latest.datePrecision,
        };
        advanceDateInUpdates(nextOccurrence, latest, dateField, next);
        return { updates, nextOccurrence };
    });
}

/**
 * 在 TaskUpdates 中推进日期字段，保持与基准字段的相对偏移
 */
function advanceDateInUpdates(
    updates: TaskUpdates,
    sourceTask: GCTask,
    dateField: string,
    nextOccurrence: Date
): void {
    const sourceBaseDate = getTaskDateField(sourceTask, dateField as DateFieldType);
    if (!sourceBaseDate) return;

    // 推进 startDate（如果存在且与主日期不同）
    if (sourceTask.startDate && dateField !== 'startDate') {
        const offset = sourceTask.startDate.getTime() - sourceBaseDate.getTime();
        updates.startDate = new Date(nextOccurrence.getTime() + offset);
    }

    // 推进 scheduledDate（如果存在且与主日期不同）
    if (sourceTask.scheduledDate && dateField !== 'scheduledDate') {
        const offset = sourceTask.scheduledDate.getTime() - sourceBaseDate.getTime();
        updates.scheduledDate = new Date(nextOccurrence.getTime() + offset);
    }

    // 推进 dueDate（如果存在且与主日期不同）
    if (sourceTask.dueDate && dateField !== 'dueDate') {
        const offset = sourceTask.dueDate.getTime() - sourceBaseDate.getTime();
        updates.dueDate = new Date(nextOccurrence.getTime() + offset);
    }
}
