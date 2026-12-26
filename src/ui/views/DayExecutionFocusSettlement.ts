import type { App } from 'obsidian';
import type { GCTask } from '../../types';
import { updateTaskCompletion } from '../../tasks/taskUpdater';
import type { DayExecutionFocusController, DayExecutionFocusSettlement } from './DayExecutionFocus';

/**
 * TSK-222 · 任务完成写回成功后的关联专注结算。
 *
 * 复用既有任务动作 updateTaskCompletion（与日视图待处理、任务卡片、日程列表同一写回链路）：
 * 1. 只有写回成功（Promise resolve）才发出成功信号并结算关联会话；
 * 2. 写回抛错时不结束会话、不刷新界面，保持原任务与计时状态可重试；
 * 3. 先结算再刷新视图：刷新失败不会回滚已经落盘的完成状态和会话结算结果。
 *
 * 其他完成入口（时间块卡片、待处理面板、详情等）若自行调用 updateTaskCompletion，
 * 可在成功后调用 `controller.settleAfterWriteback(task, { ok: true })`，或直接改用本封装。
 */

export interface CompleteTaskWithFocusInput {
	app: App;
	task: GCTask;
	/** plugin.settings.enabledTaskFormats */
	enabledFormats: string[];
	/** 刷新该文件的任务缓存（plugin.taskCache.refreshFile） */
	refreshFile?: (filePath: string) => Promise<void>;
	/** 写回成功后刷新视图（context.refresh） */
	refresh?: () => void;
	controller: DayExecutionFocusController;
}

export type CompleteTaskWithFocusResult =
	| {
			ok: true;
			updated: GCTask;
			settlement: DayExecutionFocusSettlement;
			/** 刷新视图期间的失败；不影响写回与会话结算结果 */
			refreshError?: unknown;
	  }
	| { ok: false; error: unknown };

export async function completeTaskAndSettleFocus(
	input: CompleteTaskWithFocusInput,
): Promise<CompleteTaskWithFocusResult> {
	const { app, task, enabledFormats, refreshFile, refresh, controller } = input;
	let updated: GCTask;
	try {
		updated = await updateTaskCompletion(app, task, true, enabledFormats);
	} catch (error) {
		// 写回失败：不发出完成信号，会话与关联保持不变
		return { ok: false, error };
	}

	// 写回已成功落盘：只结算一次关联会话。用写回返回的 updated（锁内最新一行）而不是入参 task——
	// 文件可能已被改成另一件事而界面尚未重渲染（复审 v4 F-1）；其他任务由 controller 的启动快照拒绝
	const settlement = controller.settleAfterWriteback(updated, { ok: true });

	let refreshError: unknown;
	try {
		if (refreshFile) await refreshFile(task.filePath);
		refresh?.();
	} catch (error) {
		refreshError = error;
	}
	return refreshError === undefined
		? { ok: true, updated, settlement }
		: { ok: true, updated, settlement, refreshError };
}

/** 供只有成功回调的入口（如 DayExecutionSchedulePanel 的 onCompleted）直接接线 */
export function bindDayExecutionFocusCompletion(
	controller: DayExecutionFocusController,
): (task: GCTask) => DayExecutionFocusSettlement {
	return (task) => controller.settleOnCompleted(task);
}
