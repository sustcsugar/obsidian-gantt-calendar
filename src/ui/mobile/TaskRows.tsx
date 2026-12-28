import { Button } from '../components/Controls';
import { membership } from '../../projects/model';
import { ProjectBadge, useProjectIndex } from '../../projects/Scope';
import { projectActions } from '../../projects/actions';
import { notifyTask } from '../mobile/feedback';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { taskPaletteStyle } from '../taskPalette';
import { resolveAnchorDateField, type GCTask, type SortField } from '../../types';
import { bem, BLOCKS } from '../../utils/bem';
import { i18n } from '../../i18n/i18n';
import { Icon } from '../components/Icon';
import { ContextMenuTrigger } from '../components/ContextMenu';
import { usePlugin } from '../pluginContext';
import { isVirtualTask } from '../../tasks/virtualTaskGenerator';
import { updateTaskCompletion } from '../../tasks/taskUpdater';
import { completeRecurringTask } from '../../tasks/recurringTaskCompleter';
import { settleCompletedTask } from '../../tasks/completionSettlement';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { deleteTask } from '../../contextMenu/commands/deleteTask';
import { openEditTaskModal, openCreateTaskModal } from '../modals/TaskFormModal';
import { useCalendarStore } from '../store/calendarStore';
import { mobileDateFields } from './choiceIcons';
import { agendaCompletion, dateFields, daily, dateId, unscheduled } from './model';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import type { ListRow } from '../utils/listProjection';
import { taskKey, useMobileCompletion } from './MobileCompletion';

export const mobile = (name:string) => bem(BLOCKS.MOBILE,name);
const labels: Record<string,()=>string> = {
	agenda: () => i18n.t('mobile.agenda'),
	library: () => i18n.t('mobile.library'),
	today: () => i18n.t('mobile.today'),
	late: () => i18n.t('mobile.late'),
	done: () => i18n.t('mobile.done'),
	unscheduled: () => i18n.t('mobile.unscheduled'),
	incomplete: () => i18n.t('mobile.incomplete'),
	cancelled: () => i18n.t('mobile.cancelled'),
	all: () => i18n.t('mobile.all'),
	status: () => i18n.t('mobile.status'),
	priority: () => i18n.t('mobile.priority'),
	tags: () => i18n.t('mobile.tags'),
	empty: () => i18n.t('mobile.empty'),
	noResults: () => i18n.t('mobile.noResults'),
	search: () => i18n.t('mobile.search'),
	searchFiltered: () => i18n.t('mobile.searchFiltered'),
	clearSearch: () => i18n.t('mobile.clearSearch'),
	byDate: () => i18n.t('mobile.byDate'),
	byCreated: () => i18n.t('mobile.byCreated'),
	byPriority: () => i18n.t('mobile.byPriority'),
	sort: () => i18n.t('mobile.sort'),
	tree: () => i18n.t('mobile.tree'),
	treeMode: () => i18n.t('mobile.treeMode'),
	flatMode: () => i18n.t('mobile.flatMode'),
	levels: () => i18n.t('mobile.levels'),
	collapseAll: () => i18n.t('mobile.collapseAll'),
	expandAll: () => i18n.t('mobile.expandAll'),
	filter: () => i18n.t('mobile.filter'),
	side: () => i18n.t('mobile.side'),
	main: () => i18n.t('mobile.main'),
	new: () => i18n.t('mobile.new'),
	prev: () => i18n.t('mobile.prev'),
	next: () => i18n.t('mobile.next'),
	fold: () => i18n.t('mobile.fold'),
	menu: () => i18n.t('mobile.menu'),
	timeline: () => i18n.t('mobile.timeline'),
	refresh: () => i18n.t('mobile.refresh'),
	settings: () => i18n.t('mobile.settings'),
	source: () => i18n.t('mobile.source'),
	copy: () => i18n.t('mobile.copy'),
	delete: () => i18n.t('mobile.delete'),
	toggle: () => i18n.t('mobile.toggle'),
	dates: () => i18n.t('mobile.dates'),
	failed: () => i18n.t('mobile.failed'),
	more: () => i18n.t('mobile.more'),
	reset: () => i18n.t('mobile.reset'),
	show: () => i18n.t('mobile.show'),
};
export const label = (key:string) => labels[key]();
export const priorityName = (name:string) => {
	switch (name) {
		case 'highest': return i18n.t('common.priority.highest');
		case 'high': return i18n.t('common.priority.high');
		case 'medium': return i18n.t('common.priority.medium');
		case 'low': return i18n.t('common.priority.low');
		case 'lowest': return i18n.t('common.priority.lowest');
		default: return i18n.t('common.priority.normal');
	}
};
export const rowKey = taskKey;
const pending = new Set<string>();

export interface MobileRowStatus {
 progress?: { leafDone: number; leafTotal: number };
 relationWarning?: boolean;
 searchHit?: string;
 hiddenCount?: number;
 onRevealHidden?: () => void;
}
interface MobileRowProps extends MobileRowStatus {
 task:GCTask;
 date?:Date;
 sortField?:SortField;
 onScheduled?:(day:Date)=>void;
 compact?:boolean;
 trailing?:ReactNode;
 row?:ListRow;
 /** 只用于当前搜索命中的高亮；不改变任务文本与过滤规则。 */
 query?:string;
}

function highlighted(text:string,query?:string){
 const needle=query?.trim().toLowerCase();
 if(!needle)return text;
 const at=text.toLowerCase().indexOf(needle);
 if(at<0)return text;
 return <>{text.slice(0,at)}<mark>{text.slice(at,at+needle.length)}</mark>{text.slice(at+needle.length)}</>;
}

function rowDates(task: GCTask, selected?: Date, sortField?: SortField) {
 const sorted = sortField === 'priority' || sortField === 'description' ? undefined : sortField;
 if (sorted === 'completionDate' && !task.completionDate) return i18n.t('mobile.noCompletionDate');
 // A day heading already identifies the date. In the library show the active sort key first.
 const anchor = selected ? null : sorted && task[sorted] ? sorted : resolveAnchorDateField(task);
 const timeFields = selected && agendaCompletion(task) ? ['completionDate'] as const : dateFields;
 const day = selected ?? (anchor && task[anchor]);
 if (!day) return null;
 const dayId = dateId(day);
 const times = timeFields.filter(field =>
  field !== anchor && task[field] && task.datePrecision?.[field] === 'time'
  && (!selected || dateId(task[field]) === dayId)
 ).reverse();
 const fields = anchor ? [anchor, ...times] : times;
 if (!fields.length) return null;
 return fields.map((field, index) => {
  const value = task[field]!;
  const { icon, label } = mobileDateFields[field];
  const name = field === 'completionDate' ? i18n.t('mobile.sortFields.completionDate') : label();
  const timed = task.datePrecision?.[field] === 'time';
  const showDay = field === anchor || dateId(value) !== dayId;
  const text = formatDate(value, !timed ? 'yyyy-MM-dd' : showDay ? 'yyyy-MM-dd HH:mm' : 'HH:mm');
  const range = field === 'dueDate' && fields[index - 1] === 'startDate';
  return <Fragment key={field}>
   {range && <span> – </span>}
   <time dateTime={formatDate(value, timed ? 'yyyy-MM-ddTHH:mm' : 'yyyy-MM-dd')} title={name}>
    <span role="img" aria-label={name}><Icon icon={icon}/></span>
    {text}
   </time>
  </Fragment>;
 });
}

export function MobileRow({
 task:t,
 date,
 sortField,
 onScheduled,
 compact=false,
 trailing,
 row,
 query,
 progress,
 relationWarning,
 searchHit,
 hiddenCount,
 onRevealHidden,
}:MobileRowProps){
 const plugin=usePlugin(), {app,settings,taskCache}=plugin;
 const completion=useMobileCompletion();
 const [busy,setBusy]=useState(false);
 const formats=settings.enabledTaskFormats;
 const key=rowKey(t);
 const done=completion?completion.isDone(t):t.completed;
 const leaving=completion?.isLeaving(t)??false;
 const unavailable=busy||(completion?.isBusy(t)??false);
 const source=()=>void openFileInExistingLeaf(app,t.filePath,t.lineNumber);
 const virtual=isVirtualTask(t);
 const edit=(field?:'priority'|'tags'|'dueDate')=>{
  if(virtual)return;
  openEditTaskModal(app,t,formats,()=>{},true,plugin,false,field,onScheduled);
 };
  const toggle=async()=>{
  if(virtual)return;
  if(completion){await completion.toggle(t);return;}
  if(pending.has(key))return;
  pending.add(key);setBusy(true);
  try{
    const completing=!t.completed;
    // 写回返回文件里实际写入的那一行（锁内最新），结算用它而不是渲染时的 t（复审 v4 F-1）
    const saved=!t.completed&&t.repeat
      ?await completeRecurringTask(app,t,formats,resolveAnchorDateField(t)??'dueDate')
      :await updateTaskCompletion(app,t,!t.completed,formats);
    // 写回成功后结算关联专注会话（仅完成方向；取消完成或写回抛错都不结算）
    if(completing)settleCompletedTask(saved);
   await taskCache.refreshFile(t.filePath);
   useCalendarStore.getState().notifyTasksUpdated(taskCache.getAllTasks('TaskRows.toggle'),t.filePath);
  }catch{notifyTask(label('failed'));}
  finally{pending.delete(key);setBusy(false);}
 };
 const actions=[
  {key:'source',title:<span className={mobile('path')}>{label('source')} · {t.filePath}</span>,icon:'file-text',onClick:source},
  ...virtual?[]:[
   ...projectActions(plugin,t),
   {key:'date',title:label('dates'),icon:'calendar',onClick:()=>edit('dueDate')},
   {key:'copy',title:label('copy'),icon:'copy',onClick:()=>openCreateTaskModal({app,plugin,copyFrom:t,onSuccess:()=>{}})},
   {key:'delete',title:label('delete'),icon:'trash',onClick:()=>void deleteTask(app,t,()=>{})}
  ]
 ];
 const detail = rowDates(t, date, sortField);
 const recurrence=t.repeat?<Icon icon="repeat" aria-label={i18n.t('modals.editTask.recurrenceLabel')}/>:null;
 const projectIndex=useProjectIndex(plugin.projects);
 const badge=plugin.projects&&membership(t,projectIndex)!=='none'?<ProjectBadge plugin={plugin} task={t}/>:null;
 const compactInfo:ReactNode[] = detail?[detail]:[];
 const stats=row?.stats ?? progress;
 const warning=row?.warning || relationWarning;
 const hidden=row?.hidden ?? hiddenCount ?? 0;
 if(compact){
  if(recurrence)compactInfo.push(recurrence);
  if(badge)compactInfo.push(badge);
  if(stats)compactInfo.push(<span key="stats" data-tree-stats>{stats.leafDone}/{stats.leafTotal}</span>);
  if(warning)compactInfo.push(
   <span key="warning" role="img" aria-label={i18n.t('views.listMode.relationWarning')} title={i18n.t('views.listMode.relationWarning')}><Icon icon="alert-triangle"/></span>
  );
  if(searchHit)compactInfo.push(<span key="hit" className={mobile('hit')}><mark>{searchHit}</mark></span>);
 }
 const info=compact
  ?compactInfo.length?<small>{compactInfo.map((part,i)=><Fragment key={i}>{i>0?' · ':null}{part}</Fragment>)}</small>:null
  :detail||recurrence||badge?<small>{detail} {recurrence} {badge}</small>:null;
 const revealCount=!compact&&hiddenCount&&hiddenCount>0&&onRevealHidden?hiddenCount:0;
 const hasStatus=!compact&&!!(progress||relationWarning||searchHit||revealCount);
 return <ContextMenuTrigger sections={[{items:actions}]}>
  <div className={mobile('row')} data-compact-row={compact?'true':undefined} data-done={done} data-leaving={leaving?'true':undefined} data-priority={t.priority} style={t.status?{
    ...taskPaletteStyle(t.status),
    backgroundColor:'var(--task-bg-color, var(--background-primary))',
    color:'var(--task-text-color, var(--text-normal))'
   }:undefined}>
   <Button aria-label={label('toggle')} aria-pressed={done} disabled={unavailable||virtual} onClick={()=>void toggle()}>
    <Icon icon={done?'check-square':'square'}/>
   </Button>
   <Button className={mobile('text')} onClick={()=>virtual?source():edit()}>
    <span>{compact?highlighted(t.description,query):t.description}</span>{info}
   </Button>
   {compact&&hidden>0&&onRevealHidden&&(
    <Button
     type="button"
     className={mobile('reveal')}
     aria-label={i18n.t('views.listMode.showHidden',{count:hidden})}
     onPointerDown={e=>e.stopPropagation()}
     onClick={e=>{e.stopPropagation();onRevealHidden();}}
    >+{hidden}</Button>
   )}
   {hasStatus&&<span className={mobile('status')}>
    {progress&&<span className={mobile('stats')} title={i18n.t('views.listMode.progress',{done:progress.leafDone,total:progress.leafTotal})}>
     <progress max={progress.leafTotal} value={progress.leafDone}/><small>{progress.leafDone}/{progress.leafTotal}</small>
    </span>}
    {relationWarning&&<span className={mobile('warning')} role="img" aria-label={i18n.t('views.listMode.relationWarning')} title={i18n.t('views.listMode.relationWarning')}><Icon icon="alert-triangle"/></span>}
    {searchHit&&<span className={mobile('hit')}><mark>{searchHit}</mark></span>}
    {revealCount>0&&onRevealHidden&&<Button type="button" className={mobile('reveal')} aria-label={i18n.t('views.listMode.showHidden',{count:revealCount})}
      onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();onRevealHidden();}}>+{revealCount}</Button>}
   </span>}
   {!virtual&&!date&&unscheduled(t)&&<Button aria-label={label('dates')} onClick={()=>edit('dueDate')}><Icon icon="calendar-plus"/></Button>}
   {!virtual&&t.priority&&t.priority!=='normal'&&<Button data-flag aria-label={priorityName(t.priority)} onClick={()=>edit('priority')}><Icon icon="flag"/></Button>}
   {!virtual&&!!t.tags?.length&&<Button aria-label={t.tags.join(', ')} onClick={()=>edit('tags')}><Icon icon="tag"/></Button>}
   {trailing}
  </div>
 </ContextMenuTrigger>;
}

export function AgendaList({tasks,date,today,compact=false}:{tasks:GCTask[];date:Date;today:Date;compact?:boolean}){
 const completion=useMobileCompletion();
 const [hideLate,setHideLate]=useState(false),[showDone,setShowDone]=useState(false);
 const [collapsedDay,setCollapsedDay]=useState<string|null>(null);
 const day=dateId(date), expanded=collapsedDay!==day;
 const {late,open,done}=useMemo(()=>daily(tasks,date,today),[tasks,date,today]);
 const rows=(items:GCTask[],selected?:Date)=><div className={mobile('group')}>{items.map(t=>
  <div key={rowKey(t)} className={mobile('row-shell')} data-leaving={completion?.isLeaving(t)?'true':undefined}><MobileRow task={t} date={selected} compact={compact}/></div>
 )}</div>;
 return <>
  {!!late.length&&<><Button type="button" data-agenda-group="late" className={mobile('late')} aria-expanded={!hideLate} onClick={()=>setHideLate(!hideLate)}>
   <Icon icon={hideLate?'chevron-right':'chevron-down'}/>{label('late')} · {late.length}</Button>{!hideLate&&rows(late)}</>}
  <Button type="button" data-agenda-group="open" className={mobile('progress')} aria-expanded={expanded}
   onClick={()=>setCollapsedDay(expanded?day:null)}>
   <Icon icon={expanded?'chevron-down':'chevron-right'}/>
   <strong>{day===dateId(today)?label('today'):formatDate(date,'MM-dd')}</strong>
   <small>{done.length} / {open.length+done.length}</small>
  </Button>
  {expanded&&(open.length?rows(open,date):!done.length&&<p>{label('empty')}</p>)}
  {!!done.length&&<><Button type="button" data-agenda-group="done" aria-expanded={showDone} onClick={()=>setShowDone(!showDone)}><Icon icon={showDone?'chevron-down':'chevron-right'}/>{label('done')} · {done.length}</Button>{showDone&&rows(done,date)}</>}
 </>;
}
