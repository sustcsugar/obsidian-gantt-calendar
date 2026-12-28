import type { GCTask } from '../../types';
import { IndexingTasks } from '../components/IndexingTasks';
import { MemoView } from '../../memo';
import { usePlugin } from '../pluginContext';
import { availableViews } from '../../settings/views';
import { Button } from '../components/Controls';
import { useState, useSyncExternalStore, type JSX } from 'react';
import { SidebarClasses, withModifiers } from '../../utils/bem';
import { i18n, isChineseLanguage } from '../../i18n/i18n';
import { Icon } from '../components/Icon';
import { TaskListPanel } from './TaskListPanel';
import { DailyTimelinePanel } from './DailyTimelinePanel';
import { CalendarSkeleton } from '../components/CalendarSkeleton';
import { useCalendarStore } from '../store/calendarStore';
import { isMobileWorkspace } from '../utils/platform';
import { MobileWorkspace } from '../mobile/MobileWorkspace';

type SidebarTab = 'memo' | 'taskList' | 'dailyTimeline';

/**
 * 侧边栏 React 外壳：Tab 切换 + 内容区
 * 面板懒挂载（首次进入后保活），通过 display 显隐切换（保留各面板内部状态）
 */
export function SidebarApp(): JSX.Element {
	const { taskCache } = usePlugin();
	const preview = useSyncExternalStore(taskCache?.subscribePreview ?? (() => () => {}), taskCache?.getPreview ?? (() => null));
	if (preview === 'failed') return <div role="alert">{isChineseLanguage() ? '任务索引失败，数据不完整' : 'Task indexing failed. Data is incomplete.'}</div>;
	return isMobileWorkspace() ? <MobileWorkspace sidebar /> : <DesktopSidebar preview={preview} />;
}

function DesktopSidebar({ preview }: { preview: GCTask[] | null }): JSX.Element {
	const {settings} = usePlugin();
	useCalendarStore(s=>s.settingsVersion);
	const memoEnabled = availableViews(settings).includes('memo');
	const [selection, setTab] = useState<SidebarTab>('dailyTimeline');
	const tab = selection === 'memo' && !memoEnabled ? 'dailyTimeline' : selection;
	// 懒挂载 + 首次进入后保活：未打开过的面板不参与渲染与派生计算，
	// 已打开过的保留内部状态（滚动位置/筛选项）。
	// 常驻挂载时隐藏面板每次任务刷新仍会全量 filter+sort+建模型（实测 ~2.6ms/次）。
	const [mountedTabs, setMountedTabs] = useState<Set<SidebarTab>>(() => new Set(['dailyTimeline']));
	const tasksReady = useCalendarStore((s) => s.tasksReady);

	const switchTab = (next: SidebarTab) => {
		if (tab === next) return;
		setTab(next);
		setMountedTabs((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
	};

	return (
		<div className={SidebarClasses.block}>
			<div className={SidebarClasses.elements.tabBar}>
				<div
					className={withModifiers(
						SidebarClasses.elements.tabBtn,
						tab === 'taskList' ? SidebarClasses.elements.tabBtnActive : undefined
					)}
					onClick={() => switchTab('taskList')}
				>
					<Icon icon="list" />
					<span> {i18n.t('sidebar.tabTitles.taskList')}</span>
				</div>
				<div
					className={withModifiers(
						SidebarClasses.elements.tabBtn,
						tab === 'dailyTimeline' ? SidebarClasses.elements.tabBtnActive : undefined
					)}
					onClick={() => switchTab('dailyTimeline')}
				>
					<Icon icon="clock" />
					<span> {i18n.t('sidebar.tabTitles.dailyTimeline')}</span>
				</div>
				{memoEnabled && <Button className={withModifiers(SidebarClasses.elements.tabBtn,
					tab === 'memo' ? SidebarClasses.elements.tabBtnActive : undefined)}
					aria-pressed={tab==='memo'} onClick={()=>switchTab('memo')}>
					<Icon icon="notebook-pen"/>{i18n.t('toolbar.leftButtons.memo.label')}
				</Button>}
			</div>
			<div className={SidebarClasses.elements.content}>
				{/* data-sidebar-panel lets the stylesheet size each wrapper without :has() on its children. */}
				{mountedTabs.has('memo') && memoEnabled && <div data-sidebar-panel="memo" hidden={tab!=='memo'}><MemoView sidebar /></div>}
				{tasksReady ? (
					<>
						{mountedTabs.has('taskList') && (
							<div data-sidebar-panel="taskList" style={{ display: tab === 'taskList' ? undefined : 'none' }}>
								<TaskListPanel active={tab === 'taskList'} />
							</div>
						)}
						{mountedTabs.has('dailyTimeline') && (
							<div data-sidebar-panel="dailyTimeline" style={{ display: tab === 'dailyTimeline' ? undefined : 'none' }}>
								<DailyTimelinePanel />
							</div>
						)}
					</>
				) : tab === 'dailyTimeline' && preview ? (
					<div data-sidebar-panel="dailyTimeline"><IndexingTasks tasks={preview} todayOnly /></div>
				) : (
					<CalendarSkeleton />
				)}
			</div>
		</div>
	);
}
