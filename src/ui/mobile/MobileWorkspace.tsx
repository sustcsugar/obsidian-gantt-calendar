import { MemoView } from '../../memo';
import { availableViews, resolveView } from '../../settings/views';
import { Button, TextInput } from '../components/Controls';
import { HomeView } from '../views/home/HomeView';
import { DayPicker } from '../components/DateTimePicker';
import { MobileChoice } from './MobileChoice';
import { priorityIcons as PRIORITY_ICONS, statusIcon } from './choiceIcons';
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
import { QueryToolbar, Filters, SortPanel } from '../views/taskTable/query/TaskQueryToolbar';
import { MAX_MOBILE_SORT_RULES } from './model';
import { SortRulePanel } from './SortRulePanel';
import { MobileCompletionContext, useMobileCompletionController } from './MobileCompletion';

type Popover = '' | 'filter' | 'sort' | 'more';
type TitleAction = 'filter' | 'sort' | 'more' | 'search';
type FilterMenuKey = 'status' | 'priority' | 'tag';
const STATUS_ICONS: Record<LibraryStatus, string> = {
	all: 'list-checks',
	incomplete: statusIcon('todo'),
	unscheduled: 'calendar-x',
	late: 'alarm-clock',
	done: statusIcon('done'),
	cancelled: statusIcon('canceled'),
};
export function MobileWorkspace({ sidebar = false }: { sidebar?: boolean }) {
	const plugin = usePlugin(), store = useCalendarStore;
	const tasks = store((s) => s.tasks), ready = store((s) => s.tasksReady);
	const current = store((s) => s.currentDate), kind = store(s => resolveView(plugin.settings, s.viewType));
	store(s => s.settingsVersion);
	const enabled = availableViews(plugin.settings);
	const calendar = enabled.find(view => view === 'day' || view === 'week' || view === 'month');
	const [memoSidebar, setMemoSidebar] = useState(false);
	const memoName = i18n.t('toolbar.leftButtons.memo.label');
	const [today, setToday] = useState(getTodayInTimezone);
	const [sideDate, setSideDate] = useState(today);
	const [expanded, setExpanded] = useState(false);
	const [timeline, setTimeline] = useState(false);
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
	const phoneView = kind === 'gantt' ? calendar ?? enabled.find(view=>view!=='gantt') : kind;
	const library = !sidebar && phoneView === 'task';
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
			store.setState({ currentDate: new Date(date), viewType: calendar ?? resolveView(plugin.settings) });
			plugin.app.workspace.rightSplit.collapse();
		} else {
			const { activateSidebarView } = await import('../../managers/ViewManager');
			await activateSidebarView(plugin.app);
		}
	};
	const switchSpace = (task: boolean) => {
		closeTemporaryLayers();
		store.getState().setViewType(task ? 'task' : calendar ?? 'task');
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
	useMobileDismiss(!!popover || searchOpen, root, {
		inside: (target) => {
			if (target.closest('[data-popover]')) return true;
			if (target.closest('[data-choice-menu],[data-gc-date-popup]')) return true;
			if (target.closest('[data-day-trigger]')) return false;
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
				if (activeDocument.querySelector('[data-choice-menu],[data-gc-date-popup]')) return;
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

	if (!sidebar && !phoneView) return <Button onClick={settings}>{i18n.t('toolbar.settingsButton.ariaLabel')}</Button>;
	if (enabled.includes('memo') && (sidebar ? memoSidebar : phoneView === 'memo')) {
		return <section data-mobile-memo>
			<nav>
				{sidebar ? <Button onClick={() => setMemoSidebar(false)}><Icon icon="arrow-left"/>{label('agenda')}</Button> :
					[calendar, 'task' as const, 'home' as const].map(view => view && enabled.includes(view) &&
						<Button key={view} data-view={view} onClick={() => store.getState().setViewType(view)}>
							{i18n.t(`toolbar.leftButtons.${view}.label`)}
						</Button>)}
			</nav>
			<MemoView sidebar={sidebar}/>
		</section>;
	}
	if (!sidebar && (phoneView === 'home' || phoneView === 'year')) return <HomeView key={kind} mobile annualFirst={kind === 'year'} />;
	return (
		<MobileCompletionContext.Provider value={completion}>
			<div ref={root} className={mobile('root')} data-sidebar={sidebar} data-compact-rows={compact ? 'true' : 'false'}>
			{sidebar ? (
				<div className={mobile('top')} data-sidebar-top>
					{timeline ? (
						<strong>{label('timeline')}</strong>
					) : (
						<>
							<Button aria-label={label('prev')} onClick={() => step(-1)}>
								<Icon icon="chevron-left" />
							</Button>
							<DayPicker className={mobile('title')} navigation value={date} label={label('dates')} onPick={navigate}/>
							<Button aria-label={label('next')} onClick={() => step(1)}>
								<Icon icon="chevron-right" />
							</Button>
							{dateId(date) !== dateId(today) && (
								<Button data-today onClick={() => navigate(today)}>
									{label('today')}
								</Button>
							)}
						</>
					)}
					<Button data-sidebar-expand aria-label={label('main')} onClick={() => void reveal()}>
						<Icon icon="expand" />
					</Button>
					<Button aria-label={label('menu')} data-title-action="more" aria-expanded={popover === 'more'} onClick={() => togglePopover('more')}>
						<Icon icon="ellipsis" />
					</Button>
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
							<TextInput
								ref={searchInput}
								className={mobile('search-input')}
								type="search"
								value={librarySearch}
								placeholder={label('search')}
								aria-label={label('search')}
								onChange={(e) => setLibrarySearch(e.target.value)}
							/>
							{librarySearch && (
								<Button
									type="button"
									data-search-clear
									aria-label={label('clearSearch')}
									onClick={() => {
										setLibrarySearch('');
										searchInput.current?.focus();
									}}
								>
									<Icon icon="x" />
								</Button>
							)}
						</div>
					) : (
						<>
							<div className={mobile('top-left')}>
								<Button
									type="button"
									role="switch"
									disabled={!calendar || !enabled.includes('task')}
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
								</Button>
								<Button
									type="button"
									aria-label={label('new')}
									data-title-action="create"
									onClick={create}
								>
									<Icon icon="plus" />
								</Button>
								{library ? (
									<>
										<QueryToolbar compact query={{
											...libraryController.controls,
											panel:popover==='filter'?'filters':popover==='sort'?'sort':null,
											setPanel:next=>{
												if (next==='filters'||next==='sort') togglePopover(next==='filters'?'filter':'sort');
												else closeTemporaryLayers();
											},
										}}/>
										<Button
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
										</Button>
									</>
								) : (
									<>
										<Button
											type="button"
											aria-label={label('prev')}
											data-title-action="prev"
											onClick={() => step(-1)}
										>
											<Icon icon="chevron-left" />
										</Button>
										<DayPicker className={mobile('title')} navigation value={date} label={label('dates')} onPick={navigate}/>
										<Button
											type="button"
											aria-label={label('next')}
											data-title-action="next"
											onClick={() => step(1)}
										>
											<Icon icon="chevron-right" />
										</Button>
									</>
								)}
								<Button
									type="button"
									aria-label={label('menu')}
									aria-expanded={popover === 'more'}
									data-title-action="more"
									onClick={() => togglePopover('more')}
								>
									<Icon icon="ellipsis" />
								</Button>
							</div>
							<div className={mobile('top-right')}>
								{library ? (
									<Button
										type="button"
										aria-label={
											searchFiltered ? `${label('search')} · ${label('searchFiltered')}` : label('search')
										}
										aria-pressed={searchFiltered}
										data-title-action="search"
										onClick={openSearch}
									>
										<Icon icon="search" />
									</Button>
								) : (
									<Button type="button" data-today data-title-action="today" onClick={() => navigate(today)}>
										{label('today')}
									</Button>
								)}
								<Button
									type="button"
									aria-label={label('side')}
									data-title-action="side"
									onClick={() => void reveal()}
								>
									<Icon icon="panel-right" />
								</Button>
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
				<div className={mobile('popover')} data-popover="filter" data-query-panel="filters">
					<strong>{i18n.t('mobile.resultCount', { count: libraryController.count })}</strong>
					<div className={mobile('filter-selects')} role="group" aria-label={label('filter')}>
						{filterMenus.map((menu) => (
							<Button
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
							</Button>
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
								<Button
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
								</Button>
							))}
						</div>
					)}
					<Button
						type="button"
						data-filter-reset
						onClick={() => {
							libraryController.resetFilters();
							filterTriggerFocus.current = null;
							setFilterMenu('');
						}}
					>
						{label('reset')}
					</Button>
					<div data-query-content><Filters query={libraryController.controls}/></div>
				</div>
			)}
			{library && popover === 'sort' && (
				<div className={mobile('popover')} data-popover="sort" data-query-panel="sort">
					<div data-query-content>
						<SortPanel query={libraryController.controls}
							full={libraryController.controls.rules.length>=MAX_MOBILE_SORT_RULES}
							rows={<SortRulePanel query={libraryController.controls}/>}/>
					</div>
				</div>
			)}
			{popover === 'more' && (
				<div className={mobile('popover')} data-popover="more">
					{enabled.includes('memo') && <Button data-view="memo" onClick={() => {
						closeTemporaryLayers();
						if (sidebar) setMemoSidebar(true);
						else store.getState().setViewType('memo');
					}}><Icon icon="notebook-pen"/>{memoName}</Button>}
					{!sidebar && enabled.includes('home') && <Button type="button" data-view="home"  onClick={() => {
						closeTemporaryLayers();
						store.getState().setViewType('home');
					}}>
						<Icon icon="house"/>{i18n.t('toolbar.leftButtons.home.label')}
					</Button>}
					{sidebar && <Button type="button" onClick={() => {setTimeline(!timeline);setPopover('');}}>
						<Icon icon={timeline ? 'list' : 'clock'}/>{label(timeline ? 'agenda' : 'timeline')}
					</Button>}
					{library && libraryController.treeEnabled && !libraryController.flat && batch && (
						<MobileChoice kind="levels" label={label('levels')} options={[
							{value:'1',label:label('collapseAll'),icon:'chevrons-up'},
							...Array.from({ length: Math.max(0,batch.maxDepth-1) }, (_,i) => ({
								value:String(i+2), label:i18n.t('mobile.toLevel',{level:i+2}), icon:'list-tree',
							})),
							{value:String(batchAll),label:label('expandAll'),icon:'chevrons-down'},
						]} onSelect={level => { batch.depth(Number(level)); setPopover(''); }}/>
					)}
					<Button type="button" onClick={() => void refresh()}>
						<Icon icon="refresh-cw"/>{label('refresh')}
					</Button>
					<Button
						type="button"
						onClick={() => {
							setPopover('');
							void syncFeishuTasks(plugin as GanttCalendarPlugin);
						}}
					>
						<Icon icon="cloud"/>{i18n.t('toolbar.syncButton.defaultTitle')}
					</Button>
					<Button type="button" onClick={settings}>
						<Icon icon="settings"/>{label('settings')}
					</Button>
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
					<Button className={mobile('fab')} aria-label={label('new')} onClick={create}>
						<Icon icon="plus" />
					</Button>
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
