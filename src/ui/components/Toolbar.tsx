import { quickMemo } from '../../memo/Composer';
import { availableViews, resolveView } from '../../settings/views';
import { Button } from './Controls';
import { Fragment, useMemo, type JSX, type MouseEvent as ReactMouseEvent } from 'react';
import type { CalendarViewType } from '../../types';
import { ToolbarClasses, CreateTaskButtonClasses } from '../../utils/bem';
import { usePlugin } from '../pluginContext';
import { useCalendarStore } from '../store/calendarStore';
import { i18n } from '../../i18n/i18n';
import { formatDate, getWeekOfDate } from '../../dateUtils/dateUtilsIndex';
import { openCreateTaskModal } from '../modals/TaskFormModal';
import { syncFeishuTasks } from '../../commands/feishuCommands';
import type GanttCalendarPlugin from '../../../main';
import { Icon } from './Icon';
import { DropdownMenu, type DropdownMenuSection } from './DropdownMenu';
import { useIsNarrow } from '../utils/platform';

const VIEW_BUTTONS: Array<{ type: CalendarViewType; icon: string }> = [
	{ type: 'home', icon: 'house' },
	{ type: 'day', icon: 'sun' },
	{ type: 'week', icon: 'layout' },
	{ type: 'month', icon: 'grid' },
	{ type: 'task', icon: 'list-checks' },
	{ type: 'gantt', icon: 'chart-gantt' },
	{ type: 'memo', icon: 'notebook-pen' },
];

// 月缩写走 i18n（模块级常量会在语言切换后固化旧语言）
const MONTH_ABBR = () => i18n.t('common.monthsAbbr') as unknown as string[];

/**
 * React 工具栏
 * 左侧视图切换 | 中间标题 | 右侧：筛选 / 排序 / 导航 / 创建任务 / 设置 / 同步 / 刷新
 */
export function ToolbarBar({targetRef}: {targetRef?: React.Ref<HTMLDivElement>}): JSX.Element {
	const plugin = usePlugin();
	const active = useCalendarStore(s => resolveView(plugin.settings, s.viewType));
	const viewType = active === 'year' ? 'home' : active;
	const currentDate = useCalendarStore((s) => s.currentDate);
	const setViewType = useCalendarStore((s) => s.setViewType);
	const setCurrentDate = useCalendarStore((s) => s.setCurrentDate);
	const setTasks = useCalendarStore((s) => s.setTasks);
	const taskTable = viewType === 'task';
	useCalendarStore(s=>s.settingsVersion);

	const showButtonText = plugin.settings.showViewNavButtonText ?? true;
	const startOnMonday = !!plugin.settings.startOnMonday;

	// ===== 标题 =====
	const titleText = useMemo(() => {
		switch (viewType) {
			case 'memo':
			case 'home': return '';
			case 'month': return MONTH_ABBR()[currentDate.getMonth()];
			case 'week': {
				const week = getWeekOfDate(currentDate, undefined, startOnMonday);
				return `W${week.weekNumber}(${formatDate(week.startDate, 'MM/dd')}-${formatDate(week.endDate, 'MM/dd')})`;
			}
			case 'day': return formatDate(currentDate, 'MM/dd');
			case 'task': return i18n.t('views.taskView.title');
			case 'gantt': return i18n.t('views.ganttView.title');
		}
	}, [viewType, currentDate, startOnMonday]);

	// ===== 导航 =====
	const navigate = (dir: -1 | 1) => {
		const d = new Date(currentDate);
		switch (viewType) {
			case 'month': d.setMonth(d.getMonth() + dir); break;
			case 'week': d.setDate(d.getDate() + 7 * dir); break;
			case 'day': d.setDate(d.getDate() + dir); break;
			default: return;
		}
		setCurrentDate(d);
	};

	const goToday = () => {
		if (viewType === 'task' || viewType === 'gantt') return;
		setCurrentDate(new Date());
	};

	// ===== 刷新 =====
	const handleRefresh = async () => {
		await plugin.taskCache.initialize(
			plugin.settings.globalTaskFilter,
			plugin.settings.enabledTaskFormats
		);
		setTasks(plugin.taskCache.getAllTasks('Toolbar.handleRefresh'));
	};

	// ===== 创建任务 / 设置 / 同步 =====
	const openCreateTask = () => {
		openCreateTaskModal({
			app: plugin.app,
			plugin,
			targetDate: currentDate,
			onSuccess: () => {},
		});
	};

	const openSettings = () => {
		const a = plugin.app as unknown as { setting?: { open(): void; openTabById(id: string): void } };
		a.setting?.open();
		a.setting?.openTabById('gantt-calendar');
	};

	const overflowMenuSections = (): DropdownMenuSection[] => {
		const sections: DropdownMenuSection[] = [];
		// 动作
		sections.push({
			items: [
				{ key: '__settings__', icon: 'settings', title: i18n.t('toolbar.settingsButton.ariaLabel'), onClick: openSettings },
				{ key: '__sync__', icon: 'cloud-download', title: i18n.t('toolbar.syncButton.defaultTitle'), onClick: () => void syncFeishuTasks(plugin as GanttCalendarPlugin) },
				{ key: '__refresh__', icon: 'refresh-cw', title: i18n.t('toolbar.refresh.refreshTask'), onClick: () => void handleRefresh() },
			],
		});
		return sections;
	};

	// ===== 渲染 =====
	const isCalendar = viewType === 'month' || viewType === 'week' || viewType === 'day';
	const requestGanttScroll = useCalendarStore((s) => s.requestGanttScroll);
	// 空间适配：窄窗口即收纳（桌面窄分栏同样受益），非视图形态判定
	const isPhone = useIsNarrow();

	return (
		<div className={ToolbarClasses.block} data-task-table-tools={taskTable || undefined} data-project-tools={targetRef && (isCalendar || viewType === 'gantt' || viewType === 'home' || viewType === 'task') || undefined}>
			<div className={ToolbarClasses.elements.left}>
				<div className={`${ToolbarClasses.components.viewSelectorGroup.group}${showButtonText ? '' : ` ${ToolbarClasses.components.viewSelectorGroup.iconOnly}`}`}>
					{VIEW_BUTTONS.filter(btn => availableViews(plugin.settings).some(view => view === btn.type)).map((btn) => (
						<Button
							key={btn.type}
							data-view={btn.type}
							aria-pressed={viewType === btn.type}
							className={`${ToolbarClasses.components.viewSelectorGroup.btn}${viewType === btn.type ? ` ${ToolbarClasses.components.viewSelectorGroup.btnActive}` : ''}`}
							aria-label={i18n.t(`toolbar.leftButtons.${btn.type}.ariaLabel`)}
							onClick={() => setViewType(btn.type)}
						>
							<Icon icon={btn.icon} className={ToolbarClasses.components.viewSelectorGroup.icon} />
							{showButtonText ? (
								<span className={ToolbarClasses.components.viewSelectorGroup.label}>
									{i18n.t(`toolbar.leftButtons.${btn.type}.label`)}
								</span>
							) : null}
						</Button>
					))}
				</div>
			</div>

			<div className={ToolbarClasses.elements.center}>
				<span className={ToolbarClasses.components.titleDisplay}>{titleText}</span>
			</div>

			<div className={ToolbarClasses.elements.right}>
				<div ref={targetRef} data-view-tools />
				{/* Drop open dropdowns with their view, keeping the portal target and navigation stable. */}
				<Fragment key={active}>
				{isCalendar && (
					<>
						<div className={ToolbarClasses.components.navButtons.group}>
							<ToolbarBtn
								icon="chevron-left"
								label={i18n.t('toolbar.nav.previous')}
								onClick={(e) => navigate(-1)}
							/>
							<ToolbarBtn
								text={i18n.t('toolbar.nav.today')}
								label={i18n.t('toolbar.nav.goToday')}
								onClick={goToday}
							/>
							<ToolbarBtn
								icon="chevron-right"
								label={i18n.t('toolbar.nav.next')}
								onClick={() => navigate(1)}
							/>
						</div>
					</>
				)}

				{viewType === 'gantt' && (
					<>
						<div className={ToolbarClasses.components.navButtons.group}>
							<ToolbarBtn
								icon="chevrons-left"
								label={i18n.t('toolbar.ganttScroll.scrollLeft')}
								onClick={() => requestGanttScroll('left')}
							/>
							<ToolbarBtn
								text={i18n.t('toolbar.nav.today')}
								label={i18n.t('toolbar.ganttScroll.goToday')}
								onClick={() => requestGanttScroll('today')}
							/>
							<ToolbarBtn
								icon="chevrons-right"
								label={i18n.t('toolbar.ganttScroll.scrollRight')}
								onClick={() => requestGanttScroll('right')}
							/>
							<ToolbarBtn icon="search" label={i18n.t('gantt.search')} onClick={() => requestGanttScroll('search')} />
						</div>
					</>
				)}

				<div className={ToolbarClasses.priority.priority3}>
					<div className={ToolbarClasses.components.navButtons.group}>
						<ToolbarBtn
							icon="plus"
							label={viewType==='memo'?i18n.t('toolbar.leftButtons.memo.label'):i18n.t('toolbar.createTask.ariaLabel')}
							onClick={viewType==='memo'?()=>quickMemo(plugin):openCreateTask}
							extra={`${CreateTaskButtonClasses.block} ${CreateTaskButtonClasses.modifiers.toolbar}`}
						/>
					</div>
				</div>

					{!isPhone && (
						<>
							<div className={ToolbarClasses.components.navButtons.group}>
								<ToolbarBtn
									icon="settings"
									label={i18n.t('toolbar.settingsButton.ariaLabel')}
									onClick={openSettings}
								/>
							</div>

							<div className={ToolbarClasses.components.navButtons.group}>
								<ToolbarBtn
									icon="cloud-download"
									label={i18n.t('toolbar.syncButton.defaultTitle')}
									onClick={() => {
										void syncFeishuTasks(plugin as GanttCalendarPlugin);
									}}
								/>
							</div>

							<div className={ToolbarClasses.components.navButtons.group}>
								<ToolbarBtn
									icon="refresh-cw"
									label={i18n.t('toolbar.refresh.refreshTask')}
									onClick={() => void handleRefresh()}
								/>
							</div>
						</>
					)}

					{isPhone && (
						<div className={ToolbarClasses.components.navButtons.group}>
							<DropdownMenu sections={overflowMenuSections()} align="right">
								{({ onClick, 'aria-expanded': expanded }) => (
									<ToolbarBtn icon="more-horizontal" label={i18n.t('toolbar.more.ariaLabel')} ariaExpanded={expanded} onClick={onClick} />
								)}
							</DropdownMenu>
						</div>
					)}
				</Fragment>
				</div>
			</div>
		);
	}

interface ToolbarBtnProps {
	icon?: string;
	text?: string;
	label: string;
	ariaExpanded?: boolean;
	onClick: (e: ReactMouseEvent, anchor: HTMLElement) => void;
	extra?: string;
}

function ToolbarBtn({ icon, text, label, ariaExpanded, onClick, extra }: ToolbarBtnProps): JSX.Element {
	return (
		<Button
			className={`${ToolbarClasses.components.navButtons.btn}${extra ? ` ${extra}` : ''}`}
			aria-label={label}
			aria-expanded={ariaExpanded}
			onClick={(e) => onClick(e, e.currentTarget)}
		>
			{icon ? <Icon icon={icon} /> : text}
		</Button>
	);
}
