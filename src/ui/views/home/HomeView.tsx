import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
import { buildReview, periodStart, portrait, step, summarize, type Period } from './review';
import { home, label, type HomeKey } from './shared';
import { FocusCard } from './FocusCard';

type Selection = 'period' | 'all' | 'unknown' | { date: string; tag?: string };
type Index = ReturnType<typeof buildReview>;
const weekdays = ['sun','mon','tue','wed','thu','fri','sat'];

function Metric({ name, value, note }: { name:HomeKey; value:number|string; note?:string }) {
	return <div><small>{label(name)}</small><strong>{value}</strong>{note && <small>{note}</small>}</div>;
}

function FocusMinutes({clock, start, end}: {clock:Pomodoro; start:string; end:string}) {
	const {sessions} = useSyncExternalStore(clock.subscribe,clock.snapshot);
	return <Metric name="focusTime" value={sessions.reduce((sum,s) =>
		s.day >= start && s.day < end ? sum + s.minutes : sum, 0)}/>;
}

function Pager({ title, change, nextDisabled, year=false }: {
	title:string; change:(n:number)=>void; nextDisabled:boolean; year?:boolean;
}) {
	return <div className={home('pager')}>
		<button aria-label={label(year?'previousYear':'previous')} onClick={()=>change(-1)}><Icon icon="chevron-left"/></button>
		<button onClick={()=>change(0)} title={label('current')}>{title}</button>
		<button aria-label={label(year?'nextYear':'next')} disabled={nextDisabled} onClick={()=>change(1)}><Icon icon="chevron-right"/></button>
	</div>;
}

function Bars({ values, labels, keys, monthly=false, pick }: {
	values:number[]; labels:string[]; keys:string[]; monthly?:boolean; pick:(date:string)=>void;
}) {
	const max = Math.max(1,...values);
	return <div className={home('bars')} data-size={values.length}>
		{values.map((count,i) => {
			const date=keys[i], title=label('dayCount',{date,count});
			return <button key={date} data-day={monthly?undefined:date} data-month={monthly?date:undefined}
				aria-label={title} title={title} disabled={!count} onClick={()=>pick(date)}>
				<b>{count || ''}</b>
				<span><i style={{ height: (count ? Math.max(5,100*count/max) : 0)+'%' }}/></span>
				<small>{labels[i]}</small>
			</button>;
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
			{(['period','all','unknown'] as const).map(scope=><button key={scope} data-scope={scope} aria-pressed={scope===selection}
				onClick={()=>choose(scope)}>{label(scope)}{scope==='unknown' ? ' · '+index.unknown.length : ''}</button>)}
		</div>
		{typeof selection==='object' && <button className={home('chip')} onClick={()=>choose('period')}>
			{selection.date}{selection.tag && ' · #'+selection.tag}<Icon icon="x" aria-label={label('clear')}/>
		</button>}
		<input type="search" placeholder={label('search')} aria-label={label('search')} value={query} onChange={e=>setQuery(e.target.value)}/>
		{selection==='unknown' && <small>{label('undatedNote')}</small>}
		{rows.length ? <WindowList items={rows} itemKey={taskKey} className={home('records')}
			renderItem={t=><button data-record title={label('source')+' · '+t.filePath}
				onClick={()=>void openFileInExistingLeaf(app,t.filePath,t.lineNumber)}>
				<Icon icon="check-circle"/>
				<span><strong>{t.description||label('untitled')}</strong><small>{t.filePath} · {t.lineNumber}</small></span>
				<small>{t.completionDate && Number.isFinite(t.completionDate.getTime())
					? formatDate(t.completionDate,t.datePrecision?.completionDate==='time'?'yyyy-MM-dd HH:mm':'yyyy-MM-dd')
					: label('unknown')}</small>
			</button>}/> : <p>{label('empty')}</p>}
	</section>;
}

function Annual({ index, current, pick }: { index:Index; current:number; pick:(s:Selection)=>void }) {
	const [chosen,setYear]=useState<number>();
	const year=chosen??current;
	const data=useMemo(()=>portrait(index,year),[index,year]);
	const {months,best}=data;
	const {settings}=usePlugin();
	const offset=(new Date(year,0,1).getDay() + (settings.startOnMonday ? 6 : 0)) % 7;
	const columns=Math.ceil((offset+data.activity.length)/7);
	return <section className={home('card')} data-portrait>
		<header><h3><Icon icon="calendar-range"/>{label('portrait')}</h3>
			<Pager title={String(year)} year change={n=>setYear(n?year+n:undefined)} nextDisabled={year>=current}/>
		</header>
		<div className={home('metrics')}>
			<Metric name="yearTotals" value={data.total}/>
			<Metric name="active" value={data.active}/>
			<Metric name="streak" value={data.streak}/>
		</div>
		<Bars values={data.months} labels={months.map((_,i)=>String(i+1))}
			keys={months.map((_,i)=>formatDate(new Date(year,i,1),'yyyy-MM'))} monthly pick={date=>pick({date})}/>
		{data.total===0 ? <p>{label('none')}</p> : <>
			<div className={home('activity')} role="img" aria-label={label('activity',{count:data.active})}
				style={{gridTemplateColumns:'repeat('+columns+',1fr)'}}>
				{data.activity.map((count,i)=><i key={i} style={{
					gridColumn:1+Math.floor((i+offset)/7),gridRow:1+(i+offset)%7,
					opacity:count?0.3+0.7*Math.sqrt(count/(best?.count||1)):1,
				}} data-active={!!count} title={label('dayCount',{date:formatDate(new Date(year,0,i+1)),count})}/>)}
			</div>
			{best && <button className={home('best')} onClick={()=>pick({date:best.date})}>
				<Icon icon="sparkles"/>{label('best',{date:best.date,count:best.count})}<Icon icon="chevron-right"/>
			</button>}
			{!!data.tags.length && <div className={home('tags')} aria-label={label('tags')}>
				{data.tags.slice(0,6).map(([tag,count])=><button key={tag} className={home('chip')}
					onClick={()=>pick({date:String(year),tag})}>#{tag} · {count}</button>)}
			</div>}
		</>}
	</section>;
}

export function HomeView({ mobile=false }: { mobile?:boolean }) {
	const {settings,pomodoro}=usePlugin();
	const tasks=useCalendarStore(s=>s.tasks);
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
	const index=useMemo(()=>buildReview(tasks),[tasks]);
	const start=useMemo(()=>periodStart(anchor??today,period,settings.startOnMonday),[anchor,today,period,settings.startOnMonday]);
	const review=useMemo(()=>summarize(index,start,period,today),[index,start,period,today]);
	const delta=review.tasks.length-review.previous;
	const end=review.days[review.days.length-1].day;
	const title=period==='week' ? formatDate(start,'yyyy-MM-dd')+' – '+formatDate(end,'MM-dd') : formatDate(start,'yyyy-MM');
	const pick=(value:Selection)=>{
		setSelection(value);
		records.current?.focus({preventScroll:true});
		records.current?.scrollIntoView?.({block:'nearest'});
	};
	const move=(n:number)=>{
		const target=step(start,period,n);
		setAnchor(!n || +target>=+periodStart(today,period,settings.startOnMonday)?undefined:target);
		setSelection('period');
	};
	return <div className={home()} data-mobile={mobile}>
		{mobile && <nav>
			<h2><Icon icon="house"/>{i18n.t('toolbar.leftButtons.home.label')}</h2>
			<button data-view="day" onClick={()=>switchView('day')}><Icon icon="calendar"/>{label('calendar')}</button>
			<button data-view="task" onClick={()=>switchView('task')}><Icon icon="list-checks"/>{label('tasks')}</button>
		</nav>}
		<div className={home('grid')}>
			<section data-review className={home('card')}>
				<header><h3><Icon icon="chart-no-axes-column"/>{label('review')}</h3>
					<div className={home('segments')}>{(['week','month'] as const).map(p=>
						<button key={p} aria-pressed={p===period} onClick={()=>{setPeriod(p);setSelection('period');}}>{label(p)}</button>)}
					</div>
				</header>
				<Pager title={title} change={move} nextDisabled={review.end>today}/>
				<div className={home('metrics')}>
					<Metric name="done" value={review.tasks.length} note={label(review.end>today?'comparePartial':'compare',{delta:delta>0?'+'+delta:delta})}/>
					<Metric name="created" value={review.created}/>
					<Metric name="onTime" value={review.eligible?Math.round(100*review.onTime/review.eligible)+'%':'—'}
						note={label('counted',{met:review.onTime,total:review.eligible})}/>
					{pomodoro && <FocusMinutes clock={pomodoro} start={formatDate(start)} end={formatDate(review.end)}/>}
				</div>
				<Bars values={review.days.map(d=>d.count)} keys={review.days.map(d=>formatDate(d.day))}
					labels={review.days.map(d=>period==='week'?i18n.t(`common.weekdays.${weekdays[d.day.getDay()]}`):String(d.day.getDate()))}
					pick={date=>pick({date})}/>
				<details className={home('rules')}><summary>{label('scopeNote')}</summary><small>{label('rule')}</small></details>
			</section>
			{pomodoro && <FocusCard clock={pomodoro} today={formatDate(today)} tasks={tasks}/>}
			<div tabIndex={-1} ref={records} className={home('history')}>
				<History key={JSON.stringify(selection)} index={index} periodTasks={review.tasks} selection={selection} choose={setSelection}/>
			</div>
			<Annual index={index} current={today.getFullYear()} pick={pick}/>
		</div>
	</div>;
}
