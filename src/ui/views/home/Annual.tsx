import { Tooltip } from '../../components/Tooltip';
import { Button } from '../../components/Controls';
import { TagTimeline } from './Insights';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { generateMonthCalendar } from '../../../calendar/calendarGenerator';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { i18n } from '../../../i18n/i18n';
import { isVirtualTask } from '../../../tasks/virtualTaskGenerator';
import type { GCTask } from '../../../types';
import { openFileInExistingLeaf } from '../../../utils/fileOpener';
import { availableViews } from '../../../settings/views';
import { Icon } from '../../components/Icon';
import { WindowList } from '../../components/WindowList';
import { usePlugin } from '../../pluginContext';
import { useCalendarStore } from '../../store/calendarStore';
import { taskKey } from '../../utils/taskKey';
import { anchorDate, plannedYear, portrait, type buildReview } from './review';
import { home, label, type Selection } from './shared';

function PlannedList({ tasks, tag, clear, monthly }: {
	tasks:GCTask[];
	tag?:string;
	clear:()=>void;
	monthly:boolean;
}) {
	const {app}=usePlugin();
	const rows=useMemo(()=>tasks.flatMap(task=>{
		if (tag && !task.tags?.includes(tag)) return [];
		const date=anchorDate(task);
		return date?[{task,date}]:[];
	}).sort((a,b)=>+a.date-+b.date),[tasks,tag]);
	return <section className={home('card')} data-plan-list>
		<header><h3>{label(monthly?'monthPlans':'planned')}</h3><small>{label('count',{count:rows.length})}</small></header>
		{tag && <Button className={home('chip')} data-clear-tag onClick={clear}>#{tag}<Icon icon="x" aria-label={label('clear')}/></Button>}
		{rows.length ? <WindowList items={rows} itemKey={row=>taskKey(row.task)} className={home('records')}
			renderItem={({task:t,date})=><Button data-record aria-label={t.description || label('untitled')} tooltip={label('source')+' · '+t.filePath}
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
	planSources?:GCTask[];
	planFilter?:(task:GCTask)=>boolean;
	card?:import('./layout').Card;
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

export function Annual({card,index,tasks,planSources,planFilter,today,annualFirst,embedded,selection,select,pick,children}:Props) {
	const {settings}=usePlugin();
	const current=useCalendarStore(s=>s.currentDate);
	const canOpenDay = availableViews(settings).includes('day');
	const [planTag, setPlanTag] = useState<string>();
	const [planDate, setPlanDate] = useState<string>();
	const planDetail = useRef<HTMLDivElement>(null);
	const [planned,setPlanned]=useState(annualFirst);
	const [chosen,setYear]=useState(annualFirst?current.getFullYear():card?.year);
	const [month,setMonth]=useState(annualFirst?current.getMonth():undefined);
	const detail=useRef<HTMLElement>(null);
	const reveal=useRef(false);
	useLayoutEffect(()=>{
		if(!reveal.current) return;
		reveal.current=false;
		const target = planTag || planDate ? planDetail.current : detail.current;
		target?.focus({preventScroll:true});
		target?.scrollIntoView?.({block:'nearest'});
	},[month,planTag,planDate]);
	const year=chosen??today.getFullYear();
	const limit=settings.recurringTaskDisplayLimit??5;
	const monday=!!settings.startOnMonday;
	const heat=settings.yearHeatmapEnabled??true;
	const data=useMemo(()=>planned ? plannedYear(planSources??tasks,year,limit,planFilter) : portrait(index,year),
		[planned,tasks,planSources,planFilter,year,limit,index]);
	const planTasks = useMemo(() => {
		if (!planned) return [];
		if (month === undefined) return planTag ? data.byMonth.flat() : [];
		const items = data.byMonth[month];
		return planDate ? items.filter(task => formatDate(anchorDate(task)!) === planDate) : items;
	}, [planned,month,planTag,planDate,data]);
	const clearPlan = () => {
		setPlanDate(undefined);
		setPlanTag(undefined);
	};
	const openTag = (tag:string, selectedMonth?:number) => {
		if (planned) {
			reveal.current = true;
			setPlanDate(undefined);
			setPlanTag(tag);
			setMonth(selectedMonth === undefined ? undefined : selectedMonth - 1);
			return;
		}
		setMonth(undefined);
		const date = selectedMonth ? year+'-'+String(selectedMonth).padStart(2,'0') : String(year);
		pick({date,tag});
	};
	const grid=useMemo(()=>monthGrid(year,monday,data.activity),[year,monday,data]);
	const calendar=useMemo(()=>month===undefined?undefined:generateMonthCalendar(year,month+1,monday),
		[year,month,monday]);
	const names=i18n.t('common.monthsAbbr') as unknown as string[];
	const weekdays=i18n.t(monday?'views.yearView.weekdaysShortMon':'views.yearView.weekdaysShort') as unknown as string[];
	const todayKey=formatDate(today);
	const {best}=data;
	const describe=(date:string,count:number)=>label(planned?'planCount':'dayCount',{date,count});
	const change=(nextYear:number|undefined,nextMode:boolean)=>{
		clearPlan();
		setYear(nextYear);
		setPlanned(nextMode);
		if(month!==undefined && !nextMode) select({date:formatDate(new Date(nextYear??today.getFullYear(),month,1),'yyyy-MM')});
		else if(typeof selection==='object') select('period');
	};
	const openDay=(date:Date)=>{
		if(!planned) return pick({date:formatDate(date)});
		if (!canOpenDay) {
			reveal.current = true;
			setPlanTag(undefined);
			setPlanDate(formatDate(date));
			return;
		}
		const store=useCalendarStore.getState();
		store.setCurrentDate(date);
		store.setViewType('day');
	};
	const style={
		'--year-ink':`var(--gc-heat-${card?.palette||settings.yearHeatmapPalette||'blue'},var(--home-accent))`,
		'--year-lunar':(settings.yearLunarFontSize??10)+'px',
	} as CSSProperties;
	return <div className={home('annual')} style={style} data-depth={heat&&!card?.flat?settings.yearHeatmap3DEnabled:0}>
		<section className={home('card')} data-portrait>
			<header>
				<h3><Icon icon="calendar-range"/>{label('portrait')}</h3>
				<div className={home('pager')}>
					<Button aria-label={label('previousYear')} onClick={()=>change(year-1,planned)}><Icon icon="chevron-left"/></Button>
					<Button data-year-reset aria-label={String(year)} tooltip={label('thisYear')} onClick={()=>change(undefined,planned)}>{year}</Button>
					<Button data-year-next aria-label={label('nextYear')} onClick={()=>change(year+1,planned)}><Icon icon="chevron-right"/></Button>
				</div>
				{!embedded && <div className={home('segments')}>
					{(['completed','planned'] as const).map(mode=><Button key={mode} data-mode={mode} aria-description={label(mode==='planned'?'planRule':'completionRule')}
						aria-pressed={planned===(mode==='planned')} onClick={()=>change(chosen,mode==='planned')}>{label(mode)}</Button>)}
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
						clearPlan();
						reveal.current=month!==m;
						setMonth(month===m?undefined:m);
						if(!planned) select(month===m?'period':{date:key});
					}}>
					<span><b>{names[m]}</b><small>{data.months[m]}</small></span>
					{heat && <span className={home('activity')} aria-hidden="true">
						{counts.map((count,i)=>{
							const date=key+'-'+String(i+1).padStart(2,'0');
							return <Tooltip key={date} text={describe(date,count)}><i data-level={level(count)} data-today={todayKey===date} style={i===0?{gridColumnStart:lead+1}:undefined}/></Tooltip>;
						})}
					</span>}
				</Button>)}
			</div>
			<footer>
				{!data.total && <small>{label(planned?'noPlan':'none')}</small>}
				{heat && <small className={home('legend')}>{thresholds.map(n=>
					<span key={n}><i data-level={level(n)}/>{n}{n>=2?'＋':''}</span>)}</small>}
			</footer>
			<TagTimeline groups={data.tagMonths} pick={openTag}/>
			{!!data.tags.length && <div className={home('tags')} aria-label={label('tags')}>
				{data.tags.slice(0,6).map(([tag,count])=><Button key={tag} className={home('chip')}
					onClick={()=>openTag(tag)}>#{tag} · {count}</Button>)}
			</div>}
		</section>
		<div className={home('detail')} data-planned={planned}>
			{calendar && month!==undefined && <section className={home('card')} ref={detail} tabIndex={-1} aria-label={grid[month].key}>
				<header><h3>{grid[month].key}</h3>
					<Button aria-label={label('collapseMonth')} onClick={()=>{clearPlan();setMonth(undefined);}}><Icon icon="x"/></Button>
				</header>
				<div className={home('dates')}>
					{weekdays.map((name,i)=><small key={i}>{name}</small>)}
					{calendar.days.filter(day=>day.isCurrentMonth).map(day=>{
						const key=formatDate(day.date),count=grid[month].counts[day.day-1];
						return <Button key={key} data-date={key} data-count={count} data-level={heat?level(count):0}
							style={day.day===1?{gridColumnStart:grid[month].lead+1}:undefined}
							aria-current={todayKey===key?'date':undefined}
							aria-pressed={planned?planDate===key:typeof selection==='object' && selection.date===key}
							aria-label={describe(key,count)} onClick={()=>openDay(day.date)}>
							<span>{day.day}</span>
							{settings.showLunar && <small data-festival={settings.showFestivals?day.festivalType:undefined}>{day.lunarText}</small>}
							{settings.yearShowTaskCount!==false && count>0 && <b>{count}</b>}
						</Button>;
					})}
				</div>
			</section>}
			{planned && (month!==undefined || planTag) &&
				<div ref={planDetail} data-plan-detail tabIndex={-1}>
					<PlannedList key={planDate ?? month} tasks={planTasks} monthly={month!==undefined} tag={planTag} clear={clearPlan}/>
					{planDate && <Button className={home('chip')} onClick={clearPlan}>{planDate}<Icon icon="x" aria-label={label('clear')}/></Button>}
				</div>}
			{children}
		</div>
	</div>;
}
