import { TreeClasses } from '../../utils/bem';
import {
	useMemo,
	useEffect,
	useLayoutEffect,
	useState,
	useRef,
	type ReactNode,
	type CSSProperties,
} from 'react';
import type { GCTask } from '../../types';
import { usePlugin } from '../pluginContext';
import { i18n, isChineseLanguage } from '../../i18n/i18n';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { useCalendarStore } from '../store/calendarStore';
import { matchingField, projectList, type ListRow } from '../utils/listProjection';
import { WindowList } from './WindowList';
import { Icon } from './Icon';

export type ListView = 'task' | 'mobile' | 'sidebar';

interface Props {
	view: ListView;
	tasks: GCTask[];
	filtered: GCTask[];
	query: string;
	className: string;
	renderTask: (task: GCTask, index: number) => ReactNode;
	onCount?: (n: number) => void;
	empty?: ReactNode;
	active?: boolean;
	/** 列表控件行是否渲染层级/平铺切换；任务视图和侧栏改由各自的控制栏提供。 */
	showModeToggle?: boolean;
}

function path(row: ListRow) {
	const parts = [row.task.description];
	for (let p = row.parent; p; p = p.parent) parts.push(p.task.description);
	return parts.reverse().join(' › ');
}
function copy(zh: string, en: string) {
	return isChineseLanguage() ? zh : en;
}
interface Session {
	query: string;
	ids: string[];
	top: number;
	searchTop: number;
}
const sessions = new WeakMap<object, Map<string, Session>>();
function sessionFor(plugin: object, view: string) {
	const byView = sessions.get(plugin) ?? new Map<string, Session>();
	sessions.set(plugin, byView);
	const state = byView.get(view) ?? { query: '', ids: [], top: 0, searchTop: 0 };
	byView.set(view, state);
	return state;
}
const emptyIds: string[] = [];
const rowKey = (r: ListRow) => r.key;

/** 层级/平铺偏好的读写入口，供列表控件行、任务视图工具栏和侧栏筛选栏共用。 */
export function useListMode(view: ListView) {
	const plugin = usePlugin();
	const enabled = plugin.settings.enableTaskHierarchy !== false;
	const prefs = useCalendarStore((s) => s.listPrefs[view]);
	const update = useCalendarStore((s) => s.updateListPrefs);
	const flat = !enabled || !!prefs?.flat;
	const tree = enabled && !flat;
	return {
		enabled,
		flat,
		tree,
		prefs,
		setPrefs: (patch: { flat?: boolean; collapsed?: string[]; sort?: string }) => update(view, patch),
		toggle: () => update(view, { flat: !flat }),
		label: flat ? i18n.t('views.listMode.flat') : i18n.t('views.listMode.tree'),
		icon: flat ? 'list' : 'list-tree',
	};
}

export function TreeList({
	view,
	tasks,
	filtered,
	query,
	className,
	renderTask,
	onCount,
	empty,
	active = true,
	showModeToggle = true,
}: Props) {
	const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
	const consumed = useRef('');
	function cancelHold() {
		if (hold.current) window.clearTimeout(hold.current.timer);
		hold.current = null;
	}
	useEffect(() => cancelHold, []);
	const plugin = usePlugin();
	const { enabled, flat, tree, prefs, setPrefs, toggle: toggleMode, label: modeLabel } = useListMode(view);
	const index = useCalendarStore((s) => s.hierarchy);
	const search = query.trim().toLowerCase();
	const session = useMemo(() => sessionFor(plugin, view), [plugin, view]);
	const [temp, setTemp] = useState(() => ({ query: session.query, ids: session.ids }));
	const [reveals, setReveals] = useState<{ query: string; ids: Set<string> }>({
		query: '',
		ids: new Set(),
	});
	const [menu, setMenu] = useState('');
	const [entering, setEntering] = useState('');
	useEffect(() => {
		if (!entering) return;
		const timeout = window.setTimeout(() => setEntering(''), 150);
		return () => window.clearTimeout(timeout);
	}, [entering]);
	const ref = useRef<HTMLDivElement>(null);
	const stored = prefs?.collapsed ?? emptyIds;
	const current = search ? (temp.query === search ? temp.ids : emptyIds) : stored;
	const [local, setLocal] = useState<string[]>([]);
	const collapsed = useMemo(
		() => new Set(search ? current : [...current, ...local]),
		[current, local, search],
	);
	const shown = useMemo(
		() => (reveals.query === search ? reveals.ids : new Set<string>()),
		[search, reveals],
	);
	const { rows, branches, count } = useMemo(
		() => projectList(index, tasks, filtered, search, collapsed, shown, flat),
		[index, tasks, filtered, search, collapsed, shown, flat],
	);
	const maxDepth = branches.reduce((m, r) => Math.max(m, r.depth + 1), 0);
	useEffect(() => {
		onCount?.(count);
	}, [count, onCount]);
	useEffect(() => {
		setMenu('');
		setReveals({ query: search, ids: new Set() });
	}, [search, active]);
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		if (session.query !== search) {
			session.query = search;
			session.ids = [];
			session.searchTop = 0;
			setTemp({ query: search, ids: [] });
		}
		el.scrollTop = search ? session.searchTop : session.top;
		const remember = () => {
			if (search) session.searchTop = el.scrollTop;
			else session.top = el.scrollTop;
		};
		return remember;
	}, [session, search]);
	function save(ids: Set<string>) {
		if (search) {
			session.ids = [...ids];
			setTemp({ query: search, ids: session.ids });
		} else {
			setLocal([...ids].filter((k) => k.startsWith('~')));
			setPrefs({ collapsed: [...ids].filter((k) => !k.startsWith('~')) });
		}
	}
	function toggle(row: ListRow, recursive = false, close = !collapsed.has(row.id)) {
		setMenu('');
		const next = new Set(collapsed);
		if ((row.hidden && !close) || (row.hidden && !recursive)) {
			const ids = new Set(shown);
			ids.add(row.id);
			setReveals({ query: search, ids });
			close = false;
		}
		for (const branch of recursive ? branches : [row]) {
			let cursor: ListRow | undefined = branch;
			while (cursor && cursor !== row) cursor = cursor.parent;
			if (cursor) {
				if (close) next.add(branch.id);
				else next.delete(branch.id);
			}
		}
		if (!close && !recursive && rows.length < 100) setEntering(row.id);
		save(next);
	}
	function depth(n: number) {
		save(new Set(branches.filter((r) => r.depth >= n - 1).map((r) => r.id)));
	}
	function render(row: ListRow) {
		const t = row.task;
		const expanded = !collapsed.has(row.id) && !row.hidden;
		const label = row.hidden
			? copy('隐藏子任务', 'Hidden subtasks') + ' ' + row.hidden
			: copy('展开或折叠', 'Toggle') + ' ' + t.description;
		const hit = search && !row.context && matchingField(t, search);
		return (
			<div
				className={TreeClasses.entry}
				data-parent={row.branch || undefined}
				data-preview={row.preview || undefined}
				data-enter={(entering && row.parent?.id === entering && rows.length <= 100) || undefined}
				style={
					{
						'--tree-step': view === 'task' ? '20px' : '14px',
						'--tree-depth': row.depth,
						'--tree-levels': Math.max(maxDepth, 1),
					} as CSSProperties
				}
			>
				{row.parent && <span className={TreeClasses.line} data-last={row.last} data-leaf={row.branch ? undefined : true} aria-hidden="true" />}
				{/* 每行固定留出箭头槽位：父项箭头与子项占位同宽，子项内容因此比父项缩进一级 */}
				<span className={TreeClasses.slot}>
					{row.branch && (
						<button
							className={TreeClasses.arrow + ' clickable-icon'}
							title={label}
							aria-label={label}
							aria-expanded={expanded}
							onPointerDown={(e) => {
								cancelHold();
								consumed.current = '';
								if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
								hold.current = {
									x: e.clientX,
									y: e.clientY,
									timer: window.setTimeout(() => {
										hold.current = null;
										consumed.current = row.key;
										setMenu(row.key);
									}, 500),
								};
							}}
							onPointerMove={(e) => {
								const h = hold.current;
								if (h && Math.hypot(h.x - e.clientX, h.y - e.clientY) > 10) cancelHold();
							}}
							onPointerCancel={cancelHold}
							onPointerUp={cancelHold}
							onPointerLeave={cancelHold}
							onClick={(e) => {
								if (consumed.current === row.key) {
									consumed.current = '';
									return;
								}
								toggle(row, e.altKey);
							}}
							onContextMenu={(e) => {
								e.preventDefault();
								e.stopPropagation();
								if (hold.current) consumed.current = row.key;
								cancelHold();
								setMenu(row.key);
							}}
						>
							<Icon icon="chevron-right" />
						</button>
					)}
				</span>
				<div className={TreeClasses.body} title={row.depth ? path(row) : undefined}>
					{row.context ? (
						<button
							className={TreeClasses.context}
							onClick={() => void openFileInExistingLeaf(plugin.app, t.filePath, t.lineNumber)}
						>
							{t.description}
						</button>
					) : (
						renderTask(t, row.index)
					)}
					{(row.stats || row.warning || row.parent || hit || row.hidden > 0) && (
						<div className={TreeClasses.info}>
							{row.warning && (
								<span
									title={copy('父子关系无效或标识重复', 'Invalid relation or duplicate ID')}
								>
									⚠
								</span>
							)}
							{hit && (
								<mark>
									{hit.slice(
										hit.toLowerCase().indexOf(search),
										hit.toLowerCase().indexOf(search) + search.length,
									)}
								</mark>
							)}
							{row.parent && row.parent.task.filePath !== t.filePath && (
								<span title={t.filePath}>{t.filePath.split('/').pop()}</span>
							)}
							{row.stats && (
								<>
									{view === 'task' && (
										<progress max={row.stats.leafTotal} value={row.stats.leafDone} />
									)}
									<span>
										{row.stats.leafDone}/{row.stats.leafTotal}
									</span>
								</>
							)}
							{row.hidden > 0 && (
								<button onClick={() => toggle(row)}>
									{copy('查看隐藏项', 'Show hidden')} +{row.hidden}
								</button>
							)}
						</div>
					)}
					{menu === row.key && (
						<div className={TreeClasses.actions}>
							<small>
								{path(row)} · {t.filePath}
							</small>
							<button onClick={() => toggle(row, true, false)}>
								{copy('展开分支', 'Expand branch')}
							</button>
							<button onClick={() => toggle(row, true, true)}>
								{copy('折叠分支', 'Collapse branch')}
							</button>
							<button onClick={() => setMenu('')}>×</button>
						</div>
					)}
				</div>
			</div>
		);
	}
	return (
		<>
			{enabled && (
				<div className={TreeClasses.controls}>
					{showModeToggle && (
						<button aria-pressed={tree} title={modeLabel} onClick={toggleMode}>
							{modeLabel}
						</button>
					)}
					{!flat && (
						<select
							aria-label={copy('批量折叠', 'Expand levels')}
							value=""
							onChange={(e) => depth(Number(e.target.value))}
						>
							<option disabled value="">
								{copy('展开层级', 'Levels')}
							</option>
							<option value={maxDepth + 2}>{copy('全部展开', 'Expand all')}</option>
							<option value="1">{copy('全部折叠', 'Collapse all')}</option>
							{Array.from({ length: maxDepth }, (_, i) => (
								<option value={i + 1} key={i}>
									{copy('展开至第 ', 'To level ')}
									{i + 1}
								</option>
							))}
						</select>
					)}
					{view !== 'mobile' && <small>{count}</small>}
				</div>
			)}
			{rows.length === 0 && empty}
			<WindowList
				items={rows}
				itemKey={rowKey}
				renderItem={render}
				className={[className, TreeClasses.scroll, TreeClasses[view]].join(' ')}
				scrollRef={ref}
			/>
		</>
	);
}
