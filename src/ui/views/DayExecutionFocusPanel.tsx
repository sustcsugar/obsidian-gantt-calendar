import { useState, type JSX } from 'react';
import { Button } from '../components/Controls';
import { Icon } from '../components/Icon';
import { useApp, usePlugin } from '../pluginContext';
import { isChineseLanguage } from '../../i18n/i18n';
import type { GCTask } from '../../types';
import { isVirtualTask } from '../../tasks/virtualTaskGenerator';
import { dayKeyOf, executionKeyOf } from './DayExecutionSelection';
import { useDayExecutionSelectionState } from './useDayExecutionSelection';
import {
	currentTaskFromContext,
	focusTaskLocationKey,
	formatFocusElapsed,
	type DayExecutionFocusController,
	type DayExecutionFocusSettlement,
	type DayExecutionFocusView,
} from './DayExecutionFocus';
import { useDayExecutionFocus } from './DayExecutionFocusHook';
import { completeTaskAndSettleFocus } from './DayExecutionFocusSettlement';
import { registerDayExecutionSlot, type DayExecutionContext, type DayExecutionSlot } from './dayExecutionSlots';

/**
 * TSK-222 · 执行面板的专注控件（R07-03 / R07-02 / R07-08）。
 *
 * 独立 .tsx 组件，不改 DayView、注册表、样式入口或语言包：
 * - `DayExecutionFocusStatus`：已启动会话的状态卡（今天/过去/未来与日记状态均可显示）。
 * - `DayExecutionFocusTaskControls`：当前事项/详情内的开始、暂停、继续、结束与完成入口；
 *   可嵌入 TSK-220 的当前事项卡片，或直接使用本模块的独立区块。
 * - `registerDayExecutionFocusSlot`：按 id `day-execution-focus` 注册独立区块，重复注册幂等。
 *
 * 会话与关联归 DayExecutionFocusController（专注服务单一会话）持有；组件只做显示，
 * 每秒计时器与跨窗口重绑由 DayExecutionFocusHook 管理。
 */

export const DAY_EXECUTION_FOCUS_SLOT_ID = 'day-execution-focus';

export interface DayExecutionFocusCopy {
	title: string;
	running: string;
	paused: string;
	start: string;
	pause: string;
	resume: string;
	stop: string;
	complete: string;
	actual: string;
	busy: (label: string) => string;
	completed: (elapsed: string) => string;
	completedPlain: string;
	/** 任务已完成，但专注关联无法确认（任务被改写 / 替换）：会话未结算，计时保留 */
	completedUnlinked: string;
	completeFailed: string;
	/** 关联已无法确认（任务被替换 / 删除 / 多项改写）：计时保留，可手动结束 */
	unverified: string;
	untitled: string;
}

export const DAY_EXECUTION_FOCUS_COPY_ZH: DayExecutionFocusCopy = {
	title: '今日专注',
	running: '计时中',
	paused: '已暂停',
	start: '开始专注',
	pause: '暂停',
	resume: '继续',
	stop: '结束',
	complete: '完成事项',
	actual: '实际专注',
	busy: (label) => `当前仍在为「${label}」计时。`,
	completed: (elapsed) => `事项已完成，已计入本次专注 ${elapsed}`,
	completedPlain: '事项已完成',
	completedUnlinked: '事项已完成；但无法确认它就是本次专注关联的事项，专注未结算、计时仍在继续，可手动结束。',
	completeFailed: '任务写回失败，专注会话已保留',
	unverified: '本次专注关联的事项已无法确认（可能被替换、删除或改写）。计时仍在继续，可手动结束。',
	untitled: '未命名事项',
};

export const DAY_EXECUTION_FOCUS_COPY_EN: DayExecutionFocusCopy = {
	title: 'Focus today',
	running: 'Focusing',
	paused: 'Paused',
	start: 'Start focus',
	pause: 'Pause',
	resume: 'Resume',
	stop: 'End',
	complete: 'Complete task',
	actual: 'Actual focus',
	busy: (label) => `Still focusing on "${label}".`,
	completed: (elapsed) => `Task completed; focus ${elapsed} recorded`,
	completedPlain: 'Task completed',
	completedUnlinked: 'Task completed; however it can no longer be confirmed as the task linked to this focus session, so the session was not settled and the timer is still running. You can end it manually.',
	completeFailed: 'Task write failed; focus session kept',
	unverified: 'The task linked to this focus session can no longer be confirmed (replaced, deleted, or rewritten). The timer is still running; you can end it manually.',
	untitled: 'Untitled task',
};

export function dayExecutionFocusCopy(): DayExecutionFocusCopy {
	return isChineseLanguage() ? DAY_EXECUTION_FOCUS_COPY_ZH : DAY_EXECUTION_FOCUS_COPY_EN;
}

function focusLabel(context: DayExecutionContext, view: DayExecutionFocusView, copy: DayExecutionFocusCopy): string {
	const task = context.tasks.find((entry) =>
		executionKeyOf(entry) === view.taskKey || focusTaskLocationKey(entry) === view.locationKey);
	const text = (task?.description || view.label || copy.untitled).trim();
	return text || copy.untitled;
}

interface StatusCardProps {
	controller: DayExecutionFocusController;
	view: DayExecutionFocusView;
	elapsedMs: number;
	label: string;
	copy: DayExecutionFocusCopy;
	/** 关联任务已无法在当前任务集中证明（D-R07-1 残余）：提示可手动结束，不自动结算 */
	unverified?: boolean;
}

/** 纯展示状态卡：运行/暂停、事项名、实际专注读法、暂停/继续/结束 */
function StatusCard({ controller, view, elapsedMs, label, copy, unverified }: StatusCardProps): JSX.Element {
	return (
		<div data-day-focus data-day-focus-status={view.status} data-day-focus-session={view.sessionKey}>
			{unverified && <p data-day-focus-unverified role="status">{copy.unverified}</p>}
			<div data-day-focus-head>
				<span data-day-focus-title><Icon icon="timer"/>{copy.title}</span>
				<span data-day-focus-pill>{view.paused ? copy.paused : copy.running}</span>
			</div>
			<strong data-day-focus-label>{label}</strong>
			<div data-day-focus-row>
				<span data-day-focus-actual>{copy.actual}</span>
				<span data-day-focus-elapsed role="timer">{formatFocusElapsed(elapsedMs)}</span>
				<div data-day-focus-actions>
					{view.paused
						? <Button data-day-focus-action="resume" intent="primary" aria-label={copy.resume} title={copy.resume}
							onClick={() => controller.resume()}><Icon icon="play"/>{copy.resume}</Button>
						: <Button data-day-focus-action="pause" intent="primary" aria-label={copy.pause} title={copy.pause}
							onClick={() => controller.pause()}><Icon icon="pause"/>{copy.pause}</Button>}
					<Button data-day-focus-action="stop" aria-label={copy.stop} title={copy.stop}
						onClick={() => controller.stop()}><Icon icon="square"/>{copy.stop}</Button>
				</div>
			</div>
		</div>
	);
}

export interface DayExecutionFocusStatusProps {
	controller: DayExecutionFocusController;
	context: DayExecutionContext;
}

/** 已启动会话的状态卡（含暂停）；没有关联会话时返回 null */
export function DayExecutionFocusStatus({ controller, context }: DayExecutionFocusStatusProps): JSX.Element | null {
	const copy = dayExecutionFocusCopy();
	const { view, elapsedMs } = useDayExecutionFocus(controller, context.doc);
	if (!view.active) return null;
	// 关联是否仍可证明：与 linkFor 同口径（不单凭标题或继承的 stableId）
	const unverified = controller.linkFor(context.tasks) === undefined;
	return (
		<StatusCard
			controller={controller}
			view={view}
			elapsedMs={elapsedMs}
			label={focusLabel(context, view, copy)}
			copy={copy}
			unverified={unverified}
		/>
	);
}

export interface DayExecutionFocusTaskControlsProps {
	controller: DayExecutionFocusController;
	context: DayExecutionContext;
	task: GCTask;
	/** 是否同时提供「完成事项」入口（默认 true；完成写回成功后结算关联会话） */
	showComplete?: boolean;
	/** 可选的 Home 项目归属（缺省由控制器 projectIdForTask 解析） */
	projectId?: string;
	/** 完成写回成功后的回调（结算结果已在 controller 内生效） */
	onSettled?: (task: GCTask, settlement: DayExecutionFocusSettlement) => void;
}

/**
 * 当前事项 / 详情内的专注控件。
 * - 关联的是本任务：显示实际专注累计与暂停/继续/结束。
 * - 关联的是其他任务：只显示占用提示，不重复开始、不干扰该会话。
 * - 没有会话：提供开始专注；完成事项始终复用任务写回动作，只在成功后结算。
 */
export function DayExecutionFocusTaskControls({
	controller,
	context,
	task,
	showComplete = true,
	projectId,
	onSettled,
}: DayExecutionFocusTaskControlsProps): JSX.Element {
	const plugin = usePlugin();
	const app = useApp();
	const copy = dayExecutionFocusCopy();
	const { view, nowMs } = useDayExecutionFocus(controller, context.doc);
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [failed, setFailed] = useState(false);

	const active = view.active;
	const mine = active && controller.isActiveTask(task);
	const other = active && !mine;
	const virtual = isVirtualTask(task);
	const inactive = Boolean(task.completed || task.cancelled);
	const actualMs = controller.actualFocusMsForTask(task, dayKeyOf(context.day), nowMs);

	function start(): void {
		if (active || busy || virtual || inactive) return;
		setNotice(null);
		setFailed(false);
		controller.start(task, { projectId });
	}

	async function complete(): Promise<void> {
		if (busy || virtual || inactive) return;
		setBusy(true);
		setNotice(null);
		setFailed(false);
		try {
			const result = await completeTaskAndSettleFocus({
				app,
				task,
				enabledFormats: plugin.settings.enabledTaskFormats || [],
				refreshFile: (filePath) => plugin.taskCache.refreshFile(filePath),
				refresh: context.refresh,
				controller,
			});
			if (result.ok) {
				const elapsed = formatFocusElapsed(result.settlement.elapsedMs ?? 0);
				setNotice(result.settlement.settled
					? copy.completed(elapsed)
					: result.settlement.reason === 'other-task' ? copy.completedUnlinked : copy.completedPlain);
				onSettled?.(task, result.settlement);
			} else {
				setFailed(true);
				setNotice(copy.completeFailed);
			}
		} finally {
			setBusy(false);
		}
	}

	return (
		<div data-day-focus data-day-focus-task={executionKeyOf(task)}
			data-day-focus-state={mine ? 'active' : other ? 'other' : 'idle'}
			data-day-focus-busy-state={busy ? 'true' : 'false'}>
			<div data-day-focus-head>
				<span data-day-focus-actual><Icon icon="timer"/>{copy.actual}</span>
				<span data-day-focus-task-elapsed role="timer">{formatFocusElapsed(actualMs)}</span>
			</div>
			{mine && (
				<div data-day-focus-actions>
					{view.paused
						? <Button data-day-focus-action="resume" intent="primary" aria-label={copy.resume} title={copy.resume}
							disabled={busy} onClick={() => controller.resume()}><Icon icon="play"/>{copy.resume}</Button>
						: <Button data-day-focus-action="pause" intent="primary" aria-label={copy.pause} title={copy.pause}
							disabled={busy} onClick={() => controller.pause()}><Icon icon="pause"/>{copy.pause}</Button>}
					<Button data-day-focus-action="stop" aria-label={copy.stop} title={copy.stop}
						disabled={busy} onClick={() => controller.stop()}><Icon icon="square"/>{copy.stop}</Button>
				</div>
			)}
			{other && <p data-day-focus-busy role="status">{copy.busy(focusLabel(context, view, copy))}</p>}
			{!active && (
				<div data-day-focus-actions>
					<Button data-day-focus-action="start" intent="primary" aria-label={copy.start} title={copy.start}
						disabled={busy || virtual || inactive} onClick={start}><Icon icon="play"/>{copy.start}</Button>
				</div>
			)}
			{showComplete && (
				<div data-day-focus-actions>
					<Button data-day-focus-action="complete" aria-label={copy.complete} title={copy.complete}
						disabled={busy || virtual || inactive} onClick={() => void complete()}>
						<Icon icon="check"/>{copy.complete}
					</Button>
				</div>
			)}
			{notice && (
				<p data-day-focus-notice role={failed ? 'alert' : 'status'}>{notice}</p>
			)}
		</div>
	);
}

export interface DayExecutionFocusPanelProps {
	controller: DayExecutionFocusController;
	context: DayExecutionContext;
	/** 集成方已解析的当前事项（例如含 TSK-220 的固定态）；缺省按自动规则解析 */
	currentTask?: GCTask;
	/**
	 * 集成方的当前事项解析器（比 currentTask 更晚求值）。
	 * 传函数而不是值：「当前事项」随 TSK-220 的固定状态变化，值在 DayView 渲染期算好就固定了，
	 * 旁边钉住另一个任务时这一块会停在旧任务上。
	 */
	resolveCurrentTask?: (context: DayExecutionContext) => GCTask | undefined;
	showComplete?: boolean;
}

function PanelContent({ controller, context, currentTask, resolveCurrentTask, showComplete }: DayExecutionFocusPanelProps): JSX.Element | null {
	const copy = dayExecutionFocusCopy();
	const { view, elapsedMs, nowMs } = useDayExecutionFocus(controller, context.doc);
	// 订阅 TSK-220 的模块级固定状态：钉住/解除固定后本区块要重解析当前项，
	// 否则选择卡片已切到 A，这里的「开始专注」还指向 B。
	useDayExecutionSelectionState();
	if (view.active) {
		const unverified = controller.linkFor(context.tasks) === undefined;
		return (
			<StatusCard
				controller={controller}
				view={view}
				elapsedMs={elapsedMs}
				label={focusLabel(context, view, copy)}
				copy={copy}
				unverified={unverified}
			/>
		);
	}
	// R07-08：过去/未来只显示已启动会话的状态入口，不推导新的当前执行项
	if (context.mode !== 'execution') return null;
	const task = resolveCurrentTask?.(context)
		?? currentTask
		?? currentTaskFromContext(controller, context, new Date(nowMs));
	if (!task) return null;
	return (
		<DayExecutionFocusTaskControls
			controller={controller}
			context={context}
			task={task}
			showComplete={showComplete}
		/>
	);
}

/** 独立区块内容：有会话显示状态卡；今天无会话显示当前事项的开始/完成入口；过去/未来无会话不渲染 */
export function DayExecutionFocusPanel(props: DayExecutionFocusPanelProps): JSX.Element | null {
	return <PanelContent {...props}/>;
}

export interface DayExecutionFocusSlotOptions {
	controller: DayExecutionFocusController;
	/** 显示顺序，缺省 15（当前与下一项之后、待处理之前） */
	order?: number;
	/** 缺省：今天执行模式，或已存在关联专注会话（过去/未来显示状态入口） */
	when?: (context: DayExecutionContext) => boolean;
	/** 集成方提供的当前事项解析（例如含固定态）；缺省按自动规则 */
	currentTask?: (context: DayExecutionContext) => GCTask | undefined;
	/**
	 * 当前事项解析器（渲染期求值，随固定状态重解析）。
	 * 优先于 currentTask；两者都不传时按自动规则。
	 */
	resolveCurrentTask?: (context: DayExecutionContext) => GCTask | undefined;
	showComplete?: boolean;
}

/** 构造可注册到 dayExecutionSlots 的独立区块对象（不立即注册，便于测试注入） */
export function createDayExecutionFocusSlot(options: DayExecutionFocusSlotOptions): DayExecutionSlot {
	const { controller } = options;
	return {
		id: DAY_EXECUTION_FOCUS_SLOT_ID,
		title: dayExecutionFocusCopy().title,
		order: options.order ?? 15,
		when: options.when ?? ((context) => context.mode === 'execution' || controller.hasActiveSession()),
		render: (context) => (
			<DayExecutionFocusPanel
				controller={controller}
				context={context}
				currentTask={options.currentTask?.(context)}
				resolveCurrentTask={options.resolveCurrentTask}
				showComplete={options.showComplete}
			/>
		),
	};
}

/** 注册独立区块（同 id 幂等替换）。返回取消注册函数。 */
export function registerDayExecutionFocusSlot(options: DayExecutionFocusSlotOptions): () => void {
	return registerDayExecutionSlot(createDayExecutionFocusSlot(options));
}
