import { TFile } from 'obsidian';
import type { App } from 'obsidian';
import type { GCTask } from '../../types';
import { TaskConflictError, updateTaskProperties } from '../../tasks/taskUpdater';
import type { TaskUpdates } from '../../tasks/taskSerializer';
import { isProposalCurrent, type ScheduleContext, type ScheduleProposal } from './DayExecutionSchedule';

/**
 * TSK-221 · R07-04 / R07-05 · 重排 / 延长的提交。
 *
 * 复用既有任务写回服务 updateTaskProperties（与画布拖放、缩放同一条链路），
 * 不绕过保护、不自行拼改笔记。两点保证：
 *
 * 1. **预览失效不半写**：预览生成后任务若在笔记里被改动（起止变化 / 已完成 / 已取消），
 *    在写锁内读到最新任务时判定过期，直接放弃，文件零改动。
 * 2. **失败回滚**：updateTaskProperties 自身是原子的（整行重建，失败不改文件）；
 *    这里把错误收敛为 `{ ok: false, reason: 'failed' }`，且失败时不触发刷新，界面保持可重试。
 *
 * 与 React / DOM 解耦，可独立验证。
 */

export interface ScheduleCommitInput {
	app: App;
	task: GCTask;
	proposal: ScheduleProposal;
	/** 启用的任务格式（plugin.settings.enabledTaskFormats） */
	enabledFormats: string[];
	/** 刷新该文件的缓存（plugin.taskCache.refreshFile） */
	refreshFile: (filePath: string) => Promise<void>;
	/** 写回成功后刷新视图 */
	refresh: () => void;
	/** 用于过期判定的上下文；缺省用 proposal 自带的原起止与当时时钟 */
	context?: Pick<ScheduleContext, 'startField' | 'endField' | 'day' | 'now' | 'tasks'>;
}

export type ScheduleCommitResult =
	| { ok: true; updated: GCTask }
	| { ok: false; reason: 'stale' }
	| { ok: false; reason: 'failed'; error: unknown };

/**
 * 提交一份预览。返回结果而不抛出，便于界面按原因给出文案并保持状态。
 */
export async function commitScheduleChange(input: ScheduleCommitInput): Promise<ScheduleCommitResult> {
	const { app, task, proposal, enabledFormats, refreshFile, refresh } = input;
	const file = app.vault.getAbstractFileByPath(task.filePath);
	if (!(file instanceof TFile)) {
		return { ok: false, reason: 'failed', error: new TaskConflictError(`File not found: ${task.filePath}`) };
	}
	const context: ScheduleContext = {
		day: input.context?.day ?? proposal.originalStart,
		now: input.context?.now ?? proposal.now,
		startField: input.context?.startField ?? proposal.startField,
		endField: input.context?.endField ?? proposal.endField,
		tasks: input.context?.tasks ?? [],
	};

	// 把精度补丁附在任务副本上：updateTaskProperties 只采纳本次更新字段的精度
	const taskToUpdate = { ...task, datePrecision: { ...task.datePrecision, ...proposal.precision } };
	const updates: TaskUpdates = { ...proposal.updates };

	let updated: GCTask;
	try {
		updated = await updateTaskProperties(app, taskToUpdate, updates, enabledFormats, (latest) => {
			// 在写锁内、基于文件里的最新任务判断预览是否仍然有效；无效则放弃（返回 null = 不写）
			if (!isProposalCurrent(proposal, latest, context)) return null;
			return { updates };
		});
	} catch (error) {
		// updateTaskProperties 自身是原子的：失败不改文件，这里收敛为可重试的失败结果
		return { ok: false, reason: 'failed', error };
	}
	// prepare 返回 null 时 updateTaskProperties 不写文件、直接返回最新任务：
	// 以「返回任务的起止是否等于拟写入值」区分「已写入」与「已放弃」。
	if (!matchesUpdates(updated, updates)) return { ok: false, reason: 'stale' };
	// 写回已经成功：刷新缓存 / 视图失败不能让界面把已落盘内容误报为失败或重复提交
	try {
		await refreshFile(task.filePath);
	} catch {
		// 缓存刷新失败不回滚已写入内容；视图仍会通过下一次事件同步
	}
	try {
		refresh();
	} catch {
		// 视图刷新失败同样不影响写回结果
	}
	return { ok: true, updated };
}

function latestField(task: GCTask, key: string): Date | undefined {
	switch (key) {
		case 'startDate': return task.startDate;
		case 'dueDate': return task.dueDate;
		case 'scheduledDate': return task.scheduledDate;
		case 'createdDate': return task.createdDate;
		case 'completionDate': return task.completionDate;
		case 'cancelledDate': return task.cancelledDate;
		default: return undefined;
	}
}

/** 写回后的任务是否与拟写入的每个字段一致 */
function matchesUpdates(task: GCTask, updates: TaskUpdates): boolean {
	for (const key of Object.keys(updates) as (keyof TaskUpdates)[]) {
		const value = updates[key];
		if (!(value instanceof Date)) continue;
		const actual = latestField(task, key);
		if (!actual || actual.getTime() !== value.getTime()) return false;
	}
	return true;
}
