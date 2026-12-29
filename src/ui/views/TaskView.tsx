import { useCallback, useMemo, type JSX } from 'react';
import { TreeList } from '../components/TreeList';
import { getTaskDateField } from '../../types';
import { TaskViewConfig } from '../../components/TaskCard';
import { TaskViewClasses, ViewClasses } from '../../utils/bem';
import { usePlugin } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';
import { applyStatusFilter, applyTagFilter } from '../utils/taskFilters';
import { useProjectIndex } from '../../projects/Scope';
import { DEFAULT_TASK_STATUSES } from '../../tasks/taskStatus';
import { fieldsFor, readTable, type TablePreferences } from './table/layout';
import { tableCompare } from './table/values';
import { TaskTable } from './table/TaskTable';
import { TableTools } from './table/TableTools';
import { ToolbarSlot } from '../components/ToolbarSlot';
import { TaskCard } from '../components/TaskCard';
import { i18n } from '../../i18n/i18n';
import { generateVirtualInstances } from '../../tasks/virtualTaskGenerator';
import { Logger } from '../../utils/logger';

/** 视图容器类名：通用视图块 + 任务视图修饰符 + 任务视图块（序号列元素挂在该块下） */
const VIEW_CLASS = `${ViewClasses.block} ${ViewClasses.modifiers.task} ${TaskViewClasses.block}`;

export function TaskView(): JSX.Element {
	const plugin = usePlugin();
	const tasks = useCalendarStore((s) => s.tasks);
	const filter = useCalendarStore((s) => selectViewFilter(s, 'task'));
	const refreshTasks = useCalendarStore((s) => s.refreshTasks);
	const projects = useProjectIndex(plugin.projects);
	const hierarchy = useCalendarStore(s=>s.hierarchy);
	const statuses = plugin.settings.taskStatuses ?? DEFAULT_TASK_STATUSES;
	const context = useMemo(()=>({projects,hierarchy,statuses}),[projects,hierarchy,statuses]);
	const fields = useMemo(()=>fieldsFor(tasks),[tasks]);
	const raw = useCalendarStore(s=>s.listPrefs.task?.table);
	const update = useCalendarStore(s=>s.updateListPrefs);
	const table = useMemo(()=>readTable(raw,fields),[raw,fields]);
	const save = (next: TablePreferences) => update('task',{table:next});
	const tabular = table.mode === 'table';
	const compare = useMemo(()=>tableCompare(filter.sort,context),[filter.sort,context]);
	// 稳定回调：TaskCard 已 memo，内联箭头函数会使 memo 失效
	const handleCardRefresh = useCallback(() => refreshTasks(), [refreshTasks]);

	const timeFieldFilter = plugin.settings.taskViewTimeFieldFilter || 'dueDate';
	const dateRangeMode = plugin.settings.taskViewDateRangeMode || 'week';

	const cardConfig = useMemo(
		() => ({
			...TaskViewConfig,
			showCheckbox: plugin.settings.taskViewShowCheckbox ?? true,
			showTags: plugin.settings.taskViewShowTags ?? true,
			showPriority: plugin.settings.taskViewShowPriority ?? true,
			showTicktick: plugin.settings.taskViewShowTicktick ?? true,
			showProject: plugin.settings.taskViewShowProject ?? true,
		}),
		[plugin.settings],
	);
	const config = useMemo(()=>tabular ? {
		...cardConfig, showProject:false, showPriority:false, showTags:false,
		showTicktick:false, showTimes:false, showFileLocation:false,
	} : cardConfig,[cardConfig,tabular]);

	const viewData = useMemo(() => {
		try {
			let scoped = applyStatusFilter(tasks, filter.status);
			const ref = new Date();
			let rangeStart: Date;
			let rangeEnd: Date;
			if (dateRangeMode === 'day' || dateRangeMode === 'custom') {
				rangeStart = startOfDay(ref);
				rangeEnd = endOfDay(ref);
			} else if (dateRangeMode === 'week') {
				rangeStart = startOfWeek(ref);
				rangeEnd = endOfWeek(ref);
			} else if (dateRangeMode === 'month') {
				rangeStart = startOfMonth(ref);
				rangeEnd = endOfMonth(ref);
			} else {
				// "all" 模式：范围覆盖从今天到 1 年后
				rangeStart = startOfDay(ref);
				rangeEnd = new Date(ref.getFullYear() + 1, ref.getMonth(), ref.getDate(), 23, 59, 59);
			}
			if (dateRangeMode !== 'all') {
				scoped = scoped.filter((task) => {
					const dateValue = getTaskDateField(task, timeFieldFilter);
					if (!dateValue) return false;
					const taskDate = new Date(dateValue);
					if (isNaN(taskDate.getTime())) return false;
					return taskDate >= rangeStart && taskDate <= rangeEnd;
				});
			}
			scoped = applyTagFilter(scoped, filter.tag);

			// 重复任务：按日期范围生成虚拟实例并与真实任务合并
			const recurringLimit = plugin.settings.recurringTaskDisplayLimit ?? 5;
			const dateField = plugin.settings.taskViewTimeFieldFilter || 'dueDate';
			const effectiveRangeStart = rangeStart ?? startOfDay(new Date());
			const effectiveRangeEnd = rangeEnd ?? endOfMonth(new Date());
			const virtuals = generateVirtualInstances(
				scoped,
				effectiveRangeStart,
				effectiveRangeEnd,
				dateField,
				recurringLimit,
			);
			return [...scoped, ...virtuals];
		} catch (error) {
			Logger.error('TaskView', 'Error rendering task view', error);
			return null;
		}
	}, [tasks, filter.status, filter.tag, dateRangeMode, timeFieldFilter]);

	if (viewData === null) {
		return (
			<div className={VIEW_CLASS}>
				<div className={TaskViewClasses.elements.empty}>{i18n.t('views.taskView.loadError')}</div>
			</div>
		);
	}

	return (
		<>
		<ToolbarSlot>
			<TableTools table={table} fields={fields} save={save} sort={filter.sort}/>
		</ToolbarSlot>
		<TreeList
			view="task"
			showModeToggle={false}
			tasks={tasks}
			filtered={viewData}
			query=""
			compare={compare}
			renderTable={tabular ? window => <TaskTable {...window} fields={fields} context={context}
				layout={table.layout} change={layout=>save({...table,layout})} sort={filter.sort}/> : undefined}
			className={VIEW_CLASS}
			empty={<div className={TaskViewClasses.elements.empty}>{i18n.t('views.taskView.noTasks')}</div>}
			// 序号列固定在行首、不随层级缩进；分支进度随卡片渲染在描述之后
			renderLeading={(row) => (
				<span className={TaskViewClasses.elements.index} aria-hidden={tabular ? undefined : true}>
					{row.index + 1}
				</span>
			)}
			renderTask={(task, _index, row, meta) => (
				<TaskCard
					task={task}
					tableCell={tabular}
					config={config}
					onRefresh={handleCardRefresh}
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
function startOfDay(d: Date): Date {
	const x = new Date(d);
	x.setHours(0, 0, 0, 0);
	return x;
}

function endOfDay(d: Date): Date {
	const x = new Date(d);
	x.setHours(23, 59, 59, 999);
	return x;
}

function startOfWeek(d: Date): Date {
	const x = startOfDay(d);
	const day = x.getDay();
	const diff = (day + 6) % 7;
	x.setDate(x.getDate() - diff);
	return x;
}

function endOfWeek(d: Date): Date {
	const s = startOfWeek(d);
	const e = new Date(s);
	e.setDate(s.getDate() + 6);
	e.setHours(23, 59, 59, 999);
	return e;
}

function startOfMonth(d: Date): Date {
	const x = startOfDay(d);
	x.setDate(1);
	return x;
}

function endOfMonth(d: Date): Date {
	const x = startOfDay(d);
	x.setMonth(x.getMonth() + 1, 0);
	x.setHours(23, 59, 59, 999);
	return x;
}
