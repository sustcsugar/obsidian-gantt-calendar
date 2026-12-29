import { MemoStrip } from '../../components/MemoStrip';
import { ToolbarSlot } from '../../components/ToolbarSlot';
import { availableViews } from '../../../settings/views';
import { Button, TextInput } from '../../components/Controls';
import { ProjectScope, useProjectIndex } from '../../../projects/Scope';
import { membership } from '../../../projects/model';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { formatDate, getTodayInTimezone } from '../../../dateUtils/dateUtilsIndex';
import { i18n } from '../../../i18n/i18n';
import type { GCTask } from '../../../types';
import type { Pomodoro } from '../../../tasks/pomodoro';
import { openFileInExistingLeaf } from '../../../utils/fileOpener';
import { usePlugin } from '../../pluginContext';
import { useCalendarStore } from '../../store/calendarStore';
import { Icon } from '../../components/Icon';
import { WindowList } from '../../components/WindowList';
import { taskKey } from '../../utils/taskKey';
import { buildReview, periodStart, step, summarize, type Period } from './review';
import { home, label, type HomeKey, type Selection } from './shared';
import { Annual } from './Annual';
import { ProjectBoard } from './Insights';
import { FocusCard } from './FocusCard';

type Index = ReturnType<typeof buildReview>;
const weekdays = ['sun','mon','tue','wed','thu','fri','sat'];

function Metric({ name, value, note }: { name:HomeKey; value:number|string; note?:string }) {
	return <div><small>{label(name)}</small><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}

function FocusMinutes({clock, start, end, scope}: {scope:string;clock:Pomodoro; start:string; end:string}) {
	const {sessions} = useSyncExternalStore(clock.subscribe,clock.snapshot);
	return <Metric name="focusTime" value={sessions.reduce((sum,s) =>
		s.day >= start && s.day < end && (!scope||(s.projectId??'none')===scope) ? sum + s.minutes : sum, 0)}/>;
}

function Pager({ title, change, nextDisabled }: {
	title:string; change:(n:number)=>void; nextDisabled:boolean;
}) {
	return <div className={home('pager')}>
		<Button aria-label={label('previous')} onClick={()=>change(-1)}><Icon icon="chevron-left"/></Button>
		<Button onClick={()=>change(0)} title={label('current')}>{title}</Button>
		<Button aria-label={label('next')} disabled={nextDisabled} onClick={()=>change(1)}><Icon icon="chevron-right"/></Button>
	</div>;
}

function Bars({ values, labels, keys, pick }: {
	values:number[]; labels:string[]; keys:string[]; pick:(date:string)=>void;
}) {
	const max = Math.max(1,...values);
	return <div className={home('bars')} data-size={values.length} data-stagger={values.length>7 && max>=10}>
		{values.map((count,i) => {
			const date=keys[i], title=label('dayCount',{date,count});
			return <Button key={date} data-day={date}
				aria-label={title} title={title} disabled={!count} onClick={()=>pick(date)}>
				<b>{count || ''}</b>
				<span><i style={{ height: (count ? Math.max(5,100*count/max) : 0)+'%' }}/></span>
				<small>{labels[i]}</small>
			</Button>;
		})}
	</div>;
}

function History({index, periodTasks, selection, choose}: {
	index:Index; periodTasks:GCTask[]; selection:Selection; choose:(s:Selection)=>void;
}) {
	const {app}=usePlugin();
	const [query,setQuery]=useState('');
	const rows=useMemo(()=>{
		const search=query.trim().toLowerCase();
		let pool:GCTask[];
		if (selection==='period') pool=periodTasks;
		else if (selection==='unknown') pool=index.unknown;
		else if (selection==='all') pool=[...index.done,...index.unknown];
		else pool=index.done.filter(t=>formatDate(t.completionDate).startsWith(selection.date)
			&& (!selection.tag || t.tags?.includes(selection.tag)));
		return search ? pool.filter(t=>[t.description,t.filePath,...(t.tags??[]).map(tag=>'#'+tag)].some(s=>s.toLowerCase().includes(search))) : pool;
	},[index,periodTasks,query,selection]);
	return <section className={home('card')} data-history>
		<header><h3><Icon icon="history"/>{label('history')}</h3><small>{label('count',{count:rows.length})}</small></header>
		<div className={home('segments')}>
			{(['period','all','unknown'] as const).map(scope=><Button key={scope} data-scope={scope} aria-pressed={scope===selection}
				onClick={()=>choose(scope)}>{label(scope)}{scope==='unknown' ? ' · '+index.unknown.length : ''}</Button>)}
		</div>
		{typeof selection==='object' && <Button className={home('chip')} onClick={()=>choose('period')}>
			{selection.date}{selection.tag && ' · #'+selection.tag}<Icon icon="x" aria-label={label('clear')}/>
		</Button>}
		<TextInput type="search" placeholder={label('search')} aria-label={label('search')} value={query} onChange={e=>setQuery(e.target.value)}/>
		{selection==='unknown' && <small>{label('undatedNote')}</small>}
		{rows.length ? <WindowList items={rows} itemKey={taskKey} className={home('records')}
			renderItem={t=><Button data-record title={label('source')+' · '+t.filePath}
				onClick={()=>void openFileInExistingLeaf(app,t.filePath,t.lineNumber)}>
				<Icon icon="check-circle"/>
				<span><strong>{t.description||label('untitled')}</strong><small>{t.filePath} · {t.lineNumber}</small></span>
				<small>{t.completionDate && Number.isFinite(t.completionDate.getTime())
					? formatDate(t.completionDate,t.datePrecision?.completionDate==='time'?'yyyy-MM-dd HH:mm':'yyyy-MM-dd')
					: label('unknown')}</small>
			</Button>}/> : <p>{label('empty')}</p>}
	</section>;
}

export function HomeView({ mobile=false, annualFirst=false, embeddedTasks, embeddedProject, reviewOnly=false }: {
	mobile?:boolean; annualFirst?:boolean; embeddedTasks?:GCTask[]; embeddedProject?:string; reviewOnly?:boolean;
}) {
	const plugin=usePlugin();
	const {settings,pomodoro}=plugin;
	const projects=useProjectIndex(plugin.projects);
	const [scope,setScope]=useState('');
	const pool=useCalendarStore(s=>embeddedTasks??s.tasks);
	const tasks=useMemo(()=>scope?pool.filter(t=>membership(t,projects)===scope):pool,[scope,projects,pool]);
	const section=useCalendarStore(s=>s.homeSection);
	const enabledViews = availableViews(settings);
	const calendarView = enabledViews.find(view => view === 'day' || view === 'week' || view === 'month');
	const switchView=useCalendarStore(s=>s.setViewType);
	const [today,setToday]=useState(getTodayInTimezone);
	useEffect(()=>{
		const id=window.setInterval(()=>{
			const next=getTodayInTimezone();
			setToday(old=>+old===+next?old:next);
		},30000);
		return ()=>window.clearInterval(id);
	},[]);
	const [period,setPeriod]=useState<Period>('week');
	const [anchor,setAnchor]=useState<Date>();
	const [selection,setSelection]=useState<Selection>('period');
	const records=useRef<HTMLDivElement>(null);
	const reviewRef=useRef<HTMLElement>(null);
	useLayoutEffect(()=>{
		if(!section||embeddedTasks)return;
		const history=section.target==='history';
		setSelection(history?'all':'period');
		const el=history?records.current:reviewRef.current;
		el?.focus({preventScroll:true});
		el?.scrollIntoView?.({block:'start'});
		useCalendarStore.setState({homeSection:undefined});
	},[section,embeddedTasks]);
	const index=useMemo(()=>buildReview(tasks),[tasks]);
	const start=useMemo(()=>periodStart(anchor??today,period,settings.startOnMonday),[anchor,today,period,settings.startOnMonday]);
	const review=useMemo(()=>summarize(index,start,period,today),[index,start,period,today]);
	const delta=review.tasks.length-review.previous;
	const end=review.days[review.days.length-1].day;
	const title=period==='week' ? formatDate(start,'yyyy-MM-dd')+' – '+formatDate(end,'MM-dd') : formatDate(start,'yyyy-MM');
	const focusRecords=useRef(false);
	const pick=(value:Selection)=>{
		focusRecords.current=true;
		setSelection(value);
	};
	useLayoutEffect(()=>{
		if(!focusRecords.current) return;
		focusRecords.current=false;
		records.current?.focus({preventScroll:true});
		records.current?.scrollIntoView?.({block:'nearest'});
	},[selection]);
	const move=(n:number)=>{
		const target=step(start,period,n);
		setAnchor(!n || +target>=+periodStart(today,period,settings.startOnMonday)?undefined:target);
		setSelection('period');
	};
	const history=(
		<div tabIndex={-1} ref={records} className={home('history')}>
			<History key={JSON.stringify(selection)} index={index} periodTasks={review.tasks} selection={selection} choose={setSelection}/>
		</div>
	);
	const annual=settings.homeHideAnnual ? history : (
		<Annual index={index} tasks={tasks} today={today} annualFirst={annualFirst} embedded={!!embeddedTasks}
			select={setSelection} pick={pick} selection={selection}>
			{history}
		</Annual>
	);
	return <div className={home()} data-mobile={mobile}>
		{mobile && <nav>
			<h2><Icon icon="house"/>{i18n.t('toolbar.leftButtons.home.label')}</h2>
			{calendarView && <Button data-view="day" onClick={()=>switchView(calendarView)}><Icon icon="calendar"/>{label('calendar')}</Button>}
			{enabledViews.includes('task') && <Button data-view="task" onClick={()=>switchView('task')}><Icon icon="list-checks"/>{label('tasks')}</Button>}
			{enabledViews.includes('memo') && <Button data-view="memo" aria-label={i18n.t('toolbar.leftButtons.memo.label')} onClick={()=>switchView('memo')}><Icon icon="notebook-pen"/></Button>}
		</nav>}
		{!embeddedTasks&&<ToolbarSlot inline={mobile}><ProjectScope manage plugin={plugin} index={projects} scope={scope} change={v=>{setScope(v);setSelection('period');}}/></ToolbarSlot>}
		{/* Mirrors the FocusCard condition below so CSS can size [data-review] without :has(). */}
		<div className={home('grid')} data-has-timer={pomodoro && !reviewOnly && !settings.homeHideFocus || undefined}>
			{annualFirst && annual}
			<section data-review ref={reviewRef} tabIndex={-1} className={home('card')}>
				<header><h3><Icon icon="chart-no-axes-column"/>{label('review')}</h3>
					<div className={home('segments')}>{(['week','month'] as const).map(p=>
						<Button key={p} aria-pressed={p===period} onClick={()=>{setPeriod(p);setSelection('period');}}>{label(p)}</Button>)}
					</div>
				</header>
				<Pager title={title} change={move} nextDisabled={review.end>today}/>
				<div className={home('metrics')}>
					<Metric name="done" value={review.tasks.length} note={label(review.end>today?'comparePartial':'compare',{delta:delta>0?'+'+delta:delta})}/>
					<Metric name="created" value={review.created}/>
					<Metric name="onTime" value={review.eligible?Math.round(100*review.onTime/review.eligible)+'%':'—'}
						note={label('counted',{met:review.onTime,total:review.eligible})}/>
					{pomodoro && (!embeddedTasks||embeddedProject) && <FocusMinutes scope={embeddedProject??scope} clock={pomodoro} start={formatDate(start)} end={formatDate(review.end)}/>}
				</div>
				<Bars values={review.days.map(d=>d.count)} keys={review.days.map(d=>formatDate(d.day))}
					labels={review.days.map(d=>period==='week'?i18n.t(`common.weekdays.${weekdays[d.day.getDay()]}`):String(d.day.getDate()))}
					pick={date=>pick({date})}/>
				<details className={home('rules')}><summary>{label('scopeNote')}</summary><small>{label('rule')}</small></details>
			</section>
			{pomodoro && !reviewOnly && !settings.homeHideFocus && <FocusCard key={embeddedProject??scope} scope={embeddedProject??scope} projects={projects} clock={pomodoro} today={today} tasks={tasks}/>}
			{!settings.homeHideProjects && !reviewOnly && plugin.projects && !embeddedTasks &&
				<ProjectBoard tasks={pool} projects={projects} scope={scope} today={today}/>}
			{!annualFirst && annual}
			{!embeddedTasks && <MemoStrip day={formatDate(today)} home/>}
		</div>
	</div>;
}
