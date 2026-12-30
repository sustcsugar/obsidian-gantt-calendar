import { Tooltip } from '../../components/Tooltip';
import { Button } from '../../components/Controls';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { GCTask } from '../../../types';
import type { Pomodoro, Trace } from '../../../tasks/pomodoro';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { getEffectiveTimezoneOffset } from '../../../dateUtils/timezone';
import { label, projectName, isDay, writable, type ProjectIndex } from '../../../projects/model';
import { openPicker } from '../../../projects/Picker';
import { projectStats, sessionDays } from '../../../projects/insights';
import { openFileInExistingLeaf } from '../../../utils/fileOpener';
import { openCreateTaskModal } from '../../modals/TaskFormModal';
import { usePlugin } from '../../pluginContext';
import { Icon } from '../../components/Icon';
import { home, label as homeText } from './shared';
import { periodStart, step, type Period, type portrait } from './review';

function elapsed(ms:number){
	const seconds=Math.floor(ms/1000);
	return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

function RoundLog({trace,minutes}:{trace:Trace;minutes:number}){
	const last=trace.events[trace.events.length-1];
	const terminal=['complete','stop','reset'].includes(last.action);
	return <details data-focus-trace>
		<summary>{homeText(last.action)} · {terminal?elapsed(last.elapsedMs)+' / ':''}{minutes}:00</summary>
		<ol>{trace.events.map((event,index)=><li key={index}>
			<time>{new Date(event.at+getEffectiveTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ')}</time>
			{homeText(event.action)} · {elapsed(event.elapsedMs)}
		</li>)}</ol>
	</details>;
}

export function FocusHistory({clock,scope,today,projects,range,filterDate}:{filterDate?:string;range?:import('./rows').Filters['range'];clock:Pomodoro;scope:string;today:Date;projects:ProjectIndex}){
	const {settings}=usePlugin();
	const {sessions,records:history}=useSyncExternalStore(clock.subscribe,clock.snapshot);
	const [period,setPeriod]=useState<Period>(range?.period??'week');
	const [anchor,setAnchor]=useState<Date|undefined>(range?.start);
	const [selected,select]=useState(filterDate?.length===10?filterDate:'');
	const [all,setAll]=useState(range?.kind==='focus');
	const [limit,more]=useState(40);
	const start=periodStart(anchor??today,period,settings.startOnMonday);
	const end=step(start,period,1);
	const dates:string[]=[];
	for(const d=new Date(start);d<end;d.setDate(d.getDate()+1))dates.push(formatDate(d));
	const pool=useMemo(()=>sessions.filter(s=>(!scope||(s.projectId??'none')===scope)&&(!filterDate||s.day.startsWith(filterDate))).slice().sort((a,b)=>b.end-a.end),[sessions,scope,filterDate]);
	const days=sessionDays(pool,dates,'');
	const total=days.reduce((sum,d)=>sum+d.minutes,0);
	const peak=Math.max(1,...days.map(d=>d.minutes));
	const records=useMemo(()=>history.filter(s=>(!scope||(s.projectId??'none')===scope)&&(!filterDate||s.day.startsWith(filterDate))&&(!range||range.kind!=='focus'||s.day>=dates[0]&&s.day<=dates[dates.length-1])&&(all||s.day===selected))
		.sort((a,b)=>b.end-a.end),[history,scope,all,selected,filterDate,range,dates]);
	const reset=()=>{select('');setAll(false);more(40);};
	const shift=(by:number)=>{reset();setAnchor(by?step(start,period,by):undefined);};
	return <section data-focus-history>
		<header data-focus-range>
			<div className={home('segments')}>{(['week','month'] as const).map(p=>
				<Button key={p} aria-pressed={p===period} onClick={()=>{setPeriod(p);shift(0);}}>{homeText(p)}</Button>)}</div>
		<div className={home('pager')}>
			<Button aria-label={homeText('previous')} onClick={()=>shift(-1)}><Icon icon="chevron-left"/></Button>
			<Button tooltip={dates[0]+' – '+dates.at(-1)} onClick={()=>shift(0)}>{period==='month'?dates[0].slice(0,7):dates[0].slice(5)+' – '+dates[6].slice(5)}</Button>
			<Button aria-label={homeText('next')} disabled={end>today} onClick={()=>shift(1)}><Icon icon="chevron-right"/></Button>
		</div>
		</header>
		<div data-focus-summary><strong>{label('focusSum',{minutes:total})}</strong>
			<span>{label('sessions',{count:days.reduce((sum,d)=>sum+d.items.length,0)})}</span>
			<small>{label('activeDays')} · {days.filter(d=>d.minutes>0).length}</small>
		</div>
		<div data-focus-toolbar>
			<strong>{selected||label('history')}</strong>
			<Button data-all-focus aria-pressed={all} onClick={()=>{reset();setAll(!all);}}>
				<Icon icon={all?'panel-right-close':'list'}/>{all?homeText('closeHistory'):label('allHistory')}
			</Button>
		</div>
		<div data-focus-body data-split={!!selected||all}>
		<div data-focus-chart data-monthly={period==='month'}>{days.map(({day,minutes},i)=>{
			const title=label('forDay',{day,minutes});
			return <Button key={day} aria-label={title} data-focus-day={day} aria-pressed={day===selected}
				onClick={()=>{reset();select(day===selected?'':day);}}>
				{period==='week'&&<small>{minutes||' '}</small>}
				<span><i style={{height:(100*minutes/peak)+'%'}}/></span>
				<small>{period==='week'||i===0||i===days.length-1||(i+1)%5===0&&i<26?Number(day.slice(-2)):''}</small>
			</Button>;
		})}</div>
		{(all||selected)&&<div data-focus-log key={selected||'all'} tabIndex={0} aria-label={label('history')}
			onScroll={({currentTarget:el})=>{if(el.scrollTop+el.clientHeight>=el.scrollHeight-48&&limit<records.length)more(n=>n+40);}}>
		{!records.length&&<p>{label('emptyFocus')}</p>}
		{records.slice(0,limit).map((s,i)=><div className={home('session')} data-focus-item key={s.trace?.id??s.end+'-'+i}>
			<div><strong>{s.label||homeText(s.trace?.mode??'focus')}</strong><small>{s.day} · {new Date(s.end+getEffectiveTimezoneOffset()*60000).toISOString().slice(11,16)}
				{s.projectId?' · '+projectName(projects,s.projectId):''}</small></div>
			{s.trace?<RoundLog trace={s.trace} minutes={s.minutes}/>:<span>{label('focusSum',{minutes:s.minutes})}</span>}
		</div>)}
		</div>}
		</div>
	</section>;
}

export function ProjectBoard({tasks, projects, scope, today,filter}: {
	filter?:(id:string)=>void;
	tasks:GCTask[];
	projects:ProjectIndex;
	scope:string;
	today:Date;
}) {
	const plugin = usePlugin();
	const [all, show] = useState(false);
	const date = formatDate(today);
	const tree = plugin.settings.enableTaskHierarchy !== false;
	const stats = useMemo(() => Array.from(projectStats(tasks, projects, date, tree).values())
		.sort((a,b) => Number(writable(b.p)) - Number(writable(a.p))
			|| (a.p.due ?? 'z').localeCompare(b.p.due ?? 'z')
			|| a.p.path.localeCompare(b.p.path)), [tasks, projects, date, tree]);
	const rows = scope ? stats.filter(row => row.p.id === scope) : stats;
	const summary = [
		['running', stats.filter(({p}) => p.status === 'active').length],
		['shortPause', stats.filter(({p}) => p.status === 'paused').length],
		['late', stats.filter(({p}) => writable(p) && p.due && isDay(p.due) && p.due < date).length],
		['pending', stats.reduce((sum, row) => sum + row.total - row.done, 0)],
	] as const;
	return <section className={home('card')} data-project-board>
		<header>
			<h3><Icon icon="folders"/>{label('projectDesk')}</h3>
			<Button className={home('primary')} onClick={() => openPicker(plugin, 'newProject')}>
				<Icon icon="plus"/>{label('newProject')}
			</Button>
		</header>
		<div data-portfolio aria-label={label('portfolio')}>
			{summary.map(([key, count]) => <div key={key}>
				<small>{label(key)}</small><strong>{count}</strong>
			</div>)}
		</div>
		{!rows.length && <p>{label('noProjects')}</p>}
		<div data-project-grid>
			{rows.slice(0, all ? rows.length : 8).map(({p, total, done}) => {
				const name = p.path.slice(p.path.lastIndexOf('/') + 1, -3);
				const progress = label('progress', {done, total});
				return <article key={p.id} data-project-row={p.id} aria-label={p.path}>
					<header>
						{filter?<Button data-project-name tooltip={p.path} onClick={()=>filter(p.id)}><span>{name}</span></Button>:<Tooltip text={p.path}><strong>{name}</strong></Tooltip>}
						{writable(p) && <Button data-project-add aria-label={label('addIn')+' · '+name}
							onClick={() => openCreateTaskModal({app:plugin.app, plugin, project:p, onSuccess:()=>{}})}>
							<Icon icon="plus"/>
						</Button>}
					</header>
					<Tooltip text={progress}><progress aria-label={name} aria-valuetext={progress} value={done} max={total || 1}/></Tooltip>
					<footer>
						<small>{done} / {total}</small>
						<Button aria-label={label('editProject')+' · '+name}
							onClick={() => openPicker(plugin, 'editProject', undefined, p)}><Icon icon="pencil"/></Button>
						<Button aria-label={label('goProject')+' · '+name}
							onClick={() => void openFileInExistingLeaf(plugin.app, p.path)}><Icon icon="file-text"/></Button>
					</footer>
				</article>;
			})}
		</div>
		{rows.length > 8 && <Button onClick={() => show(!all)}>{all ? label('showLess') : label('seeAll', {count:rows.length})}</Button>}
	</section>;
}

export function TagTimeline({groups,pick}: {
	groups:ReturnType<typeof portrait>['tagMonths'];
	pick:(tag:string,month:number)=>void;
}) {
	const [all,show]=useState(false);
	if(!groups.length)return null;
	return <details data-tag-timeline><summary>{label('monthTags')}</summary>
		{groups.slice(0,all?groups.length:8).map(({tag,months,count})=><div key={tag}>
			<Tooltip text={tag}><small>#{tag} · {count}</small></Tooltip>
			{months.map((n,i)=><Button key={i} disabled={!n} aria-label={tag+' · '+label('monthCount',{month:i+1,count:n})} onClick={()=>pick(tag,i+1)}>
				<i style={{height:Math.max(3,100*n/Math.max(...months))+'%'}}/></Button>)}
		</div>)}
		{groups.length>8&&<Button onClick={()=>show(!all)}>{all?label('showLess'):label('seeAll',{count:groups.length})}</Button>}
	</details>;
}
