import { notifyTask } from '../../ui/mobile/feedback';
import { App } from 'obsidian';
import type { GCTask } from '../../types';
import type { TaskStatusType } from '../../tasks/taskStatus';
import { updateTaskProperties, refreshTaskView } from '../../tasks/taskUpdater';
import { taskUndo } from '../../tasks/taskUndo';
import { getStatusByKey } from '../../tasks/taskStatus';
import { Logger } from '../../utils/logger';
import { i18n } from '../../i18n/i18n';
import { settleCompletedTask } from '../../tasks/completionSettlement';

/**
 * 设置任务状态
 * @param app Obsidian App 实例
 * @param task 任务对象
 * @param status 目标状态 key
 * @param enabledFormats 启用的任务格式
 * @param onRefresh 刷新回调
 */
export async function setTaskStatus(
	app: App,
	task: GCTask,
	status: TaskStatusType,
	enabledFormats: string[],
	onRefresh: () => void
): Promise<void> {
	try {
		const updates = { status };
		const saved = await updateTaskProperties(app, task, updates, enabledFormats);
		// 未完成 → 已完成且写回成功：用写回返回的任务结算一次（R07-03，复审 v5 入口核对）；
		// 其他状态变更（取消、进行中等）与已完成的任务不结算
		if (status === 'done' && !task.completed && saved) settleCompletedTask(saved);
		await refreshTaskView(app, task.filePath);

		const statusInfo = getStatusByKey(status);
		const label = statusInfo ? statusInfo.name : status;
		taskUndo.registerProperty({
			app,
			oldTask: task,
			updates,
			enabledFormats,
			onRefresh,
		}, i18n.t('contextMenu.commands.statusUpdated', { label }));
		onRefresh();
	} catch (err) {
		Logger.error('setTaskStatus', 'Failed to update task status', err);
		notifyTask(i18n.t('contextMenu.commands.statusUpdateFailed'));
	}
}
