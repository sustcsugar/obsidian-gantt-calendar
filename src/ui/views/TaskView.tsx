import { useCallback, useEffect, useMemo, useState, type ComponentProps, type JSX } from 'react';
import { TreeList, useListMode } from '../components/TreeList';
import { getTaskDateField } from '../../types';
import { TaskViewConfig } from '../../components/TaskCard';
import { TaskViewClasses, ViewClasses } from '../../utils/bem';
import { usePlugin } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';
import { applyStatusFilter, applyTagFilter, applySort } from '../utils/taskFilters';
import { useProjectIndex } from '../../projects/Scope';
import { openPicker } from '../../projects/Picker';
import { label } from '../../projects/model';
import { Button } from '../components/Controls';
import { DropdownMenu } from '../components/DropdownMenu';
import { Icon } from '../components/Icon';
import { previewRange, taskExpression, type QuickDates } from './taskTable/query/expressions';
import { DEFAULT_TASK_STATUSES } from '../../tasks/taskStatus';
import { fieldsFor, readTable, visibleColumns, type TablePreferences } from './table/layout';
import type { CellContext } from './table/values';
import { TaskQueryToolbar, normalizeTaskQuery, useTaskQuery } from './taskTable/query';
import { TableBatchBar, TableEditCell, TableEditProvider } from './taskTable/edit';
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
	const settingsVersion = useCalendarStore(s=>s.settingsVersion);
	const tasks = useCalendarStore((s) => s.tasks);
	const filter = useCalendarStore((s) => selectViewFilter(s, 'task'));
	const refreshTasks = useCalendarStore((s) => s.refreshTasks);
	const projects = useProjectIndex(plugin.projects);
	const hierarchy = useCalendarStore(s=>s.hierarchy);
	const statuses = plugin.settings.taskStatuses ?? DEFAULT_TASK_STATUSES;
	const context = useMemo(()=>({projects,hierarchy,statuses}),[projects,hierarchy,statuses]);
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
		[plugin.settings, settingsVersion],
	);
	const fields = useMemo(()=>fieldsFor(tasks,cardConfig),[tasks,cardConfig]);
	const raw = useCalendarStore(s=>s.listPrefs.task?.table);
	const update = useCalendarStore(s=>s.updateListPrefs);
	const table = useMemo(()=>readTable(raw,fields),[raw,fields]);
	const save = (next: TablePreferences) => update('task',{table:next});
	const tabular = table.mode === 'table';
	const cardSort = tabular ? undefined : filter.sort;
	const config = useMemo(()=>tabular ? {
		...cardConfig, showProject:false, showPriority:false, showTags:false,
		showTicktick:false, showTimes:false, showFileLocation:false,
	} : cardConfig,[cardConfig,tabular]);

	const dates=useMemo(()=>({taskViewDateRangeMode:dateRangeMode,taskViewTimeFieldFilter:timeFieldFilter}),[dateRangeMode,timeFieldFilter]);
	const savedQuery=useCalendarStore(s=>s.listPrefs.task?.query);
	const preferences=useMemo(()=>normalizeTaskQuery(savedQuery),[savedQuery]);
	const [now,setNow]=useState(()=>new Date());
	useEffect(()=>{
		if (!tabular) return;
		const clock=window.setInterval(()=>setNow(new Date()),60000);
		return ()=>window.clearInterval(clock);
	},[tabular]);

	const viewData = useMemo(() => {
		try {
			if (tabular) {
				const root=taskExpression(preferences,filter,dates);
				const range=previewRange(root,timeFieldFilter,now);
				const previews=generateVirtualInstances(tasks,range.start,range.end,range.field,plugin.settings.recurringTaskDisplayLimit ?? 5);
				return previews.length ? [...tasks,...previews] : tasks;
			}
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
			const pool = [...scoped,...virtuals];
			return cardSort ? applySort(pool,cardSort) : pool;
		} catch (error) {
			Logger.error('TaskView', 'Error rendering task view', error);
			return null;
		}
	}, [tasks, filter, cardSort, dateRangeMode, timeFieldFilter, settingsVersion, dates, tabular, preferences, now]);

	if (viewData === null) {
		return (
			<div className={VIEW_CLASS}>
				<div className={TaskViewClasses.elements.empty}>{i18n.t('views.taskView.loadError')}</div>
			</div>
		);
	}

	const tree: ComponentProps<typeof TreeList> = {
		view:'task', showModeToggle:false, tasks, filtered:viewData, query:'', className:VIEW_CLASS,
		empty:<div className={TaskViewClasses.elements.empty}>{i18n.t('views.taskView.noTasks')}</div>,
		renderLeading:row => (
				<span className={TaskViewClasses.elements.index} aria-hidden={tabular ? undefined : true}>
					{tabular ? <TableEditCell row={row} field="index" number={row.index + 1}/> : row.index + 1}
				</span>
		),
		renderTask:(task, _index, row, meta) => (
				<TaskCard
					task={task}
					tableRow={tabular ? row : undefined}
					config={config}
					onRefresh={handleCardRefresh}
					progress={row.stats}
					relationWarning={row.warning}
					searchHit={meta.searchHit}
					hiddenCount={row.hidden}
					onRevealHidden={meta.onRevealHidden}
				/>
		),
	};
	const tools = {table,fields,save};
	if (tabular) return <TableList tree={tree} tools={tools} context={context} preferences={preferences} dates={dates} now={now}/>;
	return <><ToolbarSlot><TableTools {...tools}/></ToolbarSlot><TreeList {...tree}/></>;
}

/** All task-table controls operate on this one controller. Cards retain their legacy sort. */
function TableList({tree,tools,context,preferences,dates,now}: {
	preferences: ReturnType<typeof normalizeTaskQuery>;
	dates: QuickDates;
	now: Date;
	tree: ComponentProps<typeof TreeList>;
	tools: ComponentProps<typeof TableTools>;
	context: CellContext;
}) {
	const plugin = usePlugin();
	const {prefs,flat,setPrefs} = useListMode('task');
	const {table,fields,save} = tools;
	const filter = useCalendarStore(s=>s.viewFilters.task);
	const refresh = useCalendarStore(s=>s.refreshTasks);
	const onChange = useCalendarStore(s=>s.setTaskQuery);
	const [local,setLocal] = useState<string[]>([]);
	const collapsed = useMemo(()=>new Set([...(prefs?.collapsed ?? []),...local]),[prefs?.collapsed,local]);
	const query = useTaskQuery({
		tasks:tree.tasks, filtered:tree.filtered, ...context, filter, preferences, dates, now, flat, collapsed, onChange,
		onCollapsedChange: next=>{
			setLocal([...next].filter(id=>id.startsWith('~')));
			setPrefs({collapsed:[...next].filter(id=>!id.startsWith('~'))});
		},
	});
	return <>
		<ToolbarSlot>
			<TableTools {...tools}/>
			<TaskQueryToolbar query={query} visibleFields={visibleColumns(table.layout,fields).map(c=>c.id)}/>
			{plugin.projects && <DropdownMenu sections={[{items:[
				{key:'manage',title:label('manage'),icon:'folder-cog',onClick:()=>openPicker(plugin,'manage')},
				{key:'newProject',title:label('newProject'),icon:'folder-plus',onClick:()=>openPicker(plugin,'newProject')},
			]}]}>
				{props=><Button {...props} data-task-projects aria-label={label('manage')} title={label('manage')} aria-haspopup="menu">
					<Icon icon="folder-cog"/>
				</Button>}
			</DropdownMenu>}
		</ToolbarSlot>
		<TableEditProvider rows={query.rows} onRefresh={refresh}>
			<TableBatchBar/>
			<TreeList {...tree} query={query.search} projection={query}
				renderTable={window=><TaskTable {...window} context={context} fields={fields} query={query}
					layout={table.layout} change={layout=>save({...table,layout})}/>}/>
		</TableEditProvider>
	</>;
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
