import { Menu } from 'obsidian';
import type { GCTask, IPluginContext } from '../types';
import type { GanttChartTask } from './types';
import { hierarchyActions, showSchedule } from '../ui/modals/HierarchyActions';
import { i18n } from '../i18n/i18n';
import { openEditTaskModal } from '../ui/modals/TaskFormModal';
import { openFileInExistingLeaf } from '../utils/fileOpener';

/** 菜单只保留可执行命令。关闭后回到触发按钮，弹窗自行接管焦点。 */
export function openGanttRowMenu(
	plugin: IPluginContext,
	task: GanttChartTask,
	anchor: HTMLElement,
	details: string[],
	onCreated: (task: GCTask) => void,
	locate?: () => void
): void {
	const { app, settings } = plugin;
	const source = task.sourceTask;
	const formats = settings.enabledTaskFormats;
	const menu = new Menu();
	if (locate && !task.noBarReason) menu.addItem(item => item.setTitle(i18n.t('gantt.locate')).setIcon('locate').onClick(locate));
	menu.addItem(item => item.setTitle(i18n.t('gantt.schedule')).setIcon('calendar-clock').onClick(() => showSchedule(details)));
	if (source) {
		const jump = (target: GCTask) => openFileInExistingLeaf(app, target.filePath, target.lineNumber);
		menu.addSeparator();
		menu.addItem(item => item.setTitle(i18n.t('taskHierarchy.openSource')).setIcon('file-text').onClick(() => jump(source)));
		if (!task.isVirtual && source.filePath && source.lineNumber > 0) {
			const edit = (focusParent: boolean) => openEditTaskModal(app, source, formats, () => {}, true, plugin, focusParent);
			menu.addItem(item => item.setTitle(i18n.t('contextMenu.editTask')).setIcon('pencil').onClick(() => edit(false)));
			if (settings.enableTaskHierarchy) {
				const parent = task.parentTask;
				if (parent) menu.addItem(item => item.setTitle(i18n.t('taskHierarchy.openParent')).setIcon('file-up').onClick(() => jump(parent)));
				for (const action of hierarchyActions({ plugin, task: source, onCreated, refresh: () => {} })) {
					menu.addItem(item => item.setTitle(action.title).setIcon(action.icon).onClick(action.onClick));
				}
			}
		}
	}
	const rect = anchor.getBoundingClientRect();
	menu.onHide(() => anchor.focus({ preventScroll: true }));
	menu.showAtPosition({ x: rect.left, y: rect.bottom }, anchor.ownerDocument);
}
