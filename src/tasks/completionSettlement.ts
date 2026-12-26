import type { GCTask } from '../types';

/**
 * 共享完成入口的单一结算通道（R07-03 / TSK-222 接入点）。
 *
 * 日视图时间块、周/月卡片、甘特、随想和移动端任务行都复用同一批任务完成动作
 * （`updateTaskCompletion` / `completeRecurringTask`）。规格要求「完成关联任务且任务写回
 * 成功后，结束对应会话一次」——无论用户从哪个入口完成，都只应结算一次。
 *
 * 这里只放一个进程级回调：接线层在插件加载时绑定专注控制器，卸载时解绑；没有绑定
 * （未启用日视图执行面板、其他视图加载、单元测试）时是安全的空操作。结算本身由
 * `DayExecutionFocusController` 按会话去重，重复调用不会二次结束会话或重复计时。
 */
export type CompletionSettlementHandler = (task: GCTask) => void;

let handler: CompletionSettlementHandler | null = null;

/**
 * 绑定结算回调，返回解除函数。后绑定的替换先前的（插件热重载/重复加载只保留最后一次）。
 */
export function bindCompletionSettlement(next: CompletionSettlementHandler): () => void {
	handler = next;
	return () => {
		if (handler === next) handler = null;
	};
}

/** 任务写回成功且目标状态为已完成时调用；写回失败不得调用。 */
export function settleCompletedTask(task: GCTask): void {
	if (!handler) return;
	try {
		handler(task);
	} catch {
		// 结算失败不能影响已经落盘的完成状态，也不向用户报错——会话仍可用「结束」按钮处理
	}
}

/** 仅供测试：读取当前是否已绑定。 */
export function hasCompletionSettlement(): boolean {
	return handler !== null;
}
