import { Button, TextInput } from '../components/Controls';
import { statusIcon, priorityIcons } from '../mobile/choiceIcons';
import { useEffect, useMemo, useState, type JSX } from 'react';
import type { GCTask, StatusFilterState } from '../../types';
import { DEFAULT_STATUS_FILTER_STATE } from '../../types';
import { SidebarClasses } from '../../utils/bem';
import { buildSidebarConfig } from '../../components/TaskCard';
import { sortTasks } from '../../tasks/taskSorter';
import { DEFAULT_TASK_STATUSES } from '../../tasks/taskStatus';
import { isToday } from '../../dateUtils/dateCompare';
import { isThisWeek } from '../../dateUtils/week';
import { isThisMonth } from '../../dateUtils/dateCompare';
import { i18n } from '../../i18n/i18n';
import { TagTreeFilter } from '../components/TagTreeFilter';
import { usePlugin } from '../pluginContext';
import { useCalendarStore } from '../store/calendarStore';
import { TreeList, useListMode } from '../components/TreeList';
import { TaskCard } from '../components/TaskCard';
import { DropdownMenu, type DropdownMenuSection } from '../components/DropdownMenu';
import { Icon } from '../components/Icon';

type PriorityFilter = 'all' | 'highest' | 'high' | 'medium' | 'normal' | 'low' | 'lowest';
type DateFilter = 'all' | 'today' | 'week' | 'month';
type SortField = 'priority' | 'dueDate' | 'startDate';
type SortOrder = 'asc' | 'desc';

// 文案在模块加载时求值会固化（i18n 尚未初始化或语言已切换）——改为调用时求值
function getPriorities(): Array<{ key: PriorityFilter; label: string }> {
	return [
		{ key: 'all', label: i18n.t('sidebar.taskList.priority.all') },
		{ key: 'highest', label: i18n.t('sidebar.taskList.priority.highest') },
		{ key: 'high', label: i18n.t('sidebar.taskList.priority.high') },
		{ key: 'medium', label: i18n.t('sidebar.taskList.priority.medium') },
		{ key: 'normal', label: i18n.t('sidebar.taskList.priority.normal') },
		{ key: 'low', label: i18n.t('sidebar.taskList.priority.low') },
		{ key: 'lowest', label: i18n.t('sidebar.taskList.priority.lowest') },
	];
}

function getSortOptions(): Array<{ key: SortField; label: string }> {
	return [
		{ key: 'priority', label: i18n.t('sidebar.taskList.sortOptions.byPriority') },
		{ key: 'dueDate', label: i18n.t('sidebar.taskList.sortOptions.byDueDate') },
		{ key: 'startDate', label: i18n.t('sidebar.taskList.sortOptions.byStartDate') },
	];
}

function getDateOptions(): Array<{ key: DateFilter; label: string; icon: string }> {
	return [
		{ key: 'all', label: i18n.t('sidebar.taskList.dateFilterOptions.all'), icon: 'infinity' },
		{ key: 'today', label: i18n.t('sidebar.taskList.dateFilterOptions.today'), icon: 'sun' },
		{ key: 'week', label: i18n.t('sidebar.taskList.dateFilterOptions.thisWeek'), icon: 'calendar-range' },
		{
			key: 'month',
			label: i18n.t('sidebar.taskList.dateFilterOptions.thisMonth'),
			icon: 'calendar-days',
		},
	];
}

function inferStatus(task: GCTask): string {
	if (task.status) return task.status;
	if (task.completed) return 'done';
	if (task.cancelled) return 'canceled';
	return 'todo';
}

function filterTasks(
	tasks: GCTask[],
	statusFilter: StatusFilterState,
	priorityFilter: PriorityFilter,
	selectedTags: string[],
	tagOperator: 'OR' | 'AND',
	dateFilter: DateFilter,
): GCTask[] {
	let result = tasks;

	if (statusFilter.selectedStatuses.length > 0) {
		result = result.filter((t) => statusFilter.selectedStatuses.includes(inferStatus(t)));
	}

	if (priorityFilter !== 'all') {
		result = result.filter((t) => t.priority === priorityFilter);
	}

	if (selectedTags.length > 0) {
		result = result.filter((t) => {
			if (!t.tags || t.tags.length === 0) return false;
			const tagMatches = (selectedTag: string) =>
				t.tags!.some((taskTag) => taskTag === selectedTag || taskTag.startsWith(selectedTag + '/'));
			if (tagOperator === 'OR') {
				return selectedTags.some(tagMatches);
			}
			return selectedTags.every(tagMatches);
		});
	}

	if (dateFilter !== 'all') {
		const matchFn =
			dateFilter === 'today'
				? isToday
				: dateFilter === 'week'
					? (d: Date) => isThisWeek(d)
					: isThisMonth;
		result = result.filter((t) => {
			const dates = [t.dueDate, t.scheduledDate, t.startDate, t.createdDate, t.completionDate];
			return dates.some((d) => d && matchFn(d));
		});
	}

	const showCompleted = statusFilter.selectedStatuses.includes('done');
	const showCanceled = statusFilter.selectedStatuses.includes('canceled');
	if (!showCompleted && !showCanceled) {
		const dateMatchFn =
			dateFilter !== 'all'
				? dateFilter === 'today'
					? isToday
					: dateFilter === 'week'
						? (d: Date) => isThisWeek(d)
						: isThisMonth
				: null;
		result = result.filter((t) => {
			if (!t.completed && !t.cancelled) return true;
			if (!dateMatchFn) return false;
			if (t.completed && t.completionDate && dateMatchFn(t.completionDate)) return true;
			if (t.cancelled && t.cancelledDate && dateMatchFn(t.cancelledDate)) return true;
			return false;
		});
	}

	return result;
}

/**
 * 侧边栏 — 任务列表 Tab（React 版）
 * 搜索、状态/优先级/标签/日期筛选、排序，复用 React TaskCard
 */
export function TaskListPanel({ active = true }: { active?: boolean } = {}): JSX.Element {
	const plugin = usePlugin();
	const tasks = useCalendarStore((s) => s.tasks);

	const [searchQuery, setSearchQuery] = useState('');
	const [debouncedQuery, setDebouncedQuery] = useState('');
	const [statusFilter, setStatusFilter] = useState<StatusFilterState>({ ...DEFAULT_STATUS_FILTER_STATE });
	const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
	const [selectedTags, setSelectedTags] = useState<string[]>([]);
	const [tagOperator, setTagOperator] = useState<'OR' | 'AND' | 'NOT'>('OR');
	const [dateFilter, setDateFilter] = useState<DateFilter>('all');
	const order = useCalendarStore((s) => s.listPrefs.sidebar?.sort);
	const sortBy: SortField = order?.startsWith('priority:')
		? 'priority'
		: order?.startsWith('startDate:')
			? 'startDate'
			: 'dueDate';
	const sortOrder: SortOrder = order?.endsWith(':desc') ? 'desc' : 'asc';
	const saveSort = (field: SortField, direction: SortOrder) =>
		useCalendarStore.getState().updateListPrefs('sidebar', { sort: field + ':' + direction });

	// 搜索防抖
	useEffect(() => {
		const t = window.setTimeout(() => setDebouncedQuery(searchQuery.trim().toLowerCase()), 300);
		return () => window.clearTimeout(t);
	}, [searchQuery]);

	// 标签聚合计数
	const tagCounts = useMemo(() => {
		const counts = new Map<string, number>();
		for (const task of tasks) {
			if (task.tags) {
				for (const tag of task.tags) {
					counts.set(tag, (counts.get(tag) || 0) + 1);
				}
			}
		}
		return counts;
	}, [tasks]);

	// 排序任务
	const sortedTasks = useMemo(() => {
		const result = filterTasks(
			tasks,
			statusFilter,
			priorityFilter,
			selectedTags,
			tagOperator === 'NOT' ? 'AND' : tagOperator,
			dateFilter,
		);

		const field =
			sortBy === 'priority'
				? ('priority' as const)
				: sortBy === 'dueDate'
					? ('dueDate' as const)
					: ('startDate' as const);
		return sortTasks(result, { field, order: sortOrder });
	}, [tasks, statusFilter, priorityFilter, selectedTags, tagOperator, dateFilter, sortBy, sortOrder]);

	const settingsVersion = useCalendarStore((s) => s.settingsVersion);
	const config = useMemo(() => buildSidebarConfig(plugin.settings), [plugin.settings, settingsVersion]);
	const listMode = useListMode('sidebar');

	const hasStatusFilter = statusFilter.selectedStatuses.length > 0;
	const hasTagFilter = selectedTags.length > 0;
	const hasDateFilter = dateFilter !== 'all';

	// 状态筛选菜单
	const statusSections: DropdownMenuSection[] = useMemo(
		() => [
			{
				items: DEFAULT_TASK_STATUSES.map((status) => ({
					key: `status-${status.key}`,
					title: status.name, icon:statusIcon(status.key),
					checked: statusFilter.selectedStatuses.includes(status.key),
					keepOpen: true,
					onClick: () => {
						setStatusFilter((prev) => {
							const selected = prev.selectedStatuses.includes(status.key)
								? prev.selectedStatuses.filter((s) => s !== status.key)
								: [...prev.selectedStatuses, status.key];
							return { selectedStatuses: selected };
						});
					},
				})),
			},
		],
		[statusFilter.selectedStatuses],
	);

	// 优先级筛选菜单
	const prioritySections: DropdownMenuSection[] = useMemo(
		() => [
			{
				items: getPriorities().map((p) => ({
					key: `priority-${p.key}`,
					title: p.label,
					icon: p.key === 'all' ? 'layers' : priorityIcons[p.key],
					checked: priorityFilter === p.key,
					onClick: () => setPriorityFilter(p.key),
				})),
			},
		],
		[priorityFilter],
	);

	// 排序菜单（点击同项切换升降序）
	const sortSections: DropdownMenuSection[] = useMemo(
		() => [
			{
				items: getSortOptions().map((opt) => ({
					key: `sort-${opt.key}`,
					title: opt.label,
					icon:
						sortBy === opt.key
							? sortOrder === 'asc'
								? 'arrow-up'
								: 'arrow-down'
							: 'arrow-up-down',
					checked: sortBy === opt.key,
					onClick: () => {
						if (sortBy === opt.key) {
							saveSort(sortBy, sortOrder === 'asc' ? 'desc' : 'asc');
						} else {
							saveSort(opt.key, 'asc');
						}
					},
				})),
			},
		],
		[sortBy, sortOrder],
	);

	// 日期筛选菜单
	const dateSections: DropdownMenuSection[] = useMemo(
		() => [
			{
				items: getDateOptions().map((opt) => ({
					key: `date-${opt.key}`,
					title: opt.label,
					icon: opt.icon,
					checked: dateFilter === opt.key,
					onClick: () => setDateFilter(opt.key),
				})),
			},
		],
		[dateFilter],
	);

	// 标签筛选菜单内容（共享 TagTreeFilter 组件）

	return (
		<>
			<div className={SidebarClasses.elements.searchInput}>
				<TextInput
					type="text"
					placeholder={i18n.t('sidebar.taskList.searchPlaceholder')}
					value={searchQuery}
					onChange={(e) => setSearchQuery(e.target.value)}
				/>
			</div>

			<div className={SidebarClasses.elements.filterBar}>
				<DropdownMenu
					sections={statusSections}
					align="left"
					className="gc-u-pointer"
					panelStyle={{ width: '160px' }}
				>
					{({ onClick }) => (
						<Button
							className={`clickable-icon${hasStatusFilter ? ' has-active-filter' : ''}`}
							title={i18n.t('sidebar.taskList.filterBar.statusFilter')}
							onClick={onClick}
						>
							<Icon icon="filter" />
						</Button>
					)}
				</DropdownMenu>

				<DropdownMenu sections={prioritySections} align="left" className="gc-u-pointer">
					{({ onClick }) => (
						<Button
							className={`clickable-icon${priorityFilter !== 'all' ? ' has-active-filter' : ''}`}
							title={i18n.t('sidebar.taskList.filterBar.priorityFilter')}
							onClick={onClick}
						>
							<Icon icon="flame" />
						</Button>
					)}
				</DropdownMenu>

				<DropdownMenu
					content={() => (
						<TagTreeFilter
							allTags={Array.from(tagCounts.keys())}
							selectedTags={selectedTags}
							onToggle={(fp) => {
								setSelectedTags((prev) =>
									prev.includes(fp) ? prev.filter((t) => t !== fp) : [...prev, fp],
								);
							}}
							operator={tagOperator}
							onOperatorChange={setTagOperator}
							taskCounts={tagCounts}
						/>
					)}
					align="left"
					className="gc-u-pointer"
					panelStyle={{ width: '220px', maxHeight: '320px', overflowY: 'auto' }}
				>
					{({ onClick }) => (
						<Button
							className={`clickable-icon${hasTagFilter ? ' has-active-filter' : ''}`}
							title={i18n.t('sidebar.taskList.filterBar.tagFilter')}
							onClick={onClick}
						>
							<Icon icon="tags" />
						</Button>
					)}
				</DropdownMenu>

				<DropdownMenu
					sections={sortSections}
					align="left"
					className="gc-u-pointer"
					panelStyle={{ width: '180px' }}
				>
					{({ onClick }) => (
						<Button
							className="clickable-icon"
							title={i18n.t('sidebar.taskList.filterBar.sort')}
							onClick={onClick}
						>
							<Icon icon="arrow-up-down" />
						</Button>
					)}
				</DropdownMenu>

				<DropdownMenu sections={dateSections} align="left" className="gc-u-pointer">
					{({ onClick }) => (
						<Button
							className={`clickable-icon${hasDateFilter ? ' has-active-filter' : ''}`}
							title={i18n.t('sidebar.taskList.filterBar.dateFilter')}
							onClick={onClick}
						>
							<Icon icon="calendar" />
						</Button>
					)}
				</DropdownMenu>

				{listMode.enabled && (
					<Button
						className="clickable-icon"
						title={listMode.label}
						aria-label={listMode.label}
						aria-pressed={listMode.tree}
						onClick={listMode.toggle}
					>
						<Icon icon={listMode.icon} />
					</Button>
				)}
			</div>

			<TreeList
				view="sidebar"
				active={active}
				showModeToggle={false}
				tasks={tasks}
				filtered={sortedTasks}
				query={debouncedQuery}
				className={SidebarClasses.elements.taskList}
				empty={
					<div className={SidebarClasses.elements.emptyState}>
						{debouncedQuery
							? i18n.t('sidebar.taskList.noMatchingTasks')
							: i18n.t('sidebar.taskList.noTasks')}
					</div>
				}
				renderTask={(task, _index, row, meta) => (
					<TaskCard
						task={task}
						config={config}
						progress={row.stats}
						relationWarning={row.warning}
						searchHit={meta.searchHit}
						hiddenCount={row.hidden}
						onRevealHidden={meta.onRevealHidden}
					/>
				)}
			/>
		</>
	);
}
