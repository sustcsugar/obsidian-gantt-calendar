import { notifyTask } from '../ui/mobile/feedback';
import { i18n } from '../i18n/i18n';
import type { GCTask, IPluginContext } from '../types';
import { confirmSavedTask, useCalendarStore } from '../ui/store/calendarStore';
import { Logger } from '../utils/logger';

/** 只重读已提交的文件。失败时不能重放写入，尤其是周期推进和新建任务。 */
export async function refreshAfterSave(
	cache: Pick<IPluginContext['taskCache'], 'refreshFile' | 'getAllTasks'>,
	filePath: string,
	confirmation?: { before: GCTask; after: GCTask }
): Promise<boolean> {
	for (let attempt = 0; attempt < 2; attempt++) {
		try {
			await cache.refreshFile(filePath);
			useCalendarStore.getState().notifyTasksUpdated(cache.getAllTasks('refreshAfterSave'), filePath, true);
			return true;
		} catch (error) {
			Logger.error('refreshAfterSave', filePath, error);
			if (attempt === 0) notifyTask(i18n.t('gantt.savedRefreshFailed'));
		}
	}
	// 确认值来自文件锁内序列化后的原行。若外部编辑已发布了新一代任务，不覆盖新结果。
	if (confirmation) confirmSavedTask(confirmation.before, confirmation.after);
	return false;
}
