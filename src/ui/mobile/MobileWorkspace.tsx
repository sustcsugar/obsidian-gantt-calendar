import { useEffect, useRef, useState } from 'react';
import { i18n } from '../../i18n/i18n';
import type GanttCalendarPlugin from '../../../main';
import { getTodayInTimezone } from '../../dateUtils/timezone';
import { useCalendarStore } from '../store/calendarStore';
import { usePlugin } from '../pluginContext';
import { openCreateTaskModal } from '../modals/TaskFormModal';
import { CalendarSkeleton } from '../components/CalendarSkeleton';
import { Icon } from '../components/Icon';
import { DailyTimelinePanel } from '../sidebar/DailyTimelinePanel';
import { syncFeishuTasks } from '../../commands/feishuCommands';
import { isPhoneNow } from '../utils/platform';
import { dateId, move, priorities, sidebarExpired, type LibraryStatus, type Unit, EXIT_ON_COMPLETE_STATUSES, LIBRARY_STATUSES } from './model';
import { label, mobile, priorityName, AgendaList } from './TaskRows';
import { MobileAgenda } from './MobileAgenda';
import { MobileLibrary, useMobileLibraryController } from './MobileLibrary';
import { useMobileDismiss } from './useMobileDismiss';
import { MobileCompletionContext, useMobileCompletionController } from './MobileCompletion';

const SORT_KEYS = ['byDate', 'byPriority', 'byCreated'];
type Popover = '' | 'filter' | 'sort' | 'more';
type TitleAction = 'filter' | 'sort' | 'more' | 'search';
type FilterMenuKey = 'status' | 'priority' | 'tag';
const STATUS_ICONS: Record<LibraryStatus, string> = {
	all: 'list-checks',
	incomplete: 'square',
	unscheduled: 'calendar-x',
	late: 'alarm-clock',
	done: 'check-circle',
	cancelled: 'ban',
};
const PRIORITY_ICONS: Record<string, string> = {
	'': 'layers',
	highest: 'chevrons-up',
	high: 'chevron-up',
	medium: 'arrow-up',
	normal: 'minus',
	low: 'arrow-down',
	lowest: 'chevrons-down',
};

export function MobileWorkspace({ sidebar = false }: { sidebar?: boolean }) {
	const plugin = usePlugin(), store = useCalendarStore;
	const tasks = store((s) => s.tasks), ready = store((s) => s.tasksReady);
	const current = store((s) => s.currentDate), kind = store((s) => s.viewType);
	const [today, setToday] = useState(getTodayInTimezone);
	const [sideDate, setSideDate] = useState(today);
	const [expanded, setExpanded] = useState(false);
	const [more, setMore] = useState(false), [timeline, setTimeline] = useState(false);
	const [popover, setPopover] = useState<Popover>('');
	const [filterMenu, setFilterMenu] = useState<FilterMenuKey | ''>('');
	const [searchOpen, setSearchOpen] = useState(false);
	const [searchClosing, setSearchClosing] = useState(false);
	const searchInput = useRef<HTMLInputElement>(null);
	const returnFocus = useRef<TitleAction | null>(null);
	const filterTriggerFocus = useRef<FilterMenuKey | null>(null);
	const closingTimer = useRef<number | null>(null);
	const root = useRef<HTMLDivElement>(null);
	const positions = useRef(new Map<string, number>());
	const date = sidebar ? sideDate : current;
	const anchor = useRef({ key: dateId(date), value: date.getDate() });
	const library = !sidebar && kind === 'task';
	const compact = !sidebar && isPhoneNow();
	const libraryStatus = useRef<LibraryStatus>('all');
	const completion = useMobileCompletionController(tasks, () => {
		if (sidebar) return true;
		if (!compact) return false;
		if (!library) return true;
		return EXIT_ON_COMPLETE_STATUSES.has(libraryStatus.current);
	});
	const libraryController = useMobileLibraryController(completion.tasks, today, library);
	libraryStatus.current = libraryController.status;
	useEffect(() => {
		completion.reset();
	}, [completion.reset, sidebar, library, dateId(date), libraryController.status]);
	const { search: librarySearch, setSearch: setLibrarySearch } = libraryController;
	const navigate = (next: Date, unit?: Unit) => {
		if (unit !== 'month') anchor.current.value = next.getDate();
		anchor.current.key = dateId(next);
		if (sidebar) setSideDate(next);
		else store.getState().setCurrentDate(next);
	};
	useEffect(() => {
		let previous = dateId(getTodayInTimezone()), hidden = 0;
		const check = () => {
			const now = getTodayInTimezone(), id = dateId(now);
			if (id !== previous) setToday(now);
			if (sidebar && (id !== previous || (hidden && sidebarExpired(hidden, Date.now(), previous, id)))) {
				setSideDate(now);
			}
			previous = id;
		};
		const interval = window.setInterval(check, 30000);
		const observer =
			sidebar && typeof IntersectionObserver !== 'undefined'
				? new IntersectionObserver((entries) => {
						if (entries[0]?.isIntersecting) {
							check();
							hidden = 0;
						} else if (!hidden) hidden = Date.now();
					})
				: null;
		if (root.current) observer?.observe(root.current);
		return () => {
			window.clearInterval(interval);
			observer?.disconnect();
		};
	}, [sidebar]);
	const clearSearchClosing = () => {
		if (closingTimer.current !== null) {
			window.clearTimeout(closingTimer.current);
			closingTimer.current = null;
		}
		setSearchClosing(false);
	};
	const closeTemporaryLayers = () => {
		clearSearchClosing();
		returnFocus.current = null;
		filterTriggerFocus.current = null;
		setPopover('');
		setFilterMenu('');
		setSearchOpen(false);
		searchInput.current?.blur();
	};
	const closeSearch = (clear = false) => {
		if (clear) setLibrarySearch('');
		setSearchOpen(false);
		searchInput.current?.blur();
		returnFocus.current = 'search';
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			clearSearchClosing();
			return;
		}
		if (closingTimer.current !== null) window.clearTimeout(closingTimer.current);
		setSearchClosing(true);
		closingTimer.current = window.setTimeout(() => {
			closingTimer.current = null;
			setSearchClosing(false);
		}, 150);
	};
	const openSearch = () => {
		setPopover('');
		setFilterMenu('');
		clearSearchClosing();
		returnFocus.current = null;
		setSearchOpen(true);
	};
	const togglePopover = (next: Exclude<Popover, ''>) => {
		setFilterMenu('');
		if (popover === next) {
			setPopover('');
			return;
		}
		returnFocus.current = next;
		setPopover(next);
	};
	const create = () => {
		closeTemporaryLayers();
		openCreateTaskModal({
			app: plugin.app,
			plugin,
			targetDate: library ? undefined : date,
			unscheduled: library,
			onSuccess: () => {},
		});
	};
	const reveal = async () => {
		closeTemporaryLayers();
		if (sidebar) {
			await (plugin as GanttCalendarPlugin).activateView();
			store.setState({ currentDate: new Date(date), viewType: 'day' });
			plugin.app.workspace.rightSplit.collapse();
		} else {
			const { activateSidebarView } = await import('../../managers/ViewManager');
			await activateSidebarView(plugin.app);
		}
	};
	const switchSpace = (task: boolean) => {
		closeTemporaryLayers();
		setMore(false);
		store.getState().setViewType(task ? 'task' : 'day');
	};
	const unit = expanded && !sidebar ? 'month' : 'day';
	const preferred = anchor.current.key === dateId(date) ? anchor.current.value : date.getDate();
	const step = (n: number) => navigate(move(date, n, unit, preferred), unit);
	const refresh = async () => {
		returnFocus.current = null;
		setPopover('');
		await plugin.taskCache.initialize(
			plugin.settings.globalTaskFilter,
			plugin.settings.enabledTaskFormats,
		);
		store.getState().setTasks(plugin.taskCache.getAllTasks('MobileWorkspace.refresh'));
	};
	const settings = () => {
		returnFocus.current = null;
		setPopover('');
		const host = plugin.app as typeof plugin.app & {
			setting?: { open(): void; openTabById(id: string): void };
		};
		host.setting?.open();
		host.setting?.openTabById('gantt-calendar');
	};
	useEffect(() => {
		if (!library || !searchOpen) return;
		searchInput.current?.focus();
	}, [library, searchOpen]);
	useEffect(() => {
		if (popover || searchOpen || !returnFocus.current) return;
		const action = returnFocus.current;
		returnFocus.current = null;
		root.current?.querySelector<HTMLButtonElement>(`[data-title-action="${action}"]`)?.focus();
	}, [popover, searchOpen]);
	useEffect(() => {
		if (filterMenu || !filterTriggerFocus.current) return;
		const menu = filterTriggerFocus.current;
		filterTriggerFocus.current = null;
		root.current?.querySelector<HTMLButtonElement>(`[data-filter-trigger="${menu}"]`)?.focus();
	}, [filterMenu]);
	useEffect(() => () => {
		if (closingTimer.current !== null) window.clearTimeout(closingTimer.current);
	}, []);
	useMobileDismiss(library && (!!popover || searchOpen), root, {
		inside: (target) => {
			if (target.closest('[data-popover]')) return true;
			if (searchOpen) return !!target.closest('[data-search-surface]');
			return !!target.closest('[data-title-action]');
		},
		outside: () => {
			if (popover) {
				setPopover('');
				setFilterMenu('');
				filterTriggerFocus.current = null;
			}
			if (searchOpen) closeSearch();
		},
		keyDown: (event) => {
			if (event.key === 'Escape') {
				if (filterMenu) {
					filterTriggerFocus.current = filterMenu;
					setFilterMenu('');
					event.preventDefault();
				} else if (searchOpen) {
					closeSearch(true);
					event.preventDefault();
				} else if (popover) {
					setPopover('');
					event.preventDefault();
				}
			} else if (event.key === 'BrowserBack') {
				if (filterMenu) {
					filterTriggerFocus.current = filterMenu;
					setFilterMenu('');
					event.preventDefault();
				} else if (searchOpen) {
					const input = searchInput.current;
					if (input && input.ownerDocument.activeElement === input) input.blur();
					else closeSearch();
					event.preventDefault();
				} else if (popover) {
					setPopover('');
					event.preventDefault();
				}
			}
		},
	});
	const sortKey = SORT_KEYS[libraryController.sort] ?? 'byDate';
	const statusKey = libraryController.status;
	const filterMenus: Array<{
		key: FilterMenuKey;
		name: string;
		value: string;
		selected: string;
		active: boolean;
		options: Array<{ value: string; label: string; icon?: string }>;
	}> = [
		{
			key: 'status',
			name: label('status'),
			value: statusKey,
			selected: label(statusKey),
			active: libraryController.status !== 'all',
			options: LIBRARY_STATUSES.map((key) => ({ value: key, label: label(key), icon: STATUS_ICONS[key] })),
		},
		{
			key: 'priority',
			name: label('priority'),
			value: libraryController.priority,
			selected: libraryController.priority ? priorityName(libraryController.priority) : label('all'),
			active: !!libraryController.priority,
			options: [
				{ value: '', label: label('all'), icon: PRIORITY_ICONS[''] },
				...priorities.map((priority) => ({ value: priority, label: priorityName(priority), icon: PRIORITY_ICONS[priority] })),
			],
		},
		{
			key: 'tag',
			name: label('tags'),
			value: libraryController.tag,
			selected: libraryController.tag ? `#${libraryController.tag}` : label('all'),
			active: !!libraryController.tag,
			options: [
				{ value: '', label: label('all') },
				...libraryController.tags.map((tag) => ({ value: tag, label: `#${tag}` })),
			],
		},
	];
	const activeFilterMenu = filterMenus.find((menu) => menu.key === filterMenu);
	const searchFiltered = !!librarySearch.trim();
	const batch = libraryController.batch;
	const batchAll = batch ? Math.max(4, batch.maxDepth + 2) : 4;
	return (
		<MobileCompletionContext.Provider value={completion}>
			<div ref={root} className={mobile('root')} data-sidebar={sidebar} data-compact-rows={compact ? 'true' : 'false'}>
			{sidebar ? (
				<div className={mobile('top')} data-sidebar-top>
					{timeline ? (
						<strong>{label('timeline')}</strong>
					) : (
						<>
							<button aria-label={label('prev')} onClick={() => step(-1)}>
								<Icon icon="chevron-left" />
							</button>
							<label className={mobile('title')}>
								{date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
								<input
									type="date"
									aria-label={label('dates')}
									value={dateId(date)}
									onChange={(e) => {
										const val = e.target.value;
										if (val) navigate(new Date(val + 'T00:00:00'));
									}}
								/>
							</label>
							<button aria-label={label('next')} onClick={() => step(1)}>
								<Icon icon="chevron-right" />
							</button>
							{dateId(date) !== dateId(today) && (
								<button data-today onClick={() => navigate(today)}>
									{label('today')}
								</button>
							)}
						</>
					)}
					<button aria-label={label('main')} onClick={() => void reveal()}>
						<Icon icon="expand" />
					</button>
					<button aria-label={label('menu')} aria-expanded={more} onClick={() => setMore(!more)}>
						<Icon icon="ellipsis" />
					</button>
				</div>
			) : (
				<div
					className={mobile('top')}
					data-main-top
					data-mode={library ? 'task' : 'calendar'}
					data-search-open={library && searchOpen ? 'true' : undefined}
					data-search-closing={library && searchClosing ? 'true' : undefined}
				>
					{library && searchOpen ? (
						<div className={mobile('search-bar')} data-search-surface>
							<Icon icon="search" />
							<input
								ref={searchInput}
								className={mobile('search-input')}
								type="search"
								value={librarySearch}
								placeholder={label('search')}
								aria-label={label('search')}
								onChange={(e) => setLibrarySearch(e.target.value)}
							/>
							{librarySearch && (
								<button
									type="button"
									data-search-clear
									aria-label={label('clearSearch')}
									onClick={() => {
										setLibrarySearch('');
										searchInput.current?.focus();
									}}
								>
									<Icon icon="x" />
								</button>
							)}
						</div>
					) : (
						<>
							<div className={mobile('top-left')}>
								<button
									type="button"
									role="switch"
									aria-checked={library}
									aria-label={i18n.t('mobile.taskMode')}
									data-title-action="mode"
									className={mobile('mode-switch')}
									onClick={() => switchSpace(!library)}
								>
									<span className={mobile('mode-icon')} data-mode-icon="calendar" aria-hidden="true">
										<Icon icon="calendar" />
									</span>
									<span className={mobile('mode-icon')} data-mode-icon="list" aria-hidden="true">
										<Icon icon="list" />
									</span>
								</button>
								<button
									type="button"
									aria-label={label('new')}
									data-title-action="create"
									onClick={create}
								>
									<Icon icon="plus" />
								</button>
								{library ? (
									<>
										<button
											type="button"
											aria-label={label('filter')}
											aria-pressed={libraryController.filterActive}
											aria-expanded={popover === 'filter'}
											data-title-action="filter"
											onClick={() => togglePopover('filter')}
										>
											<Icon icon="filter" />
										</button>
										<button
											type="button"
											aria-label={`${label('sort')}: ${label(sortKey)}`}
											aria-expanded={popover === 'sort'}
											data-title-action="sort"
										onClick={() => togglePopover('sort')}
										>
											<Icon icon="arrow-up-down" />
										</button>
										<button
											type="button"
											aria-label={libraryController.tree ? label('treeMode') : label('flatMode')}
											aria-pressed={libraryController.tree}
											disabled={!libraryController.treeEnabled}
											data-title-action="list-mode"
											onClick={() => {
											closeTemporaryLayers();
											libraryController.toggleTree();
										}}
										>
											<Icon icon={libraryController.tree ? 'list-tree' : 'list'} />
										</button>
									</>
								) : (
									<>
										<button
											type="button"
											aria-label={label('prev')}
											data-title-action="prev"
											onClick={() => step(-1)}
										>
											<Icon icon="chevron-left" />
										</button>
										<label className={mobile('title')} data-title-action="date">
											{dateId(date).slice(0, 7)}
											<input
												type="date"
												aria-label={label('dates')}
												value={dateId(date)}
												onChange={(e) => {
													const val = e.target.value;
													if (val) navigate(new Date(val + 'T00:00:00'));
												}}
											/>
										</label>
										<button
											type="button"
											aria-label={label('next')}
											data-title-action="next"
											onClick={() => step(1)}
										>
											<Icon icon="chevron-right" />
										</button>
									</>
								)}
								<button
									type="button"
									aria-label={label('menu')}
									aria-expanded={library ? popover === 'more' : more}
									data-title-action="more"
									onClick={() =>
										library
											? togglePopover('more')
											: setMore(!more)
									}
								>
									<Icon icon="ellipsis" />
								</button>
							</div>
							<div className={mobile('top-right')}>
								{library ? (
									<button
										type="button"
										aria-label={
											searchFiltered ? `${label('search')} · ${label('searchFiltered')}` : label('search')
										}
										aria-pressed={searchFiltered}
										data-title-action="search"
										onClick={openSearch}
									>
										<Icon icon="search" />
									</button>
								) : (
									<button type="button" data-today data-title-action="today" onClick={() => navigate(today)}>
										{label('today')}
									</button>
								)}
								<button
									type="button"
									aria-label={label('side')}
									data-title-action="side"
									onClick={() => void reveal()}
								>
									<Icon icon="panel-right" />
								</button>
							</div>
						</>
					)}
					{library && searchClosing && (
						<div className={mobile('search-bar') + ' ' + mobile('search-collapse')} aria-hidden="true">
							<Icon icon="search" />
							{librarySearch && <span className={mobile('search-echo')}>{librarySearch}</span>}
						</div>
					)}
				</div>
			)}
			{library && popover === 'filter' && (
				<div className={mobile('popover')} data-popover="filter">
					<strong>{i18n.t('mobile.resultCount', { count: libraryController.count })}</strong>
					<div className={mobile('filter-selects')} role="group" aria-label={label('filter')}>
						{filterMenus.map((menu) => (
							<button
								key={menu.key}
								type="button"
								className={mobile('filter-trigger')}
								data-filter-trigger={menu.key}
								aria-haspopup="menu"
								aria-expanded={filterMenu === menu.key}
								aria-label={menu.active ? `${menu.name}: ${menu.selected}` : menu.name}
								data-active={menu.active ? 'true' : undefined}
								onClick={() => {
									const next = filterMenu === menu.key ? '' : menu.key;
									filterTriggerFocus.current = next ? null : menu.key;
									setFilterMenu(next);
								}}
							>
								<span>{menu.name}</span>
								<Icon icon="chevron-down" className={mobile('filter-chevron')} />
							</button>
						))}
					</div>
					{activeFilterMenu && (
						<div
							className={mobile('filter-menu')}
							role="menu"
							aria-label={activeFilterMenu.name}
							data-filter-menu={activeFilterMenu.key}
						>
							{activeFilterMenu.options.map((option) => (
								<button
									key={option.value}
									type="button"
									role="menuitemradio"
									aria-checked={option.value === activeFilterMenu.value}
									data-filter-option={activeFilterMenu.key}
									data-value={option.value}
									onClick={() => {
										if (activeFilterMenu.key === 'status') {
										libraryController.setStatus(option.value as LibraryStatus);
									} else if (activeFilterMenu.key === 'priority') {
										libraryController.setPriority(option.value);
									} else {
										libraryController.setTag(option.value);
									}
									filterTriggerFocus.current = activeFilterMenu.key;
									setFilterMenu('');
								}}
								>
									{option.icon && <Icon icon={option.icon} className={mobile('filter-option-icon')} />}
									<span className={mobile('filter-option-label')}>{option.label}</span>
									{option.value === activeFilterMenu.value && <Icon icon="check" className={mobile('filter-check')} />}
								</button>
							))}
						</div>
					)}
					<button
						type="button"
						data-filter-reset
						onClick={() => {
							libraryController.resetFilters();
							filterTriggerFocus.current = null;
							setFilterMenu('');
						}}
					>
						{label('reset')}
					</button>
				</div>
			)}
			{library && popover === 'sort' && (
				<div className={mobile('popover') + ' ' + mobile('sort-menu')} data-popover="sort">
					{SORT_KEYS.map((key, index) => (
						<button
							key={key}
							type="button"
							role="menuitemradio"
							aria-checked={libraryController.sort === index}
							data-sort-option={index}
							onClick={() => {
								libraryController.setSort(index);
								setPopover('');
							}}
						>
							<Icon icon={index === 0 ? 'calendar-days' : index === 1 ? 'flag' : 'clock'} />
							<span>{label(key)}</span>
							{libraryController.sort === index && <Icon icon="check" />}
						</button>
					))}
				</div>
			)}
			{library && popover === 'more' && (
				<div className={mobile('popover')} data-popover="more">
					{libraryController.treeEnabled && !libraryController.flat && batch && (
						<label className={mobile('batch')}>
							<span>{label('levels')}</span>
							<select
								data-tree-batch
								aria-label={label('levels')}
								value=""
								onChange={(e) => {
									const level = Number(e.target.value);
									if (!level) return;
									batch.depth(level);
									setPopover('');
								}}
							>
								<option disabled value="">
									{label('levels')}
								</option>
								<option value="1">{label('collapseAll')}</option>
								{Array.from({ length: Math.max(0, batch.maxDepth - 1) }, (_, i) => (
									<option key={i + 2} value={i + 2}>
										{i18n.t('mobile.toLevel', { level: i + 2 })}
									</option>
								))}
								<option value={batchAll}>{label('expandAll')}</option>
							</select>
						</label>
					)}
					<button type="button" onClick={() => void refresh()}>
						{label('refresh')}
					</button>
					<button
						type="button"
						onClick={() => {
							setPopover('');
							void syncFeishuTasks(plugin as GanttCalendarPlugin);
						}}
					>
						{i18n.t('toolbar.syncButton.defaultTitle')}
					</button>
					<button type="button" onClick={settings}>
						{label('settings')}
					</button>
				</div>
			)}
			{more && !library && (
				<div className={mobile('menu')} onClick={() => setMore(false)}>
					{sidebar && <button onClick={() => setTimeline(!timeline)}>{label(timeline ? 'agenda' : 'timeline')}</button>}
					<button onClick={() => void refresh()}>{label('refresh')}</button>
					<button onClick={() => void syncFeishuTasks(plugin as GanttCalendarPlugin)}>
						{i18n.t('toolbar.syncButton.defaultTitle')}
					</button>
					<button onClick={settings}>{label('settings')}</button>
				</div>
			)}
			{!ready ? (
				<CalendarSkeleton />
			) : sidebar ? (
				<>
					{timeline ? (
						<DailyTimelinePanel />
					) : (
						<div key={dateId(date)} className={mobile('scroll')}>
							<AgendaList tasks={completion.tasks} date={date} today={today} compact={compact} />
						</div>
					)}
					<button className={mobile('fab')} aria-label={label('new')} onClick={create}>
						<Icon icon="plus" />
					</button>
				</>
			) : (
				<>
					{!library && (
						<MobileAgenda
							date={date}
							today={today}
							tasks={completion.tasks}
							expanded={expanded}
							onFold={setExpanded}
							navigate={navigate}
							anchor={preferred}
							positions={positions.current}
							compact={compact}
						/>
					)}
					<MobileLibrary controller={libraryController} compact={compact} />
				</>
			)}
			</div>
		</MobileCompletionContext.Provider>
	);
}
