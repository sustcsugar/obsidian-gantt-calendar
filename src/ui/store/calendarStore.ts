import { create } from 'zustand';
import { ganttCollapseKey, sessionFoldPrefix } from '../../gantt/adapters/hierarchyOrder';
import type {
	CalendarViewType,
	GCTask,
	SortState,
	TagFilterState,
	StatusFilterState,
} from '../../types';
import {
	DEFAULT_SORT_STATE,
	DEFAULT_TAG_FILTER_STATE,
	DEFAULT_STATUS_FILTER_STATE,
} from '../../types';
import { buildTaskHierarchy, type TaskHierarchyIndex } from '../../tasks/hierarchy/taskHierarchy';
import type { ListPreferences } from '../../settings/types';
import type { TaskQueryPreferences } from '../views/taskTable/query/preferences';

export type ViewScope = 'year' | 'month' | 'week' | 'day' | 'task' | 'gantt' | 'sidebar';

export type GanttScrollAction = 'left' | 'today' | 'right' | 'search';

// 读取失败时只替代仓库里的那一版对象。其他文件刷新仍沿用该对象，真实回流会给出新对象。
const confirmedWrites = new Map<GCTask, GCTask>();

export function confirmSavedTask(before: GCTask, after: GCTask): void {
	const store = useCalendarStore.getState();
	if (before === after || before.stableId !== after.stableId || !store.tasks.includes(before)) return;
	const original = [...confirmedWrites].find(([, saved]) => saved === before)?.[0] ?? before;
	confirmedWrites.set(original, after);
	store.notifyTasksUpdated(store.tasks.map(task => task === before ? after : task), after.filePath);
}

function applyConfirmedWrites(tasks: GCTask[], refreshedPath?: string): GCTask[] {
	if (!confirmedWrites.size) return tasks;
	let result = tasks;
	for (const [original, saved] of confirmedWrites) {
		const index = tasks.indexOf(original);
		if (refreshedPath === original.filePath || (index < 0 && !tasks.includes(saved))) {
			confirmedWrites.delete(original);
		} else if (index >= 0) {
			if (result === tasks) result = tasks.slice();
			result[index] = saved;
		}
	}
	return result;
}

/**
 * 判断两次任务集是否没有实质变化。
 *
 * 仓库 `getAllTasks()` 每次缓存未命中都会 `Array.from(map.values())` 新建数组，
 * 但元素仍是同一批任务对象。只比引用会漏掉"数组新、内容同"的情况，
 * 进而让视图白跑一轮过滤/排序/模型构建；这里逐项比对对象引用（O(N) 指针比较）。
 */
function sameTaskList(next: GCTask[], prev: GCTask[]): boolean {
	if (next === prev) return true;
	if (next.length !== prev.length) return false;
	for (let i = 0; i < next.length; i++) {
		if (next[i] !== prev[i]) return false;
	}
	return true;
}

export interface ViewFilterState {
	status: StatusFilterState;
	tag: TagFilterState;
	sort: SortState;
}

interface CalendarStoreState {
	viewType: CalendarViewType;
	homeFilters?:import('../views/home/rows').Filters;
	homeSection?: {target:'review'|'history'};
	currentDate: Date;
	tasks: GCTask[];
	/**
	 * 任务父子关系派生索引（纯函数构建，随任务集更新）。
	 * 视图层只读，不修改任务对象本身——数据层缓存与 UI 共享同一数组引用。
	 */
	hierarchy: TaskHierarchyIndex | null;
	/** 首扫是否已推入任务（whenReady 或事件回流任一路径）；false 时视图渲染骨架 */
	tasksReady: boolean;
	changedFilePath?: string;
	updateSeq: number;
	/** 设置变更版本号：刷新设置时自增，用于触发 React 视图整体重挂载 */
	settingsVersion: number;

	/** 每个视图作用域独立的筛选/排序状态（视图切换时保留） */
	viewFilters: Record<ViewScope, ViewFilterState>;

	/** 甘特图滚动请求（工具栏按钮 → GanttView 引擎） */
	ganttScroll: { seq: number; action: GanttScrollAction } | null;

	/** 甘特图中已折叠的父任务 tid（按仓库保存，独立于视图筛选） */
	ganttCollapsedTids: string[];
	/** Anonymous Gantt parents are scoped to this store session. */
	ganttSessionCollapsed: string[];
	listPrefs: Record<string, ListPreferences>;
	updateListPrefs: (view:string, patch:ListPreferences) => void;
	setTaskQuery: (query:TaskQueryPreferences, sort:SortState) => void;
	ganttColumnWidth: number;
	setGanttColumnWidth: (width?: number) => void;

	setViewType: (type: CalendarViewType) => void;
	setCurrentDate: (date: Date) => void;
	/** 数据层 TaskStore 通知时调用（防抖已由 TaskStore 处理） */
	notifyTasksUpdated: (tasks: GCTask[], filePath?: string, confirmed?: boolean) => void;
	setTasks: (tasks: GCTask[]) => void;
	/** 设置/视图全量刷新：自增 settingsVersion，触发整体重挂载 */
	bumpSettings: () => void;
	/** 请求甘特图滚动（每次调用自增 seq，GanttView 订阅执行） */
	requestGanttScroll: (action: GanttScrollAction) => void;
	/** 折叠/展开甘特图中的父任务行 */
	toggleGanttCollapsed: (key: string) => void;
	hydrateGanttCollapsed: (tids?: readonly string[]) => void;
	pruneGanttCollapsed: () => void;
	expandGanttAncestors: (ancestors: ReadonlySet<string>) => void;
	/** 插件启动时从 data.json 恢复持久化筛选（main.ts 在 loadSettings 后调用） */
	hydrateViewFilters: (filters?: Partial<Record<ViewScope, ViewFilterState>> | null) => void;

	setStatusFilter: (scope: ViewScope, state: StatusFilterState) => void;
	setTagFilter: (scope: ViewScope, tag: TagFilterState) => void;
	setSort: (scope: ViewScope, sort: SortState) => void;
	applyFilter: (scope: ViewScope, status: StatusFilterState, tag: TagFilterState, sort: SortState) => void;
	/** 任务写回后触发一次顺带重渲染（数据最终由事件总线回流） */
	refreshTasks: () => void;
}

const defaultFilter = (): ViewFilterState => ({
	status: { selectedStatuses: [...DEFAULT_STATUS_FILTER_STATE.selectedStatuses] },
	tag: { selectedTags: [], operator: DEFAULT_TAG_FILTER_STATE.operator },
	sort: { ...DEFAULT_SORT_STATE },
});

const buildInitialFilters = (): Record<ViewScope, ViewFilterState> => {
	const scopes: ViewScope[] = ['year', 'month', 'week', 'day', 'task', 'gantt', 'sidebar'];
	return scopes.reduce((acc, scope) => {
		acc[scope] = defaultFilter();
		return acc;
	}, {} as Record<ViewScope, ViewFilterState>);
};

/**
 * 按 scope 合并持久化的部分筛选数据到默认值上（结构演进容错：
 * 缺失的 scope / 字段用默认值补全）
 */
export function mergeViewFilters(
	partial?: Partial<Record<ViewScope, ViewFilterState>> | null
): Record<ViewScope, ViewFilterState> {
	const base = buildInitialFilters();
	if (partial) {
		for (const scope of Object.keys(base) as ViewScope[]) {
			if (partial[scope]) base[scope] = { ...base[scope], ...partial[scope] };
		}
	}
	return base;
}

/**
 * 剔除「幽灵标签」：selectedTags 中在当前任务集里已不存在的标签。
 * 幽灵标签会形成隐形筛选（树里看不到勾选）：NOT 模式下匹配不到任何任务≈不过滤，
 * OR/AND 模式下匹配不到任何任务=全空。层级语义与 applyTagFilter 一致——
 * 父标签（如 work）在存在子标签（如 work/cyclops）时保留；大小写不敏感。
 * 任务集为空（如水合早于缓存就绪）时不做剔除，防误删真实筛选。
 * 无变化时返回原引用，避免触发订阅写回。
 */
export function pruneTagFilters(
	viewFilters: Record<ViewScope, ViewFilterState>,
	tasks: GCTask[]
): Record<ViewScope, ViewFilterState> {
	if (tasks.length === 0) return viewFilters;
	const tagSet = new Set<string>();
	for (const task of tasks) {
		for (const tag of task.tags || []) tagSet.add(tag.toLowerCase());
	}

	let changed = false;
	const next: Record<ViewScope, ViewFilterState> = { ...viewFilters };
	for (const scope of Object.keys(next) as ViewScope[]) {
		const { tag } = next[scope];
		if (tag.selectedTags.length === 0) continue;
		const kept = tag.selectedTags.filter((sel) => {
			const s = sel.toLowerCase();
			if (tagSet.has(s)) return true;
			return Array.from(tagSet).some((t) => t.startsWith(s + '/'));
		});
		if (kept.length !== tag.selectedTags.length) {
			changed = true;
			next[scope] = { ...next[scope], tag: { ...tag, selectedTags: kept } };
		}
	}
	return changed ? next : viewFilters;
}

export function normalizeCollapsedTids(tids: unknown): string[] {
	if (!Array.isArray(tids)) return [];
	return [...new Set(tids.filter((tid): tid is string => typeof tid === 'string' && Boolean(tid.trim())))];
}

// Preserve the persisted array reference on session-only changes to avoid a settings write.
function prunedFolds(s: CalendarStoreState, tids: string[], session: string[]) {
	return {
		ganttCollapsedTids: tids.length === s.ganttCollapsedTids.length ? s.ganttCollapsedTids : tids,
		ganttSessionCollapsed: session.length === s.ganttSessionCollapsed.length ? s.ganttSessionCollapsed : session,
	};
}

export const createCalendarStore = () => create<CalendarStoreState>((set) => ({
	viewType: 'year',
	currentDate: new Date(),
	tasks: [],
	hierarchy: null,
	tasksReady: false,
	changedFilePath: undefined,
	updateSeq: 0,
	viewFilters: buildInitialFilters(),
	settingsVersion: 0,
	ganttScroll: null,
	ganttCollapsedTids: [],
	ganttSessionCollapsed: [],
	listPrefs: {},
	setTaskQuery: (query,sort) => set(s=>{
		const current = s.viewFilters.task;
		const same = sort.field === current.sort.field && sort.order === current.sort.order;
		return {
			listPrefs:{...s.listPrefs,task:{...s.listPrefs.task,query}},
			viewFilters:same ? s.viewFilters : {...s.viewFilters,task:{...current,sort}},
		};
	}),
	updateListPrefs: (view, patch) => set((s) => ({
		listPrefs: { ...s.listPrefs, [view]: { ...s.listPrefs[view], ...patch } },
	})),
	ganttColumnWidth: 240,
	setGanttColumnWidth: (width) => set({ ganttColumnWidth:
		typeof width === 'number' && Number.isFinite(width) && width >= 100 ? Math.round(width) : 240 }),

	setViewType: (type) => set({ viewType: type }),
	setCurrentDate: (date) => set({ currentDate: new Date(date) }),
	notifyTasksUpdated: (tasks, filePath, confirmed) =>
		set((s) => {
			tasks = applyConfirmedWrites(tasks, confirmed ? filePath : undefined);
			// 同一次 TaskStore 防抖冲刷会被主视图和侧栏两个订阅者各转发一次，
			// 第二次传入的数组引用相同（L1 缓存）——直接跳过，
			// 避免 updateSeq 重复自增引发二次重渲染
			// 同引用必然无变化（不论路径）；不同引用但逐项同一对象时
			// 也只是仓库新包了一层数组（Array.from），内容并未变化，同样跳过。
			if (sameTaskList(tasks, s.tasks)) return s;
			if (tasks === s.tasks && filePath === s.changedFilePath) return s;
			// 任务集刷新时同步剔除失效标签（幽灵标签隐形筛选的根治）
			return {
				tasks,
				hierarchy: buildTaskHierarchy(tasks),
				tasksReady: true,
				changedFilePath: filePath,
				updateSeq: s.updateSeq + 1,
				viewFilters: pruneTagFilters(s.viewFilters, tasks),
			};
		}),
	setTasks: (tasks) => {
		tasks = applyConfirmedWrites(tasks);
		set((s) => s.tasksReady && sameTaskList(tasks, s.tasks) ? s : ({
			tasks,
			hierarchy: buildTaskHierarchy(tasks),
			tasksReady: true,
			viewFilters: pruneTagFilters(s.viewFilters, tasks),
		}));
	},
	bumpSettings: () => set((s) => ({ settingsVersion: s.settingsVersion + 1 })),
	requestGanttScroll: (action) =>
		set((s) => ({ ganttScroll: { seq: (s.ganttScroll?.seq ?? 0) + 1, action } })),
	hydrateGanttCollapsed: (tids) => set({ ganttCollapsedTids: normalizeCollapsedTids(tids), ganttSessionCollapsed: [] }),
	pruneGanttCollapsed: () => set((s) => {
		if (!s.hierarchy) return s;
		const kept = s.ganttCollapsedTids.filter((tid) => s.hierarchy?.byTid.get(tid)?.hasChildren);
		let session = s.ganttSessionCollapsed;
		if (session.length) {
			const valid = new Set<string>();
			for (const node of s.hierarchy.byKey.values()) {
				if (node.hasChildren && !node.tid) valid.add(ganttCollapseKey(node));
			}
			session = session.filter(key => valid.has(key));
		}
		let listPrefs = s.listPrefs;
		for (const [name,pref] of Object.entries(s.listPrefs)) {
			const collapsed = pref.collapsed?.filter(id=>s.hierarchy?.byTid.has(id));
			if (collapsed?.length !== pref.collapsed?.length) {
				listPrefs = {...listPrefs,[name]:{...pref,collapsed}};
			}
		}
		if (kept.length === s.ganttCollapsedTids.length && session.length === s.ganttSessionCollapsed.length &&
			listPrefs === s.listPrefs) return s;
		return { ...prunedFolds(s, kept, session), listPrefs };
	}),
	expandGanttAncestors: (ancestors) => set((s) => {
		const kept = s.ganttCollapsedTids.filter((tid) => !ancestors.has(tid));
		return prunedFolds(s, kept, s.ganttSessionCollapsed.filter(key => !ancestors.has(key)));
	}),
	toggleGanttCollapsed: (key) =>
		set((s) => {
			const field = key.startsWith(sessionFoldPrefix) ? 'ganttSessionCollapsed' : 'ganttCollapsedTids';
			const keys = s[field];
			return { [field]: keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key] };
		}),
	/** 任务写回后触发一次顺带重渲染（数据最终由事件总线回流） */
	refreshTasks: () => set((s) => ({ updateSeq: s.updateSeq + 1 })),

	hydrateViewFilters: (filters) =>
		set((s) => ({
			// 水合时按当前任务集剔除幽灵标签；任务集未就绪（空）时不动，待任务到来再剔除
			viewFilters: pruneTagFilters(mergeViewFilters(filters), s.tasks),
		})),

	setStatusFilter: (scope, status) =>
		set((s) => {
			const vf = { ...s.viewFilters, [scope]: { ...s.viewFilters[scope], status } };
			return { viewFilters: vf };
		}),
	setTagFilter: (scope, tag) =>
		set((s) => {
			const vf = { ...s.viewFilters, [scope]: { ...s.viewFilters[scope], tag } };
			return { viewFilters: vf };
		}),
	setSort: (scope, sort) =>
		set((s) => {
			const vf = { ...s.viewFilters, [scope]: { ...s.viewFilters[scope], sort } };
			return { viewFilters: vf };
		}),
	applyFilter: (scope, status, tag, sort) =>
		set((s) => {
			const vf = { ...s.viewFilters, [scope]: { status, tag, sort } };
			return { viewFilters: vf };
		}),
}));

export const useCalendarStore = createCalendarStore();

/**
 * 选择器：获取某视图作用域的筛选状态
 */
export const selectViewFilter = (state: CalendarStoreState, scope: ViewScope): ViewFilterState =>
	state.viewFilters[scope] || defaultFilter();
