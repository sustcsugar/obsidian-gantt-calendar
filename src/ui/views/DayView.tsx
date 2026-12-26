import { MemoStrip } from '../components/MemoStrip';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { DayOverview } from './DayOverview';
import { taskKey } from '../utils/taskKey';
import { Button } from '../components/Controls';
import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { notifyTask } from '../mobile/feedback';
import type { Component } from 'obsidian';
import type { GCTask } from '../../types';
import { resolveAnchorDateField } from '../../types';
import type { DailyNoteIndex } from '../../utils/dailyNoteSettingsBridge';
import { DayViewClasses, EmbeddedEditorClasses, withModifiers } from '../../utils/bem';
import { DayViewConfig } from '../../components/TaskCard';
import { usePlugin, useApp } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';
import { useDayDrawerDismiss } from './useDayDrawerDismiss';
import { useDayFollowZoom } from './useDayFollowZoom';
import { useLeafNarrow } from './useLeafNarrow';
import { useViewDocument } from './useViewDocument';
import { isPhoneNow } from '../utils/platform';
import { applyStatusFilter, applyTagFilter } from '../utils/taskFilters';
import { TaskCard } from '../components/TaskCard';
import { Icon } from '../components/Icon';
import { useDropTarget } from '../utils/useDragAndDrop';
import { updateTaskProperties } from '../../tasks/taskUpdater';
import { sortTasks } from '../../tasks/taskSorter';
import { generateVirtualInstances } from '../../tasks/virtualTaskGenerator';
import { EmbeddedNoteEditor } from '../../views/EmbeddedNoteEditor';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { formatMinutes, buildDayTimelineModel, getTaskInterval, taskTouchesRange } from './week/timelineModel';
import { DayTimelineCanvas } from './week/DayTimelineCanvas';
import { resolveDayMode } from './dayMode';
import { dayMinuteOf } from './DayExecutionSelection';
import { listDayExecutionSlots, runDayExecutionEffects, type DayExecutionContext } from './dayExecutionSlots';
import { DayExecutionJournalPanel } from './DayExecutionJournalPanel';
import { getDayExecutionJournal } from './dayExecutionWiring';
import { i18n, isChineseLanguage } from '../../i18n/i18n';
import { Logger } from '../../utils/logger';
import { RegularExpressions } from '../../utils/RegularExpressions';
import type { DateFieldType } from '../../settings/types';

/** 右侧面板的内容：执行区块（子票接入）或日记 */
type PanelContent = 'execution' | 'journal';

/** dataTransfer.taskId（filePath:lineNumber）→ 任务查找 */
function findTaskById(tasks: GCTask[], taskId: string): GCTask | null {
	const [filePath, lineNum] = taskId.split(':');
	const lineNumber = parseInt(lineNum, 10);
	return tasks.find((t) => t.filePath === filePath && t.lineNumber === lineNumber) || null;
}

/**
 * React 日视图（R07 桌面日视图执行工作台）
 *
 * 主区 = 全天区 + 共享单日连续画布（与周视图/侧栏每日时间线同语义），可切日程列表；
 * 右侧执行面板可折叠，折叠后主区扩展；窄 leaf 打开为抽屉。
 * 日记按需打开，是面板的一种内容（TSK-223 接管日记入口）。
 * 当前/下一项/待处理/专注入口由子票通过 dayExecutionSlots 接入，本组件只负责布局与挂载。
 */
export function DayView(): JSX.Element {
	const plugin = usePlugin();
	const app = useApp();
	const currentDate = useCalendarStore((s) => s.currentDate);
	const tasks = useCalendarStore((s) => s.tasks);
	const filter = useCalendarStore((s) => selectViewFilter(s, 'day'));
	const refreshTasks = useCalendarStore((s) => s.refreshTasks);
	// 桌面日视图不再靠重挂载读取新设置（App.tsx 对 day 不用 settingsVersion 作 key，R07 · D5）：
	// 订阅该版本，设置变更时重渲染即可读到最新 plugin.settings。
	const settingsVersion = useCalendarStore((s) => s.settingsVersion);
	// 稳定回调：TaskCard 已 memo，内联箭头函数会使 memo 失效
	const handleCardRefresh = useCallback(() => refreshTasks(), [refreshTasks]);

	const enableDailyNote = plugin.settings.enableDailyNote !== false;
	const zh = isChineseLanguage();
	// 右侧面板是抽屉还是停靠，取决于 leaf 自身的可用空间，而不是窗口宽度（TSK-218 · D1）。
	const viewRef = useRef<HTMLDivElement | null>(null);
	// 视图根当前所属的文档。Obsidian 搬运 leaf 时不重建 React 树也不触发渲染，
	// 所以不能只在渲染期读 ownerDocument：由宿主 layout-change 信号 + 每次渲染后的比对共同追踪，
	// 文档变化即重渲染，下游据此用新窗口重新绑定（D2 / D2-R）。
	const viewDoc = useViewDocument(viewRef, app.workspace);
	const { narrow: leafNarrow, measured: leafMeasured } = useLeafNarrow(viewRef, viewDoc);
	const drawer = isPhoneNow() || leafNarrow;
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
		showProject: plugin.settings.dayViewShowProject ?? true,
		variant: 'timeline' as const,
		// 以 settingsVersion 为依赖：设置对象是就地修改的同一引用，重渲染本身不会让这个 memo 重算
	}), [plugin.settings, settingsVersion]);

	const normalized = useMemo(() => {
		const d = new Date(currentDate);
		d.setHours(0, 0, 0, 0);
		return d;
	}, [currentDate]);
	// R07-08：过去回顾 / 今天执行 / 未来预览。过去和未来不随浏览日期推导新的当前执行项。
	const mode = useMemo(() => resolveDayMode(normalized), [normalized]);
	/**
	 * 当前时间线：与执行面板同一「现在」基准（D-R07-2 残余）。只在选中日为今天（执行模式）时画，
	 * 分钟相对选中日、按系统本地时分（任务时间的解析基准）；选中日已整体过去（≥ 24h）或尚未到来
	 * （< 0）时不画——配置时区的今天与系统日期跨日时与面板的「无当前项」一致。
	 */
	const canvasNowMinute = useCallback((now: Date): number | null => {
		if (mode !== 'execution') return null;
		const minute = dayMinuteOf(normalized, now);
		return minute >= 0 && minute < 24 * 60 ? minute : null;
	}, [normalized, mode]);

	// 任务全集（拖放源查找；不含已取消）
	const dragLookupTasks = useMemo(() => tasks.filter((t) => !t.cancelled), [tasks]);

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
	// R07-01：宽窗默认展开执行面板，折叠后主区扩展；窄 leaf 默认收起，打开为抽屉。
	// 切日期、开关面板、切换到其他视图都不重建专注会话（会话归专注服务持有，TSK-222 接入）。
	const [panelOpen, setPanelOpen] = useState(() => !drawer);
	const [panelContent, setPanelContent] = useState<PanelContent>('execution');
	// 宽度在首次渲染时未知，panelOpen 的初值可能取错：首次测量得知 leaf 为窄时把面板收起一次，
	// 使窄 leaf 默认收起、打开为抽屉。只纠正这一次，不干预用户之后的开合。
	const initialPanelSynced = useRef(false);
	useEffect(() => {
		if (!leafMeasured || initialPanelSynced.current) return;
		initialPanelSynced.current = true;
		if (drawer) setPanelOpen(false);
	}, [leafMeasured, drawer]);
	// 滚动容器用 state 持有：ref 的变化不会触发重渲染，hook 需要在挂载后拿到真实元素
	const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
	const timeline = useCallback((node: HTMLDivElement | null) => setScroller(node), []);
	const tasksSectionRef = useRef<HTMLDivElement | null>(null);
	const panelTriggerRef = useRef<HTMLButtonElement>(null);
	// TSK-219 · R07-06：时间线跟随现在与缩放。hook 是滚动位置与 hourPx 的唯一来源；
	// 今天默认跟随并把「现在」放到可视高度约 35% 处，主动滚动暂停，过去与未来不跟随。
	// 传入 viewDoc：leaf 搬进分离窗口时窗口级监听与计时器随之重新绑定（宿主缺陷 D4）。
	const { hourPx, following, zoomIn, zoomOut, resume, jumpTo: scrollToMinute } =
		useDayFollowZoom({ day: normalized, scroller, doc: viewDoc });
	const jumpTo = useCallback((minute: number) => {
		scrollToMinute(minute);
		setAgenda(false);
	}, [scrollToMinute]);
	// 打开事项详情并定位原事项（文件:行号）。卡片自身的点击动作仍由 taskCardClickAction 设置决定。
	const openItem = useCallback((task: GCTask) => {
		void openFileInExistingLeaf(app, task.filePath, task.lineNumber);
	}, [app]);
	// 收起面板；抽屉内 Esc 关闭时焦点回到触发位置
	const closePanel = useCallback(() => {
		setPanelOpen(false);
		panelTriggerRef.current?.focus({ preventScroll: true });
	}, []);
	// 「执行面板」按钮：已展开且显示日记时直接切回执行（R07-07 三态直达，宿主缺陷 D3）；
	// 已在执行内容时才收起；收起时展开。
	const togglePanel = useCallback(() => {
		if (!panelOpen) {
			setPanelContent('execution');
			setPanelOpen(true);
		} else if (panelContent === 'journal') {
			setPanelContent('execution');
		} else {
			closePanel();
		}
	}, [panelOpen, panelContent, closePanel]);
	// 日记按需打开：已显示日记时收起，否则切到日记并打开
	const toggleJournal = useCallback(() => {
		if (panelContent === 'journal' && panelOpen) closePanel();
		else {
			setPanelContent('journal');
			setPanelOpen(true);
		}
	}, [panelContent, panelOpen, closePanel]);
	// 供子票区块调用的幂等入口：切到指定面板内容并展开
	const openJournal = useCallback(() => {
		if (!enableDailyNote) return;
		setPanelContent('journal');
		setPanelOpen(true);
	}, [enableDailyNote]);
	const openExecution = useCallback(() => {
		setPanelContent('execution');
		setPanelOpen(true);
	}, []);
	// 抽屉的 Esc 关闭与焦点移入（R07-07）；停靠面板不受影响
	useDayDrawerDismiss(drawer && panelOpen, viewDoc, closePanel);

	// ===== 子票扩展接口：把选中日期、模式、模型和定位入口交给已注册区块 =====
	// doc 由 useViewDocument 驱动：区块据此随 leaf 跨窗口重绑自己的窗口级监听，无需各自再订阅宿主事件。
	const executionContext = useMemo<DayExecutionContext>(() => ({
		day: normalized, mode, model, tasks: dragLookupTasks, openItem, jumpTo,
		openJournal, openExecution, refresh: handleCardRefresh,
		doc: viewDoc,
	}), [normalized, mode, model, dragLookupTasks, openItem, jumpTo, openJournal, openExecution, handleCardRefresh, viewDoc]);
	useEffect(() => {
		if (!panelOpen || panelContent !== 'execution') return;
		return runDayExecutionEffects(executionContext);
	}, [panelOpen, panelContent, executionContext]);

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

	// ===== 嵌入式 Daily Note =====
	// 日记是右侧面板的一种内容（R07-07 按需打开）。TSK-218 只保证可达性；
	// 切日期保留草稿、抽屉内日记细节由 TSK-223 接入。
	const journalVisible = enableDailyNote && panelOpen && panelContent === 'journal';
	// 编辑器实例在「执行 ↔ 日记」切换期间保持存活（只隐藏容器），未提交的输入不丢；
	// 面板收起时才销毁（R07-07：切换时保留对应日期的未提交输入）。
	const journalMounted = enableDailyNote && panelOpen;
	const notesContentRef = useRef<HTMLDivElement | null>(null);
	const editorRef = useRef<EmbeddedNoteEditor | null>(null);
	// 共享按日状态（TSK-223）：快速随想区块与日记内容读写同一实例，
	// 切换执行/日记/收起与跨窗口搬运时草稿和按日回顾都留在原日期。
	const journal = getDayExecutionJournal();
	const modeToggleRef = useRef<HTMLButtonElement>(null);
	const [editorMode, setEditorMode] = useState<string | null>(null);
	const [journalName, setJournalName] = useState('');

	useEffect(() => {
		if (!journalMounted) return;
		const container = notesContentRef.current;
		if (!container) return;
		const editor = new EmbeddedNoteEditor(app, container);
		editorRef.current = editor;
		return () => {
			editorRef.current = null;
			void editor.close();
		};
	}, [app, journalMounted]);

	useEffect(() => {
		if (!journalVisible || !editorRef.current) return;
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
			const filePath = editor.getCurrentFilePath();
			setJournalName(filePath
				? (filePath.split('/').pop() ?? '').replace(RegularExpressions.markdownFileExtensionRegex, '')
				: '');
			setEditorMode(editor.getMode());
		})();
		return () => {
			cancelled = true;
		};
	}, [app, plugin, normalized, journalVisible]);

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

	const executionSlots = listDayExecutionSlots();
	const panelTitle = panelContent === 'journal' ? i18n.t('common.dailyNote')
		: mode === 'execution' ? (zh ? '执行面板' : 'Execution panel')
		: mode === 'review' ? (zh ? '日程回顾' : 'Schedule review')
		: (zh ? '日程预览' : 'Schedule preview');

	const tasksPanel = (
		<>
			<header data-plan-controls>
				<Button aria-pressed={!agenda} onClick={() => setAgenda(false)}>
					<Icon icon="clock-3"/>{i18n.t('mobile.timeline')}
				</Button>
				<Button data-agenda-mode aria-pressed={agenda} onClick={() => setAgenda(true)}>
					<Icon icon="list-checks"/>{i18n.t('project.list')}
				</Button>
				{/* R07-06 · TSK-219：缩放与跟随。仅时间线模式显示，与画布共用同一 hourPx。 */}
				{!agenda && <div data-day-zoom role="group" aria-label={zh ? '时间线缩放' : 'Timeline zoom'}>
					<Button data-zoom-out aria-label={zh ? '缩小时间线' : 'Zoom out the timeline'} title={zh ? '缩小时间线' : 'Zoom out the timeline'}
						disabled={hourPx <= 64} onClick={zoomOut}><Icon icon="minus"/></Button>
					<span data-hour-px-label>{hourPx}<small> px/h</small></span>
					<Button data-zoom-in aria-label={zh ? '放大时间线' : 'Zoom in the timeline'} title={zh ? '放大时间线' : 'Zoom in the timeline'}
						disabled={hourPx >= 160} onClick={zoomIn}><Icon icon="plus"/></Button>
					<Button data-follow-now aria-pressed={following} aria-label={zh ? '回到现在' : 'Back to now'}
						title={following ? (zh ? '正在跟随当前时间' : 'Following the current time') : (zh ? '恢复跟随当前时间' : 'Resume following the current time')}
						disabled={mode !== 'execution'} onClick={resume}><Icon icon="target"/></Button>
				</div>}
				{enableDailyNote && <Button data-toggle-journal aria-pressed={panelContent === 'journal' && panelOpen}
					title={i18n.t('common.dailyNote')} aria-label={i18n.t('common.dailyNote')}
					onClick={toggleJournal}><Icon icon="notebook-pen"/></Button>}
				<Button ref={panelTriggerRef} data-toggle-panel aria-expanded={panelOpen && panelContent === 'execution'}
					title={zh ? '执行面板' : 'Execution panel'} aria-label={zh ? '执行面板' : 'Execution panel'}
					onClick={togglePanel}><Icon icon="panel-right"/></Button>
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
			</div> : <div data-day-scroll ref={timeline} data-hour-px={hourPx} tabIndex={0} aria-label={zh ? '日程内容' : 'Schedule'}>
				<DayTimelineCanvas day={normalized} model={model} config={timelineConfig}
					tasks={dragLookupTasks} refresh={handleCardRefresh} hourPx={hourPx} nowMinute={canvasNowMinute}/>
			</div>}
			{/* R07-08：历史没有独立排程快照，回顾基于当前库能读到的投影、完成状态与已保存专注记录 */}
			{mode === 'review' && <p data-day-history-note>{zh
				? '回顾基于当前库的日期投影、完成状态和已保存的专注记录，之后的编辑可能改变这里的回顾内容。'
				: 'This review uses the dates, completion and saved focus records currently in the vault. Later edits can change it.'}</p>}
		</>
	);

	const classes = DayViewClasses.elements;
	return (
		<div ref={viewRef} className="gc-view gc-view--day" data-day-planner data-day-mode={mode}>
			<DayOverview day={normalized} model={model} availability={availability} jump={jumpTo} refresh={handleCardRefresh}/>
			<MemoStrip day={formatDate(normalized)}/>
			<div data-day-workspace data-panel={panelContent} data-panel-open={panelOpen} data-drawer={drawer}>
				<div ref={tasksSectionRef} className={withModifiers(DayViewClasses.block, DayViewClasses.modifiers.tasksOnly)}>
					{tasksPanel}
				</div>
				{drawer && panelOpen && <button type="button" data-day-drawer-backdrop
					aria-label={zh ? '关闭' : 'Close'} onClick={closePanel}/>}
				{panelOpen && (
					<aside data-day-side data-drawer={drawer} data-panel-content={panelContent} aria-label={panelTitle}
						>
						<div className={classes.notesHeader}>
						<Icon icon={panelContent === 'journal' ? 'notebook-pen' : 'panel-right'}/>
						<h3 className={classes.title}>
							{panelContent === 'journal' ? (journalName || i18n.t('common.dailyNote')) : panelTitle}
						</h3>
						{panelContent === 'journal' && <Button ref={modeToggleRef} className={EmbeddedEditorClasses.elements.modeToggle}
							aria-label={i18n.t('views.dayView.switchToPreview')} onClick={handleModeToggle}>
							<Icon icon={editorMode === 'source' || editorMode === null ? 'book-open' : 'pencil'}/>
						</Button>}
							<Button data-close-panel aria-label={zh ? '收起侧栏' : 'Collapse side panel'} onClick={closePanel}>
								<Icon icon="x"/>
							</Button>
						</div>
						{/* 日记内容：真实编辑器与按日回顾/随想列表并列。面板打开期间始终挂载、只隐藏，
						    编辑器实例与未提交输入在执行 ↔ 日记切换中保留 */}
						<div data-day-journal-content hidden={panelContent !== 'journal'}>
							<div ref={notesContentRef} className={classes.notesContent} hidden={panelContent !== 'journal'}/>
							{panelContent === 'journal' && (
								<div data-day-journal-panel-host>
									<DayExecutionJournalPanel context={executionContext} journal={journal}/>
								</div>
							)}
						</div>
						<div data-day-side-body hidden={panelContent === 'journal'}>
								{executionSlots.length === 0 && <p data-day-slot-empty>{zh
									? '当前没有进行中的事项。可从日程中选择任务。'
									: 'Nothing in progress. Choose a task from the schedule.'}</p>}
								{executionSlots.filter((slot) => !slot.when || slot.when(executionContext)).map((slot) => (
									<section key={slot.id} data-day-slot={slot.id} aria-label={slot.title}>
										{slot.render(executionContext)}
									</section>
								))}
						</div>
					</aside>
				)}
			</div>
		</div>
	);
}
