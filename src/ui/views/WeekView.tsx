import { useViewProjects } from '../../projects/Scope';
import { useCallback, useEffect, useMemo, useState, type JSX } from 'react';
import { getWeekOfDate } from '../../dateUtils/dateUtilsIndex';
import { WeekViewConfig } from '../../components/TaskCard';
import { WeekViewClasses } from '../../utils/bem';
import { usePlugin } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';
import { applyStatusFilter, applyTagFilter } from '../utils/taskFilters';
import { sortTasks } from '../../tasks/taskSorter';
import { generateVirtualInstances } from '../../tasks/virtualTaskGenerator';
import { i18n } from '../../i18n/i18n';
import { buildWeekTimelineModel, taskTouchesRange } from './week/timelineModel';
import { WeekTimelineGrid } from './week/WeekTimelineGrid';
import { useIsPhone } from '../utils/platform';

/**
 * React 周视图（常驻时间线模式）
 * 数据编排：周数据 + 筛选/排序 + 虚拟周期实例 → 连续画布模型，渲染交给 WeekTimelineGrid
 */
export function WeekView(): JSX.Element {
	const plugin = usePlugin();
	const currentDate = useCalendarStore((s) => s.currentDate);
	const setCurrentDate = useCalendarStore((s) => s.setCurrentDate);
	const pool = useCalendarStore((s) => s.tasks);
	const {visible: tasks, control} = useViewProjects(plugin, pool);
	const filter = useCalendarStore((s) => selectViewFilter(s, 'week'));
	const updateSeq = useCalendarStore((s) => s.updateSeq);
	const refreshTasks = useCalendarStore((s) => s.refreshTasks);

	const startOnMonday = !!plugin.settings.startOnMonday;
	const ganttStartField = plugin.settings.ganttStartField || 'startDate';
	const ganttEndField = plugin.settings.ganttEndField || 'dueDate';
	const showLunar = !!plugin.settings.showLunar;
	const recurringLimit = plugin.settings.recurringTaskDisplayLimit ?? 5;

	const config = useMemo(() => ({
		...WeekViewConfig,
		enableDrag: true,
		showCheckbox: plugin.settings.weekViewShowCheckbox,
		showTags: plugin.settings.weekViewShowTags,
		showPriority: plugin.settings.weekViewShowPriority,
		showTicktick: plugin.settings.weekViewShowTicktick,
		showProject: plugin.settings.weekViewShowProject ?? true,
	}), [plugin.settings]);
	// 时间块使用紧凑变体，高度由块容器按时长撑开
	const timelineConfig = useMemo(() => ({ ...config, variant: 'timeline' as const }), [config]);

	const weekData = useMemo(() => (
		getWeekOfDate(currentDate, currentDate.getFullYear(), startOnMonday)
	), [currentDate, startOnMonday]);

	const weekStart = useMemo(() => {
		const d = new Date(weekData.days[0].date);
		d.setHours(0, 0, 0, 0);
		return d;
	}, [weekData]);

	const weekEnd = useMemo(() => {
		const d = new Date(weekData.days[6].date);
		d.setHours(0, 0, 0, 0);
		return d;
	}, [weekData]);

	// 全局筛选（先不排序：只有落在本周的候选才需要参与排序与建模）
	const scoped = useMemo(() => (
		applyTagFilter(applyStatusFilter(tasks, filter.status), filter.tag)
	), [tasks, filter]);

	// 预生成整周的虚拟周期实例（锚定回退链解析）
	const virtualInstances = useMemo(() => (
		generateVirtualInstances(scoped, weekStart, weekEnd, undefined, recurringLimit)
	), [scoped, weekStart, weekEnd, recurringLimit]);

	// 本周任务全集（真实 + 虚拟）：先按可见周裁剪，再只对候选排序。
	// 全库 7000 条排序 ≈10ms，裁到窗口内几百条后 ≈0.3ms。
	const combined = useMemo(() => {
		const weekEndExclusive = new Date(weekStart);
		weekEndExclusive.setDate(weekEndExclusive.getDate() + 7);
		const candidates = [...scoped, ...virtualInstances].filter((t) =>
			taskTouchesRange(t, weekStart, weekEndExclusive, ganttStartField, ganttEndField)
		);
		return sortTasks(candidates, filter.sort);
	}, [scoped, virtualInstances, weekStart, filter.sort, ganttStartField, ganttEndField]);

	// 连续画布模型：时间块分段 + lane 布局 + 全天横跨条
	const model = useMemo(() => (
		buildWeekTimelineModel(combined, weekStart, ganttStartField, ganttEndField)
	), [combined, weekStart, ganttStartField, ganttEndField]);

	const handleRefresh = useCallback(() => refreshTasks(), [refreshTasks]);

	const dayNames = i18n.t('views.weekView.weekdays') as unknown as string[];

	// ===== 手机端 3 日滑动窗口：可见日为周内连续窗口，swipe 翻页，跨周边界滚到相邻周 =====
	const isPhone = useIsPhone();
	const visibleCount = isPhone ? 3 : 7;
	const [windowStart, setWindowStart] = useState(0);

	// 切周后窗口定位到今天（若本周含今天）或周首日
	useEffect(() => {
		const todayIdx = weekData.days.findIndex((d) => d.isToday);
		const anchor = todayIdx >= 0 ? todayIdx - 1 : 0;
		setWindowStart(Math.max(0, Math.min(anchor, 7 - visibleCount)));
	}, [weekData, visibleCount]);

	const visibleDayIdxs = useMemo(
		() => Array.from({ length: visibleCount }, (_, i) => Math.min(windowStart + i, 6)),
		[windowStart, visibleCount],
	);

	/** swipe 翻页：窗口内滑动一日，越界滚动到相邻周 */
	const handleSwipe = useCallback((dir: -1 | 1) => {
		const next = windowStart + dir;
		if (next < 0) {
			const d = new Date(weekStart);
			d.setDate(d.getDate() - 7);
			setCurrentDate(d);
			setWindowStart(7 - visibleCount);
			return;
		}
		if (next + visibleCount > 7) {
			const d = new Date(weekStart);
			d.setDate(d.getDate() + 7);
			setCurrentDate(d);
			setWindowStart(0);
			return;
		}
		setWindowStart(next);
	}, [windowStart, visibleCount, weekStart, setCurrentDate]);

	return (
		<div className="gc-view gc-view--week">
			{control}
			<div className={WeekViewClasses.elements.grid}>
				<WeekTimelineGrid
					days={weekData.days}
					dayNames={dayNames}
					weekStart={weekStart}
					model={model}
					tasks={combined}
					config={timelineConfig}
					showLunar={showLunar}
					refreshTasks={handleRefresh}
					updateSeq={updateSeq}
					visibleDayIdxs={visibleDayIdxs}
					onSwipe={isPhone ? handleSwipe : undefined}
				/>
			</div>
		</div>
	);
}
