import { createElement } from 'react';
import { ChoiceMenu, type Choice } from '../ui/mobile/MobileChoice';
import { openReactModal } from '../ui/modals/modalHost';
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
	locate?: () => void,
	shortcutBounds?: DOMRect
): void {
	const { app, settings } = plugin;
	const source = task.sourceTask;
	const formats = settings.enabledTaskFormats;
	const options: Choice[] = [];
	const actions: (() => void)[] = [];
	const add = (label: string, icon: string, run: () => void) => {
		options.push({ value: String(actions.length), label, icon });
		actions.push(run);
	};
	if (locate && !task.noBarReason) add(i18n.t('gantt.locate'), 'locate', locate);
	add(i18n.t('gantt.schedule'), 'calendar-clock', () => showSchedule(details));
	if (source) {
		const jump = (target: GCTask) => openFileInExistingLeaf(app, target.filePath, target.lineNumber);
		add(i18n.t('taskHierarchy.openSource'), 'file-text', () => void jump(source));
		if (!task.isVirtual && source.filePath && source.lineNumber > 0) {
			const edit = (focusParent: boolean) => openEditTaskModal(app, source, formats, () => {}, true, plugin, focusParent);
			add(i18n.t('contextMenu.editTask'), 'pencil', () => edit(false));
			if (settings.enableTaskHierarchy) {
				const parent = task.parentTask;
				if (parent) add(i18n.t('taskHierarchy.openParent'), 'file-up', () => void jump(parent));
				for (const action of hierarchyActions({ plugin, task: source, onCreated, refresh: () => {} })) {
					add(action.title, action.icon, action.onClick);
				}
			}
		}
	}
	const close = openReactModal(createElement(ChoiceMenu, {
		kind: 'gantt', compact: true, trigger: anchor, shortcutBounds, label: i18n.t('gantt.schedule'), options,
		onSelect: value => actions[Number(value)](),
		onClose: () => close(),
	}));
}
