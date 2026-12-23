import { MemoStrip } from '../components/MemoStrip';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { DayOverview } from './DayOverview';
import { taskKey } from '../utils/taskKey';
import { Button } from '../components/Controls';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react';
import { notifyTask } from '../mobile/feedback';
import type { Component } from 'obsidian';
import type { GCTask } from '../../types';
import { resolveAnchorDateField } from '../../types';
import type { DailyNoteIndex } from '../../utils/dailyNoteSettingsBridge';
import { DayViewClasses, EmbeddedEditorClasses, withModifiers } from '../../utils/bem';
import { DayViewConfig } from '../../components/TaskCard';
import { usePlugin, useApp } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';
import { isPhoneNow, useIsNarrow } from '../utils/platform';
import { applyStatusFilter, applyTagFilter } from '../utils/taskFilters';
import { TaskCard } from '../components/TaskCard';
import { Icon } from '../components/Icon';
import { useDropTarget } from '../utils/useDragAndDrop';
import { useResizeDivider } from '../utils/useResizeDivider';
import { updateTaskProperties } from '../../tasks/taskUpdater';
import { sortTasks } from '../../tasks/taskSorter';
import { generateVirtualInstances } from '../../tasks/virtualTaskGenerator';
import { EmbeddedNoteEditor } from '../../views/EmbeddedNoteEditor';
import { formatMinutes, minutesToPx, buildDayTimelineModel, getTaskInterval, taskTouchesRange } from './week/timelineModel';
import { DayTimelineCanvas } from './week/DayTimelineCanvas';
import { i18n } from '../../i18n/i18n';
import { Logger } from '../../utils/logger';
import { RegularExpressions } from '../../utils/RegularExpressions';
import type { DateFieldType } from '../../settings/types';

/** dataTransfer.taskId（filePath:lineNumber）→ 任务查找 */
function findTaskById(tasks: GCTask[], taskId: string): GCTask | null {
	const [filePath, lineNum] = taskId.split(':');
	const lineNumber = parseInt(lineNum, 10);
	return tasks.find((t) => t.filePath === filePath && t.lineNumber === lineNumber) || null;
}

/**
 * React 日视图
 * 任务区 = 全天区 + 共享单日连续画布（与周视图/侧栏每日时间线同语义）；
 * 保留分屏布局与嵌入式 Daily Note
 */
export function DayView(): JSX.Element {
	const plugin = usePlugin();
	const app = useApp();
	const currentDate = useCalendarStore((s) => s.currentDate);
	const tasks = useCalendarStore((s) => s.tasks);
	const filter = useCalendarStore((s) => selectViewFilter(s, 'day'));
	const refreshTasks = useCalendarStore((s) => s.refreshTasks);
	// 稳定回调：TaskCard 已 memo，内联箭头函数会使 memo 失效
	const handleCardRefresh = useCallback(() => refreshTasks(), [refreshTasks]);

	const enableDailyNote = plugin.settings.enableDailyNote !== false;
	// 手机端与桌面窄窗口都强制上下分屏：这是空间适配，左右分屏在两侧各 ~160px 时不可用
	const isNarrow = useIsNarrow();
	const layout = isPhoneNow() || isNarrow ? 'vertical' : (plugin.settings.dayViewLayout || 'horizontal');
	const startField = plugin.settings.ganttStartField || 'startDate';
	const endField = plugin.settings.ganttEndField || 'dueDate';

	const timelineConfig = useMemo(() => ({
		...DayViewConfig,
		enableDrag: true,
		enableTooltip: true,
		showCheckbox: plugin.settings.dayViewShowCheckbox ?? true,
		showTags: plugin.settings.dayViewShowTags ?? true,
		showPriority: plugin.settings.dayViewShowPriority ?? true,
		showTicktick: plugin.settings.dayViewShowTicktick ?? true,
		variant: 'timeline' as const,
	}), [plugin.settings]);

	const normalized = useMemo(() => {
		const d = new Date(currentDate);
		d.setHours(0, 0, 0, 0);
		return d;
	}, [currentDate]);

	// ===== 任务数据：视图筛选 + 虚拟周期实例（锚定回退链解析）→ 单日连续画布模型 =====
	const { model, availability } = useMemo(() => {
		const instances = generateVirtualInstances(tasks, normalized, normalized, undefined,
			plugin.settings.recurringTaskDisplayLimit ?? 5);
		const dayEnd = new Date(normalized);
		dayEnd.setDate(dayEnd.getDate() + 1);
		const candidates = [...tasks, ...instances].filter(task =>
			!task.cancelled && taskTouchesRange(task, normalized, dayEnd, startField, endField));
		const visible = applyTagFilter(applyStatusFilter(candidates, filter.status), filter.tag);
		const model = buildDayTimelineModel(sortTasks(visible, filter.sort), normalized, startField, endField);
		// Hidden meetings still occupy time when proposing a new slot.
		const availability = visible.length === candidates.length ? model :
			buildDayTimelineModel(candidates, normalized, startField, endField);
		return { model, availability };
	}, [tasks, filter, normalized, startField, endField, plugin.settings.recurringTaskDisplayLimit]);

	const [agenda, setAgenda] = useState(false);
	const [hideJournal, setHideJournal] = useState(false);
	const [jump, setJump] = useState<{ minute: number; date: number }>();
	const timeline = useRef<HTMLDivElement>(null);
	const firstMinute = model.blocks[0]?.seg.startMin ?? 480;
	const jumpTo = (minute: number) => {
		setJump({ minute, date: +normalized });
		setAgenda(false);
	};
	useLayoutEffect(() => {
		if (!timeline.current) return;
		const minute = jump?.date === +normalized ? jump.minute : firstMinute;
		timeline.current.scrollTop = Math.max(0, minutesToPx(minute) - 48);
	}, [normalized, firstMinute, jump, agenda]);

	// 任务全集（拖放源查找）
	const dragLookupTasks = useMemo(() => tasks.filter((t) => !t.cancelled), [tasks]);

	// ===== 全天区拖放：转全天（day 精度） =====
	const handleAllDayDrop = useCallback((taskId: string): void => {
		const task = findTaskById(dragLookupTasks, taskId);
		if (!task) return;
		const interval = getTaskInterval(task, startField, endField);
		const updates: Partial<Record<DateFieldType, Date>> = {};
		let precision: Partial<Record<DateFieldType, 'day' | 'time'>> = {};
		if (interval) {
			updates[startField] = normalized;
			updates[endField] = normalized;
			precision = { [startField]: 'day', [endField]: 'day' };
		} else {
			const anchorField = resolveAnchorDateField(task) ?? endField;
			updates[anchorField] = normalized;
			precision = { [anchorField]: 'day' };
		}
		void (async () => {
			try {
				const taskToUpdate = { ...task, datePrecision: { ...task.datePrecision, ...precision } };
				await updateTaskProperties(app, taskToUpdate, updates, plugin.settings.enabledTaskFormats || []);
				await plugin.taskCache.refreshFile(task.filePath);
			} catch (error) {
				Logger.error('DayView', 'Set all-day failed:', error);
				notifyTask(i18n.t('views.dayView.updateTaskFailed'));
			}
		})();
	}, [dragLookupTasks, normalized, app, plugin, startField, endField]);

	const allDayDropProps = useDropTarget({
		onDrop: (taskId) => handleAllDayDrop(taskId),
		activeClass: 'gc-day-view__allday--drag-over',
	});

	// ===== 分割线拖拽（水平/垂直） =====
	const tasksSectionRef = useRef<HTMLDivElement | null>(null);
	const notesSectionRef = useRef<HTMLDivElement | null>(null);

	const handleDividerMouseDown = useResizeDivider({
		direction: 'horizontal',
		firstRef: tasksSectionRef,
		secondRef: notesSectionRef,
	});

	const handleDividerMouseDownVertical = useResizeDivider({
		direction: 'vertical',
		firstRef: tasksSectionRef,
		secondRef: notesSectionRef,
	});

	// ===== 嵌入式 Daily Note =====
	const notesContentRef = useRef<HTMLDivElement | null>(null);
	const editorRef = useRef<EmbeddedNoteEditor | null>(null);
	const notesTitleRef = useRef<HTMLHeadingElement | null>(null);
	const modeToggleRef = useRef<HTMLButtonElement | null>(null);
	const [editorMode, setEditorMode] = useState<string | null>(null);

	useEffect(() => {
		if (!enableDailyNote) return;
		const container = notesContentRef.current;
		if (!container) return;
		const editor = new EmbeddedNoteEditor(app, container);
		editorRef.current = editor;
		return () => {
			editorRef.current = null;
			void editor.close();
		};
	}, [app, enableDailyNote, layout]);

	useEffect(() => {
		if (!enableDailyNote || !editorRef.current) return;
		let cancelled = false;
		void (async () => {
			const editor = editorRef.current;
			if (!editor) return;
			await editor.openDate(
				new Date(normalized),
				plugin.dailyNoteIndex as DailyNoteIndex,
				plugin.settings,
				plugin.calendarView as unknown as Component
			);
			if (cancelled) return;
			if (notesTitleRef.current) {
				const filePath = editor.getCurrentFilePath();
				const fileName = filePath
					? (filePath.split('/').pop() ?? '').replace(RegularExpressions.markdownFileExtensionRegex, '')
					: '';
				notesTitleRef.current.textContent = fileName || i18n.t('common.dailyNote');
			}
			setEditorMode(editor.getMode());
		})();
		return () => {
			cancelled = true;
		};
	}, [app, plugin, normalized, enableDailyNote, layout]);

	const handleModeToggle = useCallback(() => {
		const editor = editorRef.current;
		if (!editor) return;
		const currentMode = editor.getMode();
		if (currentMode === 'source') {
			editor.switchToPreview();
			setEditorMode('preview');
		} else {
			editor.switchToSource();
			setEditorMode('source');
		}
	}, []);

	useEffect(() => {
		const btnEl = modeToggleRef.current;
		if (!btnEl) return;
		if (editorMode === 'source' || editorMode === null) {
			btnEl.setAttribute('aria-label', i18n.t('views.dayView.switchToPreview'));
		} else {
			btnEl.setAttribute('aria-label', i18n.t('views.dayView.switchToEdit'));
		}
	}, [editorMode]);

	const tasksPanel = (
		<>
			<header data-plan-controls>
				<Button aria-pressed={!agenda} onClick={() => setAgenda(false)}>
					<Icon icon="clock-3"/>{i18n.t('mobile.timeline')}
				</Button>
				<Button data-agenda-mode aria-pressed={agenda} onClick={() => setAgenda(true)}>
					<Icon icon="list-checks"/>{i18n.t('project.list')}
				</Button>
				{enableDailyNote && <Button data-toggle-journal aria-pressed={!hideJournal}
					title={i18n.t('common.dailyNote')} aria-label={i18n.t('common.dailyNote')}
					onClick={() => setHideJournal(!hideJournal)}><Icon icon="notebook-pen"/></Button>}
			</header>
			<div className={DayViewClasses.elements.alldaySection} {...allDayDropProps}>
				<div className={DayViewClasses.elements.alldayLabel}>
					{i18n.t('views.weekView.allDay')} · {model.allday.length}
				</div>
				<div className={DayViewClasses.elements.alldayTasks}>
					{model.allday.map(({ task, timeLabel }) => (
						<div key={taskKey(task)} className={DayViewClasses.elements.alldayItem}>
							<TaskCard task={task} config={timelineConfig} targetDate={normalized} onRefresh={handleCardRefresh}/>
							{timeLabel && <span className={DayViewClasses.elements.alldayTime}>{timeLabel}</span>}
						</div>
					))}
				</div>
			</div>
			{agenda ? <div data-day-agenda>
				{model.blocks.length === 0 && <small>{i18n.t('common.noTasks')}</small>}
				{model.blocks.map(({ block, seg }) => <div key={taskKey(block.task)}>
					<Button onClick={() => jumpTo(seg.startMin)} title={i18n.t('mobile.timeline')}>
						{formatMinutes(seg.startMin)}<small>{formatMinutes(seg.endMin)}</small>
					</Button>
					<TaskCard task={block.task} config={timelineConfig} targetDate={normalized} onRefresh={handleCardRefresh}/>
				</div>)}
			</div> : <div data-day-scroll ref={timeline}>
				<DayTimelineCanvas day={normalized} model={model} config={timelineConfig}
					tasks={dragLookupTasks} refresh={handleCardRefresh}/>
			</div>}
		</>
	);
	const classes = DayViewClasses.elements;
	const horizontal = layout === 'horizontal';
	return (
		<div className="gc-view gc-view--day" data-day-planner>
			<DayOverview day={normalized} model={model} availability={availability} jump={jumpTo} refresh={handleCardRefresh}/>
			<MemoStrip day={formatDate(normalized)}/>
			{enableDailyNote ? <div
				data-journal-hidden={hideJournal}
				className={horizontal ? DayViewClasses.modifiers.horizontal : DayViewClasses.modifiers.vertical}>
				<div ref={tasksSectionRef} className={classes.sectionTasks}>{tasksPanel}</div>
				<div className={horizontal ? classes.divider : classes.dividerVertical}
					onPointerDown={horizontal ? handleDividerMouseDown : handleDividerMouseDownVertical}/>
				<div ref={notesSectionRef} className={classes.sectionNotes}>
					<div className={classes.notesHeader}>
						<Icon icon="notebook-pen"/>
						<h3 ref={notesTitleRef} className={classes.title}>{i18n.t('common.dailyNote')}</h3>
						<Button ref={modeToggleRef} className={EmbeddedEditorClasses.elements.modeToggle}
							aria-label={i18n.t('views.dayView.switchToPreview')} onClick={handleModeToggle}>
							<Icon icon={editorMode === 'source' || editorMode === null ? 'book-open' : 'pencil'}/>
						</Button>
					</div>
					<div ref={notesContentRef} className={classes.notesContent}/>
				</div>
			</div> : <div className={withModifiers(DayViewClasses.block, DayViewClasses.modifiers.tasksOnly)}>
				{tasksPanel}
			</div>}
		</div>
	);
}
