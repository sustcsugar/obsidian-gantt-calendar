import { notifyTask } from '../../ui/mobile/feedback';
import { App, TFile } from 'obsidian';
import type { GCTask } from '../../types';
import { refreshTaskView, processTaskFile, TaskConflictError, getGlobalTaskFilter, getPluginTaskCache, locateTaskLine } from '../../tasks/taskUpdater';
import { taskUndo } from '../../tasks/taskUndo';
import { Logger } from '../../utils/logger';
import { i18n } from '../../i18n/i18n';
import { showConfirmDialog } from '../../ui/modals/ConfirmDialog';

/**
 * 删除任务
 * 删除前必须二次确认；写回前重读文件并重定位任务行，避免并发编辑时误删。
 * @param app Obsidian App 实例
 * @param task 要删除的任务
 * @param onRefresh 刷新回调
 */
export async function deleteTask(
	app: App,
	task: GCTask,
	onRefresh: () => void
): Promise<void> {
	try {
		const file = app.vault.getAbstractFileByPath(task.filePath);
		if (!(file instanceof TFile)) {
			notifyTask(i18n.t('contextMenu.commands.deleteTask.fileNotFound'));
			return;
		}

		const confirmed = await showConfirmDialog(
			app,
			i18n.t('contextMenu.commands.deleteTask.confirmTitle'),
			i18n.t('contextMenu.commands.deleteTask.confirmMessage', {
				description: task.description || task.content,
			}),
			{
				confirmText: i18n.t('contextMenu.commands.deleteTask.confirmAction'),
				isDestructive: true,
			}
		);
		if (!confirmed) return;

		const deleted = await processTaskFile(app, file, lines => {
			const lineIndex = locateTaskLine(lines, task, getGlobalTaskFilter(app), getPluginTaskCache(app));
			if (lineIndex < 0) throw new TaskConflictError('Missing or ambiguous task');
			const [line] = lines.splice(lineIndex, 1);
			return {
				lineIndex, line,
				neighbors: { before: lines[lineIndex - 1], after: lines[lineIndex] },
				remainingCopies: lines.filter(existing => existing === line).length,
				hadOtherLines: lines.length > 0,
			};
		});
		await refreshTaskView(app, task.filePath);
		taskUndo.registerDeletedLine({ app, filePath: task.filePath, ...deleted, onRefresh },
			i18n.t('contextMenu.commands.deleted'));
		onRefresh();
	} catch (error) {
		if (error instanceof TaskConflictError) {
			notifyTask(i18n.t('contextMenu.commands.deleteTask.taskNotFound'));
			return;
		}
		Logger.error('deleteTask', 'Failed to delete task:', error);
		notifyTask(i18n.t('contextMenu.commands.deleteFailed'));
	}
}
