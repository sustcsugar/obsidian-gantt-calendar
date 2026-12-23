import { Button } from '../ui/components/Controls';
import { MarkdownRenderChild } from 'obsidian';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type GanttCalendarPlugin from '../../main';
import type { GCTask } from '../types';
import { generateMonthCalendar } from '../calendar/calendarGenerator';
import { MobileRow, mobile } from '../ui/mobile/TaskRows';
import { formatDate, getTodayInTimezone } from '../dateUtils/dateUtilsIndex';
import { i18n } from '../i18n/i18n';
import { buildTaskHierarchy, getTaskKey } from '../tasks/hierarchy/taskHierarchy';
import { bem, BLOCKS } from '../utils/bem';
import { Icon } from '../ui/components/Icon';
import { WindowList } from '../ui/components/WindowList';
import { PluginContext, usePlugin } from '../ui/pluginContext';
import { mountReact } from '../ui/reactBridge';
import { createCalendarStore } from '../ui/store/calendarStore';
import { taskKey } from '../ui/utils/taskKey';
import { GanttView } from '../ui/views/GanttView';
import { FocusHistory } from '../ui/views/home/Insights';
import { FocusCard } from '../ui/views/home/FocusCard';
import { HomeView } from '../ui/views/home/HomeView';
import { home } from '../ui/views/home/shared';
import { buildMonthTimelineModel } from '../ui/views/week/timelineModel';
import { create } from './commands';
import { filterTasks, label, parseBlock, writable, type View } from './model';

const block=(element?:string)=>bem(BLOCKS.EMBED,element);
const tabs=['list','calendar','gantt','review'] as const;

function List({tasks}:{tasks:GCTask[]}){
	return tasks.length ? <WindowList className={block('list')+' '+mobile('root')} items={tasks} itemKey={taskKey}
		renderItem={task=><MobileRow task={task}/>}/> : <small>{label('empty')}</small>;
}

function Month({tasks,date,select}:{tasks:GCTask[];date:Date;select:(d:Date)=>void}){
	const {settings}=usePlugin();
	const y=date.getFullYear(),m=date.getMonth();
	const calendar=useMemo(()=>generateMonthCalendar(y,m+1,settings.startOnMonday),[y,m,settings.startOnMonday]);
	const cells=useMemo(()=>buildMonthTimelineModel(tasks,calendar.weeks,settings.ganttStartField,settings.ganttEndField,0)
		.flatMap(week=>week.days.map(day=>[...day.spans,...day.ordinary])),[calendar,tasks,settings.ganttStartField,settings.ganttEndField]);
	const key=formatDate(date);
	const day=calendar.days.findIndex(d=>formatDate(d.date)===key);
	const weekdays=['sun','mon','tue','wed','thu','fri','sat'];
	return <>
		<div className={block('tools')}>
			<Button aria-label={i18n.t('home.previous')} onClick={()=>select(new Date(y,m-1,1))}><Icon icon="chevron-left"/></Button>
			<Button onClick={()=>select(getTodayInTimezone())}>{formatDate(date,'yyyy-MM')}</Button>
			<Button aria-label={i18n.t('home.next')} onClick={()=>select(new Date(y,m+1,1))}><Icon icon="chevron-right"/></Button>
		</div>
		<div className={block('month')}>
			{calendar.days.slice(0,7).map(d=><small key={d.weekday}>{i18n.t(`common.weekdays.${weekdays[d.weekday]}`)}</small>)}
			{calendar.days.map((d,i)=><Button key={+d.date} data-outside={!d.isCurrentMonth} aria-pressed={day===i}
				aria-label={formatDate(d.date)+' · '+cells[i].length} onClick={()=>select(d.date)}>
				{d.day}<small>{cells[i].length||''}</small>
			</Button>)}
		</div>
		<List tasks={cells[day]??[]}/>
	</>;
}

function Chart({tasks}:{tasks:GCTask[]}){
	const [store]=useState(()=>{
		const local=createCalendarStore();
		local.getState().setStatusFilter('gantt',{selectedStatuses:[]});
		return local;
	});
	useEffect(()=>{
		store.setState({tasks,hierarchy:buildTaskHierarchy(tasks),tasksReady:true});
	},[store,tasks]);
	return <div className={block('chart')}><GanttView useStore={store}/></div>;
}

function Overview({tasks,all}:{tasks:GCTask[];all:GCTask[]}){
	const {settings}=usePlugin();
	const hierarchy=useMemo(()=>settings.enableTaskHierarchy?buildTaskHierarchy(all):null,[all,settings.enableTaskHierarchy]);
	const leaves=tasks.filter(t=>!t.cancelled&&!hierarchy?.byKey.get(getTaskKey(t))?.hasChildren);
	const done=leaves.filter(t=>t.completed).length;
	const today=getTodayInTimezone();
	const overdue=leaves.filter(t=>!t.completed&&t.dueDate&&t.dueDate<today).length;
	return <div className={block('summary')}>
		<span>{leaves.length?label('progress',{done,total:leaves.length}):label('empty')}</span>
		<progress value={done} max={leaves.length||1}/>
		<small>{label('overdue')} · {overdue}</small>
	</div>;
}

type Props={plugin:GanttCalendarPlugin;sourcePath:string;config:ReturnType<typeof parseBlock>};
export function CalendarBlock({plugin,sourcePath,config}:Props){
	const {projects,taskCache}=plugin;
	const index=useSyncExternalStore(projects.subscribe,projects.snapshot);
	const [source]=useState(()=>plugin.app.vault.getFileByPath(sourcePath));
	const id=config.project??index.byPath.get(source?.path??sourcePath)?.id;
	const project=id?index.byId.get(id):undefined;
	const [all,setAll]=useState<GCTask[]>();
	const [failed,setFailed]=useState(false);
	useEffect(()=>{
		let live=true;
		const read=()=>{
			if(!live)return;
			setAll(taskCache.getAllTasks('CalendarBlock'));
			setFailed(false);
		};
		taskCache.onUpdate(read);
		void taskCache.whenReady().then(read,()=>{if(live)setFailed(true);});
		return ()=>{live=false;taskCache.offUpdate(read);};
	},[taskCache]);
	const tasks=useMemo(()=>filterTasks(all??[],config,index,id),[all,config,index,id]);
	const [tab,setTab]=useState<View>('list');
	const view=config.view==='project'?tab:config.view;
	const [date,select]=useState(getTodayInTimezone);
	if((config.view==='project'||id!==undefined)&&!project)return <small role="status">{label('missing')}</small>;
	if(!all)return <small role="status">{label(failed?'failed':'loading')}</small>;
	return <section className={block()} data-embed-view={view}>
		<header>
			<strong title={project?.path}><Icon icon={project?'folder':'calendar'}/>{project?.path.split('/').pop()?.slice(0,-3)??label('scope')}</strong>
			{view!=='pomodoro'&&(!project||writable(project))&&<Button data-add onClick={()=>create(plugin,id,view==='calendar'?date:undefined)}>
				<Icon icon="plus"/>{label('create')}
			</Button>}
		</header>
		{(config.view==='project'||view==='overview')&&<Overview all={all} tasks={tasks}/>}
		{config.view==='project'&&<div className={block('tools')}>{tabs.map(item=>
			<Button key={item} data-embed-tab={item} aria-pressed={item===view} onClick={()=>setTab(item)}>{label(item)}</Button>)}</div>}
		{view==='list'&&<List tasks={tasks}/>}
		{view==='calendar'&&<Month tasks={tasks} date={date} select={select}/>}
		{view==='gantt'&&<Chart tasks={tasks}/>}
		{(view==='pomodoro'||view==='home')&&project&&<small>{label('clock')}</small>}
		{(view==='review'||view==='home')&&<HomeView embeddedTasks={tasks} embeddedProject={project?.id} reviewOnly={view==='review'}/>}
		{view==='pomodoro'&&<div className={home()}><FocusCard scope={project?.id} projects={index} tasks={tasks} today={formatDate(getTodayInTimezone())} clock={plugin.pomodoro}/>
			<FocusHistory scope={project?.id??''} projects={index} today={getTodayInTimezone()} clock={plugin.pomodoro}/></div>}
	</section>;
}

export function registerCalendarBlock(plugin:GanttCalendarPlugin){
	const roots=new Set<()=>void>();
	plugin.register(()=>{for(const unmount of roots)unmount();roots.clear();});
	plugin.registerMarkdownCodeBlockProcessor('gantt-calendar',(source,el,ctx)=>{
		let config:ReturnType<typeof parseBlock>;
		try{config=parseBlock(source);}
		catch{el.setText(label('config'));return;}
		const child=new MarkdownRenderChild(el);
		ctx.addChild(child);
		const unmount=mountReact(el,<PluginContext.Provider value={plugin}>
			<CalendarBlock plugin={plugin} config={config} sourcePath={ctx.sourcePath}/>
		</PluginContext.Provider>);
		roots.add(unmount);
		child.register(()=>{if(roots.delete(unmount))unmount();});
	});
}
