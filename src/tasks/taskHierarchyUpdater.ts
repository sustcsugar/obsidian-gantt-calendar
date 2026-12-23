import { notifyTask } from '../ui/mobile/feedback';
/**
 * 任务父子关系的写入器。
 *
 * 磁盘上只存单向的 `parent`：
 *   - 子任务行写入 %%[parent:: <父任务 tid>]%%
 *   - 父任务行在第一次被引用时才写入 %%[tid:: xxxxxxxx]%%（懒写入）
 *
 * 子任务列表不落盘，由 taskHierarchy.buildTaskHierarchy 反查得到。
 */

import { App } from 'obsidian';
import type { GCTask } from '../types';
import { i18n } from '../i18n/i18n';
import { Logger } from '../utils/logger';
import { checkFormEdits, readLatestTask, TaskConflictError, updateTaskProperties, withFileLock } from './taskUpdater';
import { prepareRecurringCompletion } from './recurringTaskCompleter';
import { isVirtualTask } from './virtualTaskGenerator';
import type { TaskUpdates } from './taskSerializer';
import {
	HIERARCHY_METADATA_KEYS,
	generateTid,
	getMetadataValue,
	removeMetadataField,
	setMetadataField,
} from './taskMetadata';
import {
	getDescendantNodes,
	getHierarchyNode,
	getTaskKey,
	type TaskHierarchyIndex,
} from './hierarchy/taskHierarchy';

export type HierarchyErrorCode = 'self' | 'cycle' | 'repeat-parent' | 'ineligible' | 'parent-missing' | 'write-failed' | 'child-create-failed' | 'child-move-failed';

const ERROR_I18N_KEYS: Record<HierarchyErrorCode, string> = {
	self: 'taskHierarchy.selfRejected',
	cycle: 'taskHierarchy.cycleRejected',
	'repeat-parent': 'taskHierarchy.repeatParentRejected',
	ineligible: 'taskHierarchy.ineligible',
	'parent-missing': 'taskHierarchy.parentMissing',
	'write-failed': 'taskHierarchy.writeFailed',
	'child-create-failed': 'taskHierarchy.childCreateFailed',
	'child-move-failed': 'taskHierarchy.childMoveFailed',
};

export class HierarchyWriteError extends Error {
	constructor(public readonly code: HierarchyErrorCode, detail?: string) {
		super(detail ?? code);
		this.name = 'HierarchyWriteError';
	}
}

/** 错误 → 可展示文案 */
export function hierarchyErrorMessage(error: unknown): string {
	if (error instanceof TaskConflictError) return i18n.t('taskHierarchy.conflict');
	if (error instanceof HierarchyWriteError) {
		return i18n.t(ERROR_I18N_KEYS[error.code]);
	}
	return i18n.t(ERROR_I18N_KEYS['write-failed']);
}

/** 弹一条 Notice 并记日志；不向上抛，避免打断 UI 交互 */
export function notifyHierarchyError(error: unknown): void {
	notifyTask(hierarchyErrorMessage(error));
	if (error instanceof HierarchyWriteError) {
		Logger.warn('taskHierarchyUpdater', `Hierarchy write rejected: ${error.code}`, error.message);
	} else {
		Logger.error('taskHierarchyUpdater', 'Hierarchy write failed:', error);
	}
}

export interface HierarchyWriteResult {
	/** 父任务的 tid（懒写入后的最终值） */
	tid?: string;
	/** 是否真的改动了文件 */
	changed: boolean;
	task?: GCTask;
	/** 写入后的元数据数组（供撤销注册使用） */
	metadataFields?: import('../types').MetadataField[];
}

/** 远程任务 / 无行号任务无法写回，不参与父子关系 */
export function isHierarchyEligible(task: GCTask): boolean {
	return Boolean(task.filePath) && task.lineNumber > 0 && !isVirtualTask(task);
}

/** 优先使用内存稳定身份。刚从笔记重读的任务没有 stableId，按实际位置比较。 */
export function isSameTask(a: GCTask, b: GCTask): boolean {
	if (a.stableId && b.stableId) return a.stableId === b.stableId;
	return a.filePath === b.filePath && a.lineNumber === b.lineNumber;
}

/**
 * 解析任务 tid：优先用解析期派生值，缺失时回落到 metadataFields。
 * （调用方传入的任务对象可能来自尚未刷新的缓存。）
 */
export function resolveTaskTid(task: GCTask): string | undefined {
	return task.tid || getMetadataValue(task.metadataFields, HIERARCHY_METADATA_KEYS.tid);
}

/** 解析任务 parentTid：同样做一次回落 */
export function resolveTaskParentTid(task: GCTask): string | undefined {
	return task.parentTid || getMetadataValue(task.metadataFields, HIERARCHY_METADATA_KEYS.parent);
}

/** 收集已有 tid，供生成新 tid 时做冲突检测 */
export function collectKnownTids(tasks: readonly GCTask[]): Set<string> {
	const tids = new Set<string>();
	for (const task of tasks) {
		const tid = resolveTaskTid(task);
		if (tid) tids.add(tid);
	}
	return tids;
}

/**
 * 父任务候选（spec §6.1）：排除自身、自身全部子孙（把儿孙选成父会成环）、重复任务、不合格任务。
 * 祖先**可以**当父——把任务挂到祖父下是合法上移。子孙按定位键排除，没有 tid 的子孙也不会漏。
 * 没有索引时不排除子孙（保存时 wouldCreateCycle 兜底）。
 */
export function listParentCandidates(
	allTasks: readonly GCTask[],
	self: GCTask | null | undefined,
	hierarchy: TaskHierarchyIndex | null | undefined
): GCTask[] {
	const selfKey = self ? getTaskKey(self) : null;
	const selfTid = self ? resolveTaskTid(self) : undefined;
	const forbiddenKeys = new Set<string>();
	const seen = new Set<string>();
	const conflicts = new Set<string>();
	for (const candidate of allTasks) {
		const tid = resolveTaskTid(candidate);
		if (!tid || isVirtualTask(candidate)) continue;
		if (seen.has(tid)) conflicts.add(tid);
		seen.add(tid);
	}

	if (hierarchy && self) {
		const node = getHierarchyNode(hierarchy, self);
		if (node) {
			for (const descendant of getDescendantNodes(node)) forbiddenKeys.add(descendant.key);
		}
	}

	return allTasks.filter((candidate) => {
		if (!isHierarchyEligible(candidate)) return false;
		if (candidate.repeat) return false; // 重复任务不能当父
		const key = getTaskKey(candidate);
		if (self && (key === selfKey || isSameTask(candidate, self))) return false;
		if (forbiddenKeys.has(key)) return false;
		const tid = resolveTaskTid(candidate);
		if (!tid) return true; // 尚未分配 tid，仍可当父（保存时懒写入）
		return !conflicts.has(tid) && tid !== selfTid; // tid 与自身重复的后来者也不能当父
	});
}

/**
 * 确保任务拥有 tid：已有则原样返回（尊重用户手写的值），否则生成并写回。
 *
 * 注意：写回后不会修改传入的 task 对象（数据层缓存中的对象是共享的），
 * 调用方应通过刷新拿回最新值。
 */
export async function ensureTaskTid(
	app: App,
	task: GCTask,
	formats: string[],
	knownTids: ReadonlySet<string> = new Set()
): Promise<string> {
	const existing = resolveTaskTid(task);
	if (existing) return existing;

	let tid = generateTid(knownTids);
	const next = setMetadataField(task.metadataFields, HIERARCHY_METADATA_KEYS.tid, tid);
	try {
		await updateTaskProperties(app, task, { metadataFields: next }, formats, latest => {
			if (latest.repeat) throw new HierarchyWriteError('repeat-parent');
			if (latest.tid) {
				tid = latest.tid;
				return null;
			}
			return { updates: { metadataFields: setMetadataField(latest.metadataFields, 'tid', tid) } };
		});
	} catch (error) {
		if (error instanceof TaskConflictError || error instanceof HierarchyWriteError) throw error;
		throw new HierarchyWriteError('write-failed', (error as Error)?.message);
	}
	return tid;
}

/**
 * 判断「把 childTid 挂到 parentTid 下」是否成环。
 *
 * 边方向为 child → parent，因此只要从 parentTid 一路上溯能遇到 childTid 即成环。
 */
export function wouldCreateCycle(
	allTasks: readonly GCTask[],
	childTid: string | undefined,
	parentTid: string
): boolean {
	if (!childTid) return false;

	const parentOf = new Map<string, string>();
	for (const task of allTasks) {
		const tid = resolveTaskTid(task);
		const parentTid = resolveTaskParentTid(task);
		if (tid && parentTid) parentOf.set(tid, parentTid);
	}

	if (childTid === parentTid) return true;

	let cursor: string | undefined = parentTid;
	const seen = new Set<string>();
	while (cursor && !seen.has(cursor)) {
		if (cursor === childTid) return true;
		seen.add(cursor);
		cursor = parentOf.get(cursor);
	}
	return false;
}

/** 在提交时重读父链。缓存提供标识到文件的映射，文件内容决定真实父引用。 */
export async function prepareParent(
	app: App, parent: GCTask, allTasks: readonly GCTask[], formats: string[], child?: GCTask
): Promise<string> {
	if (child && isSameTask(child, parent)) throw new HierarchyWriteError('self');
	if (!isHierarchyEligible(parent) || (child && !isHierarchyEligible(child))) throw new HierarchyWriteError('ineligible');
	if (parent.repeat) throw new HierarchyWriteError('repeat-parent');

	const byTid = new Map<string, GCTask | null>();
	for (const candidate of allTasks) {
		const tid = resolveTaskTid(candidate);
		if (tid && !isVirtualTask(candidate)) byTid.set(tid, byTid.has(tid) ? null : candidate);
	}
	const target = await readLatestTask(app, parent);
	if (target.repeat) throw new HierarchyWriteError('repeat-parent');
	const actualChild = child && await readLatestTask(app, child);
	if (actualChild && isSameTask(actualChild, target)) throw new HierarchyWriteError('self');
	if (child && actualChild && resolveTaskParentTid(actualChild) !== resolveTaskParentTid(child)) {
		throw new TaskConflictError('Parent changed');
	}
	const childTid = actualChild && resolveTaskTid(actualChild);
	if (childTid && byTid.get(childTid) === null) throw new TaskConflictError('Duplicate child tid');
	const visited = new Set<string>();
	let current = target;
	for (;;) {
		const tid = resolveTaskTid(current);
		if (tid && byTid.get(tid) === null) throw new TaskConflictError('Duplicate tid');
		const ancestor = resolveTaskParentTid(current);
		if (!ancestor) break;
		if (ancestor === childTid || visited.has(ancestor)) throw new HierarchyWriteError('cycle');
		visited.add(ancestor);
		const candidate = byTid.get(ancestor);
		if (candidate === null) throw new TaskConflictError('Duplicate ancestor');
		if (!candidate) throw new TaskConflictError('Missing ancestor');
		current = await readLatestTask(app, candidate);
	}
	return ensureTaskTid(app, target, formats, collectKnownTids(allTasks));
}

/** 按预期旧值修改 parent，合并本次表单变更，不替换整份旧元数据。 */
export async function writeRelationship(
	app: App, child: GCTask, previous: string | undefined, tid: string | undefined, formats: string[], edits: TaskUpdates = {}
): Promise<HierarchyWriteResult> {
	const changed = previous !== tid;
	if (!changed && !Object.keys(edits).length) return { changed, tid };
	const fields = (task: GCTask) => tid
		? setMetadataField(task.metadataFields, 'parent', tid)
		: removeMetadataField(task.metadataFields, 'parent');
	let metadataFields = fields(child);
	const task = await updateTaskProperties(app, child, { ...edits, metadataFields }, formats, latest => {
		if (latest.parentTid !== previous || (tid && latest.tid === tid)) throw new TaskConflictError('Parent changed');
		metadataFields = fields(latest);
		checkFormEdits(child, latest, edits);
		const updates = { ...edits, metadataFields };
		if (edits.status === 'done' && !latest.completed && (edits.repeat === undefined ? latest.repeat : edits.repeat)) {
			const due = edits.dueDate === undefined ? latest.dueDate : edits.dueDate;
			const plan = edits.scheduledDate === undefined ? latest.scheduledDate : edits.scheduledDate;
			return prepareRecurringCompletion(latest, updates, due ? 'dueDate' : plan ? 'scheduledDate' : 'startDate');
		}
		return { updates };
	});
	return { changed, tid, metadataFields, task };
}

/** 跨文件改挂串行校验，避免两个同时提交的反向挂载形成环。 */
export async function assignParent(
	app: App, child: GCTask, parent: GCTask, allTasks: readonly GCTask[], formats: string[], edits?: TaskUpdates
): Promise<HierarchyWriteResult> {
	return withFileLock('hierarchy:assign', async () => {
		const tid = await prepareParent(app, parent, allTasks, formats, child);
		try {
			return await writeRelationship(app, child, resolveTaskParentTid(child), tid, formats, edits);
		} catch (error) {
			if (error instanceof TaskConflictError) throw error;
			throw new HierarchyWriteError('child-move-failed', (error as Error).message);
		}
	});
}

export async function clearParent(
	app: App, child: GCTask, formats: string[], edits?: TaskUpdates
): Promise<HierarchyWriteResult> {
	return withFileLock('hierarchy:assign', () =>
		writeRelationship(app, child, resolveTaskParentTid(child), undefined, formats, edits));
}

/**
 * 按 tid 设置/清除父任务（表单与命令的统一入口）。
 *
 * @param parentTid null 表示解除关系
 */
export async function setParentByTid(
	app: App,
	child: GCTask,
	parentTid: string | null,
	allTasks: readonly GCTask[],
	formats: string[]
): Promise<HierarchyWriteResult> {
	const current = resolveTaskParentTid(child) ?? null;
	if (current === parentTid) {
		return { tid: parentTid ?? undefined, changed: false };
	}
	if (!parentTid) {
		return clearParent(app, child, formats);
	}

	const parent = allTasks.find((task) => resolveTaskTid(task) === parentTid);
	if (!parent) {
		throw new HierarchyWriteError('parent-missing', parentTid);
	}
	return assignParent(app, child, parent, allTasks, formats);
}
