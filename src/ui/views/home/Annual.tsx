import { Button } from '../../components/Controls';
import { TagTimeline } from './Insights';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { generateMonthCalendar } from '../../../calendar/calendarGenerator';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { i18n } from '../../../i18n/i18n';
import { isVirtualTask } from '../../../tasks/virtualTaskGenerator';
import type { GCTask, TagFilterState } from '../../../types';
import { openFileInExistingLeaf } from '../../../utils/fileOpener';
import { DropdownMenu } from '../../components/DropdownMenu';
import { Icon } from '../../components/Icon';
import { TagTreeFilter } from '../../components/TagTreeFilter';
import { WindowList } from '../../components/WindowList';
import { usePlugin } from '../../pluginContext';
import { useCalendarStore } from '../../store/calendarStore';
import { applyTagFilter } from '../../utils/taskFilters';
import { taskKey } from '../../utils/taskKey';
import { anchorDate, plannedYear, portrait, type buildReview } from './review';
import { home, label, type Selection } from './shared';

function PlanFilter({ tasks, filter }: { tasks:GCTask[]; filter:TagFilterState }) {
	const update = useCalendarStore(s=>s.setTagFilter);
	const {selectedTags,operator} = filter;
	const title = i18n.t('toolbar.tagFilter.ariaLabel');
	return <DropdownMenu align="right" content={()=>
		<TagTreeFilter allTags={Array.from(new Set(tasks.flatMap(t=>t.tags??[]))).sort()}
			selectedTags={selectedTags} operator={operator}
			onToggle={tag=>update('year',{operator,selectedTags:selectedTags.includes(tag)
				? selectedTags.filter(t=>t!==tag) : [...selectedTags,tag]})}
			onOperatorChange={op=>update('year',{selectedTags,operator:op})}/>}>
		{props=><Button {...props} title={title} aria-label={title}>
			<Icon icon="tag"/>{selectedTags.length || null}
		</Button>}
	</DropdownMenu>;
}

function PlannedList({ tasks }: { tasks:GCTask[] }) {
	const {app}=usePlugin();
	const rows=useMemo(()=>tasks.flatMap(task=>{
		const date=anchorDate(task);
		return date?[{task,date}]:[];
	}).sort((a,b)=>+a.date-+b.date),[tasks]);
	return <section className={home('card')} data-plan-list>
		<header><h3>{label('monthPlans')}</h3><small>{label('count',{count:rows.length})}</small></header>
		{rows.length ? <WindowList items={rows} itemKey={row=>taskKey(row.task)} className={home('records')}
			renderItem={({task:t,date})=><Button data-record title={label('source')+' · '+t.filePath}
				onClick={()=>void openFileInExistingLeaf(app,t.filePath,t.lineNumber)}>
				<Icon icon={isVirtualTask(t)?'repeat':t.completed?'check-circle':'circle'}/>
				<span><strong>{t.description||label('untitled')}</strong>
					<small>{isVirtualTask(t) && label('preview')+' · '}{t.filePath} · {t.lineNumber}</small></span>
				<small>{formatDate(date)}</small>
			</Button>}/> : <p>{label('noPlan')}</p>}
	</section>;
}

function monthGrid(year:number, monday:boolean, activity:number[]) {
	let offset=0;
	return Array.from({length:12},(_,m)=>{
		const date=new Date(year,m,1);
		const lead=(date.getDay()+(monday?6:0))%7;
		const days=new Date(year,m+1,0).getDate();
		const counts=activity.slice(offset,offset+days);
		offset+=days;
		return {key:formatDate(date,'yyyy-MM'),lead,counts};
	});
}

// Keep the scale stable across years and between the two date fields.
const thresholds=[0,1,2,5,10,20];
const level=(count:number)=>thresholds.filter(n=>count>=n).length-1;

interface Props {
	index:ReturnType<typeof buildReview>;
	tasks:GCTask[];
	today:Date;
	annualFirst:boolean;
	embedded:boolean;
	selection:Selection;
	select:(value:Selection)=>void;
	pick:(value:Selection)=>void;
	children:ReactNode;
}

export function Annual({index,tasks,today,annualFirst,embedded,selection,select,pick,children}:Props) {
	const {settings}=usePlugin();
	const current=useCalendarStore(s=>s.currentDate);
	const filter=useCalendarStore(s=>s.viewFilters.year.tag);
	const [planned,setPlanned]=useState(annualFirst);
	const [chosen,setYear]=useState(annualFirst?current.getFullYear():undefined);
	const [month,setMonth]=useState(annualFirst?current.getMonth():undefined);
	const detail=useRef<HTMLElement>(null);
	const reveal=useRef(false);
	useLayoutEffect(()=>{
		if(!reveal.current) return;
		reveal.current=false;
		detail.current?.focus({preventScroll:true});
		detail.current?.scrollIntoView?.({block:'nearest'});
	},[month]);
	const year=chosen??today.getFullYear();
	const limit=settings.recurringTaskDisplayLimit??5;
	const monday=!!settings.startOnMonday;
	const heat=settings.yearHeatmapEnabled??true;
	const data=useMemo(()=>planned ? plannedYear(applyTagFilter(tasks,filter),year,limit) : portrait(index,year),
		[planned,tasks,filter,year,limit,index]);
	const grid=useMemo(()=>monthGrid(year,monday,data.activity),[year,monday,data]);
	const calendar=useMemo(()=>month===undefined?undefined:generateMonthCalendar(year,month+1,monday),
		[year,month,monday]);
	const names=i18n.t('common.monthsAbbr') as unknown as string[];
	const weekdays=i18n.t(monday?'views.yearView.weekdaysShortMon':'views.yearView.weekdaysShort') as unknown as string[];
	const todayKey=formatDate(today);
	const {best}=data;
	const describe=(date:string,count:number)=>label(planned?'planCount':'dayCount',{date,count});
	const change=(nextYear:number|undefined,nextMode:boolean)=>{
		setYear(nextYear);
		setPlanned(nextMode);
		if(month!==undefined && !nextMode) select({date:formatDate(new Date(nextYear??today.getFullYear(),month,1),'yyyy-MM')});
		else if(typeof selection==='object') select('period');
	};
	const openDay=(date:Date)=>{
		if(!planned) return pick({date:formatDate(date)});
		const store=useCalendarStore.getState();
		store.setCurrentDate(date);
		store.setViewType('day');
	};
	const style={
		'--year-ink':`var(--gc-heat-${settings.yearHeatmapPalette||'blue'},var(--home-accent))`,
		'--year-lunar':(settings.yearLunarFontSize??10)+'px',
	} as CSSProperties;
	return <div className={home('annual')} style={style} data-depth={heat?settings.yearHeatmap3DEnabled:0}>
		<section className={home('card')} data-portrait>
			<header>
				<h3><Icon icon="calendar-range"/>{label('portrait')}</h3>
				<div className={home('pager')}>
					<Button aria-label={label('previousYear')} onClick={()=>change(year-1,planned)}><Icon icon="chevron-left"/></Button>
					<Button data-year-reset title={label('thisYear')} onClick={()=>change(undefined,planned)}>{year}</Button>
					<Button data-year-next aria-label={label('nextYear')} onClick={()=>change(year+1,planned)}><Icon icon="chevron-right"/></Button>
				</div>
				{!embedded && <div className={home('segments')}>
					{(['completed','planned'] as const).map(mode=><Button key={mode} data-mode={mode}
						aria-pressed={planned===(mode==='planned')} onClick={()=>change(chosen,mode==='planned')}>{label(mode)}</Button>)}
					{planned && <PlanFilter tasks={tasks} filter={filter}/>}
				</div>}
			</header>
			<div className={home('yearStats')} aria-live="polite">
				<span><strong>{data.total}</strong>{label(planned?'plans':'yearTotals')}</span>
				<span><strong>{data.active}</strong>{label(planned?'plannedDays':'active')}</span>
				<span><strong>{data.streak}</strong>{label('streak')}</span>
				{best && <Button className={home('best')} onClick={()=>{
					setMonth(best.day.getMonth());
					openDay(best.day);
				}}><Icon icon="sparkles"/>{label('best',{date:best.date,count:best.count})}<Icon icon="chevron-right"/></Button>}
			</div>
			<div className={home('months')}>
				{grid.map(({key,lead,counts},m)=><Button key={key} data-month={key} aria-expanded={month===m}
					aria-label={describe(key,data.months[m])} onClick={()=>{
						reveal.current=month!==m;
						setMonth(month===m?undefined:m);
						if(!planned) select(month===m?'period':{date:key});
					}}>
					<span><b>{names[m]}</b><small>{data.months[m]}</small></span>
					{heat && <span className={home('activity')} aria-hidden="true">
						{counts.map((count,i)=>{
							const date=key+'-'+String(i+1).padStart(2,'0');
							return <i key={date} data-level={level(count)} data-today={todayKey===date}
								title={describe(date,count)} style={i===0?{gridColumnStart:lead+1}:undefined}/>;
						})}
					</span>}
				</Button>)}
			</div>
			<footer>
				<small>{data.total===0 ? label(planned?'noPlan':'none') : label(planned?'planRule':'completionRule')}</small>
				{heat && <small className={home('legend')}>{thresholds.map(n=>
					<span key={n}><i data-level={level(n)}/>{n}{n>=2?'＋':''}</span>)}</small>}
			</footer>
			{!planned&&<TagTimeline tasks={tasks} year={year} pick={(tag,m)=>{setMonth(undefined);pick({date:year+'-'+String(m).padStart(2,'0'),tag});}}/>}
			{!planned && !!data.tags.length && <div className={home('tags')} aria-label={label('tags')}>
				{data.tags.slice(0,6).map(([tag,count])=><Button key={tag} className={home('chip')}
					onClick={()=>{setMonth(undefined);pick({date:String(year),tag});}}>#{tag} · {count}</Button>)}
			</div>}
		</section>
		<div className={home('detail')} data-planned={planned}>
			{calendar && month!==undefined && <section className={home('card')} ref={detail} tabIndex={-1} aria-label={grid[month].key}>
				<header><h3>{grid[month].key}</h3><small>{label(planned?'openDay':'showRecords')}</small>
					<Button aria-label={label('collapseMonth')} onClick={()=>setMonth(undefined)}><Icon icon="x"/></Button>
				</header>
				<div className={home('dates')}>
					{weekdays.map((name,i)=><small key={i}>{name}</small>)}
					{calendar.days.filter(day=>day.isCurrentMonth).map(day=>{
						const key=formatDate(day.date),count=grid[month].counts[day.day-1];
						return <Button key={key} data-date={key} data-count={count} data-level={heat?level(count):0}
							style={day.day===1?{gridColumnStart:grid[month].lead+1}:undefined}
							aria-current={todayKey===key?'date':undefined}
							aria-pressed={planned?undefined:typeof selection==='object' && selection.date===key}
							aria-label={describe(key,count)} onClick={()=>openDay(day.date)}>
							<span>{day.day}</span>
							{settings.showLunar && <small data-festival={settings.showFestivals?day.festivalType:undefined}>{day.lunarText}</small>}
							{settings.yearShowTaskCount!==false && count>0 && <b>{count}</b>}
						</Button>;
					})}
				</div>
			</section>}
			{planned && month!==undefined && <PlannedList key={grid[month].key} tasks={data.byMonth[month]}/>}
			{children}
		</div>
	</div>;
}
