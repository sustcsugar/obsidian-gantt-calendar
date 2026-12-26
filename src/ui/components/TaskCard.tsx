import { Button, TextInput } from './Controls';
import { getPriorityOptions, priorityIcons, statusIcon, mobileDateFields } from '../mobile/choiceIcons';
import { ProjectBadge, useProjectIndex } from '../../projects/Scope';
import { projectActions } from '../../projects/actions';
import { memo, useMemo, type CSSProperties, type JSX } from 'react';
import type { GCTask } from '../../types';
import { resolveAnchorDateField } from '../../types';
import type { TaskCardConfig } from '../../components/TaskCard/TaskCardConfig';
import { TaskCardClasses, TimeBadgeClasses } from '../../utils/bem';
import { isVirtualTask, getVirtualMetadata } from '../../tasks/virtualTaskGenerator';
import { taskPaletteStyle } from '../taskPalette';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { toISOStringLocal } from '../../dateUtils/timezone';
import { usePlugin, useApp } from '../pluginContext';
import { DescriptionWithLinks } from './DescriptionWithLinks';
import { TagPillSpan } from './TagPillSpan';
import { ContextMenuTrigger, type ContextMenuSection } from './ContextMenu';
import { useTaskTooltip } from './TooltipProvider';
import { useDragSource } from '../utils/useDragAndDrop';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { isTouchNow } from '../utils/platform';
import { updateTaskCompletion } from '../../tasks/taskUpdater';
import { completeRecurringTask } from '../../tasks/recurringTaskCompleter';
import { settleCompletedTask } from '../../tasks/completionSettlement';
import { openEditTaskModal } from '../modals/TaskFormModal';
import { createNoteFromTask } from '../../contextMenu/commands/createNoteFromTask';
import { createNoteFromTaskAlias } from '../../contextMenu/commands/createNoteFromTaskAlias';
import { postponeTask } from '../../contextMenu/commands/postponeTask';
import { cancelTask } from '../../contextMenu/commands/cancelTask';
import { restoreTask } from '../../contextMenu/commands/restoreTask';
import { deleteTask } from '../../contextMenu/commands/deleteTask';
import { setTaskStatus } from '../../contextMenu/commands/setTaskStatus';
import { setTaskPriority } from '../../contextMenu/commands/setPriority';
import { Icon } from './Icon';
import { hierarchyActions } from '../modals/HierarchyActions';
import { i18n } from '../../i18n/i18n';
import { Logger } from '../../utils/logger';

export interface ReactTaskCardProps {
	task: GCTask;
	config: TaskCardConfig;
	targetDate?: Date;
	onClick?: (task: GCTask) => void;
	onRefresh?: () => void;
	/** 容器自管触屏长按手势时，禁用卡片内置长按菜单（如时间画布拖动） */
	disableLongPressMenu?: boolean;
	/** 父任务的分支进度（已完成叶子/叶子总数），显示在描述之后；传入缓存对象以保持 memo 有效 */
	progress?: { leafDone: number; leafTotal: number };
	/** 父子关系异常（孤儿、循环、重复 ID 等），不受普通警告开关隐藏 */
	relationWarning?: boolean;
	/** 描述或标签中的搜索命中片段 */
	searchHit?: string;
	/** 当前分支被折叠或筛掉的隐藏子项数 */
	hiddenCount?: number;
	/** 点击隐藏项提示时展开分支 */
	onRevealHidden?: () => void;
}


const PRIORITY_CLASSES: Record<string, string> = {
	highest: 'priority-highest',
	high: 'priority-high',
	medium: 'priority-medium',
	low: 'priority-low',
	lowest: 'priority-lowest',
};

function formatDateForDisplay(date: Date, precision?: 'day' | 'time'): string {
	if (precision === 'time') {
		return formatDate(date, 'yyyy-MM-dd HH:mm');
	}
	return formatDate(date, 'yyyy-MM-dd');
}

/**
 * React 任务卡片组件
 * 输出与原 TaskCardComponent 完全一致的 DOM 结构与 BEM 类名
 */
// memo：tasks 数组引用每次刷新都会变化，但未变化的任务卡片
//（props 中 task/config/回调均稳定）应跳过重渲染——
// 调用方需用 useCallback 稳定 onRefresh，否则 memo 无效
export const TaskCard = memo(function TaskCard({ task, config, targetDate, onClick, onRefresh, disableLongPressMenu, progress, relationWarning, searchHit, hiddenCount, onRevealHidden }: ReactTaskCardProps): JSX.Element {
	const plugin = usePlugin();
	const app = useApp();
	const virtual = isVirtualTask(task);
	const tooltip = useTaskTooltip();

	// ===== 类名组装 =====
	const classes = useMemo(() => {
		const list = [TaskCardClasses.block];
		const viewKey = `${config.viewModifier}View` as keyof typeof TaskCardClasses.modifiers;
		const mod = TaskCardClasses.modifiers[viewKey];
		if (mod) list.push(mod);
		if (config.variant === 'timeline') list.push(TaskCardClasses.modifiers.timeline);
		if (config.compact) list.push(TaskCardClasses.modifiers.compact);
		if (virtual) list.push(TaskCardClasses.modifiers.virtual);
		else if (task.repeat) list.push(TaskCardClasses.modifiers.recurring);
		list.push(task.completed ? TaskCardClasses.modifiers.completed : TaskCardClasses.modifiers.pending);
		// 有任务状态（含已完成）时添加 task-with-status，激活 CSS 变量卡片着色
		if (task.status) list.push('task-with-status');
		return list;
	}, [config.viewModifier, config.variant, config.compact, virtual, task.repeat, task.completed, task.status]);

	// ===== 状态颜色 =====
	const style = taskPaletteStyle(task.status);

	// ===== 富文本描述 =====
	// 直接依赖实际读取的两个原始值：plugin.settings 是就地修改的同一引用，
	// 若把整个对象放进 memo 依赖，这两项变更后 memo 不会重算（R07 · D7）。
	const globalTaskFilter = plugin.settings.globalTaskFilter;
	const showGlobalFilterInTaskText = plugin.settings.showGlobalFilterInTaskText;
	const description = useMemo(() => {
		if (!config.showDescription) return null;
		const gf = (globalTaskFilter || '').trim();
		const textCls = [TaskCardClasses.elements.text];
		if (config.maxLines) textCls.push(TaskCardClasses.modifiers.textLimited);
		const style: CSSProperties | undefined = config.maxLines
			? ({ ['--max-lines']: String(config.maxLines) } as CSSProperties)
			: undefined;
		return (
			<div className={textCls.join(' ')} style={style}>
				{showGlobalFilterInTaskText && gf ? `${gf} ` : ''}
				<DescriptionWithLinks text={task.description} app={app} />
			</div>
		);
	}, [config.showDescription, config.maxLines, globalTaskFilter, showGlobalFilterInTaskText, task.description, app]);

	// ===== 右键菜单（声明式 sections，复用 contextMenu 命令模块） =====
	const projectIndex=useProjectIndex(plugin.projects);
	const menuSections = useMemo<ContextMenuSection[]>(() => {
		if (virtual) return [];
		const enabledFormats = plugin.settings.enabledTaskFormats || ['tasks'];
		const taskNotePath = plugin.settings.taskNotePath || 'Tasks';
		const refresh = onRefresh || (() => {});
		const isCancelled = task.cancelled === true;

		const priorities = getPriorityOptions();
		const postponeOptions = [
			{ days: 1, label: i18n.t('contextMenu.postpone.days1') },
			{ days: 3, label: i18n.t('contextMenu.postpone.days3') },
			{ days: 7, label: i18n.t('contextMenu.postpone.days7') },
		];
		const setDueDateOptions = [
			{ days: 1, label: i18n.t('contextMenu.setDueDate.tomorrow') },
			{ days: 3, label: i18n.t('contextMenu.setDueDate.days3') },
			{ days: 7, label: i18n.t('contextMenu.setDueDate.days7') },
		];

		return [
			{
				items: [
					{
						key: 'edit',
						title: i18n.t('contextMenu.editTask'),
						icon: 'pencil',
						onClick: () => {
							openEditTaskModal(app, task, enabledFormats, refresh, true, plugin);
						},
					},
					...projectActions(plugin,task),
					...hierarchyActions({ plugin, task, targetDate, refresh }),
				],
			},
			{
				items: [
					{
						key: 'createNote',
						title: i18n.t('contextMenu.createNote'),
						icon: 'file-plus',
						onClick: () => {
							void createNoteFromTask(app, task, taskNotePath, enabledFormats);
						},
					},
					{
						key: 'createNoteAlias',
						title: i18n.t('contextMenu.createNoteAlias'),
						icon: 'file-plus',
						onClick: () => {
							void createNoteFromTaskAlias(app, task, taskNotePath, enabledFormats);
						},
					},
				],
			},
			{
				items: priorities.map((p) => ({
					key: `priority-${p.value}`,
					title: p.label, icon:p.icon,
					onClick: () => {
						void setTaskPriority(app, task, p.value, enabledFormats, refresh);
					},
				})),
			},
			{
				items: [
					{
						key: 'statusImportant', icon:statusIcon('important'),
						title: i18n.t('contextMenu.statusImportant'),
						onClick: () => {
							void setTaskStatus(app, task, 'important', enabledFormats, refresh);
						},
					},
					{
						key: 'statusQuestion', icon:statusIcon('question'),
						title: i18n.t('contextMenu.statusQuestion'),
						onClick: () => {
							void setTaskStatus(app, task, 'question', enabledFormats, refresh);
						},
					},
				],
			},
			{
				items: [
					...postponeOptions.map((o) => ({
						key: `postpone-${o.days}`,
						title: o.label,
						icon: 'calendar-clock',
						onClick: () => {
							void postponeTask(app, task, o.days, enabledFormats, refresh, false);
						},
					})),
					...setDueDateOptions.map((o) => ({
						key: `due-${o.days}`,
						title: o.label,
						icon: 'calendar-check',
						onClick: () => {
							void postponeTask(app, task, o.days, enabledFormats, refresh, true);
						},
					})),
				],
			},
			{
				items: [
					{
						key: 'cancelRestore',
						title: isCancelled ? i18n.t('contextMenu.restoreTask') : i18n.t('contextMenu.cancelTask'),
						icon: isCancelled ? 'rotate-ccw' : 'x',
						onClick: () => {
							if (isCancelled) {
								void restoreTask(app, task, enabledFormats, refresh);
							} else {
								void cancelTask(app, task, enabledFormats, refresh);
							}
						},
					},
					{
						key: 'delete',
						title: i18n.t('contextMenu.deleteTask'),
						icon: 'trash',
						onClick: () => {
							void deleteTask(app, task, refresh);
						},
					},
				],
			},
		];
	}, [task, app, plugin, projectIndex, targetDate, plugin.settings.enableTaskHierarchy, plugin.settings.enabledTaskFormats, plugin.settings.taskNotePath, virtual, onRefresh]);

	// ===== 拖拽（useDragSource 封装） =====
	const dragProps = useDragSource({
		taskId: `${task.filePath}:${task.lineNumber}`,
		enabled: !!config.enableDrag && !virtual,
		onDragStart: () => tooltip.cancel(),
	});

	// ===== 交互事件 =====
	// 点击行为由设置决定（跳转源文件 / 编辑面板）；重复任务虚拟实例一律跳回源任务，
	// 因为编辑面板需要真实行号定位
	const handleClick = () => {
		if (virtual) {
			void (async () => {
				const meta = getVirtualMetadata(task);
				if (meta?.sourceTaskId) {
					const [filePath, lineStr] = meta.sourceTaskId.split(':');
					await openFileInExistingLeaf(app, filePath, parseInt(lineStr));
				}
				onClick?.(task);
			})();
			return;
		}
		if (!config.clickable) return;
		if (plugin.settings.taskCardClickAction === 'editModal') {
			// 与右键菜单「编辑任务」同一入口，保证编辑态一致
			openEditTaskModal(app, task, plugin.settings.enabledTaskFormats || ['tasks'], onRefresh || (() => {}), true, plugin);
			onClick?.(task);
			return;
		}
		void (async () => {
			await openFileInExistingLeaf(app, task.filePath, task.lineNumber);
			onClick?.(task);
		})();
	};

	const handleCheckboxChange = (checked: boolean) => {
		void (async () => {
			try {
				// 写回返回文件里实际写入的那一行（锁内最新），结算必须用它而不是渲染时捕获的 task：
				// 文件可能已被改成另一件事而卡片尚未重渲染（复审 v4 F-1，R07-03「完成其他任务不误结束」）
				let saved: GCTask | undefined;
				if (checked && task.repeat && !virtual) {
					// 重复任务完成：写入锚定字段（回退链，无锚点写截止日）
					const dateField = resolveAnchorDateField(task) ?? 'dueDate';
					saved = await completeRecurringTask(app, task, plugin.settings.enabledTaskFormats, dateField);
				} else if (!virtual) {
					saved = await updateTaskCompletion(app, task, checked, plugin.settings.enabledTaskFormats);
				}
				// 写回成功后结算关联专注会话（R07-03）：从卡片完成也走到同一个结算点，
				// 与待处理面板、专注卡片的完成入口等价；取消完成不结算；用写回返回的任务结算。
				if (checked && saved && !virtual) settleCompletedTask(saved);
				// 写回完成后立即刷新 Repository 缓存并推送最新数据到视图，
				// 跳过文件修改事件的 50+75ms 防抖回流（与拖拽修复同模式）
				await plugin.taskCache.refreshFile(task.filePath);
				const { useCalendarStore } = await import('../store/calendarStore');
				useCalendarStore.getState().notifyTasksUpdated(
					plugin.taskCache.getAllTasks('TaskCard.handleCheckboxChange'), task.filePath
				);
				// 不再调 onRefresh：上面这次 notify 已经带新数据，回调只会再 bump
				// updateSeq 让整视图按同一份数据重渲一次（写回后多渲染的主因之一）。
			} catch (error) {
				Logger.error('TaskCard', 'Error updating task:', error);
			}
		})();
	};

	// ===== 子元素 =====
	const visibleMetadata=task.metadataFields?.filter(f=>f.key!=='gc-project');
	const metadataBlock = visibleMetadata && visibleMetadata.length > 0 ? (
		<div className={TaskCardClasses.elements.metadata}>
			{visibleMetadata.map((f, idx) => (
				<div key={idx} className={TaskCardClasses.elements.metadataItem}>
					<span className={TaskCardClasses.elements.metadataKey}>{f.key}:</span>
					<span className={TaskCardClasses.elements.metadataValue}>{f.value || i18n.t('common.empty')}</span>
				</div>
			))}
		</div>
	) : null;

	const timeBadges = (() => {
		if (!config.showTimes || !config.timeFields) return null;
		const tc = config.timeFields;
		if (!tc.showCreated && !tc.showStart && !tc.showScheduled && !tc.showDue && !tc.showCancelled && !tc.showCompletion) {
			return null;
		}
		const dp = task.datePrecision || {};
		const isOverdue = !!tc.showOverdueIndicator && !!task.dueDate && task.dueDate < new Date() && !task.completed;
		const badges: Array<{ key: keyof typeof dp; label: string; date?: Date; cls: string; overdue?: boolean; show: boolean }> = [
			{ key: 'createdDate', label: i18n.t('taskCard.created'), date: task.createdDate, cls: TimeBadgeClasses.created, show: !!tc.showCreated },
			{ key: 'startDate', label: i18n.t('taskCard.start'), date: task.startDate, cls: TimeBadgeClasses.start, show: !!tc.showStart },
			{ key: 'scheduledDate', label: i18n.t('taskCard.scheduled'), date: task.scheduledDate, cls: TimeBadgeClasses.scheduled, show: !!tc.showScheduled },
			{ key: 'dueDate', label: i18n.t('taskCard.due'), date: task.dueDate, cls: TimeBadgeClasses.due, overdue: isOverdue, show: !!tc.showDue },
			{ key: 'cancelledDate', label: i18n.t('taskCard.cancelled'), date: task.cancelledDate, cls: TimeBadgeClasses.cancelled, show: !!tc.showCancelled },
			{ key: 'completionDate', label: i18n.t('taskCard.done'), date: task.completionDate, cls: TimeBadgeClasses.completion, show: !!tc.showCompletion },
		];
		return (
			<div className={TaskCardClasses.elements.times}>
				{badges.map((b) => {
					if (!b.show || !b.date) return null;
					return (
						<span key={b.key} className={`${TaskCardClasses.elements.timeBadge} ${b.cls}${b.overdue ? ` ${TimeBadgeClasses.overdue}` : ''}`}>
							<Icon icon={mobileDateFields[b.key].icon}/> {b.label}:{formatDateForDisplay(b.date, dp[b.key])}
						</span>
					);
				})}
			</div>
		);
	})();

	const tags = config.showTags && task.tags && task.tags.length > 0 ? (
		<div className={TaskCardClasses.elements.tags}>
			{task.tags.map((t) => (
				<TagPillSpan key={t} label={t} showHash />
			))}
		</div>
	) : null;

	const priority = config.showPriority && task.priority && task.priority !== 'normal' && priorityIcons[task.priority] ? (
		<div className={TaskCardClasses.elements.priority}>
			<span className={`${TaskCardClasses.elements.priorityBadge} ${PRIORITY_CLASSES[task.priority]}`}>
				<Icon icon={priorityIcons[task.priority]} aria-label={i18n.t(`common.priority.${task.priority}`)}/>
			</span>
		</div>
	) : null;

	const fileLocation = config.showFileLocation ? (
		<span className={TaskCardClasses.elements.file}>{`${task.fileName}:${task.lineNumber}`}</span>
	) : null;

	const warning = config.showWarning && task.warning ? (
		<span className={TaskCardClasses.elements.warning} title={task.warning}>
			<Icon icon="alert-triangle" aria-label={task.warning}/>
		</span>
	) : null;

	// 结构关系异常、搜索命中与隐藏子项提示都渲染在卡片内部，不再另起任务下方信息行
	const relationWarningBadge = relationWarning ? (
		<span
			className={TaskCardClasses.elements.relationWarning}
			title={i18n.t('views.listMode.relationWarning')}
		>
			<Icon icon="alert-triangle" aria-label={i18n.t('views.listMode.relationWarning')}/>
		</span>
	) : null;
	const searchHitBadge = searchHit ? (
		<span className={TaskCardClasses.elements.searchHit}>
			<mark>{searchHit}</mark>
		</span>
	) : null;
	const revealHidden = hiddenCount && hiddenCount > 0 && onRevealHidden ? (
		<Button
			type="button"
			className={TaskCardClasses.elements.reveal}
			aria-label={i18n.t('views.listMode.showHidden', { count: hiddenCount })}
			onPointerDown={(e) => e.stopPropagation()}
			onClick={(e) => {
				e.stopPropagation();
				onRevealHidden();
			}}
		>
			+{hiddenCount}
		</Button>
	) : null;
	const hasCardStatus = !!(progress || relationWarningBadge || searchHitBadge || revealHidden);

	// ===== 组装 =====
	const hasQuickActions = menuSections[0]?.items.some(item => item.key === 'chooseParent');
	const cardContent = (
		<div
			className={classes.join(' ')}
			style={style}
			draggable={dragProps.draggable}
			data-task-id={dragProps['data-task-id']}
			data-target-date={config.enableDrag && targetDate ? toISOStringLocal(targetDate) : undefined}
			onClick={(e) => {
				// 点击复选框不触发打开任务文件
				if ((e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type === 'checkbox') {
					return;
				}
				handleClick();
			}}
			onDragStart={dragProps.onDragStart}
			onDragEnd={dragProps.onDragEnd}
			onMouseEnter={(e) => {
				if (config.enableTooltip && !isTouchNow()) {
					tooltip.show(task, e.currentTarget, config.tooltipFollowMouse ? { x: e.clientX, y: e.clientY } : undefined);
				}
			}}
			onMouseLeave={() => tooltip.hide()}
			onContextMenu={() => tooltip.cancel()}
		>
			{config.showCheckbox ? (
				<TextInput
					type="checkbox"
					className={TaskCardClasses.elements.checkbox}
					checked={task.completed}
					onChange={(e) => {
						e.stopPropagation();
						if (virtual) {
							void (async () => {
								const meta = getVirtualMetadata(task);
								if (meta?.sourceTaskId) {
									const [filePath, lineStr] = meta.sourceTaskId.split(':');
									await openFileInExistingLeaf(app, filePath, parseInt(lineStr));
								}
							})();
							return;
						}
						handleCheckboxChange(e.target.checked);
					}}
					onClick={(e) => e.stopPropagation()}
				/>
			) : null}
			{hasCardStatus ? (
				<div className={TaskCardClasses.elements.heading}>
					{description}
					{progress ? (
						<span className={TaskCardClasses.elements.progress} title={i18n.t('views.listMode.progress', { done: progress.leafDone, total: progress.leafTotal })}>
							<progress max={progress.leafTotal} value={progress.leafDone} />
							<span>{progress.leafDone}/{progress.leafTotal}</span>
						</span>
					) : null}
					{relationWarningBadge}
					{searchHitBadge}
					{revealHidden}
				</div>
			) : description}
			{config.showTicktick ? (
				<>
					{task.ticktick ? <div className={TaskCardClasses.elements.ticktick}>{task.ticktick}</div> : null}
					{metadataBlock}
				</>
			) : null}
			{task.repeat ? <span className={TaskCardClasses.elements.repeatIndicator}>🔁</span> : null}
			<ProjectBadge plugin={plugin} task={task}/>
			{tags}
			{priority}
			{timeBadges}
			{fileLocation}
			{warning}
			{hasQuickActions && (disableLongPressMenu || config.viewModifier === 'task' || config.viewModifier === 'sidebar') ? (
				<Button type="button" aria-label={i18n.t('gantt.actions', { name: task.description })}
					className={TaskCardClasses.elements.relationships} aria-haspopup="menu"
					onPointerDown={e => e.stopPropagation()}
					onClick={e => {
						e.stopPropagation();
						const rect = e.currentTarget.getBoundingClientRect();
						e.currentTarget.dispatchEvent(new MouseEvent('contextmenu', {
							bubbles: true, cancelable: true, clientX: rect.left, clientY: rect.bottom,
						}));
					}}>
					<Icon icon="list-tree" />
				</Button>
			) : null}
		</div>
	);

	// 虚拟任务无右键菜单，直接渲染
	if (virtual) return cardContent;

	return (
		<ContextMenuTrigger sections={menuSections} longPressDisabled={disableLongPressMenu}>
			{cardContent}
		</ContextMenuTrigger>
	);
});
