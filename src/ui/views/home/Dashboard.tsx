import type { GCTask } from '../../../types';
import { IndexingTasks } from '../../components/IndexingTasks';
import {
	memo,
	useEffect,
	useSyncExternalStore,
	useMemo,
	useRef,
	useState,
	useLayoutEffect,
	Component,
	type ReactNode,
} from 'react';
import { tr } from '../../../memo/model';
import { label } from '../../../projects/model';
import { openPicker } from '../../../projects/Picker';
import { Icon } from '../../components/Icon';
import { cardState, singleProject, selectHomeProject } from './cardQuery';
import { projectView, useViewQuery } from '../viewQuery';
import { QueryToolbar } from '../taskTable/query/TaskQueryToolbar';
import { useProjectIndex } from '../../../projects/Scope';
import { availableViews } from '../../../settings/views';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { TaskRows, ReviewTaskRows } from './TaskRows';
import { openCreateTaskModal } from '../../modals/TaskFormModal';
import { MemoStrip } from '../../components/MemoStrip';
import { ToolbarSlot } from '../../components/ToolbarSlot';
import { Button } from '../../components/Controls';
import { useCalendarStore } from '../../store/calendarStore';
import { usePlugin } from '../../pluginContext';
import { Annual } from './Annual';
import { FocusCard } from './FocusCard';
import { Review, History } from './HomeView';
import { ProjectBoard } from './Insights';
import { Editor, name } from './Editor';
import { readLayout, type Card } from './layout';
import { home, label as homeLabel, type Selection } from './shared';
import { filterRows, reviewFor, type Filters } from './rows';
import { periodStart, summarize } from './review';

class Guard extends Component<{ children: ReactNode }> {
	state = { failed: false };
	static getDerivedStateFromError() {
		return { failed: true };
	}
	render() {
		return this.state.failed ? (
			<Button onClick={() => this.setState({ failed: false })}>
				{tr('加载失败，重试', 'Failed to load. Retry')}
			</Button>
		) : (
			this.props.children
		);
	}
}
const empty: Filters = {};
const none = () => null;
const noop = () => () => {};
function Deferred({ children }: { children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const [visible, show] = useState(typeof IntersectionObserver === 'undefined');
	useEffect(() => {
		if (!ref.current || visible) return;
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) show(true);
			},
			{ rootMargin: '500px' },
		);
		observer.observe(ref.current);
		return () => observer.disconnect();
	}, [visible]);
	return <div ref={ref}>{visible ? children : <span role="status">…</span>}</div>;
}
function change(patch: Filters) {
	useCalendarStore.setState((s) => ({ homeFilters: { ...s.homeFilters, ...patch } }));
}
function clear() {
	useCalendarStore.setState({ homeFilters: undefined });
}
type Props = { mobile: boolean; annualFirst: boolean; today: Date; onEditing?: (editing: boolean) => void };
export function Dashboard({ today, mobile, annualFirst, onEditing }: Props) {
	const plugin = usePlugin(),
		projects = useProjectIndex(plugin.projects);
	const drill = useCalendarStore((s) => s.homeFilters) ?? empty;
	const tasks = useCalendarStore(s=>s.tasks);
	const hierarchy = useCalendarStore(s=>s.hierarchy);
	const {rows,controls,predicate,now} = useViewQuery('home', tasks);
	const project=singleProject(controls.expression);
	const filters=useMemo(()=>({...drill,project}),[drill,project]);
	const section = useCalendarStore((s) => s.homeSection);
	const root = useRef<HTMLDivElement>(null);
	const [detail, show] = useState<Card>();
	useCalendarStore((s) => s.settingsVersion);
	function reveal(kind: Card['kind'], follow = true) {
		const target = root.current?.querySelector<HTMLElement>(
			'[data-widget="' + kind + '"]' + (follow ? '[data-follow=true]' : ''),
		);
		if (!target) show({ kind, id: 'details', follow: true, w: 12, x: 0, y: 0, h: 6 });
		else {
			show(undefined);
			target.scrollIntoView?.({ block: 'nearest' });
		}
	}
	useLayoutEffect(() => {
		if (!section) return;
		reveal(section.target, false);
		if (section.target === 'history') change({ date: undefined, tag: undefined, range: undefined });
		useCalendarStore.setState({ homeSection: undefined });
	}, [section]);
	const ready = useCalendarStore((s) => s.tasksReady);
	const cache = plugin.taskCache;
	const preview = useSyncExternalStore(cache?.subscribePreview ?? noop, cache?.getPreview ?? none);
	const props = { today, annualFirst, filters, reveal, rows, now, predicate, dismissDetails: () => show(undefined),
		selectProject:(id:string)=>controls.changeFilter(selectHomeProject(controls.expression,id)),
	};
	const layout = readLayout(plugin.settings, mobile);
	const hasCards = layout.cards.some((c) => !c.off);
	const hasTasks = layout.cards.some((c) => !c.off && c.kind === 'tasks');
	return (
		<div ref={root}>
			{hasCards && (
				<ToolbarSlot inline={mobile}>
					{layout.cards.some(c=>!c.off && c.kind!=='memo' && c.follow) &&
						<QueryToolbar query={controls} sortable={false}/>}
					{plugin.projects && <Button data-task-projects aria-label={label('manage')} onClick={()=>openPicker(plugin,'manage')}>
						<Icon icon="folder-cog"/>
					</Button>}
				</ToolbarSlot>
			)}
			{hasCards && (filters.date || filters.range) && (
				<div data-home-filters>
					{filters.date && (
						<Button onClick={() => change({ date: undefined, tag: undefined })}>
							{filters.date} {filters.tag} ×
						</Button>
					)}
					{filters.range && (
						<Button onClick={() => change({ range: undefined })}>
							{formatDate(filters.range.start)} ·{' '}
							{
								{
									all: tr('总数', 'Total'),
									open: tr('未完成', 'Open'),
									done: tr('已完成', 'Completed'),
									focus: tr('专注', 'Focus'),
								}[filters.range.kind]
							}{' '}
							×
						</Button>
					)}
					<Button onClick={clear}>{tr('全部清除', 'Clear all')}</Button>
				</div>
			)}
			{detail && (
				<div
					data-details
					ref={(el) => {
						el?.scrollIntoView?.({ block: 'nearest' });
					}}
				>
					<Button onClick={() => show(undefined)}>{tr('关闭明细', 'Close details')}</Button>
					{ready && (
						<Guard>
							<Widget key={detail.kind} {...props} card={detail} />
						</Guard>
					)}
				</div>
			)}
			{!ready && !hasTasks && hasCards && Array.isArray(preview) && <IndexingTasks tasks={preview} />}
			<Editor mobile={mobile} onEditing={onEditing} annualFirst={annualFirst} onSave={() => show(undefined)}>
				{(card) => {
					if (!ready && card.kind !== 'focus' && card.kind !== 'memo')
						return card.kind === 'tasks' && Array.isArray(preview) ? (
							<IndexingTasks
								tasks={filterRows(
									projectView(card.follow && predicate ? preview.filter(predicate) : preview,
										projects,hierarchy,cardState(card),false,today,plugin.settings.startOnMonday).rows,
									card,
									today,
									filters,
									plugin.settings.startOnMonday,
								)}
							/>
						) : (
							<p role="status">
								{name(card.kind)} · {tr('正在索引', 'Indexing')}
							</p>
						);
					const body = (
						<Guard>
							<Widget {...props} card={card} />
						</Guard>
					);
					return card.kind === 'annual' || card.kind === 'projects' ? <Deferred>{body}</Deferred> : body;
				}}
			</Editor>
		</div>
	);
}
type WidgetProps = {
	today: Date;
	annualFirst: boolean;
	filters: Filters;
	rows:GCTask[];
	now:Date;
	predicate?: (task:GCTask)=>boolean;
	selectProject:(id:string)=>void;
	card: Card;
	reveal: (kind: Card['kind']) => void;
	dismissDetails: () => void;
};
const Widget = memo(WidgetBody, (a, b) => {
	if (a.now !== b.now || a.rows !== b.rows || a.filters !== b.filters || a.today !== b.today || a.annualFirst !== b.annualFirst || a.reveal !== b.reveal)
		return false;
	const keys = new Set([...Object.keys(a.card), ...Object.keys(b.card)] as (keyof Card)[]);
	return Array.from(keys).every((key) => ['x', 'y', 'w', 'h'].includes(key) || a.card[key] === b.card[key]);
});
function WidgetBody({ today, annualFirst, filters, card, reveal, dismissDetails, rows:following, selectProject, now, predicate }: WidgetProps) {
	useCalendarStore((s) => s.settingsVersion);
	const plugin = usePlugin(),
		projects = useProjectIndex(plugin.projects);
	const tasks = useCalendarStore((s) => s.tasks);
	const hierarchy = useCalendarStore(s=>s.hierarchy);
	const pool = card.follow?following:tasks;
	const state = useMemo(()=>cardState(card),[card]);
	const fixed = singleProject(state.expression);
	const { settings, pomodoro } = plugin;
	const [local, setLocal] = useState<Selection>(card.period === 'all' ? 'all' : 'period');
	const scope = fixed || (card.follow && filters.project) || '';
	const range = card.follow ? filters.range : undefined;
	const date = card.follow || card.kind === 'annual' ? filters.date : undefined;
	const projection = useMemo(()=>projectView(pool,projects,hierarchy,state,false,now,settings.startOnMonday),
		[pool,projects,hierarchy,state,now,settings.startOnMonday]);
	const planFilter = useMemo(()=>{
		const home = card.follow ? predicate : undefined;
		const local = projection.predicate;
		if (!home || !local) return home ?? local;
		return (task:GCTask)=>home(task) && local(task);
	},[card.follow,predicate,projection.predicate]);
	const rows = useMemo(() => {
		const scoped = projection.rows;
		if (date && ['review', 'focus'].includes(card.kind))
			return filterRows(scoped, { ...card, limit: scoped.length }, today, filters, settings.startOnMonday);
		return scoped;
	}, [projection, date, card, filters, today, settings.startOnMonday]);
	const taskRows = useMemo(
		() => (card.kind === 'tasks' ? filterRows(rows, card, today, filters, settings.startOnMonday) : []),
		[rows, card, today, filters, settings.startOnMonday],
	);
	const selection = date ? { date, tag: filters.tag } : range?.kind === 'done' ? 'period' : local;
	function choose(value: Selection) {
		setLocal(typeof value === 'object' ? 'period' : value);
		change(
			typeof value === 'object'
				? { date: value.date, tag: value.tag, range: undefined }
				: { date: undefined, tag: undefined },
		);
	}
	function pick(value: Selection) {
		choose(value);
		reveal('history');
	}
	if (card.kind === 'memo') {
		if (!availableViews(settings).includes('memo'))
			return (
				<Button
					onClick={() => {
						const { setting } = plugin.app as unknown as {
							setting?: { open(): void; openTabById(id: string): void };
						};
						setting?.open();
						setting?.openTabById('gantt-calendar');
					}}
				>
					{tr('请在设置中启用随想', 'Enable Memos in settings')}
				</Button>
			);
		return (
			<MemoStrip
				key={String(card.latest)}
				day={date?.length === 10 ? date : formatDate(today)}
				home
				dashboard={card}
			/>
		);
	}
	if (scope && !projects.byId.has(scope) && !['none', ':missing', ':conflict'].includes(scope))
		return <p>{tr('项目失效，请重新选择', 'Project unavailable. Select another project.')}</p>;
	if (fixed && card.follow && filters.project && fixed !== filters.project)
		return <p>{tr('没有匹配项目', 'No matching project')}</p>;
	function taskList(tasks: GCTask[], close?: () => void) {
		return (
			<section className={home('card')} data-task-widget>
				<header>
					<h3>{close ? homeLabel('count', { count: tasks.length }) : name('tasks')}</h3>
					<Button
						onClick={() => {
							close?.();
							openCreateTaskModal({
								app: plugin.app,
								plugin,
								project: projects.byId.get(scope),
								targetDate: today,
								onSuccess: () => plugin.calendarView?.render(),
							});
						}}
					>
						{tr('添加任务', 'Add task')}
					</Button>
				</header>
				{!tasks.length ? (
					<p>{tr('没有匹配任务', 'No matching tasks')}</p>
				) : close ? (
					<ReviewTaskRows tasks={tasks} close={close} />
				) : (
					<TaskRows tasks={tasks} />
				)}
			</section>
		);
	}
	switch (card.kind) {
		case 'review':
			return (
				<Review
					key={card.period}
					card={card}
					tasks={rows}
					today={today}
					embeddedProject={scope}
					selectDate={pick}
					dismissDetails={dismissDetails}
					renderTasks={taskList}
				/>
			);
		case 'history': {
			const index = reviewFor(rows);
			const period = range?.period ?? (card.period === 'month' ? 'month' : 'week');
			const start = range?.start ?? periodStart(today, period, settings.startOnMonday);
			const selected = selection;
			return (
				<History
					key={JSON.stringify(selected)}
					index={index}
					limit={card.limit}
					selection={selected}
					choose={(value) => {
						if (card.follow) choose(value);
						else setLocal(value);
					}}
					periodTasks={summarize(index, start, period).tasks}
				/>
			);
		}
		case 'annual':
			return (
				<Annual
					key={card.year}
					card={card}
					index={reviewFor(rows)}
					tasks={rows}
					today={today}
					annualFirst={annualFirst}
					planSources={tasks}
					planFilter={planFilter}
					embedded={false}
					selection={selection}
					select={choose}
					pick={pick}
				>
					{null}
				</Annual>
			);
		case 'projects':
			return plugin.projects ? (
				<ProjectBoard
					tasks={
						date
							? filterRows(rows, { ...card, limit: rows.length }, today, filters, settings.startOnMonday)
							: rows
					}
					projects={projects}
					scope={scope}
					today={today}
					filter={selectProject}
				/>
			) : (
				<p>{tr('项目服务不可用', 'Projects unavailable')}</p>
			);
		case 'focus':
			return pomodoro ? (
				<FocusCard
					filterDate={date}
					key={String(card.stats) + String(range?.start) + range?.kind + date}
					range={range}
					statsFirst={card.stats || range?.kind === 'focus'}
					scope={scope}
					projects={projects}
					clock={pomodoro}
					today={today}
					tasks={rows}
				/>
			) : (
				<p>{tr('计时器不可用', 'Clock unavailable')}</p>
			);
		case 'tasks':
			return taskList(taskRows);
	}
}
