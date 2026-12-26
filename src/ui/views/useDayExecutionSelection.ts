import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { GCTask } from '../../types';
import type { DateFieldType } from '../../settings/types';
import type { DayTimelineModel } from './week/timelineModel';
import { buildDayTimelineModel } from './week/timelineModel';
import {
	dayKeyOf,
	dayMinuteOf,
	executionKeyOf,
	isPinValid,
	isSameCalendarDay,
	projectExecutionItems,
	resolveCurrent,
	resolveNext,
	slotProgress,
	todayOf,
	type DayExecutionCurrent,
	type DayExecutionFocusLink,
	type DayExecutionItem,
	type DayExecutionPin,
	type DayExecutionProgress,
	type DayExecutionSelectionState,
} from './DayExecutionSelection';

/**
 * 日视图「当前事项与下一项」的 React 状态 hook（TSK-220 · R07-02）。
 *
 * 职责：
 *  - 持有选择器状态（手动固定、上一自动项）并随任务/日期/时钟重算
 *  - 固定只在当天有效：过期（完成/取消/解除/午夜/不在当日）时自动清理
 *  - 浏览其他日期、关闭面板或跨窗口搬运后，当天仍有效的固定与自动保留记忆不丢
 *  - 过去与未来不推导当前项
 *  - 为 TSK-222 预留 focus 关联输入（会话标识 + 任务稳定键），本 hook 不接触专注服务
 *
 * 不做：DOM 监听、专注服务调用、写回。本文件只放 React 状态与计时器。
 */

/** 时钟刷新间隔：与跟随缩放（useDayFollowZoom）同为 30s */
export const SELECTION_TICK_MS = 30_000;

/** 面板用到的专注会话视图（TSK-222 把专注服务映射成这个形状后传入） */
export type { DayExecutionFocusLink };

export interface DayExecutionSelectionOptions {
	/** 选中日（00:00） */
	day: Date;
	/** 任务全集（含被筛掉的；用于补回被筛掉但仍占用时间的时段） */
	tasks: GCTask[];
	/** 视图筛选后的单日模型；缺省由 tasks 直接构建 */
	model?: DayTimelineModel;
	/** TSK-222 预留：当前关联的专注会话（含暂停）；无会话时传 undefined */
	focus?: DayExecutionFocusLink;
	/** 起止字段（与 DayView 的 ganttStartField/ganttEndField 同源） */
	startField?: DateFieldType;
	endField?: DateFieldType;
	/** 时钟间隔（测试可调） */
	intervalMs?: number;
	/** 注入当前时间（测试用）；缺省 new Date()，由计时器驱动 */
	now?: Date;
	/**
	 * 视图当前所属的文档（TSK-218 D2-R 接入契约，即 DayExecutionContext.doc）。
	 * Obsidian 搬运 leaf 时不重建 React 树，裸 window 会让计时器滞留主窗口；
	 * 以它为依赖，计时器与休眠监听登记在它所属的窗口上，搬运后先解绑旧窗口再绑新窗口。
	 * 尚未挂载时为 null（此时不启动计时器，文档就绪后再启动）。
	 */
	doc?: Document | null;
}

export interface DayExecutionSelectionApi {
	/** 是否为今天（只有今天才解析当前/下一项） */
	active: boolean;
	/** 现在的当日分钟 */
	nowMin: number;
	/** 当前事项解析结果 */
	current: DayExecutionCurrent;
	/** 下一项 */
	next?: DayExecutionItem;
	/** 距下一项开始的分钟数；无下一项为 null */
	minutesUntilNext: number | null;
	/** 当前项的计划时段进度（限制在 0 至区间长度） */
	progress?: DayExecutionProgress;
	/** 当日全部可执行时段 */
	items: DayExecutionItem[];
	/** 本地状态（固定与上一自动项） */
	state: DayExecutionSelectionState;
	/** 固定某任务为当前项（只记录稳定键与当天日期） */
	pin: (task: GCTask) => void;
	/** 解除固定 */
	unpin: () => void;
}

const NONE_CURRENT: DayExecutionCurrent = { kind: 'none', overlaps: [], overlapKeys: [], retained: false, pinExpired: false };

/**
 * 模块级选择状态（固定、上一自动项）。
 *
 * 为什么不能只放组件内 useState：
 * - DayView 只在 mode === 'execution'（今天）渲染区块（when 守卫）。切换日期、
 *   关闭/重开面板或切走视图都会卸载组件；若状态只随组件存在，回到今天时当天仍
 *   有效的固定就丢了，违背 R07-02「浏览其他日期不清除当天仍有效的固定」。
 * - leaf 在分离窗口间搬运不重建 React 树（D2-R），模块级状态还保证搬运、重挂
 *   以及同一插件多个日视图窗口之间都看到同一份「今天固定」。
 * 只保存任务稳定键与本地日键：不写笔记、不跨重启持久化。
 */
interface SelectionStore {
	state: DayExecutionSelectionState;
	/** autoKey 所属的本地日键；跨日不沿用昨天的自动项 */
	autoDayKey?: string;
}

let store: SelectionStore = { state: {} };
const listeners = new Set<() => void>();

function emit(): void {
	for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => { listeners.delete(listener); };
}

function getSnapshot(): SelectionStore {
	return store;
}

function writePin(pin: DayExecutionPin | undefined): void {
	const prev = store.state;
	if (pin && prev.pin && prev.pin.key === pin.key && prev.pin.dayKey === pin.dayKey) return;
	if (!pin && !prev.pin) return;
	store = { ...store, state: { ...prev, pin } };
	emit();
}

function writeAutoKey(autoKey: string, dayKey: string): void {
	const prev = store.state;
	if (prev.autoKey === autoKey && store.autoDayKey === dayKey) return;
	store = {
		state: prev.autoKey === autoKey ? prev : { ...prev, autoKey },
		autoDayKey: dayKey,
	};
	emit();
}

/** 仅供测试：清空模块级选择状态，避免用例间串扰（与 dayExecutionSlots 的 __reset 同范式）。 */
export function __resetDayExecutionSelectionStore(): void {
	store = { state: {} };
	emit();
}

/**
 * 在组件外读取「当前事项」，与 useDayExecutionSelection 同一套规则、同一份模块级固定状态。
 *
 * 供 TSK-222 的独立专注区块解析当前任务：若那里另写一份「只按自动规则」的解析，钉住 B 之后
 * 选择卡片显示 B、专注区块却要你专注 A，日常操作里就是互相打架。这里只复算一次，不订阅不写状态。
 */
export function dayExecutionCurrentTask(options: DayExecutionSelectionOptions): GCTask | undefined {
	const startField = options.startField ?? 'startDate';
	const endField = options.endField ?? 'dueDate';
	const now = options.now ?? new Date();
	const today = todayOf(now);
	const todayKey = dayKeyOf(today);
	// R07-08：过去与未来不推导当前执行项
	if (!isSameCalendarDay(options.day, today)) return undefined;
	const model = options.model ?? buildDayTimelineModel(options.tasks, options.day, startField, endField);
	const items = projectExecutionItems(model, options.tasks, options.day, startField, endField);
	const raw = store.state;
	// autoKey 只在所属本地日内有效（与 hook 内的 state 归一化同口径）
	const state = raw.autoKey !== undefined && store.autoDayKey !== todayKey ? { ...raw, autoKey: undefined } : raw;
	const effective = options.focus ? { ...state, focus: options.focus } : state;
	return resolveCurrent(items, effective, dayMinuteOf(options.day, now), todayKey).item?.task;
}

/**
 * 订阅模块级选择状态（固定项 / 上一自动项）。
 *
 * 专注区块、待处理区块等「复用当前项」的区块在钉住/解除固定后必须重解析；
 * 不订阅的话只有选择卡片自己重渲染，旁边那块还停在旧任务上。返回值本身多半用不到，
 * 订阅的目的是让调用组件在状态变化时重跑一次渲染期的解析。
 */
export function useDayExecutionSelectionState(): DayExecutionSelectionState {
	return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).state;
}

export function useDayExecutionSelection(options: DayExecutionSelectionOptions): DayExecutionSelectionApi {
	const { day, tasks, focus } = options;
	const startField = options.startField ?? 'startDate';
	const endField = options.endField ?? 'dueDate';
	const intervalMs = options.intervalMs ?? SELECTION_TICK_MS;
	const injectedNow = options.now;

	// 「现在」：注入时直接使用；否则每次渲染读 new Date()，计时器只负责触发重渲染。
	// 不能缓存上一次 tick 的时间：跨午夜后若用户切日期而 tick 未到，「今天」就会陈旧，
	// 固定的午夜失效与「是否今天」的判定都会出错（与 useDayFollowZoom 每 tick 读 Date.now() 同理）。
	const [, setTick] = useState(0);
	const now = injectedNow ?? new Date();
	// 「现在几点」相对选中日、按系统本地时分（与画布现在线 / 跟随同基准，见 dayMinuteOf）；
	// 「今天」与 DayView 的 resolveDayMode / getTodayInTimezone 同口径（配置时区）。
	const nowMin = dayMinuteOf(day, now);
	const today = todayOf(now);
	const todayKey = dayKeyOf(today);
	const active = isSameCalendarDay(day, today);

	const stored = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
	const state = useMemo<DayExecutionSelectionState>(() => {
		const raw = stored.state;
		// autoKey 只在所属本地日内有效；固定自带 dayKey，由 isPinValid 逐项判定
		if (raw.autoKey === undefined || stored.autoDayKey === todayKey) return raw;
		return { ...raw, autoKey: undefined };
	}, [stored, todayKey]);

	const model = useMemo<DayTimelineModel>(
		() => options.model ?? buildDayTimelineModel(tasks, day, startField, endField),
		[options.model, tasks, day, startField, endField],
	);
	const items = useMemo(
		() => projectExecutionItems(model, tasks, day, startField, endField),
		[model, tasks, day, startField, endField],
	);

	// 专注关联由外部驱动：并入只读状态视图，不写进模块状态
	const effectiveState = useMemo<DayExecutionSelectionState>(
		() => (focus ? { ...state, focus } : state),
		[state, focus],
	);

	const current = useMemo<DayExecutionCurrent>(
		() => (active ? resolveCurrent(items, effectiveState, nowMin, todayKey) : NONE_CURRENT),
		[active, items, effectiveState, nowMin, todayKey],
	);
	const next = useMemo<DayExecutionItem | undefined>(() => {
		if (!active) return undefined;
		const excluded = new Set<string>();
		if (current.item) excluded.add(current.item.key);
		if (state.pin) {
			// 只有仍有效的固定才略过；过期固定（例如昨天的）交给清理，不再排除下一项
			const pinItem = items.find((i) => i.key === state.pin!.key);
			if (isPinValid(state.pin, pinItem, todayKey)) excluded.add(state.pin.key);
		}
		if (focus) excluded.add(focus.taskKey);
		return resolveNext(items, nowMin, excluded);
	}, [active, items, nowMin, current, state.pin, focus, todayKey]);
	const progress = useMemo(
		() => (current.item ? slotProgress(current.item, nowMin) : undefined),
		[current, nowMin],
	);
	const minutesUntilNext = next ? Math.max(0, next.startMin - nowMin) : null;

	// 固定失效（完成/取消/午夜/不在当日）时自动清理
	const pinExpired = current.pinExpired;
	useEffect(() => {
		if (!pinExpired) return;
		writePin(undefined);
	}, [pinExpired]);

	// 自动项写回 autoKey，供下次重叠时「保留仍有效的自动当前项」。
	// 只在当前确实是自动解析时更新：浏览其他日期、固定或专注期间保留先前的自动项，
	// 这样返回当天或专注/解除固定结束后仍能保留「仍有效的自动当前项」。
	const nextAutoKey = active && current.kind === 'auto' ? current.nextAutoKey : undefined;
	useEffect(() => {
		if (!nextAutoKey) return;
		writeAutoKey(nextAutoKey, todayKey);
	}, [nextAutoKey, todayKey]);

	// 窗口归属：显式 null = 视图尚未挂载（不启动计时器）；未传 = 回退到当前活动文档
	// （activeDocument 随分离窗口切换；测试桩未提供时退回全局 document）。
	// 以 doc / win 为 effect 依赖：leaf 被搬运时调用方传入新文档，effect 先清旧窗口再绑新窗口。
	const doc = options.doc === undefined
		? (typeof activeDocument !== 'undefined' ? activeDocument : document)
		: options.doc;
	const win = doc?.defaultView ?? null;

	// 时钟：注入 now 时不启动；文档未就绪（null）时不启动，就绪后由 effect 重跑补上
	useEffect(() => {
		if (injectedNow || !win) return;
		const id = win.setInterval(() => setTick((n) => n + 1), intervalMs);
		return () => win.clearInterval(id);
	}, [injectedNow, win, intervalMs]);

	// 休眠恢复：挂起期间 setInterval 可能被暂停或延迟，但「现在」已前进；唤醒时立即重算。
	// 监听挂在视图当前所属的文档上并随 doc 重绑（与 useDayFollowZoom 同机制）。
	useEffect(() => {
		if (injectedNow || !doc) return;
		const onWake = () => {
			if (doc.hidden) return;
			setTick((n) => n + 1);
		};
		doc.addEventListener('visibilitychange', onWake);
		return () => doc.removeEventListener('visibilitychange', onWake);
	}, [injectedNow, doc]);

	const pin = useCallback((task: GCTask) => {
		// 固定以本地当日为有效期：注入时钟沿用渲染期口径，否则点击时重新取当前时刻，
		// 避免最后一次 tick（最长 30s）跨过午夜后把新固定写成昨天。
		const dayKey = injectedNow ? todayKey : dayKeyOf(todayOf(new Date()));
		writePin({ key: executionKeyOf(task), dayKey });
	}, [injectedNow, todayKey]);
	const unpin = useCallback(() => {
		writePin(undefined);
	}, []);

	return { active, nowMin, current, next, minutesUntilNext, progress, items, state, pin, unpin };
}
