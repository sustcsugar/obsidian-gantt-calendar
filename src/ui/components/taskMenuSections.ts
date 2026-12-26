import { i18n } from '../../i18n/i18n';
import type { MenuItemDef } from '../components/DropdownMenu';
import type { ContextMenuSection } from '../components/ContextMenu';
import { statusIcon } from '../mobile/choiceIcons';

export type TaskPriority = 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'normal';

/** 右键菜单的动作入口（TSK-230）：由 TaskCard 注入，便于定向测试 */
export interface TaskMenuActions {
	edit: () => void;
	createNote: (alias: boolean) => void;
	setPriority: (value: TaskPriority) => void;
	setStatus: (status: 'important' | 'question') => void;
	/** fromDue=true 延期（从已有 dueDate 加天数，缺失以今天起算）；false 设置截止（始终以今天起算） */
	postpone: (days: number, fromDue: boolean) => void;
	cancel: () => void;
	restore: () => void;
	remove: () => void;
}

export interface TaskMenuInput {
	isCancelled: boolean;
	priorities: { value: TaskPriority; label: string; icon?: string }[];
	project: MenuItemDef[];
	hierarchy: MenuItemDef[];
	actions: TaskMenuActions;
}

const sub = (key: string, title: string, icon: string | undefined, children: MenuItemDef[]): MenuItemDef => ({ key, title, icon, children });

/**
 * 首层精简：编辑｜安排日期›｜设置优先级›｜项目›｜层级›｜建笔记›｜标记›｜取消或恢复｜删除。
 * 无「完成」项（完成沿用卡片勾选）。打开与悬停不写入，点击才执行。
 */
export function buildTaskMenuSections(input: TaskMenuInput): ContextMenuSection[] {
	const { actions, isCancelled } = input;
	const days = [1, 3, 7] as const;
	const schedule: MenuItemDef[] = [{ key: 'postpone-head', header: i18n.t('contextMenu.postponeGroup') }];
	for (const d of days) schedule.push({
		key: `postpone-${d}`, title: i18n.t(`contextMenu.postpone.days${d}` as const), icon: 'calendar-clock',
		onClick: () => actions.postpone(d, true),
	});
	schedule.push({ key: 'due-head', header: i18n.t('contextMenu.setDueGroup') });
	for (const d of days) schedule.push({
		key: `due-${d}`, title: d === 1 ? i18n.t('contextMenu.setDueDate.tomorrow') : i18n.t(`contextMenu.setDueDate.days${d}` as const), icon: 'calendar-check',
		onClick: () => actions.postpone(d, false),
	});

	const first: MenuItemDef[] = [
		{ key: 'edit', title: i18n.t('contextMenu.editTask'), icon: 'pencil', onClick: actions.edit },
		sub('schedule', i18n.t('contextMenu.schedule'), 'calendar-plus', schedule),
		sub('priority', i18n.t('taskCard.priority'), 'flag', input.priorities.map(p => ({
			key: `priority-${p.value}`, title: p.label, icon: p.icon, onClick: () => actions.setPriority(p.value),
		}))),
	];
	if (input.project.length) first.push(sub('project', i18n.t('contextMenu.projectGroup'), 'folder', input.project));
	if (input.hierarchy.length) first.push(sub('hierarchy', i18n.t('contextMenu.hierarchyGroup'), 'list-tree', input.hierarchy));

	return [
		{ items: first },
		{ items: [
			sub('createNote', i18n.t('contextMenu.createNoteGroup'), 'file-plus', [
				{ key: 'createNote', title: i18n.t('contextMenu.createNote'), icon: 'file-plus', onClick: () => actions.createNote(false) },
				{ key: 'createNoteAlias', title: i18n.t('contextMenu.createNoteAlias'), icon: 'file-plus', onClick: () => actions.createNote(true) },
			]),
			sub('mark', i18n.t('contextMenu.mark'), 'tag', [
				{ key: 'statusImportant', icon: statusIcon('important'), title: i18n.t('contextMenu.statusImportant'), onClick: () => actions.setStatus('important') },
				{ key: 'statusQuestion', icon: statusIcon('question'), title: i18n.t('contextMenu.statusQuestion'), onClick: () => actions.setStatus('question') },
			]),
		] },
		{ items: [
			{ key: 'cancelRestore', title: isCancelled ? i18n.t('contextMenu.restoreTask') : i18n.t('contextMenu.cancelTask'), icon: isCancelled ? 'rotate-ccw' : 'x',
				onClick: isCancelled ? actions.restore : actions.cancel },
			{ key: 'delete', title: i18n.t('contextMenu.deleteTask'), icon: 'trash', onClick: actions.remove },
		] },
	];
}
