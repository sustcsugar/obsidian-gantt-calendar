/**
 * 周期任务完成处理器
 *
 * 处理周期任务的完成流程：标记原始任务完成 + 在下一行插入新任务。
 * 使用单次文件写入避免竞态条件。
 */

import { App } from 'obsidian';
import { GCTask, getTaskDateField } from '../types';
import type { DateFieldType } from '../settings/types';
import { checkFormEdits, updateTaskProperties } from './taskUpdater';
import { removeMetadataField } from './taskMetadata';
import type { TaskUpdates } from './taskSerializer';
import { parseRepeatRule, getNextOccurrence, withinLimit } from './recurrenceCalculator';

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
    dateField: string,
    changes: TaskUpdates = {}
): Promise<GCTask> {
    const updates: TaskUpdates = { completionDate: new Date(), ...changes, completed: true, status: 'done' };
    return updateTaskProperties(app, task, updates, enabledFormats, latest => {
        if (Object.keys(changes).length) checkFormEdits(task, latest, changes);
        if (latest.completed) return Object.keys(changes).length ? { updates: changes } : null;
        return prepareRecurringCompletion(latest, updates, dateField);
    });
}

export function prepareRecurringCompletion(latest: GCTask, updates: TaskUpdates, dateField: string) {
    const source = { ...latest };
    for (const field of ['startDate', 'scheduledDate', 'dueDate', 'createdDate'] as const) {
        if (updates[field] !== undefined) source[field] = updates[field] ?? undefined;
    }
    const repeat = updates.repeat === undefined ? latest.repeat : updates.repeat;
    const rule = repeat && parseRepeatRule(repeat);
    if (!rule) return { updates };
    const base = rule.whenDone ? new Date() : getTaskDateField(source, dateField as DateFieldType);
    if (!base || isNaN(base.getTime())) return { updates };

    const next = getNextOccurrence(rule, base);
    if (!(next > base) || !withinLimit(rule, next)) return { updates };
    const nextOccurrence: TaskUpdates = {
        ...updates,
        completed: false,
        status: 'todo',
        completionDate: null,
        createdDate: new Date(),
        metadataFields: removeMetadataField(updates.metadataFields ?? latest.metadataFields, 'tid'),
        feishuGuid: null,
        [dateField]: next,
        datePrecision: { ...latest.datePrecision, ...updates.datePrecision },
    };
    if (rule.limit?.total) {
        const { base: pattern, total, current } = rule.limit;
        nextOccurrence.repeat = `${pattern} for ${total} times (${(current ?? 1) + 1}/${total})`;
    }
    advanceDateInUpdates(nextOccurrence, source, dateField, next);
    return { updates, nextOccurrence };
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
