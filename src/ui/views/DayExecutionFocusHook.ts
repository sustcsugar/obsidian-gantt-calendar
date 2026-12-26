import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DayExecutionContext } from './dayExecutionSlots';
import type { DayExecutionFocusLink } from './DayExecutionSelection';
import type { DayExecutionFocusController, DayExecutionFocusView } from './DayExecutionFocus';

/**
 * TSK-222 · 专注控件共用的 React 订阅与显示节拍（DOM 监听放在 .ts hook 内）。
 *
 * - 订阅控制器视图（活动会话、暂停态、关联任务）；会话由专注服务持有，切日期/面板不重建。
 * - 运行中每秒触发一次重渲染以更新实际专注读法；暂停或无会话时不保留计时器。
 * - 计时器与 visibilitychange 监听绑定在 `doc` 所属窗口：DayExecutionContext.doc 为
 *   Document | null，null（视图尚未挂载）时不启动；leaf 搬进/移出分离窗口时由依赖变化
 *   清理旧窗口再绑新窗口，组件状态（同一会话、提示等）不丢失。
 */
export interface DayExecutionFocusHookState {
	view: DayExecutionFocusView;
	/** 实时实际专注毫秒数（不含暂停） */
	elapsedMs: number;
	nowMs: number;
}

function resolveDocument(doc: Document | null | undefined): Document | null {
	if (doc !== undefined) return doc;
	return typeof activeDocument !== 'undefined' ? activeDocument : null;
}

const NOOP_SUBSCRIBE = (): (() => void) => () => {};
const NOOP_SNAPSHOT = (): undefined => undefined;

/**
 * 共享接入辅助：在选择逻辑（TSK-220 的 hook/面板）中订阅专注关联变化。
 * 不订阅的话，选择面板只在自身重渲染时才重新读取 focus 源，开始/暂停/结束专注后
 * 当前事项不会立即切换到专注关联任务。可在 DayExecutionSelectionSlot 顶层无条件调用。
 */
export function useDayExecutionFocusLink(
	controller: DayExecutionFocusController | undefined,
	context: DayExecutionContext,
): DayExecutionFocusLink | undefined {
	useSyncExternalStore(
		controller?.subscribe ?? NOOP_SUBSCRIBE,
		controller?.getSnapshot ?? NOOP_SNAPSHOT,
		controller?.getSnapshot ?? NOOP_SNAPSHOT,
	);
	return controller?.linkFor(context.tasks);
}

export function useDayExecutionFocus(
	controller: DayExecutionFocusController,
	doc?: Document | null,
): DayExecutionFocusHookState {
	const view = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
	const [, setTick] = useState(0);
	const active = view.active;
	const paused = view.paused;
	const targetDoc = resolveDocument(doc);
	const win = targetDoc?.defaultView ?? null;

	// 运行中每秒刷新显示；暂停/无会话/文档未就绪时不启动计时器
	useEffect(() => {
		if (!active || paused || !win) return;
		const id = win.setInterval(() => setTick((count) => count + 1), 1000);
		return () => win.clearInterval(id);
	}, [active, paused, win]);

	// 休眠/标签页恢复后立即重算一次，避免显示停在挂起前
	useEffect(() => {
		if (!active || !targetDoc) return;
		const onWake = () => {
			if (targetDoc.hidden) return;
			setTick((count) => count + 1);
		};
		targetDoc.addEventListener('visibilitychange', onWake);
		return () => targetDoc.removeEventListener('visibilitychange', onWake);
	}, [active, targetDoc]);

	const nowMs = Date.now();
	return { view, elapsedMs: controller.elapsedMs(nowMs), nowMs };
}
