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
import { membership, projectName } from '../../../projects/model';
import { ProjectScope, useProjectIndex } from '../../../projects/Scope';
import { availableViews } from '../../../settings/views';
import { formatDate } from '../../../dateUtils/dateUtilsIndex';
import { TaskRows } from './TaskRows';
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
import { home, type Selection } from './shared';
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
type Props = { mobile: boolean; annualFirst: boolean; today: Date };
export function Dashboard({ today, mobile, annualFirst }: Props) {
	const plugin = usePlugin(),
		projects = useProjectIndex(plugin.projects);
	const filters = useCalendarStore((s) => s.homeFilters) ?? empty;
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
	const props = { today, annualFirst, filters, reveal };
	const layout = readLayout(plugin.settings, mobile);
	const hasCards = layout.cards.some((c) => !c.off);
	const hasTasks = layout.cards.some((c) => !c.off && c.kind === 'tasks');
	return (
		<div ref={root}>
			{hasCards && (
				<ToolbarSlot inline={mobile}>
					<ProjectScope manage
						plugin={plugin}
						index={projects}
						scope={filters.project ?? ''}
						change={(project) => change({ project })}
					/>
				</ToolbarSlot>
			)}
			{hasCards && (filters.project || filters.date || filters.range) && (
				<div data-home-filters>
					{filters.project && (
						<Button onClick={() => change({ project: undefined })}>
							{projectName(projects, filters.project)} ×
						</Button>
					)}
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
			<Editor mobile={mobile} annualFirst={annualFirst} onSave={() => show(undefined)}>
				{(card) => {
					if (!ready && card.kind !== 'focus' && card.kind !== 'memo')
						return card.kind === 'tasks' && Array.isArray(preview) ? (
							<IndexingTasks
								tasks={filterRows(
									preview.filter(
										(t) =>
											(!card.project || membership(t, projects) === card.project) &&
											(!card.follow ||
												!filters.project ||
												membership(t, projects) === filters.project),
									),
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
	card: Card;
	reveal: (kind: Card['kind']) => void;
};
const Widget = memo(WidgetBody, (a, b) => {
	if (a.filters !== b.filters || a.today !== b.today || a.annualFirst !== b.annualFirst || a.reveal !== b.reveal)
		return false;
	const keys = new Set([...Object.keys(a.card), ...Object.keys(b.card)] as (keyof Card)[]);
	return Array.from(keys).every((key) => ['x', 'y', 'w', 'h'].includes(key) || a.card[key] === b.card[key]);
});
function WidgetBody({ today, annualFirst, filters, card, reveal }: WidgetProps) {
	useCalendarStore((s) => s.settingsVersion);
	const plugin = usePlugin(),
		projects = useProjectIndex(plugin.projects);
	const pool = useCalendarStore((s) => s.tasks);
	const { settings, pomodoro } = plugin;
	const [local, setLocal] = useState<Selection>(card.period === 'all' ? 'all' : 'period');
	const scope = card.project || (card.follow && filters.project) || '';
	const range = card.follow ? filters.range : undefined;
	const date = card.follow ? filters.date : undefined;
	const rows = useMemo(() => {
		const scoped = scope ? pool.filter((t) => membership(t, projects) === scope) : pool;
		if (date && ['review', 'focus'].includes(card.kind))
			return filterRows(scoped, { ...card, limit: scoped.length }, today, filters, settings.startOnMonday);
		return scoped;
	}, [pool, scope, projects, date, card.kind, filters, today, settings.startOnMonday]);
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
	if (card.project && card.follow && filters.project && card.project !== filters.project)
		return <p>{tr('没有匹配项目', 'No matching project')}</p>;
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
					drill={(value) => {
						change({ range: value, date: undefined, tag: undefined });
						reveal(value.kind === 'done' ? 'history' : value.kind === 'focus' ? 'focus' : 'tasks');
					}}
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
							? filterRows(pool, { ...card, limit: pool.length }, today, filters, settings.startOnMonday)
							: pool
					}
					projects={projects}
					scope={scope}
					today={today}
					filter={(project) => change({ project })}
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
		case 'tasks': {
			const tasks = taskRows;
			return (
				<section className={home('card')} data-task-widget>
					<header>
						<h3>{name('tasks')}</h3>
						<Button
							onClick={() =>
								openCreateTaskModal({
									app: plugin.app,
									plugin,
									project: projects.byId.get(scope),
									targetDate: today,
									onSuccess: () => plugin.calendarView?.render(),
								})
							}
						>
							{tr('添加任务', 'Add task')}
						</Button>
					</header>
					{tasks.length ? <TaskRows tasks={tasks} /> : <p>{tr('没有匹配任务', 'No matching tasks')}</p>}
				</section>
			);
		}
	}
}
