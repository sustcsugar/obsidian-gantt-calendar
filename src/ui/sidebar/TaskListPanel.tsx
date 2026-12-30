import { useViewQuery } from '../views/viewQuery';
import { QueryToolbar } from '../views/taskTable/query/TaskQueryToolbar';
import { Button, TextInput } from '../components/Controls';
import { useEffect, useMemo, useState, type JSX } from 'react';
import { SidebarClasses } from '../../utils/bem';
import { buildSidebarConfig } from '../../components/TaskCard';
import { i18n } from '../../i18n/i18n';
import { usePlugin } from '../pluginContext';
import { useCalendarStore } from '../store/calendarStore';
import { TreeList, useListMode } from '../components/TreeList';
import { TaskCard } from '../components/TaskCard';
import { Icon } from '../components/Icon';
/**
 * 侧边栏 — 任务列表 Tab（React 版）
 * 搜索、状态/优先级/标签/日期筛选、排序，复用 React TaskCard
 */
export function TaskListPanel({ active = true }: { active?: boolean } = {}): JSX.Element {
	const plugin = usePlugin();
	const tasks = useCalendarStore((s) => s.tasks);

	const [searchQuery, setSearchQuery] = useState('');
	const [debouncedQuery, setDebouncedQuery] = useState('');
	const {rows:sortedTasks,controls}=useViewQuery('sidebar',tasks);

	// 搜索防抖
	useEffect(() => {
		const t = window.setTimeout(() => setDebouncedQuery(searchQuery.trim().toLowerCase()), 300);
		return () => window.clearTimeout(t);
	}, [searchQuery]);

	const settingsVersion = useCalendarStore((s) => s.settingsVersion);
	const config = useMemo(() => buildSidebarConfig(plugin.settings), [plugin.settings, settingsVersion]);
	const listMode = useListMode('sidebar');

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
				<QueryToolbar query={controls}/>
				{listMode.enabled && (
					<Button
						className="clickable-icon"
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
