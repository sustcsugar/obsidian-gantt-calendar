import { membership, projectName } from '../../projects/model';
import { useViewProjects } from '../../projects/Scope';
import { Button } from '../components/Controls';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { isChineseLanguage } from '../../i18n/i18n';
import type { GCTask } from '../../types';
import { ganttCollapseKey } from '../../gantt/adapters/hierarchyOrder';
import { getAncestorChain, getParentNode, getTaskKey } from '../../tasks/hierarchy/taskHierarchy';
import { searchGantt } from '../modals/HierarchyActions';
import { openGanttRowMenu } from '../../gantt/ganttRowMenu';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { sortTasks } from '../../tasks/taskSorter';
import { GanttClasses, ToolbarClasses, ViewClasses } from '../../utils/bem';
import { Logger } from '../../utils/logger';
import { generateVirtualInstances } from '../../tasks/virtualTaskGenerator';
import {
	GanttChartAdapter,
	TaskUpdateHandler,
	TaskDataAdapter,
	type GanttChartConfig,
	type GanttChartTask,
	TimeGranularity,
} from '../../gantt';
import { i18n } from '../../i18n/i18n';
import { usePlugin, useApp } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';

const GANTT_CONFIG: GanttChartConfig = {
	view_mode: 'week',
	granularity: TimeGranularity.DAY,
	language: isChineseLanguage() ? 'zh' : 'en',
	header_height: 50,
	column_width: 40,
	step: 24,
	bar_height: 24,
	bar_corner_radius: 4,
	arrow_curve: 5,
	padding: 18,
	date_format: 'YYYY-MM-DD',
};

export function GanttView({useStore=useCalendarStore}:{useStore?:typeof useCalendarStore}={}): JSX.Element {
	const plugin = usePlugin();
	const app = useApp();
	const pool = useStore((s) => s.tasks);
	const {visible: tasks, control, active, index} = useViewProjects(plugin, pool);
	const hierarchyIndex = useStore((s) => s.hierarchy);
	const collapsedTids = useStore((s) => s.ganttCollapsedTids);
	const sessionCollapsed = useStore((s) => s.ganttSessionCollapsed);
	const toggleCollapsed = useStore((s) => s.toggleGanttCollapsed);
	const filter = useStore((s) => selectViewFilter(s, 'gantt'));
	const ganttScroll = useStore((s) => s.ganttScroll);
	const lastScroll = useRef(ganttScroll?.seq);
	const hierarchyEnabled = plugin.settings.enableTaskHierarchy;
	const hierarchy = hierarchyEnabled ? hierarchyIndex : null;

	const startField = plugin.settings.ganttStartField;
	const endField = plugin.settings.ganttEndField;

	const containerRef = useRef<HTMLDivElement | null>(null);
	const engineRef = useRef<GanttChartAdapter | null>(null);
	const emptyRef = useRef<HTMLDivElement | null>(null);
	const [revealTarget, setRevealTarget] = useState<GCTask | null>(null);
	const lastGanttRef = useRef<GanttChartTask[]>([]);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);

	const handler = useMemo(() => new TaskUpdateHandler(app, plugin), [app, plugin]);

	const filteredTasks = useMemo(() => {
		const withAssigned = TaskDataAdapter.applyFilters(
			tasks,
			filter.status,
			filter.tag.selectedTags,
			filter.tag.operator,
			hierarchy
		);
		return sortTasks(withAssigned, filter.sort);
	}, [tasks, filter, hierarchy]);

	// 重复任务：为甘特图生成虚拟实例
	const tasksWithVirtuals = useMemo(() => {
		const recurringLimit = plugin.settings.recurringTaskDisplayLimit ?? 5;
		const ref = new Date();
		const rangeStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
		const rangeEnd = new Date(ref.getFullYear() + 1, ref.getMonth(), ref.getDate());
		const virtuals = generateVirtualInstances(
			filteredTasks, rangeStart, rangeEnd,
			startField, recurringLimit,
		);
		return [...filteredTasks, ...virtuals];
	}, [filteredTasks, startField, plugin.settings.recurringTaskDisplayLimit]);

	const expandedRows = useMemo(() => {
		// 关闭父子关系开关时回到改造前的平铺行为（可一键回退）
		if (!hierarchy) {
			return TaskDataAdapter.toGanttChartTasks(tasksWithVirtuals, startField, endField);
		}
		return TaskDataAdapter.toGanttChartTasksHierarchical(
			tasksWithVirtuals,
			startField,
			endField,
			hierarchy
		);
	}, [tasksWithVirtuals, startField, endField, hierarchy]);
	const ganttTasks = useMemo(() => hierarchyEnabled
		? TaskDataAdapter.projectExpandedRows(expandedRows, new Set([...collapsedTids, ...sessionCollapsed]))
		: expandedRows, [expandedRows, hierarchyEnabled, collapsedTids, sessionCollapsed]);

	const hasTasks = ganttTasks.length > 0;

	const tasksRef = useRef(filteredTasks);
	tasksRef.current = filteredTasks;
	const ganttTasksRef = useRef(ganttTasks);
	ganttTasksRef.current = ganttTasks;
	const revealTask = useCallback((task: GCTask) => {
		const state = useStore.getState();
		const index = state.hierarchy;
		const parent = getParentNode(index, task);
		if (index && parent) {
			const ancestors = getAncestorChain(index, parent);
			state.expandGanttAncestors(new Set(ancestors.map(ganttCollapseKey)));
		}
		setRevealTarget(task);
	}, [useStore]);

	const config = useMemo<GanttChartConfig>(() => ({
		...GANTT_CONFIG,
		on_click: (task) => handler.handleTaskClick(task),
		on_date_change: (task, start, end) => handler.handleDateChange(task, start, end, startField, endField),
		on_toggle_complete: (task, completed) => handler.handleCompletion(task, completed),
		on_toggle_collapse: hierarchyEnabled ? toggleCollapsed : undefined,
		on_column_width: width => useStore.getState().setGanttColumnWidth(width),
		on_row_menu: (task, anchor, details) => openGanttRowMenu(plugin, task, anchor, details, revealTask,
			() => engineRef.current?.locateTask(task.id)),
	}), [handler, startField, endField, hierarchyEnabled, toggleCollapsed, plugin, revealTask, useStore]);

	const hadTasks = useRef(hasTasks);
	useEffect(() => {
		const wasVisible = hadTasks.current;
		hadTasks.current = hasTasks;
		const el = containerRef.current;
		if (!el || !hasTasks) {
			const root = emptyRef.current;
			if (wasVisible && root && root.ownerDocument.activeElement === root.ownerDocument.body) {
				const toolbar = root.closest('[data-calendar-host]')?.querySelector('.' + ToolbarClasses.block);
				toolbar?.querySelector<HTMLElement>('.' + ToolbarClasses.components.viewSelectorGroup.btnActive)?.focus();
			}
			return;
		}
		const engine = new GanttChartAdapter(el, config, plugin, tasksRef.current, startField, endField);
		engineRef.current = engine;
		const initial = ganttTasksRef.current;
		lastGanttRef.current = initial;
		void engine.init(initial).then(() => {
			if (engineRef.current !== engine) return;
			setErrorMsg(null);
			engine.scrollToToday();
		}).catch((error) => {
			if (engineRef.current !== engine) return;
			Logger.error('GanttView', 'Error initializing gantt:', error);
			setErrorMsg((error as Error).message);
		});
		return () => {
			engineRef.current = null;
			engine.destroy();
		};
	}, [config, plugin, startField, endField, hasTasks]);

	// 由渲染器统一判断变更，避免视图层的字段签名吞掉父引用、提示或定位信息。
	useEffect(() => {
		const engine = engineRef.current;
		if (!engine?.ready || ganttTasks === lastGanttRef.current) return;
		try {
			engine.updateTasks(ganttTasks);
			lastGanttRef.current = ganttTasks;
			setErrorMsg(null);
		} catch (error) {
			Logger.error('GanttView', 'Error updating gantt:', error);
			setErrorMsg((error as Error).message);
		}
	}, [ganttTasks]);

	const target = revealTarget && ganttTasks.find((row) => {
		const source = row.sourceTask;
		if (!source || row.isVirtual) return false;
		if (revealTarget.stableId && source.stableId) return revealTarget.stableId === source.stableId;
		return getTaskKey(source) === getTaskKey(revealTarget) && source.parentTid === revealTarget.parentTid &&
			source.description === revealTarget.description;
	});
	useEffect(() => {
		if (!revealTarget) return;
		if (target && engineRef.current?.ready) {
			if (target.noBarReason) engineRef.current.focusTask(target.id);
			else engineRef.current.locateTask(target.id);
			setRevealTarget(null);
			return;
		}
		const timeout = window.setTimeout(() => setRevealTarget(null), 12000);
		return () => window.clearTimeout(timeout);
	}, [revealTarget, target]);

	const revealNotice = revealTarget && !target && (
		<div role="status" className={GanttClasses.elements.emptyHint}>
			{(active && membership(revealTarget, index) !== active) || !TaskDataAdapter.applyFilters([revealTarget], filter.status, filter.tag.selectedTags, filter.tag.operator, hierarchy).length
				? i18n.t('gantt.createdFiltered') : i18n.t('gantt.createdUnscheduled')}
			<Button type="button" onClick={() => {
				void openFileInExistingLeaf(app, revealTarget.filePath, revealTarget.lineNumber);
				setRevealTarget(null);
			}}>{i18n.t('common.open')}</Button>
		</div>
	);

	useEffect(() => {
		const engine = engineRef.current;
		if (!engine?.ready || !hasTasks || !ganttScroll || lastScroll.current === ganttScroll.seq) return;
		lastScroll.current = ganttScroll.seq;
		switch (ganttScroll.action) {
			case 'search':
				searchGantt(expandedRows.flatMap(row => row.sourceTask && !row.isVirtual && !row.noBarReason
					? [row.sourceTask] : []), revealTask);
				break;
			case 'left': engine.scrollToLeft(); break;
			case 'today': engine.scrollToToday(); break;
			case 'right': engine.scrollToRight(); break;
		}
	}, [ganttScroll, hasTasks, expandedRows, revealTask]);

	const emptyReasons = useMemo(() => {
		const reasons: string[] = [];
		if (active) reasons.push(projectName(index, active));
		if (filter.status.selectedStatuses.length > 0) {
			reasons.push(i18n.t('views.ganttView.currentFilter', { count: filter.status.selectedStatuses.length }));
		}
		if (filter.tag.selectedTags.length > 0) {
			reasons.push(i18n.t('views.ganttView.tagFilter', { tags: filter.tag.selectedTags.join(', ') }));
		}
		if (!startField || !endField) {
			reasons.push(i18n.t('views.ganttView.missingFieldConfig'));
		}
		return reasons;
	}, [filter, startField, endField, active, index]);

	if (!hasTasks) {
		return (
			<div className={`${ViewClasses.block} ${ViewClasses.modifiers.gantt}`}>
				{control}
				<div ref={emptyRef} className={GanttClasses.elements.emptyState}>
					{revealNotice}
					<div className={GanttClasses.elements.emptyIcon}>{'📊'}</div>
					<h3 className={GanttClasses.elements.emptyTitle}>{i18n.t('views.ganttView.emptyTitle')}</h3>
					{emptyReasons.length > 0 ? (
						<p className={GanttClasses.elements.emptyReason}>
							{i18n.t('views.ganttView.possibleReasons')}{emptyReasons.join(', ')}
						</p>
					) : null}
					<p className={GanttClasses.elements.emptyHint}>{i18n.t('views.ganttView.checkDatesHint')}</p>
				</div>
			</div>
		);
	}

	return (
		<div className={`${ViewClasses.block} ${ViewClasses.modifiers.gantt}`}>
			{control}
			{revealNotice}
			{errorMsg ? (
				<div className={GanttClasses.elements.error}>
					{i18n.t('views.ganttView.renderError')}{errorMsg}
				</div>
			) : null}
			<div className={GanttClasses.elements.container}>
				<div ref={containerRef} className={GanttClasses.elements.root} />
			</div>
		</div>
	);
}
