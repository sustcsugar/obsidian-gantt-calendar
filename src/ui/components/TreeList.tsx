import { Tooltip } from './Tooltip';
import type { TaskQueryController } from '../views/taskTable/query';
import { TaskListMode } from '../views/table/TaskListMode';
import { ToolbarSlot } from './ToolbarSlot';
import { Button } from './Controls';
import { MobileChoice } from '../mobile/MobileChoice';
import { useMobileCompletion } from '../mobile/MobileCompletion';
import { useProjectIndex } from '../../projects/Scope';
import { label, membership, projectName } from '../../projects/model';
import { TreeClasses, BLOCKS, bem } from '../../utils/bem';
import { useTreeListHost } from '../utils/useTreeListHost';
import {
	useMemo,
	useEffect,
	useLayoutEffect,
	useCallback,
	useState,
	useRef,
	type ReactNode,
	type RefObject,
	type CSSProperties,
} from 'react';
import type { GCTask } from '../../types';
import { usePlugin } from '../pluginContext';
import { i18n, isChineseLanguage } from '../../i18n/i18n';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { useCalendarStore } from '../store/calendarStore';
import { branchLevels, projectList, visibleSearchHit, type ListRow } from '../utils/listProjection';
import { WindowList } from './WindowList';
import { Icon } from './Icon';

export type ListView = 'task' | 'mobile' | 'sidebar';

/** 交给视图的行级提示，显示在名称格或卡片内部 */
export interface TreeRenderMeta {
	/** 描述或标签中的搜索命中片段；按文件路径命中时不渲染来源文件名 */
	searchHit?: string;
	/** 分支存在隐藏子项时点击提示展开 */
	onRevealHidden?: () => void;
	/** 紧凑模式下移到任务行尾的分支箭头 */
	trailing?: ReactNode;
}

export interface TreeWindow {
	rows: ListRow[];
	scrollRef: RefObject<HTMLDivElement | null>;
	className: string;
	render: (row: ListRow) => ReactNode;
	empty?: ReactNode;
}

interface Props {
	view: ListView;
	tasks: GCTask[];
	filtered: GCTask[];
	query: string;
	className: string;
	/** 第三参为投影行、第四参为行级提示，视图据此渲染进度与提示 */
	renderTask: (task: GCTask, index: number, row: ListRow, meta: TreeRenderMeta) => ReactNode;
	/** 行首固定列（如任务视图序号），不随层级缩进 */
	renderLeading?: (row: ListRow) => ReactNode;
	renderTable?: (window: TreeWindow) => ReactNode;
	projection?: TaskQueryController;
	onCount?: (n: number) => void;
	empty?: ReactNode;
	active?: boolean;
	/** 侧栏将列表模式菜单放在筛选栏中，替代内部控件行。 */
	renderToolbar?: (mode: ReactNode) => ReactNode;
	/** 手机主工作区的紧凑树：零缩进、无树线与左侧槽位，箭头交给任务行尾操作区。 */
	compact?: boolean;
	/** 手机标题行接管列表控件时隐藏 TreeList 的内部控件行；桌面与侧栏保持默认显示。 */
	showControls?: boolean;
	/** 将手机标题行需要的批量层级 API 交给宿主；未提供时保持原内部控件行为。 */
	onBatch?: (api: { maxDepth: number; depth: (n: number) => void } | null) => void;
}

function path(row: ListRow) {
	const parts = [row.task.description];
	for (let p = row.parent; p; p = p.parent) parts.push(p.task.description);
	return parts.reverse().join(' › ');
}
function copy(zh: string, en: string) {
	return isChineseLanguage() ? zh : en;
}
function ancestors(row: ListRow) {
	const chain: ListRow[] = [];
	for (let parent = row.parent; parent; parent = parent.parent) chain.push(parent);
	return chain.reverse();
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
function eventPointerId(event: { pointerId?: number }) {
	return typeof event.pointerId === 'number' ? event.pointerId : 0;
}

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
	renderToolbar,
	compact = false,
	showControls = true,
	onBatch,
	renderLeading,
	renderTable,
	projection,
}: Props) {
	const hold = useRef<{ timer: number; x: number; y: number; pointerId: number } | null>(null);
	const consumed = useRef<{ key: string; pointerId: number } | null>(null);
	const blockedByMultiTouch = useRef(false);
	const menuRef = useRef<HTMLDivElement | null>(null);
	const arrowRefs = useRef(new Map<string, HTMLButtonElement>());
	function cancelHold() {
		if (hold.current) window.clearTimeout(hold.current.timer);
		hold.current = null;
	}
	const plugin = usePlugin();
	// Null outside the mobile provider; only compact mobile rows carry a leaving state.
	const completion = useMobileCompletion();
	const { enabled, flat: regularFlat, tree, prefs, setPrefs, toggle: toggleMode, label: modeLabel } = useListMode(view);
	const projects=useProjectIndex(plugin.projects);
	const [grouped,setGrouped]=useState(false);
	const flat=projection?.flat ?? (regularFlat||grouped);
	const index = useCalendarStore((s) => s.hierarchy);
	const compactTree = compact && view === 'mobile';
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
	function resetInteraction() {
		cancelHold();
		blockedByMultiTouch.current = false;
		consumed.current = null;
		setMenu('');
	}
	function closeInteraction(restoreFocus: boolean) {
		resetInteraction();
		if (restoreFocus) arrowRefs.current.get(menu)?.focus();
	}
	useTreeListHost({
		menu,
		menuRef,
		onReset: resetInteraction,
		onOutside: () => closeInteraction(false),
		onEscape: () => closeInteraction(true),
	});
	useEffect(() => cancelHold, []);
	const collapsed = useMemo(
		() => projection?.collapsed ?? new Set(search ? current : [...current, ...local]),
		[current, local, search, projection?.collapsed],
	);
	const shown = useMemo(
		() => projection?.revealed ?? (reveals.query === search ? reveals.ids : new Set<string>()),
		[search, reveals, projection?.revealed],
	);
	const { rows, branches, count, headings } = useMemo(()=>{
		if (projection) return {rows:projection.rows, branches:projection.branches, count:projection.count, headings:new Map<ListRow,string>()};
		const groups=new Map<string,GCTask[]>();
		const headings=new Map<ListRow,string>();
		if(grouped)for(const task of filtered){
			const id=membership(task,projects);
			if(!groups.has(id))groups.set(id,[]);
			groups.get(id)!.push(task);
		}
		const ordered=grouped?Array.from(groups.values()).flat():filtered;
		const result=projectList(index,tasks,ordered,search,collapsed,shown,flat);
		if(grouped){
			let last='';
			for(const row of result.rows){
				const id=membership(row.task,projects);
				if(id!==last)headings.set(row,projectName(projects,id));
				last=id;
			}
		}
		return {...result,headings};
	},[index,tasks,filtered,search,collapsed,shown,flat,projects,grouped,projection]);
	const { maxDepth, collapsedAt } = useMemo(() => branchLevels(branches), [branches]);
	useEffect(() => {
		onCount?.(count);
	}, [count, onCount]);
	useEffect(() => {
		cancelHold();
		blockedByMultiTouch.current = false;
		consumed.current = null;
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
	}, [session, search, !!renderTable]);
	function save(ids: Set<string>) {
		if (projection) return projection.setCollapsed(ids);
		if (search) {
			session.ids = [...ids];
			setTemp({ query: search, ids: session.ids });
		} else {
			setLocal([...ids].filter((k) => k.startsWith('~')));
			setPrefs({ collapsed: [...ids].filter((k) => !k.startsWith('~')) });
		}
	}
	function toggle(row: ListRow, recursive = false, close = !collapsed.has(row.id)) {
		consumed.current = null;
		blockedByMultiTouch.current = false;
		setMenu('');
		const next = new Set(collapsed);
		if ((row.hidden && !close) || (row.hidden && !recursive)) {
			const ids = new Set(shown);
			ids.add(row.id);
			if (projection) projection.setRevealed(ids);
			else setReveals({ query: search, ids });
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
		save(collapsedAt(n));
	}
	const depthRef = useRef(depth);
	depthRef.current = depth;
	const runDepth = useCallback((n: number) => depthRef.current(n), []);
	useEffect(() => {
		onBatch?.(enabled && !flat ? { maxDepth, depth: runDepth } : null);
	}, [enabled, flat, maxDepth, onBatch, runDepth]);
	function render(row: ListRow) {
		const t = row.task;
		// 当前行画出父项连接线；仍在延续的祖先分支各占一列，避免外层树线随子项缩进
		const lines = row.depth === 0 ? [] : [
			...ancestors(row)
				.filter((ancestor) => ancestor.depth > 0 && !ancestor.last)
				.map((ancestor) => ({
					key: 'ancestor:' + ancestor.key,
					depth: ancestor.depth - 1,
					continuation: true,
					current: false,
				})),
			{ key: 'current:' + row.key, depth: row.depth - 1, continuation: false, current: true },
		];
		const expanded = !collapsed.has(row.id) && !row.hidden;
		const label = row.hidden
			? copy('隐藏子任务', 'Hidden subtasks') + ' ' + row.hidden
			: copy('展开或折叠', 'Toggle') + ' ' + t.description;
		const searchHit = search && !row.context ? visibleSearchHit(t, search) : undefined;
		const arrow = row.branch && (
			<Button
				ref={(element) => {
					if (element) arrowRefs.current.set(row.key, element);
					else arrowRefs.current.delete(row.key);
				}}
				className={TreeClasses.arrow + ' clickable-icon'}
				aria-label={label}
				aria-expanded={expanded}
				onPointerDown={(e) => {
					e.stopPropagation();
					const pointerId = eventPointerId(e);
					if (hold.current) {
						if (hold.current.pointerId !== pointerId) {
							cancelHold();
							blockedByMultiTouch.current = true;
						}
						return;
					}
					if (blockedByMultiTouch.current || consumed.current?.key === row.key) return;
					cancelHold();
					consumed.current = null;
					if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
					hold.current = {
						pointerId,
						x: e.clientX,
						y: e.clientY,
						timer: window.setTimeout(() => {
							hold.current = null;
							consumed.current = { key: row.key, pointerId };
							setMenu(row.key);
						}, 500),
					};
				}}
				onPointerMove={(e) => {
					const h = hold.current;
					if (h && h.pointerId === eventPointerId(e) && Math.hypot(h.x - e.clientX, h.y - e.clientY) > 10) cancelHold();
				}}
				onPointerCancel={(e) => {
					const pointerId = eventPointerId(e);
					if (hold.current?.pointerId === pointerId) {
						cancelHold();
						blockedByMultiTouch.current = false;
					}
					if (consumed.current?.key === row.key && consumed.current.pointerId === pointerId) consumed.current = null;
				}}
				onPointerUp={(e) => {
					if (hold.current?.pointerId === eventPointerId(e)) cancelHold();
					blockedByMultiTouch.current = false;
				}}
				onPointerLeave={(e) => {
					const pointerId = eventPointerId(e);
					if (hold.current?.pointerId === pointerId) cancelHold();
					else if (consumed.current?.key === row.key && consumed.current.pointerId === pointerId) consumed.current = null;
					blockedByMultiTouch.current = false;
				}}
				onClick={(e) => {
					e.stopPropagation();
					if (consumed.current?.key === row.key) {
						consumed.current = null;
						return;
					}
					toggle(row, e.altKey);
				}}
				onContextMenu={(e) => {
					e.preventDefault();
					e.stopPropagation();
					if (hold.current) consumed.current = { key: row.key, pointerId: hold.current.pointerId };
					cancelHold();
					blockedByMultiTouch.current = false;
					setMenu(row.key);
				}}
			>
				<Icon icon="chevron-right" />
			</Button>
		);
		const contextInfo = [
			row.stats ? `${row.stats.leafDone}/${row.stats.leafTotal}` : '',
			row.hidden > 0 ? `+${row.hidden}` : '',
		].filter(Boolean).join(' · ');
		return (
			<div
				className={TreeClasses.entry}
				data-branch-menu={menu === row.key || undefined}
				data-parent={row.branch || undefined}
				data-preview={row.preview || undefined}
				data-compact-tree={compactTree ? 'true' : undefined}
				data-leaving={compactTree && !row.context && completion?.isLeaving(row.task) ? 'true' : undefined}
				data-enter={(entering && row.parent?.id === entering && rows.length <= 100) || undefined}
				style={
					{
						'--tree-step': view === 'task' ? '20px' : '14px',
						'--tree-depth': row.depth,
						'--tree-levels': Math.max(maxDepth, 1),
					} as CSSProperties
				}
			>
				{!compactTree && lines.map((line) => (
					<span
						key={line.key}
						className={TreeClasses.line}
						aria-hidden="true"
						data-line-depth={line.depth}
						data-current={line.current || undefined}
						data-continuation={line.continuation || undefined}
						data-last={line.current ? String(row.last) : undefined}
						data-leaf={line.current && !row.branch ? 'true' : undefined}
						style={{ '--tree-line-depth': line.depth } as CSSProperties}
					/>
				))}
				{renderLeading && <span role={renderTable ? 'rowheader' : undefined} className={TreeClasses.leading}>{renderLeading(row)}</span>}
				<div role={renderTable ? 'cell' : undefined} data-field={renderTable ? 'description' : undefined} className={TreeClasses.content}>
					{/* 每行固定留出箭头槽位：父项箭头与子项占位同宽，子项内容因此比父项缩进一级 */}
					{!compactTree && <span className={TreeClasses.slot}>{arrow}</span>}
					<div className={TreeClasses.body} aria-description={!renderTable && row.depth ? path(row) : undefined}>
						{row.context ? (
							compactTree ? (
								<div className={bem(BLOCKS.MOBILE, 'row') + ' ' + TreeClasses.compactContext}>
									<Button
										className={TreeClasses.context + ' ' + bem(BLOCKS.MOBILE, 'text')}
										onClick={() => void openFileInExistingLeaf(plugin.app, t.filePath, t.lineNumber)}
									>
										<span>{t.description}</span>
										{row.warning && <Icon icon="alert-triangle" aria-label={i18n.t('views.listMode.relationWarning')}/>}
										{contextInfo && <small>{contextInfo}</small>}
									</Button>
									{arrow}
								</div>
							) : (
								<div className={TreeClasses.contextRow}>
									<Button
										className={TreeClasses.context}
										onClick={() => void openFileInExistingLeaf(plugin.app, t.filePath, t.lineNumber)}
									>
										{t.description}
									</Button>
									{row.stats && (
										<span className={TreeClasses.status}>
											<Tooltip text={i18n.t('views.listMode.progress', {
												done: row.stats.leafDone,
												total: row.stats.leafTotal,
											})}>
												<progress max={row.stats.leafTotal} value={row.stats.leafDone} />
											</Tooltip>
											<span>
												{row.stats.leafDone}/{row.stats.leafTotal}
											</span>
										</span>
									)}
									{row.warning && (
										<span className={TreeClasses.warning}>
											<Icon icon="alert-triangle" aria-label={i18n.t('views.listMode.relationWarning')}/>
										</span>
									)}
									{row.hidden > 0 && (
										<Button
											type="button"
											className={TreeClasses.reveal}
											aria-label={i18n.t('views.listMode.showHidden', { count: row.hidden })}
											onClick={() => toggle(row)}
										>
											+{row.hidden}
										</Button>
									)}
								</div>
							)
						) : (
							renderTask(t, row.index, row, {
								searchHit,
								onRevealHidden: row.hidden > 0 ? () => toggle(row) : undefined,
								trailing: compactTree ? arrow : undefined,
							})
						)}
					{menu === row.key && (
						<div
							ref={menuRef}
							className={TreeClasses.actions}
							role="menu"
							onPointerDown={(e) => e.stopPropagation()}
							onPointerMove={(e) => e.stopPropagation()}
							onPointerUp={(e) => e.stopPropagation()}
							onPointerCancel={(e) => e.stopPropagation()}
							onContextMenu={(e) => {
								e.preventDefault();
								e.stopPropagation();
							}}
						>
							<small>
								{path(row)} · {t.filePath}
							</small>
							<Button onClick={() => toggle(row, true, false)}>
								{copy('展开分支', 'Expand branch')}
							</Button>
							<Button onClick={() => toggle(row, true, true)}>
								{copy('折叠分支', 'Collapse branch')}
							</Button>
							<Button
								aria-label={copy('关闭菜单', 'Close menu')}
								onClick={(e) => {
									e.stopPropagation();
									cancelHold();
									blockedByMultiTouch.current = false;
									consumed.current = null;
									setMenu('');
									arrowRefs.current.get(row.key)?.focus();
								}}
							>
								<Icon icon="x"/>
							</Button>
						</div>
					)}
					</div>
				</div>
			</div>
		);
	}
	const scrollClass = [className, TreeClasses.scroll, TreeClasses[view], compactTree ? TreeClasses.mobileCompact : ''].filter(Boolean).join(' ');
	return (
		<>
			{renderToolbar?.(enabled && <TaskListMode flat={flat}
				treeLevels={() => flat
					? branchLevels(projectList(index, tasks, filtered, search, collapsed, shown, false).branches)
					: branchLevels(branches)}
				change={(nextFlat, folds) => {
					if (folds) save(folds);
					setPrefs({flat: nextFlat});
				}}/>)}
			<ToolbarSlot inline={view !== 'task'}>
			{!projection && view==='mobile' && plugin.projects &&
				<Button data-group-project aria-pressed={grouped} onClick={()=>setGrouped(v=>!v)} aria-label={label('group')}>
					<Icon icon="group"/>
				</Button>}
			{!renderToolbar && showControls && enabled && (
				<div className={TreeClasses.controls}>
					<Button aria-pressed={tree} tooltip={modeLabel} onClick={toggleMode}>
						{modeLabel}
					</Button>
					{!flat && (
						<MobileChoice compact={view!=='mobile'} kind="levels" label={copy('展开层级','Levels')}
							options={[
								{value:'all',icon:'unfold-vertical',label:copy('全部展开','Expand all')},
								{value:'collapse',icon:'fold-vertical',label:copy('全部折叠','Collapse all')},
								...Array.from({length:maxDepth},(_,i)=>({value:String(i+1),icon:'list-tree',label:copy('展开至第 ','To level ')+(i+1)})),
							]}
							onSelect={v=>depth(v==='all'?maxDepth+2:v==='collapse'?1:Number(v))}/>
					)}
					{!projection && view !== 'mobile' && <small>{count}</small>}
				</div>
			)}
			</ToolbarSlot>
			{renderTable ? renderTable({rows, render, scrollRef:ref, className:scrollClass, empty}) : <>
			{rows.length === 0 && empty}
			<WindowList
				items={rows}
				itemKey={rowKey}
				renderItem={row=>headings.has(row)?<><strong data-project-heading>{headings.get(row)}</strong>{render(row)}</>:render(row)}
				className={scrollClass}
				scrollRef={ref}
			/>
			</>}
		</>
	);
}
