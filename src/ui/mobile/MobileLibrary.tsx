import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCalendarStore } from '../store/calendarStore';
import { dateId, legacySortIndexFromRules, legacySortRules, library, normalizeSortRules, priorities, resolveMobileSortRules, type LibraryStatus, type MobileSortRule } from './model';
import type { GCTask } from '../../types';
import { label, mobile, priorityName, MobileRow } from './TaskRows';
import { useListMode, TreeList } from '../components/TreeList';

export interface MobileLibraryBatch {
	maxDepth: number;
	depth: (level: number) => void;
}

export interface MobileLibraryController {
	active: boolean;
	tasks: GCTask[];
	today: Date;
	status: LibraryStatus;
	setStatus: (status: LibraryStatus) => void;
	search: string;
	setSearch: (search: string) => void;
	tag: string;
	setTag: (tag: string) => void;
	priority: string;
	setPriority: (priority: string) => void;
	sort: number;
	setSort: (sort: number) => void;
	sortRules: MobileSortRule[];
	setSortRules: (rules: MobileSortRule[]) => void;
	clearSort: () => void;
	tags: string[];
	result: GCTask[];
	count: number;
	setCount: (count: number) => void;
	filterActive: boolean;
	resetFilters: () => void;
	treeEnabled: boolean;
	flat: boolean;
	tree: boolean;
	toggleTree: () => void;
	batch: MobileLibraryBatch | null;
	setBatch: (batch: MobileLibraryBatch | null) => void;
}

/** 任务库筛选、排序、层级与树投影共用的受控状态；标题行和列表必须读取同一份状态。 */
export function useMobileLibraryController(
	tasks: GCTask[],
	today: Date,
	active: boolean,
): MobileLibraryController {
	const [status, setStatus] = useState<LibraryStatus>('all');
	const [search, setSearch] = useState('');
	const [tag, setTag] = useState('');
	const [priority, setPriority] = useState('');
	const [count, setCount] = useState(0);
	const [batch, setBatch] = useState<MobileLibraryBatch | null>(null);
	const mobilePrefs = useCalendarStore((s) => s.listPrefs.mobile);
	const sortRules = useMemo(() => resolveMobileSortRules(mobilePrefs), [mobilePrefs]);
	const sort = useMemo(() => legacySortIndexFromRules(sortRules), [sortRules]);
	const setSortRules = useCallback(
		(rules: MobileSortRule[]) => useCalendarStore.getState().updateListPrefs('mobile', { sortRules: normalizeSortRules(rules) }),
		[],
	);
	const setSort = useCallback((value: number) => setSortRules(legacySortRules(value)), [setSortRules]);
	const clearSort = useCallback(() => setSortRules([]), [setSortRules]);
	const mode = useListMode('mobile');
	const tags = useMemo(
		() => (active ? [...new Set(tasks.flatMap((task) => task.tags ?? []))].sort() : []),
		[tasks, active],
	);
	const result = useMemo(
		() =>
			active
				? library(tasks, today, status, '', tag, priority, sortRules).map((row) => row.task)
				: [],
		[tasks, today, status, tag, priority, sortRules, active],
	);
	const filterActive = status !== 'all' || !!tag || !!priority;
	const resetFilters = useCallback(() => {
		setStatus('all');
		setTag('');
		setPriority('');
	}, []);
	return {
		active,
		tasks,
		today,
		status,
		setStatus,
		search,
		setSearch,
		tag,
		setTag,
		priority,
		setPriority,
		sort,
		setSort,
		sortRules,
		setSortRules,
		clearSort,
		tags,
		result,
		count,
		setCount,
		filterActive,
		resetFilters,
		treeEnabled: mode.enabled,
		flat: mode.flat,
		tree: mode.tree,
		toggleTree: mode.toggle,
		batch,
		setBatch,
	};
}

export function MobileLibrary({
	controller,
	compact = false,
}: {
	controller: MobileLibraryController;
	compact?: boolean;
}) {
	const [scheduled, setScheduled] = useState<Date | null>(null);
	useEffect(() => {
		if (!scheduled) return;
		const timer = window.setTimeout(() => setScheduled(null), 5500);
		return () => window.clearTimeout(timer);
	}, [scheduled]);
	if (!controller.active) return null;
	return (
		<>
			{scheduled && (
				<button
					data-scheduled
					onClick={() => {
						useCalendarStore.setState({ currentDate: scheduled, viewType: 'day' });
						setScheduled(null);
					}}
				>
					{label('show')} · {dateId(scheduled)}
				</button>
			)}
			<TreeList
				view="mobile"
				tasks={controller.tasks}
				filtered={controller.result}
				query={controller.search}
				className={mobile('scroll')}
				compact={compact}
				showControls={false}
				onCount={controller.setCount}
				onBatch={controller.setBatch}
				empty={<p>{controller.search.trim() ? label('noResults') : label('empty')}</p>}
				renderTask={(task, _index, row, meta) => (
					<MobileRow
						task={task}
						row={row}
						trailing={meta.trailing}
						compact={compact}
						query={controller.search}
						progress={row.stats}
						relationWarning={row.warning}
						searchHit={meta.searchHit}
						hiddenCount={row.hidden}
						onRevealHidden={meta.onRevealHidden}
						onScheduled={setScheduled}
					/>
				)}
			/>
		</>
	);
}

export function mobilePriorityName(priority: string) {
	return priorityName(priority);
}

export { priorities };
