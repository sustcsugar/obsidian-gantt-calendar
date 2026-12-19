import type { GCTask } from '../../types';
import type { FeishuTaskRaw, FeishuTaskTime } from '../sources/api/providers/feishu/FeishuTypes';
import { fromFeishuTaskTime, normalizeLocalDate, normalizePrecision } from './feishuTimeCodec';
import { isFeishuCompleted } from './syncPlan';

export interface FieldSnapshot {
    title: string;
    start: string | null;
    due: string | null;
    completion: string;
    priority: string;
}

export interface FieldBaseline {
    version: 1;
    local: FieldSnapshot;
    remote: FieldSnapshot;
}

function dateValue(date: Date | undefined, precision?: 'day' | 'time'): string | null {
    if (!date) return null;
    const normalized = normalizePrecision(precision);
    return normalized + ':' + normalizeLocalDate(date, normalized).getTime();
}

function remoteDateValue(value?: FeishuTaskTime): string | null {
    const decoded = fromFeishuTaskTime(value);
    return dateValue(decoded.date, decoded.precision);
}

export function localFields(task: GCTask): FieldSnapshot {
    return {
        title: task.description,
        start: dateValue(task.startDate, task.datePrecision?.startDate),
        due: dateValue(task.dueDate, task.datePrecision?.dueDate),
        completion: task.completed ? 'done:' + (dateValue(task.completionDate, task.datePrecision?.completionDate) ?? '') : 'todo',
        priority: task.priority || 'normal',
    };
}

export function remoteFields(task: FeishuTaskRaw): FieldSnapshot {
    const completed = isFeishuCompleted(task);
    const time = task.completed_at ? Number(task.completed_at) : 0;
    return {
        title: task.summary,
        start: remoteDateValue(task.start),
        due: remoteDateValue(task.due),
        completion: completed ? 'done:' + (time > 0 ? dateValue(new Date(time), 'time') : '') : 'todo',
        priority: task.priority || 'normal',
    };
}

export function changedFields(previous: FieldSnapshot, current: FieldSnapshot): (keyof FieldSnapshot)[] {
    const fields: (keyof FieldSnapshot)[] = ['title', 'start', 'due', 'completion', 'priority'];
    return fields.filter(field => previous[field] !== current[field]);
}

export function isFieldBaseline(value: unknown): value is FieldBaseline {
    if (!value || typeof value !== 'object') return false;
    const baseline = value as Partial<FieldBaseline>;
    const valid = (snapshot?: FieldSnapshot) => !!snapshot && typeof snapshot.title === 'string'
        && (snapshot.start === null || typeof snapshot.start === 'string')
        && (snapshot.due === null || typeof snapshot.due === 'string')
        && typeof snapshot.completion === 'string' && typeof snapshot.priority === 'string';
    return baseline.version === 1 && valid(baseline.local) && valid(baseline.remote);
}
