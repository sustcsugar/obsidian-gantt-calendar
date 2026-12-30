import { useEffect, useMemo, useState, type ComponentProps, type JSX } from 'react';
import { TreeList, useListMode } from '../components/TreeList';
import { TaskViewClasses, ViewClasses } from '../../utils/bem';
import { usePlugin } from '../pluginContext';
import { useCalendarStore, selectViewFilter } from '../store/calendarStore';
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
import { TaskTitle } from './table/TaskTitle';
import { TaskListMode } from './table/TaskListMode';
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
	const projects = useProjectIndex(plugin.projects);
	const hierarchy = useCalendarStore(s=>s.hierarchy);
	const statuses = plugin.settings.taskStatuses ?? DEFAULT_TASK_STATUSES;
	const context = useMemo(()=>({projects,hierarchy,statuses}),[projects,hierarchy,statuses]);

	const timeFieldFilter = plugin.settings.taskViewTimeFieldFilter || 'dueDate';
	const dateRangeMode = plugin.settings.taskViewDateRangeMode || 'week';

	const display = useMemo(() => ({
		showCheckbox: plugin.settings.taskViewShowCheckbox ?? true,
		showTags: plugin.settings.taskViewShowTags ?? true,
		showPriority: plugin.settings.taskViewShowPriority ?? true,
		showProject: plugin.settings.taskViewShowProject ?? true,
	}), [plugin.settings, settingsVersion]);
	const fields = useMemo(()=>fieldsFor(tasks,display),[tasks,display]);
	const raw = useCalendarStore(s=>s.listPrefs.task?.table);
	const update = useCalendarStore(s=>s.updateListPrefs);
	const table = useMemo(()=>readTable(raw,fields),[raw,fields]);
	const save = (next: TablePreferences) => update('task',{table:next});

	const dates=useMemo(()=>({taskViewDateRangeMode:dateRangeMode,taskViewTimeFieldFilter:timeFieldFilter}),[dateRangeMode,timeFieldFilter]);
	const savedQuery=useCalendarStore(s=>s.listPrefs.task?.query);
	const preferences=useMemo(()=>normalizeTaskQuery(savedQuery),[savedQuery]);
	const [now,setNow]=useState(()=>new Date());
	useEffect(()=>{
		const clock=window.setInterval(()=>setNow(new Date()),60000);
		return ()=>window.clearInterval(clock);
	},[]);

	const viewData = useMemo(() => {
		try {
			const root=taskExpression(preferences,filter,dates);
			const range=previewRange(root,timeFieldFilter,now);
			const previews=generateVirtualInstances(tasks,range.start,range.end,range.field,plugin.settings.recurringTaskDisplayLimit ?? 5);
			return previews.length ? [...tasks,...previews] : tasks;
		} catch (error) {
			Logger.error('TaskView', 'Error rendering task view', error);
			return null;
		}
	}, [tasks, filter, timeFieldFilter, settingsVersion, dates, preferences, now]);

	if (viewData === null) {
		return (
			<div className={VIEW_CLASS}>
				<div className={TaskViewClasses.elements.empty}>{i18n.t('views.taskView.loadError')}</div>
			</div>
		);
	}

	const tree: ComponentProps<typeof TreeList> = {
		view:'task', showControls:false, tasks, filtered:viewData, query:'', className:VIEW_CLASS,
		empty:<div className={TaskViewClasses.elements.empty}>{i18n.t('views.taskView.noTasks')}</div>,
		renderLeading:row => (
			<span className={TaskViewClasses.elements.index}>
				<TableEditCell row={row} field="index" number={row.index + 1}/>
			</span>
		),
		renderTask:(_task, _index, row, meta) => (
			<TaskTitle row={row} showCheckbox={display.showCheckbox} {...meta}/>
		),
	};
	const tools = {table,fields,save};
	return <TableList tree={tree} tools={tools} context={context} preferences={preferences} dates={dates} now={now}/>;
}

function TableList({tree,tools,context,preferences,dates,now}: {
	preferences: ReturnType<typeof normalizeTaskQuery>;
	dates: QuickDates;
	now: Date;
	tree: ComponentProps<typeof TreeList>;
	tools: ComponentProps<typeof TableTools>;
	context: CellContext;
}) {
	const plugin = usePlugin();
	const {enabled,prefs,flat,setPrefs} = useListMode('task');
	const {table,fields,save} = tools;
	const filter = useCalendarStore(s=>s.viewFilters.task);
	const refresh = useCalendarStore(s=>s.refreshTasks);
	const onChange = useCalendarStore(s=>s.setTaskQuery);
	const [local,setLocal] = useState<string[]>([]);
	const collapsed = useMemo(()=>new Set([...(prefs?.collapsed ?? []),...local]),[prefs?.collapsed,local]);
	function saveTree(next: Set<string>) {
		setLocal([...next].filter(id=>id.startsWith('~')));
		setPrefs({flat:false, collapsed:[...next].filter(id=>!id.startsWith('~'))});
	}
	const query = useTaskQuery({
		tasks:tree.tasks, filtered:tree.filtered, ...context, filter, preferences, dates, now, flat, collapsed, onChange,
		onCollapsedChange:saveTree,
	});
	function changeMode(nextFlat: boolean, folds?: Set<string>) {
		if (folds && !query.search.trim()) return saveTree(folds);
		// Search folds belong to the current search. A mode switch alone keeps all stored folds.
		if (folds) query.setCollapsed(folds);
		setPrefs({flat:nextFlat});
	}
	return <>
		<ToolbarSlot>
			<TableTools {...tools}/>
			<TaskQueryToolbar query={query} visibleFields={visibleColumns(table.layout,fields).map(c=>c.id)}/>
			{enabled && <TaskListMode flat={query.flat} grouped={query.preferences.groupBy !== 'none'} treeLevels={query.treeLevels} change={changeMode}/>}
			{plugin.projects && <DropdownMenu sections={[{items:[
				{key:'manage',title:label('manage'),icon:'folder-cog',onClick:()=>openPicker(plugin,'manage')},
				{key:'newProject',title:label('newProject'),icon:'folder-plus',onClick:()=>openPicker(plugin,'newProject')},
			]}]}>
				{props=><Button {...props} data-task-projects aria-label={label('manage')} aria-haspopup="menu">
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
