import { Button } from '../../components/Controls';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { GCTask } from '../../../types';
import type { Pomodoro } from '../../../tasks/pomodoro';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { getEffectiveTimezoneOffset } from '../../../dateUtils/timezone';
import { label, projectName, isDay, writable, type ProjectIndex } from '../../../projects/model';
import { openPicker, stateName, updateProject } from '../../../projects/Picker';
import { projectStats, projectTrends, sessionDays, tagActivity } from '../../../projects/insights';
import { report } from '../../../projects/actions';
import { openFileInExistingLeaf } from '../../../utils/fileOpener';
import { openCreateTaskModal } from '../../modals/TaskFormModal';
import { usePlugin } from '../../pluginContext';
import { Icon } from '../../components/Icon';
import { home, label as homeText } from './shared';
import { periodStart, step, type Period } from './review';

export function FocusHistory({clock,scope,today,projects}:{clock:Pomodoro;scope:string;today:Date;projects:ProjectIndex}){
	const {settings}=usePlugin();
	const {sessions}=useSyncExternalStore(clock.subscribe,clock.snapshot);
	const [period,setPeriod]=useState<Period>('week');
	const [anchor,setAnchor]=useState<Date>();
	const [selected,select]=useState('');
	const [all,setAll]=useState(false);
	const [limit,more]=useState(6);
	const start=periodStart(anchor??today,period,settings.startOnMonday);
	const end=step(start,period,1);
	const dates=[];
	for(const d=new Date(start);d<end;d.setDate(d.getDate()+1))dates.push(formatDate(d));
	const pool=useMemo(()=>sessions.filter(s=>!scope||(s.projectId??'none')===scope).slice().sort((a,b)=>b.end-a.end),[sessions,scope]);
	const days=sessionDays(pool,dates,'');
	const total=days.reduce((sum,d)=>sum+d.minutes,0);
	const peak=Math.max(1,...days.map(d=>d.minutes));
	const records=all?pool:days.filter(d=>!selected||d.day===selected).reverse().flatMap(d=>d.items);
	const reset=()=>{select('');setAll(false);more(6);};
	const shift=(by:number)=>{reset();setAnchor(by?step(start,period,by):undefined);};
	return <section data-focus-history className={home('card')}>
		<header><h3><Icon icon="timer"/>{label('focusPanel')}</h3>
			<div className={home('segments')}>{(['week','month'] as const).map(p=>
				<Button key={p} aria-pressed={p===period} onClick={()=>{setPeriod(p);shift(0);}}>{homeText(p)}</Button>)}</div>
		</header>
		<div className={home('pager')}>
			<Button aria-label={homeText('previous')} onClick={()=>shift(-1)}><Icon icon="chevron-left"/></Button>
			<Button onClick={()=>shift(0)}>{period==='month'?dates[0].slice(0,7):dates[0]+' – '+dates[6].slice(5)}</Button>
			<Button aria-label={homeText('next')} disabled={end>today} onClick={()=>shift(1)}><Icon icon="chevron-right"/></Button>
		</div>
		<div data-focus-summary><strong>{label('focusSum',{minutes:total})}</strong>
			<span>{label('sessions',{count:days.reduce((sum,d)=>sum+d.items.length,0)})}</span>
			<small>{label('activeDays')} · {days.filter(d=>d.minutes>0).length}</small>
		</div>
		<div data-focus-chart data-monthly={period==='month'}>{days.map(({day,minutes},i)=>{
			const title=label('forDay',{day,minutes});
			return <Button key={day} title={title} aria-label={title} data-focus-day={day} aria-pressed={day===selected}
				onClick={()=>{reset();select(day===selected?'':day);}}>
				{period==='week'&&<small>{minutes||' '}</small>}
				<span><i style={{height:(100*minutes/peak)+'%'}}/></span>
				<small>{period==='week'||i===0||i===days.length-1||(i+1)%5===0&&i<26?Number(day.slice(-2)):''}</small>
			</Button>;
		})}</div>
		<header><strong>{selected||label('history')}</strong>
			<Button data-all-focus aria-pressed={all} onClick={()=>{reset();setAll(!all);}}>{all?homeText('period'):label('allHistory')}</Button>
		</header>
		{!records.length&&<p>{label('emptyFocus')}</p>}
		{records.slice(0,limit).map((s,i)=><div className={home('session')} data-focus-item key={s.end+'-'+i}>
			<div><strong>{s.label||homeText('focus')}</strong><small>{s.day} · {new Date(s.end+getEffectiveTimezoneOffset()*60000).toISOString().slice(11,16)}
				{s.projectId?' · '+projectName(projects,s.projectId):''}</small></div>
			<span>{label('focusSum',{minutes:s.minutes})}</span>
		</div>)}
		{records.length>6&&<Button onClick={()=>more(limit<records.length?records.length:6)}>{limit<records.length?label('seeAll',{count:records.length}):label('showLess')}</Button>}
	</section>;
}

export function ProjectBoard({tasks,projects,scope,filter,today,start,end,prior,until,last,clock}:{
	tasks:GCTask[];projects:ProjectIndex;scope:string;filter:(v:string)=>void;today:Date;start:string;end:string;prior:string;until:string;last:string;clock:Pomodoro;
}){
	const plugin=usePlugin();
	const {sessions}=useSyncExternalStore(clock.subscribe,clock.snapshot);
	const [all,show]=useState(false);
	const date=formatDate(today);
	const next=new Date(today);next.setDate(next.getDate()+7);
	const soon=formatDate(next);
	const tree=plugin.settings.enableTaskHierarchy!==false;
	const stats=useMemo(()=>projectStats(tasks,projects,date,tree),[tasks,projects,date,tree]);
	const trends=useMemo(()=>projectTrends(tasks,projects,sessions,start,end,prior,until),[tasks,projects,sessions,start,end,prior,until]);
	const delta=(n:number)=>n>0?'+'+n:String(n);
	const rows=Array.from(stats.values()).filter(r=>!scope||r.p.id===scope)
		.sort((a,b)=>Number(writable(b.p))-Number(writable(a.p))||(a.p.due??'z').localeCompare(b.p.due??'z')||a.p.path.localeCompare(b.p.path));
	const open=rows.filter(r=>writable(r.p));
	return <section className={home('card')} data-project-board>
		<header><h3><Icon icon="folders"/>{label('projectDesk')}</h3>
			<Button className={home('primary')} onClick={()=>openPicker(plugin,'newProject')}><Icon icon="plus"/>{label('newProject')}</Button>
		</header>
		{scope&&<Button data-reset-project onClick={()=>filter('')}>{label('everyProject')}<Icon icon="x"/></Button>}
		{rows.length>0?<><div data-portfolio aria-label={label('portfolio')}>
			{([['running',rows.filter(r=>r.p.status==='active').length],['shortPause',rows.filter(r=>r.p.status==='paused').length],
				['late',open.filter(r=>r.p.due&&isDay(r.p.due)&&r.p.due<date).length],['pending',open.reduce((sum,r)=>sum+r.total-r.done,0)]] as const)
				.map(([key,n])=><div key={key}><small>{label(key)}</small><strong>{n}</strong></div>)}
		</div><small>{label('completedIn')} / {label('trend')} · {start} – {last}</small></>:<p>{label('noProjects')}</p>}
		{rows.slice(0,all?rows.length:4).map(({p,total,done,overdue,beyond})=>{
			const t=trends.get(p.id)!;
			const risk=p.due&&isDay(p.due)&&writable(p)&&p.due<=soon?(p.due<date?'late':'soon'):undefined;
			const ready=total>0&&total===done&&writable(p);
			return <article key={p.id} data-project-row={p.id}>
				<header><Button data-project-filter title={p.path} onClick={()=>filter(scope===p.id?'':p.id)}>{projectName(projects,p.id)}</Button>
					<small data-risk={risk}>{risk?label(risk):stateName(p.status)}</small></header>
				{p.goal&&<span>{p.goal}</span>}
				{(p.start||p.due)&&<small>{p.start||'—'} → {p.due||'—'}</small>}
				<div data-project-progress><progress value={done} max={total||1}/><strong>{done} / {total}</strong></div>
				<small>{label('completedIn')} {t.count} · {label('focusSum',{minutes:t.minutes})}</small>
				<small>{label('comparePeriod')} · {delta(t.count-t.priorCount)} / {label('focusSum',{minutes:delta(t.minutes-t.priorMinutes)})}</small>
				{(overdue>0||beyond>0)&&<small data-risk="late">{[overdue?label('overdue')+' '+overdue:'',beyond?label('outside',{count:beyond}):''].filter(Boolean).join(' · ')}</small>}
				{ready&&<Button data-project-finish onClick={()=>void updateProject(plugin,p,'completed').catch(report)}>{label('closing')} · {label('finish')}</Button>}
				<footer>
					{writable(p)&&<Button data-project-add onClick={()=>openCreateTaskModal({app:plugin.app,plugin,project:p,onSuccess:()=>{}})}><Icon icon="plus"/>{label('create')}</Button>}
					<Button aria-label={label('goProject')} title={label('goProject')} onClick={()=>void openFileInExistingLeaf(plugin.app,p.path)}><Icon icon="file-text"/></Button>
					<Button aria-label={label('editProject')} title={label('editProject')} onClick={()=>openPicker(plugin,'editProject',undefined,p)}><Icon icon="pencil"/></Button>
				</footer>
			</article>;
		})}
		{rows.length>4&&<Button onClick={()=>show(!all)}>{all?label('showLess'):label('seeAll',{count:rows.length})}</Button>}
	</section>;
}

export function TagTimeline({tasks,year,pick}:{tasks:GCTask[];year:number;pick:(tag:string,month:number)=>void}){
	const groups=useMemo(()=>tagActivity(tasks,year),[tasks,year]);
	const [all,show]=useState(false);
	if(!groups.length)return null;
	return <details data-tag-timeline><summary>{label('monthTags')}</summary>
		{groups.slice(0,all?groups.length:8).map(({tag,months,count})=><div key={tag}>
			<small title={tag}>#{tag} · {count}</small>
			{months.map((n,i)=><Button key={i} disabled={!n} aria-label={tag+' · '+label('monthCount',{month:i+1,count:n})}
				title={label('monthCount',{month:i+1,count:n})} onClick={()=>pick(tag,i+1)}>
				<i style={{height:Math.max(3,100*n/Math.max(...months))+'%'}}/></Button>)}
		</div>)}
		{groups.length>8&&<Button onClick={()=>show(!all)}>{all?label('showLess'):label('seeAll',{count:groups.length})}</Button>}
	</details>;
}
