import { notifyTask } from '../../ui/mobile/feedback';
import { App } from 'obsidian';
import type { GCTask } from '../../types';
import { updateTaskProperties, refreshTaskView } from '../../tasks/taskUpdater';
import { taskUndo } from '../../tasks/taskUndo';
import { Logger } from '../../utils/logger';
import { i18n } from '../../i18n/i18n';

/**
 * 设置任务优先级
 * @param app Obsidian App 实例
 * @param task 任务对象
 * @param priority 优先级值
 * @param enabledFormats 启用的任务格式
 * @param onRefresh 刷新回调
 */
export async function setTaskPriority(
	app: App,
	task: GCTask,
	priority: 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'normal',
	enabledFormats: string[],
	onRefresh: () => void
): Promise<void> {
	try {
		const updates = {
			priority: priority
		};

		await updateTaskProperties(app, task, updates, enabledFormats);
		await refreshTaskView(app, task.filePath);
		taskUndo.registerProperty({
			app,
			oldTask: task,
			updates,
			enabledFormats,
			onRefresh,
		}, i18n.t('contextMenu.commands.priorityUpdated'));
		onRefresh();
	} catch (err) {
		Logger.error('setPriority', 'Failed to update task priority', err);
		notifyTask(i18n.t('contextMenu.commands.priorityUpdateFailed'));
	}
}
