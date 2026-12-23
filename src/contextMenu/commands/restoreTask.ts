import { notifyTask } from '../../ui/mobile/feedback';
import { App } from 'obsidian';
import type { GCTask } from '../../types';
import { updateTaskProperties, refreshTaskView } from '../../tasks/taskUpdater';
import { taskUndo } from '../../tasks/taskUndo';
import { Logger } from '../../utils/logger';
import { i18n } from '../../i18n/i18n';

/**
 * 恢复已取消的任务
 * 将任务的复选框从 [/] 改为 [ ]，并清除取消日期
 * @param app Obsidian App 实例
 * @param task 要恢复的任务
 * @param enabledFormats 启用的任务格式
 * @param onRefresh 刷新回调
 */
export async function restoreTask(
	app: App,
	task: GCTask,
	enabledFormats: string[],
	onRefresh: () => void
): Promise<void> {
	try {
		// 如果任务已完成，不能恢复
		if (task.completed) {
			notifyTask(i18n.t('contextMenu.commands.restore.alreadyDone'));
			return;
		}

		// 如果任务不是取消状态（已经是正常状态），提示已经恢复
		if (!task.cancelled) {
			notifyTask(i18n.t('contextMenu.commands.restore.alreadyRestored'));
			return;
		}

		// 更新任务状态：取消取消状态，并清除取消日期
		const updates = {
			status: 'todo' as const,
			cancelled: false,
			cancelledDate: null
		};
		await updateTaskProperties(app, task, updates, enabledFormats);
		await refreshTaskView(app, task.filePath);

		taskUndo.registerProperty({
			app,
			oldTask: task,
			updates,
			enabledFormats,
			onRefresh,
		}, i18n.t('contextMenu.commands.restored'));
		onRefresh();
	} catch (error) {
		Logger.error('restoreTask', 'Failed to restore task:', error);
		notifyTask(i18n.t('contextMenu.commands.restoreFailed'));
	}
}
