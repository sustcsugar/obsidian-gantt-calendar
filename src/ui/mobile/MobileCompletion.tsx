import { notifyTask } from '../mobile/feedback';
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import type { GCTask } from '../../types';
import { resolveAnchorDateField } from '../../types';
import { updateTaskCompletion } from '../../tasks/taskUpdater';
import { completeRecurringTask } from '../../tasks/recurringTaskCompleter';
import { settleCompletedTask } from '../../tasks/completionSettlement';
import { i18n } from '../../i18n/i18n';
import { usePlugin } from '../pluginContext';
import { useCalendarStore } from '../store/calendarStore';
import { taskKey } from '../utils/taskKey';

export { taskKey };

/** 先让用户看到已勾选与对号，再给下一行上移接管留出可观察的停顿。 */
export const COMPLETION_HOLD_MS = 180;
/** 退场收起的时长；与 mobile.css 中紧凑行和侧栏行轨道的 transition 保持一致。 */
export const COMPLETION_LEAVE_MS = 220;

type Phase = 'writing' | 'holding' | 'leaving';

interface Entry {
	key: string;
	index: number;
	original: GCTask;
	target: boolean;
	exit: boolean;
	phase: Phase;
	token: number;
}

export interface MobileCompletionValue {
	/** 当前应展示的完成态（含乐观勾选）。 */
	isDone: (task: GCTask) => boolean;
	/** 行正在收起，供样式切换 data-leaving。 */
	isLeaving: (task: GCTask) => boolean;
	/** 写回或退场期间阻止重复提交。 */
	isBusy: (task: GCTask) => boolean;
	/** 走协调器写回完成状态；供有 Provider 的手机工作区使用。 */
	toggle: (task: GCTask) => Promise<void>;
}

export interface MobileCompletionController extends MobileCompletionValue {
	/** 退场期间保留原投影位置后的任务集合，日历与任务库必须统一使用。 */
	tasks: GCTask[];
	/** 切换日期、模式、任务库或卸载时清理计时器与进行中的过渡。 */
	reset: () => void;
}

export const MobileCompletionContext = createContext<MobileCompletionValue | null>(null);

/** 无 Provider 时返回 null，让共享 MobileRow 保留原有直接写回路径。 */
export function useMobileCompletion(): MobileCompletionValue | null {
	return useContext(MobileCompletionContext);
}

function prefersReducedMotion(): boolean {
	return (
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

export function useMobileCompletionController(
	rawTasks: GCTask[],
	exitOnComplete: (task: GCTask) => boolean,
): MobileCompletionController {
	const plugin = usePlugin();
	const [entries, setEntries] = useState<Map<string, Entry>>(() => new Map());
	const entriesRef = useRef<Map<string, Entry>>(entries);
	const exitRef = useRef(exitOnComplete);
	exitRef.current = exitOnComplete;
	const rawTasksRef = useRef(rawTasks);
	rawTasksRef.current = rawTasks;
	const pending = useRef(new Map<string, number>());
	const timers = useRef(new Map<string, number>());
	const sequence = useRef(0);
	const mounted = useRef(true);

	const commit = useCallback((next: Map<string, Entry>) => {
		entriesRef.current = next;
		setEntries(next);
	}, []);

	const clearTimers = useCallback(() => {
		for (const timer of timers.current.values()) window.clearTimeout(timer);
		timers.current.clear();
	}, []);

	const reset = useCallback(() => {
		clearTimers();
		pending.current.clear();
		const next = new Map<string, Entry>();
		entriesRef.current = next;
		setEntries(next);
	}, [clearTimers]);

	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			clearTimers();
			pending.current.clear();
		};
	}, [clearTimers]);

	const finish = useCallback(
		(key: string, token: number) => {
			if (pending.current.get(key) === token) pending.current.delete(key);
			const entry = entriesRef.current.get(key);
			if (!entry || entry.token !== token) return;
			const next = new Map(entriesRef.current);
			next.delete(key);
			commit(next);
		},
		[commit],
	);

	const toggle = useCallback(
		async (task: GCTask) => {
			const key = taskKey(task);
			if (pending.current.has(key)) return;
			const token = ++sequence.current;
			pending.current.set(key, token);
			const target = !task.completed;
			const exit = target && !task.cancelled && exitRef.current(task);
			const index = rawTasksRef.current.findIndex((candidate) => taskKey(candidate) === key);
			const next = new Map(entriesRef.current);
			next.set(key, { key, index, original: task, target, exit, phase: 'writing', token });
			commit(next);
			const formats = plugin.settings.enabledTaskFormats;
			// 写回返回文件里实际写入的那一行（锁内最新），结算用它而不是渲染时的 task（复审 v4 F-1）
			let saved: GCTask | undefined;
			try {
				if (!task.completed && task.repeat) {
					saved = await completeRecurringTask(
						plugin.app,
						task,
						formats,
						resolveAnchorDateField(task) ?? 'dueDate',
					);
				} else {
					saved = await updateTaskCompletion(plugin.app, task, target, formats);
				}
				// 写回成功后结算关联专注会话（仅完成方向；失败路径在上面 catch，不会走到这里）
				if (target && saved) settleCompletedTask(saved);
				await plugin.taskCache.refreshFile(task.filePath);
				// 日期、模式、任务库切换或卸载后，过期写回不得再把旧结果灌入当前全局 store；
				// 文件本身已经写回，后续仓库回流仍会更新缓存。
				if (!mounted.current || entriesRef.current.get(key)?.token !== token) {
					if (pending.current.get(key) === token) pending.current.delete(key);
					return;
				}
				useCalendarStore
					.getState()
					.notifyTasksUpdated(plugin.taskCache.getAllTasks('MobileCompletion.toggle'), task.filePath);
				if (pending.current.get(key) === token) pending.current.delete(key);
				if (!exit || prefersReducedMotion()) {
					finish(key, token);
					return;
				}
				const holding = entriesRef.current.get(key);
				if (!holding) return;
				commit(new Map(entriesRef.current).set(key, { ...holding, phase: 'holding' }));
				const holdTimer = window.setTimeout(() => {
					timers.current.delete(key);
					if (!mounted.current || entriesRef.current.get(key)?.token !== token) return;
					const leaving = entriesRef.current.get(key);
					if (!leaving) return;
					commit(new Map(entriesRef.current).set(key, { ...leaving, phase: 'leaving' }));
					const leaveTimer = window.setTimeout(() => {
						timers.current.delete(key);
						if (!mounted.current) return;
						finish(key, token);
					}, COMPLETION_LEAVE_MS);
					timers.current.set(key, leaveTimer);
				}, COMPLETION_HOLD_MS);
				timers.current.set(key, holdTimer);
			} catch {
				if (pending.current.get(key) === token) pending.current.delete(key);
				if (mounted.current && entriesRef.current.get(key)?.token === token) {
					finish(key, token);
					notifyTask(i18n.t('mobile.failed'));
				}
			}
		},
		[plugin, commit, finish],
	);

	const effectiveTasks = useMemo(() => {
		if (!entries.size) return rawTasks;
		let changed = false;
		const matched = new Set<string>();
		const result = rawTasks.map((task) => {
			const key = taskKey(task);
			const entry = entries.get(key);
			if (entry?.exit) {
				changed = true;
				matched.add(key);
				return entry.original;
			}
			return task;
		});
		// 周期完成会刷新同一文件；若源行已被新对象替换或暂时消失，仍按原位置补回退场行。
		for (const entry of entries.values()) {
			if (entry.exit && !matched.has(entry.key)) {
				const at = Math.max(0, Math.min(entry.index, result.length));
				result.splice(at, 0, entry.original);
				changed = true;
			}
		}
		return changed ? result : rawTasks;
	}, [rawTasks, entries]);

	return useMemo<MobileCompletionController>(
		() => ({
			tasks: effectiveTasks,
			isDone: (task) => entries.get(taskKey(task))?.target ?? task.completed,
			isLeaving: (task) => entries.get(taskKey(task))?.phase === 'leaving',
			isBusy: (task) => entries.has(taskKey(task)) || pending.current.has(taskKey(task)),
			toggle,
			reset,
		}),
		[effectiveTasks, entries, toggle, reset],
	);
}
