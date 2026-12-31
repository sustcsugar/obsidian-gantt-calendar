import { ToolbarTarget } from '../../components/ToolbarSlot';
import { Modal } from '../../components/Modal';
import { FocusHistory } from './Insights';
import { Dashboard } from './Dashboard';

import { availableViews } from '../../../settings/views';
import { Button, TextInput } from '../../components/Controls';
import { useProjectIndex } from '../../../projects/Scope';
import { reviewFor } from './rows';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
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
import { anchorDate, type buildReview, periodStart, step, summarize, type Period } from './review';
import { home, label, type HomeKey, type Selection } from './shared';
import { Annual } from './Annual';
import { tr } from '../../../memo/model';
import { FocusCard } from './FocusCard';

type ReviewMetric = NonNullable<import('./rows').Filters['range']>['kind'];
type Index = ReturnType<typeof buildReview>;
const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function Metric({ name, value, note }: { name: HomeKey; value: number | string; note?: string }) {
	return (
		<div>
			<small>{label(name)}</small>
			<strong>{value}</strong>
			{note && <small>{note}</small>}
		</div>
	);
}

function FocusMinutes({ clock, start, end, scope }: { scope: string; clock: Pomodoro; start: string; end: string }) {
	const { sessions } = useSyncExternalStore(clock.subscribe, clock.snapshot);
	return (
		<Metric
			name="focusTime"
			value={sessions.reduce(
				(sum, s) =>
					s.day >= start && s.day < end && (!scope || (s.projectId ?? 'none') === scope)
						? sum + s.minutes
						: sum,
				0,
			)}
		/>
	);
}

function Pager({ title, change, nextDisabled }: { title: string; change: (n: number) => void; nextDisabled: boolean }) {
	const [start, end] = title.split(' – ');
	return (
		<div className={home('pager')}>
			<Button aria-label={label('previous')} onClick={() => change(-1)}>
				<Icon icon="chevron-left" />
			</Button>
			<Button onClick={() => change(0)} aria-label={title} tooltip={label('current')}>
				<span>
					{start}
					{end && <span> – {end}</span>}
				</span>
			</Button>
			<Button aria-label={label('next')} disabled={nextDisabled} onClick={() => change(1)}>
				<Icon icon="chevron-right" />
			</Button>
		</div>
	);
}

// Fit each count over its own bar. Only neighbouring labels that would
// touch need another line, even when the two edge labels are inset.
function useCountLabels(values: number[], enabled: boolean, firstDay: string) {
	const plot = useRef<HTMLDivElement>(null);
	const [labels, setLabels] = useState<{ rows: number; offsets: { left: number; row: number }[] }>();
	const counts = values.join(',');
	useLayoutEffect(() => {
		const node = plot.current;
		if (!node || !enabled || typeof ResizeObserver === 'undefined') return;
		const numbers = Array.from(node.querySelectorAll('b'));
		const measure = () => {
			const width = node.clientWidth;
			if (!width) return;
			const ends: number[] = [];
			const gap = numbers.length === 7 ? 2 : 0;
            const slot = (width + gap) / numbers.length;
			const offsets = numbers.map((label, i) => {
				const size = label.offsetWidth;
				if (!size) return { left: 0, row: 0 };
				const center = (i + 0.5) * slot - gap / 2;
				const start = Math.max(1, Math.min(center - size / 2, width - size - 1));
				let row = 0;
				while (row < ends.length && ends[row] + 4 > start) row++;
				ends[row] = start + size;
				return { left: start - center + size / 2, row };
			});
			const rows = Math.max(1, ends.length);
			setLabels((old) =>
				old?.rows === rows &&
				old.offsets.length === offsets.length &&
				offsets.every(({ left, row }, i) => old.offsets[i].left === left && old.offsets[i].row === row)
					? old
					: { rows, offsets },
			);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		for (const label of numbers) observer.observe(label);
		return () => observer.disconnect();
	}, [enabled, counts, firstDay]);
	return { plot, labels: enabled ? labels : undefined };
}

function Bars({
	dashboard,
	values,
	labels,
	keys,
	pick,
}: {
	dashboard: boolean;
	values: number[];
	labels: string[];
	keys: string[];
	pick: (date: string) => void;
}) {
	const max = Math.max(1, ...values);
	const layout = useCountLabels(values, dashboard, keys[0]);
	return (
		<div
			ref={layout.plot}
			className={home('bars')}
			data-size={values.length}
			data-stagger={!dashboard && values.length > 7 && max >= 10}
			style={
				layout.labels
					? ({ '--review-labels': layout.labels.rows * 15 + 'px' } as React.CSSProperties)
					: undefined
			}
		>
			{values.map((count, i) => {
				const offset = layout.labels?.offsets[i];
				const date = keys[i],
					title = label('dayCount', { date, count });
				return (
					<Button key={date} data-day={date} aria-label={title} disabled={!count} onClick={() => pick(date)}>
						<b style={offset ? { left: offset.left, bottom: offset.row * 15 } : undefined}>{count || ''}</b>
						<span>
							<i style={{ height: (count ? Math.max(5, (100 * count) / max) : 0) + '%' }} />
						</span>
						<small>{labels[i]}</small>
					</Button>
				);
			})}
		</div>
	);
}

export function History({
	index,
	periodTasks,
	onSource,
	selection,
	choose,
	limit,
}: {
	limit?: number;
	index: Index;
	periodTasks: GCTask[];
	onSource?: () => void;
	selection: Selection;
	choose: (s: Selection) => void;
}) {
	const { app } = usePlugin();
	const [query, setQuery] = useState('');
	const rows = useMemo(() => {
		const search = query.trim().toLowerCase();
		let pool: GCTask[];
		if (selection === 'period') pool = periodTasks;
		else if (selection === 'unknown') pool = index.unknown;
		else if (selection === 'all') pool = [...index.done, ...index.unknown];
		else
			pool = index.done.filter(
				(t) =>
					formatDate(t.completionDate).startsWith(selection.date) &&
					(!selection.tag || t.tags?.includes(selection.tag)),
			);
		return search
			? pool.filter((t) =>
					[t.description, t.filePath, ...(t.tags ?? []).map((tag) => '#' + tag)].some((s) =>
						s.toLowerCase().includes(search),
					),
				)
			: pool;
	}, [index, periodTasks, query, selection]);
	return (
		<section className={home('card')} data-history>
			<header>
				<h3>
					<Icon icon="history" />
					{label('history')}
				</h3>
				<small>{label('count', { count: rows.length })}</small>
			</header>
			<div className={home('segments')}>
				{(['period', 'all', 'unknown'] as const).map((scope) => (
					<Button
						key={scope}
						data-scope={scope}
						aria-pressed={scope === selection}
						onClick={() => choose(scope)}
					>
						{label(scope)}
						{scope === 'unknown' ? ' · ' + index.unknown.length : ''}
					</Button>
				))}
			</div>
			{typeof selection === 'object' && (
				<Button className={home('chip')} onClick={() => choose('period')}>
					{selection.date}
					{selection.tag && ' · #' + selection.tag}
					<Icon icon="x" aria-label={label('clear')} />
				</Button>
			)}
			<TextInput
				type="search"
				placeholder={label('search')}
				aria-label={label('search')}
				value={query}
				onChange={(e) => setQuery(e.target.value)}
			/>
			{selection === 'unknown' && <small>{label('undatedNote')}</small>}
			{rows.length ? (
				<WindowList
					items={limit ? rows.slice(0, limit) : rows}
					itemKey={taskKey}
					className={home('records')}
					renderItem={(t) => (
						<Button
							data-record
							aria-label={t.description || label('untitled')}
							tooltip={label('source') + ' · ' + t.filePath}
							onClick={() => {
								onSource?.();
								void openFileInExistingLeaf(app, t.filePath, t.lineNumber);
							}}
						>
							<Icon icon="check-circle" />
							<span>
								<strong>{t.description || label('untitled')}</strong>
								<small>
									{t.filePath} · {t.lineNumber}
								</small>
							</span>
							<small>
								{t.completionDate && Number.isFinite(t.completionDate.getTime())
									? formatDate(
											t.completionDate,
											t.datePrecision?.completionDate === 'time'
												? 'yyyy-MM-dd HH:mm'
												: 'yyyy-MM-dd',
										)
									: label('unknown')}
							</small>
						</Button>
					)}
				/>
			) : (
				<p>{label('empty')}</p>
			)}
		</section>
	);
}

export function HomeView({
	mobile = false,
	annualFirst = false,
	embeddedTasks,
	embeddedProject,
	reviewOnly = false,
}: {
	mobile?: boolean;
	annualFirst?: boolean;
	embeddedTasks?: GCTask[];
	embeddedProject?: string;
	reviewOnly?: boolean;
}) {
	const plugin = usePlugin();
	const { settings } = plugin;

	const enabledViews = availableViews(settings);
	const calendarView = enabledViews.find((view) => view === 'day' || view === 'week' || view === 'month');
	const switchView = useCalendarStore((s) => s.setViewType);
	const [today, setToday] = useState(getTodayInTimezone);
	useEffect(() => {
		const id = window.setInterval(() => {
			const next = getTodayInTimezone();
			setToday((old) => (+old === +next ? old : next));
		}, 30000);
		return () => window.clearInterval(id);
	}, []);

	const [editing, setEditing] = useState(false);
	const [nav, setNav] = useState<HTMLElement | null>(null);
	if (embeddedTasks)
		return (
			<div className={home()}>
				<Review tasks={embeddedTasks} today={today} embeddedProject={embeddedProject} reviewOnly={reviewOnly} />
			</div>
		);
	return (
		<div className={home()} data-mobile={mobile}>
			{mobile && (
				<nav ref={setNav} data-layout-editing={editing || undefined}>
					<h2>
						<Icon icon="house" />
						{i18n.t('toolbar.leftButtons.home.label')}
					</h2>
					{calendarView && (
						<Button data-view="day" aria-label={label('calendar')} onClick={() => switchView(calendarView)}>
							<Icon icon="calendar" />
							<span data-nav-label>{label('calendar')}</span>
						</Button>
					)}
					{enabledViews.includes('task') && (
						<Button data-view="task" aria-label={label('tasks')} onClick={() => switchView('task')}>
							<Icon icon="list-checks" />
							<span data-nav-label>{label('tasks')}</span>
						</Button>
					)}
					{enabledViews.includes('memo') && (
						<Button
							data-view="memo"
							aria-label={i18n.t('toolbar.leftButtons.memo.label')}
							onClick={() => switchView('memo')}
						>
							<Icon icon="notebook-pen" />
						</Button>
					)}
				</nav>
			)}

			{mobile ? (
				<ToolbarTarget.Provider value={nav}>
					<Dashboard today={today} mobile onEditing={setEditing} annualFirst={annualFirst} />
				</ToolbarTarget.Provider>
			) : (
				<Dashboard today={today} mobile={false} annualFirst={annualFirst} />
			)}
		</div>
	);
}
export function Review({
	tasks,
	today,
	embeddedProject,
	reviewOnly,
	card,
	dismissDetails,
	renderTasks,
	selectDate,
}: {
	tasks: GCTask[];
	today: Date;
	embeddedProject?: string;
	reviewOnly?: boolean;
	card?: import('./layout').Card;
	dismissDetails?: () => void;
	renderTasks?: (rows: GCTask[], close: () => void) => ReactNode;
	selectDate?: (s: Selection) => void;
}) {
	const plugin = usePlugin();
	const { settings, pomodoro } = plugin;
	const projects = useProjectIndex(plugin.projects);
	const scope = embeddedProject ?? '';
	const annualFirst = false;
	const embeddedTasks = tasks;
	const [period, setPeriod] = useState<Period>(card?.period === 'month' ? 'month' : 'week');
	const [anchor, setAnchor] = useState<Date>();
	const [selection, setSelection] = useState<Selection>('period');
	const records = useRef<HTMLDivElement>(null);
	const index = useMemo(() => reviewFor(tasks), [tasks]);
	const start = useMemo(
		() => periodStart(anchor ?? today, period, settings.startOnMonday),
		[anchor, today, period, settings.startOnMonday],
	);
	const review = useMemo(() => summarize(index, start, period, today), [index, start, period, today]);
	const delta = review.tasks.length - review.previous;
	const end = review.days[review.days.length - 1].day;
	const title =
		period === 'week'
			? formatDate(start, 'yyyy-MM-dd') + ' – ' + formatDate(end, 'MM-dd')
			: formatDate(start, 'yyyy-MM');
	const focusRecords = useRef(false);
	const pick = (value: Selection) => {
		if (selectDate) return selectDate(value);
		focusRecords.current = true;
		setSelection(value);
	};
	useLayoutEffect(() => {
		if (!focusRecords.current) return;
		focusRecords.current = false;
		records.current?.focus({ preventScroll: true });
		records.current?.scrollIntoView?.({ block: 'nearest' });
	}, [selection]);
	const move = (n: number) => {
		const target = step(start, period, n);
		setAnchor(!n || +target >= +periodStart(today, period, settings.startOnMonday) ? undefined : target);
		setSelection('period');
	};
	const history = (
		<div tabIndex={-1} ref={records} className={home('history')}>
			<History
				key={JSON.stringify(selection)}
				index={index}
				periodTasks={review.tasks}
				selection={selection}
				choose={setSelection}
			/>
		</div>
	);
	const annual = settings.homeHideAnnual ? (
		history
	) : (
		<Annual
			index={index}
			tasks={tasks}
			today={today}
			annualFirst={annualFirst}
			embedded={!!embeddedTasks}
			select={setSelection}
			pick={pick}
			selection={selection}
		>
			{history}
		</Annual>
	);

	const [detail, setDetail] = useState<{ kind: ReviewMetric; doc: Document }>();
	const open = useMemo(
		() =>
			card
				? tasks.filter((t) => {
						const d = anchorDate(t);
						return !t.completed && !t.cancelled && d && d >= start && d < review.end;
					})
				: [],
		[tasks, start, review.end, !!card],
	);
	const pager = <Pager title={title} change={move} nextDisabled={review.end > today} />;
	// Use the same projected rows as the counters, including card-local filters.
	// Do not publish a range to following widgets or reveal a dashboard target.
	const total = useMemo(() => {
		if (detail?.kind !== 'all') return [];
		const included = new Set([...review.tasks, ...open]);
		return tasks.filter((task) => included.has(task));
	}, [detail?.kind, review.tasks, open, tasks]);
	const captions = {
		all: tr('总数', 'Total'),
		done: label('done'),
		open: tr('未完成', 'Open'),
		focus: label('focusTime'),
	};
	function jump(kind: ReviewMetric, trigger: HTMLButtonElement) {
		trigger.focus({ preventScroll: true });
		dismissDetails?.();
		setSelection('period');
		setDetail({ kind, doc: trigger.ownerDocument });
	}
	const close = () => setDetail(undefined);
	return (
		<div
			className={home('grid')}
			data-has-timer={(!card && pomodoro && !reviewOnly && !settings.homeHideFocus) || undefined}
		>
			<section data-review tabIndex={-1} className={home('card')}>
				<header>
					<h3>
						<Icon icon="chart-no-axes-column" />
						{label('review')}
					</h3>
					{card && pager}
					<div className={home('segments')}>
						{(['week', 'month'] as const).map((p) => (
							<Button
								key={p}
								aria-pressed={p === period}
								onClick={() => {
									setPeriod(p);
									setSelection('period');
								}}
							>
								{label(p)}
							</Button>
						))}
					</div>
				</header>
				{!card && pager}
				<div className={home('metrics')}>
					{card ? (
						<>
							{card.metrics !== 'focus' && (
								<>
									<Button onClick={(e) => jump('all', e.currentTarget)}>
										<div>
											<small>{captions.all}</small>
											<strong>{review.tasks.length + open.length}</strong>
										</div>
									</Button>
									<Button onClick={(e) => jump('done', e.currentTarget)}>
										<div>
											<small>{captions.done}</small>
											<strong>{review.tasks.length}</strong>
										</div>
									</Button>
									<Button onClick={(e) => jump('open', e.currentTarget)}>
										<div>
											<small>{captions.open}</small>
											<strong>{open.length}</strong>
										</div>
									</Button>
								</>
							)}
							{card.metrics !== 'tasks' && pomodoro && (
								<Button onClick={(e) => jump('focus', e.currentTarget)}>
									<FocusMinutes
										scope={scope}
										clock={pomodoro}
										start={formatDate(start)}
										end={formatDate(review.end)}
									/>
								</Button>
							)}
						</>
					) : (
						<>
							<Metric
								name="done"
								value={review.tasks.length}
								note={label(review.end > today ? 'comparePartial' : 'compare', {
									delta: delta > 0 ? '+' + delta : delta,
								})}
							/>
							<Metric name="created" value={review.created} />
							<Metric
								name="onTime"
								value={
									review.eligible ? Math.round((100 * review.onTime) / review.eligible) + '%' : '—'
								}
								note={label('counted', { met: review.onTime, total: review.eligible })}
							/>
							{pomodoro && (!embeddedTasks || embeddedProject) && (
								<FocusMinutes
									scope={embeddedProject ?? scope}
									clock={pomodoro}
									start={formatDate(start)}
									end={formatDate(review.end)}
								/>
							)}
						</>
					)}
				</div>
				<Bars
					dashboard={!!card}
					values={review.days.map((d) => d.count)}
					keys={review.days.map((d) => formatDate(d.day))}
					labels={review.days.map((d) =>
						period === 'week'
							? i18n.t(`common.weekdays.${weekdays[d.day.getDay()]}`)
							: String(d.day.getDate()),
					)}
					pick={(date) => pick({ date })}
				/>
				<details className={home('rules')}>
					<summary>{label('scopeNote')}</summary>
					<small>{label('rule')}</small>
				</details>
			</section>
			{!card && pomodoro && !reviewOnly && !settings.homeHideFocus && (
				<FocusCard
					key={embeddedProject ?? scope}
					scope={embeddedProject ?? scope}
					projects={projects}
					clock={pomodoro}
					today={today}
					tasks={tasks}
				/>
			)}

			{card && detail && (
				<Modal
					open
					ownerDocument={detail.doc}
					onClose={close}
					width={640}
					title={
						<>
							{captions[detail.kind]}{' '}
							<small>
								{label(period)} · {title}
							</small>
						</>
					}
					className={home('review-dialog')}
				>
					<div className={home()} data-review-detail={detail.kind}>
						{detail.kind === 'done' ? (
							<History
								index={index}
								periodTasks={review.tasks}
								selection={selection}
								choose={setSelection}
								onSource={close}
							/>
						) : detail.kind === 'focus' ? (
							pomodoro && (
								<FocusHistory
									clock={pomodoro}
									scope={scope}
									projects={projects}
									today={today}
									range={{ start, period, kind: 'focus' }}
								/>
							)
						) : (
							renderTasks?.(detail.kind === 'open' ? open : total, close)
						)}
					</div>
				</Modal>
			)}
			{!card && annual}
		</div>
	);
}
