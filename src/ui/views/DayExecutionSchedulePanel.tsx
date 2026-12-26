import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { Button } from '../components/Controls';
import { Icon } from '../components/Icon';
import { usePlugin, useApp } from '../pluginContext';
import type { GCTask } from '../../types';
import { updateTaskCompletion } from '../../tasks/taskUpdater';
import { isVirtualTask } from '../../tasks/virtualTaskGenerator';
import { Logger } from '../../utils/logger';
import { i18n, isChineseLanguage } from '../../i18n/i18n';
import type { DayExecutionContext } from './dayExecutionSlots';
import { registerDayExecutionSlot } from './dayExecutionSlots';
import {
	buildDayScheduleModel,
	proposeExtension,
	proposeReschedule,
	formatScheduleSpan,
	formatClockMinutes,
	parseClockMinutes,
	rescheduleStartMinutesFromNow,
	EXTENSION_CHOICES,
	DEFAULT_EXTENSION_MINUTES,
	MAX_SCHEDULE_MINUTES,
	type ScheduleContext,
	type ScheduleProposal,
	type ProposalResult,
	type ScheduleRejectReason,
} from './DayExecutionSchedule';
import { commitScheduleChange, type ScheduleCommitResult } from './DayExecutionScheduleCommit';
import { DayExecutionScheduleClasses as C } from './dayExecutionScheduleClasses';
import { dayScheduleText } from './dayExecutionScheduleI18n';
import { useDayScheduleDialog } from './useDayScheduleDialog';

/**
 * TSK-221 · R07-04 / R07-05 · 「待处理」区块：已过时段的完成、重排与延长。
 *
 * 独立于 DayView：只通过 dayExecutionSlots 的 DayExecutionContext 读取数据，
 * 不改 DayView、共享样式、注册表或语言包。接入见文件末尾 registerDayExecutionScheduleSlot。
 *
 * 交互（对齐确认原型 today-execution.html）：
 * - 列出今天已结束且未完成、未取消的时段；过去 / 未来不列（R07-08）；
 * - 每项有「完成 / 重排 / 延长」；周期虚拟实例只读；
 * - 延长 / 重排先展示拟写回的起止与冲突，冲突需**第二次显式确认**才提交；
 * - 取消、Esc、预览失效、写回失败都不半写（提交逻辑见 DayExecutionScheduleCommit）。
 */

/** 对话框状态 */
interface DialogState {
	kind: 'extend' | 'reschedule';
	task: GCTask;
	/** 延长时长（分钟） */
	extendMin: number;
	/** 重排的新起点（分钟，当日偏移）；null = 尚未选择，用默认 */
	startMin: number | null;
	/** 用户已确认过的预览键；与当前预览 key 相同才允许带冲突提交 */
	approvedKey: string | null;
	/** 保存中 */
	busy: boolean;
	/** 失败原因 */
	error: 'stale' | 'failed' | ScheduleRejectReason | null;
}

export interface DayExecutionSchedulePanelProps {
	/** 由 slot.render(context) 传入 */
	context: DayExecutionContext;
	/** 当前时间（由调用方注入以便测试固定时钟；缺省取真实时间并每分钟刷新） */
	now?: Date;
	/** 完成任务后的回调（TSK-222 可在此结束对应专注会话） */
	onCompleted?: (task: GCTask) => void;
}

/**
 * 取「现在」：外部注入则直接用；否则在视图当前所属窗口上每分钟刷新一次。
 * 以 doc 所属窗口为依赖：leaf 搬进分离窗口时先清旧窗口的计时器再在新窗口登记，
 * 组件不重挂载，已打开的对话框等状态原样保留。
 */
function useNow(external: Date | undefined, win: Window | null): Date {
	const [now, setNow] = useState<Date>(() => external ?? new Date());
	useEffect(() => {
		if (external) { setNow(external); return; }
		setNow(new Date());
		if (!win) return;
		const timer = win.setInterval(() => setNow(new Date()), 60_000);
		return () => win.clearInterval(timer);
	}, [external, win]);
	return now;
}

/** 重排默认起点（分钟）：现在向上取整到 5 分钟，不超过当日上限 */
export function defaultRescheduleStartMin(now: Date): number {
	return Math.min(rescheduleStartMinutesFromNow(now), MAX_SCHEDULE_MINUTES - 1);
}

export function DayExecutionSchedulePanel({ context, now: externalNow, onCompleted }: DayExecutionSchedulePanelProps): JSX.Element | null {
	const plugin = usePlugin();
	const app = useApp();
	const zh = isChineseLanguage();
	const text = dayScheduleText();
	// 跨窗契约（TSK-218 D2-R）：监听与计时器都以 context.doc 所属窗口为准；
	// doc 变化只重绑，不重挂载组件，因此对话框与已选参数保留。
	const doc = context.doc;
	const win = doc?.defaultView ?? null;
	const now = useNow(externalNow, win);

	const startField = plugin.settings.ganttStartField || 'startDate';
	const endField = plugin.settings.ganttEndField || 'dueDate';
	const enabledFormats = useMemo(() => plugin.settings.enabledTaskFormats || [], [plugin.settings.enabledTaskFormats]);

	const scheduleContext = useMemo<ScheduleContext>(() => ({
		day: context.day, now, startField, endField, tasks: context.tasks,
	}), [context.day, context.tasks, now, startField, endField]);
	const model = useMemo(() => buildDayScheduleModel(scheduleContext), [scheduleContext]);
	// 本地化时段标签：跨日时以选中日为参照显示「次日 / 昨日」，同日起止仍为 HH:mm – HH:mm
	const spanLabel = useCallback(
		(start: Date, end: Date) => formatScheduleSpan(start, end, {
			referenceDay: context.day,
			labels: { nextDay: text.nextDay, previousDay: text.previousDay },
		}),
		[context.day, text],
	);

	const [dialog, setDialog] = useState<DialogState | null>(null);
	const [completing, setCompleting] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const submittingRef = useRef(false);
	const completeLockRef = useRef(false);
	// 保存进行中忽略取消 / Esc / 关闭，避免请求未结束时重新打开对话框重复提交
	const closeDialog = useCallback(() => {
		setDialog((current) => (current?.busy ? current : null));
	}, []);
	useDayScheduleDialog(dialog !== null, doc, closeDialog);

	// 切换日期或离开执行模式时关闭未提交的调整对话框；窗口搬运（doc 变化）不触发此重置
	const dayKey = `${context.day.getFullYear()}-${context.day.getMonth()}-${context.day.getDate()}`;
	useEffect(() => {
		setDialog(null);
	}, [dayKey, context.mode]);

	// 轻量提示（已更新为 … / 已完成）自动消失
	useEffect(() => {
		if (!notice) return;
		if (!win) return;
		const timer = win.setTimeout(() => setNotice(null), 3500);
		return () => win.clearTimeout(timer);
	}, [notice, win]);

	const open = useCallback((kind: DialogState['kind'], task: GCTask) => {
		setDialog({ kind, task, extendMin: DEFAULT_EXTENSION_MINUTES, startMin: null, approvedKey: null, busy: false, error: null });
	}, []);

	// 当前预览：随对话框参数实时重算；被拒绝时带 reason 供文案使用
	const preview = useMemo<ProposalResult | null>(() => {
		if (!dialog) return null;
		if (dialog.kind === 'extend') return proposeExtension(dialog.task, dialog.extendMin, scheduleContext);
		const startMin = dialog.startMin ?? defaultRescheduleStartMin(now);
		const d = scheduleContext.day;
		const newStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(startMin / 60), startMin % 60);
		return proposeReschedule(dialog.task, scheduleContext, newStart);
	}, [dialog, scheduleContext, now]);
	const proposal: ScheduleProposal | null = preview && preview.proposal;
	const rejected: ScheduleRejectReason | null = preview && preview.proposal === null ? (preview as { reason: ScheduleRejectReason }).reason : null;

	// 「已确认」只对当前这份预览有效：参数一变 proposal.key 就变，needsConfirm 自动回到 true，
	// 无需额外 effect；onChange 时也顺手清空 approvedKey，避免旧确认残留。
	const approvedKey = dialog?.approvedKey ?? null;

	const canSubmit = !!proposal && !rejected && !dialog?.busy;
	// 按钮文案：有冲突且尚未针对当前预览确认 → 「应用调整」（第一次点击只确认）；
	// 已确认 → 「确认安排重叠时段」（第二次点击才落盘）。与原型一致。
	const hasConflict = !!proposal && proposal.conflicts.length > 0;
	const confirmed = !!proposal && approvedKey === proposal.key;
	const needsConfirm = hasConflict && confirmed;

	// 完成任务：复用既有任务动作 updateTaskCompletion
	const complete = useCallback(async (task: GCTask) => {
		if (isVirtualTask(task) || completing || completeLockRef.current) return;
		completeLockRef.current = true;
		const key = `${task.filePath}:${task.lineNumber}`;
		setCompleting(key);
		let saved: GCTask | undefined;
		try {
			try {
				// 写回返回文件里实际写入的那一行（锁内最新），结算必须用它而不是渲染时的 task（复审 v4 F-1）
				saved = await updateTaskCompletion(app, task, true, enabledFormats);
			} catch (error) {
				Logger.error('DayExecutionSchedule', 'Complete failed:', error);
				setNotice(i18n.t('views.dayView.updateTaskFailed'));
				return;
			}
			// 写回已成功：后续刷新 / 回调失败不回退完成结果，也不误报失败
			try {
				await plugin.taskCache.refreshFile(task.filePath);
			} catch (error) {
				Logger.error('DayExecutionSchedule', 'Refresh after complete failed:', error);
			}
			try {
				context.refresh();
			} catch (error) {
				Logger.error('DayExecutionSchedule', 'View refresh after complete failed:', error);
			}
			try {
				if (saved) onCompleted?.(saved);
			} catch (error) {
				Logger.error('DayExecutionSchedule', 'Completion callback failed:', error);
			}
			setDialog((current) => (
				current && current.task.filePath === task.filePath && current.task.lineNumber === task.lineNumber ? null : current
			));
			setNotice(zh ? '事项已完成' : 'Completed');
		} finally {
			completeLockRef.current = false;
			setCompleting(null);
		}
	}, [app, plugin, enabledFormats, completing, context, onCompleted, zh]);

	// 提交：有冲突且未显式确认时先确认、不写入；否则真正落盘
	const submit = useCallback(async () => {
		if (!dialog || !proposal || rejected || dialog.busy || submittingRef.current) return;
		if (hasConflict && !confirmed) {
			setDialog((current) => (current ? { ...current, approvedKey: proposal.key } : current));
			return;
		}
		submittingRef.current = true;
		setDialog((current) => (current ? { ...current, busy: true, error: null } : current));
		try {
			const result: ScheduleCommitResult = await commitScheduleChange({
				app, task: dialog.task, proposal, enabledFormats,
				refreshFile: (p) => plugin.taskCache.refreshFile(p),
				refresh: context.refresh,
				context: { startField, endField, day: scheduleContext.day, now, tasks: context.tasks },
			});
			if (result.ok) {
				setDialog(null);
				setNotice(text.saved(spanLabel(proposal.start, proposal.end)));
			} else {
				setDialog((current) => (current ? { ...current, busy: false, error: result.reason } : current));
			}
		} finally {
			submittingRef.current = false;
		}
	}, [dialog, proposal, rejected, hasConflict, confirmed, app, enabledFormats, plugin, context, startField, endField, scheduleContext.day, now, text, spanLabel]);

	if (context.mode !== 'execution') return null;

	return (
		<div className={C.block} data-day-schedule>
			<div className={C.elements.header}>
				<span className={C.elements.headerTitle}>{text.sectionTitle}</span>
				<span className={C.elements.count}>{text.countLabel(model.pending.length)}</span>
			</div>
			{model.pending.length === 0 ? (
				<p className={C.elements.empty}>{text.empty}</p>
			) : (
				<>
					<p className={C.elements.hint}>{text.sectionHint}</p>
					<ul className={C.elements.list}>
						{model.pending.map(({ block, overdueMin }) => {
							const task = block.task;
							const readonly = isVirtualTask(task);
							const key = `${task.filePath}:${task.lineNumber}`;
							return (
								<li key={key} className={C.elements.item} data-day-schedule-item data-readonly={readonly}>
									<span className={C.elements.itemTime}>{spanLabel(block.start, block.end)}</span>
									{readonly
										? <span className={C.elements.itemTitle}>{task.description}</span>
										: <button type="button" className={C.elements.itemTitle} data-schedule-action="open"
											aria-label={text.openDetail} title={text.openDetail}
											onClick={() => context.openItem(task)}>{task.description}</button>}
									<span className={C.elements.itemStatus}>
										{readonly ? text.readonlyTask : text.overdueBy(overdueMin)}
									</span>
									<span className={C.elements.actions}>
										<Button data-schedule-action="complete" disabled={readonly || completing === key}
											aria-label={text.complete} title={text.complete}
											onClick={() => void complete(task)}><Icon icon="check" />{text.complete}</Button>
										<Button data-schedule-action="reschedule" disabled={readonly}
											aria-label={text.reschedule} title={text.reschedule}
											onClick={() => open('reschedule', task)}><Icon icon="clock-3" />{text.reschedule}</Button>
										<Button data-schedule-action="extend" disabled={readonly}
											aria-label={text.extend} title={text.extend}
											onClick={() => open('extend', task)}><Icon icon="plus" />{text.extend}</Button>
									</span>
								</li>
							);
						})}
					</ul>
				</>
			)}
			{notice && <p className={C.elements.status} role="status">{notice}</p>}
			{dialog && (
				<div className={dialog.busy ? `${C.elements.dialog} ${C.modifiers.busy}` : C.elements.dialog}
					data-day-schedule-dialog data-kind={dialog.kind} data-busy={dialog.busy}
					role="dialog" aria-label={text.dialogLabel} aria-busy={dialog.busy}>
					<div className={C.elements.dialogHeader}>
						<strong className={C.elements.dialogTitle}>
							{dialog.kind === 'extend' ? text.extendTitle : text.rescheduleTitle}
						</strong>
						<Button data-schedule-action="close" aria-label={text.close} disabled={dialog.busy} onClick={closeDialog}><Icon icon="x" /></Button>
					</div>
					<div className={C.elements.dialogMeta}>
						<span>{dialog.task.description}</span>
						{proposal && <span>{text.original}: {spanLabel(proposal.originalStart, proposal.originalEnd)}</span>}
					</div>
					<div className={C.elements.dialogBody}>
						{dialog.kind === 'extend' ? (
							<label className={C.elements.field}>
								<span className={C.elements.fieldLabel}>{text.extendBy}</span>
								<select className={C.elements.select} data-schedule-field="extendBy"
									value={dialog.extendMin} disabled={dialog.busy}
									onChange={(e) => setDialog({ ...dialog, extendMin: Number(e.target.value), approvedKey: null })}>
									{EXTENSION_CHOICES.map((m) => <option key={m} value={m}>{text.minutes(m)}</option>)}
								</select>
							</label>
						) : (
							<label className={C.elements.field}>
								<span className={C.elements.fieldLabel}>{text.newStart}</span>
								<input className={C.elements.input} data-schedule-field="newStart" type="time"
									value={formatClockMinutes(dialog.startMin ?? defaultRescheduleStartMin(now))} disabled={dialog.busy}
									onChange={(e) => {
										const min = parseClockMinutes(e.target.value);
										setDialog({ ...dialog, startMin: Number.isNaN(min) ? null : min, approvedKey: null });
									}} />
							</label>
						)}
						<p className={C.elements.hint}>{dialog.kind === 'extend' ? text.extendHint : text.rescheduleHint}</p>
						{proposal && (
							<p className={C.elements.proposal} data-schedule-proposal aria-live="polite">
								{text.proposal}: {spanLabel(proposal.start, proposal.end)}
							</p>
						)}
						{rejected && (
							<p className={C.elements.conflict} data-schedule-rejected role="alert">{text.rejectReason[rejected]}</p>
						)}
						{proposal && proposal.conflicts.length > 0 && (
							<div className={C.elements.conflict} data-schedule-conflict role="alert">
								<p>{text.conflictWith}</p>
								<ul>
									{proposal.conflicts.map((c) => (
										<li key={`${c.task.filePath}:${c.task.lineNumber}:${c.start.getTime()}`} className={C.elements.conflictItem}>
											{c.task.description} · {spanLabel(c.start, c.end)}
										</li>
									))}
								</ul>
								<p>{text.conflictHint}</p>
							</div>
						)}
						{dialog.error && (
							<p className={C.elements.conflict} data-schedule-error role="alert">
								{dialog.error === 'stale' ? text.failedStale
									: dialog.error === 'failed' ? text.failedWrite
									: text.rejectReason[dialog.error]}
							</p>
						)}
					</div>
					<div className={C.elements.footer}>
						<Button data-schedule-action="cancel" disabled={dialog.busy} onClick={closeDialog}>{text.cancel}</Button>
						<Button data-schedule-action="submit" className={C.modifiers.primary} disabled={!canSubmit}
							onClick={() => void submit()}>
							{needsConfirm ? text.confirmOverlap : text.apply}
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}

// ===== 接入：通过 dayExecutionSlots 注册，不改 DayView =====

/** 区块稳定 id（注册表按 id 幂等替换；集成/测试共用） */
export const DAY_EXECUTION_SCHEDULE_SLOT_ID = 'day-execution-schedule';

export interface RegisterDayExecutionScheduleOptions {
	/** 显示顺序（小的在前）；缺省 30，排在「当前事项 / 下一项」之后 */
	order?: number;
	/** 注入时钟（测试或固定时间）；缺省用真实时间 */
	now?: () => Date;
	/** 完成任务后的回调（TSK-222 在此结束对应专注会话） */
	onCompleted?: (task: GCTask) => void;
	/** 覆盖 when 谓词（缺省只在今天的执行模式显示） */
	when?: (context: DayExecutionContext) => boolean;
}

/**
 * 接入片段：在插件加载（或各视图注册 slot 的统一位置）调用一次即可。
 *
 *   import { registerDayExecutionScheduleSlot } from './ui/views/DayExecutionSchedulePanel';
 *   const unregisterSchedule = registerDayExecutionScheduleSlot();
 *   // 卸载时：unregisterSchedule()
 *
 * 区块 id 固定为 'day-execution-schedule'，重复注册会替换而非叠加（热重载安全）。
 */
export function registerDayExecutionScheduleSlot(options: RegisterDayExecutionScheduleOptions = {}): () => void {
	return registerDayExecutionSlot({
		id: DAY_EXECUTION_SCHEDULE_SLOT_ID,
		title: dayScheduleText().sectionTitle,
		order: options.order ?? 30,
		when: options.when ?? ((context) => context.mode === 'execution'),
		render: (context) => (
			<DayExecutionSchedulePanel context={context} now={options.now?.()} onCompleted={options.onCompleted} />
		),
	});
}
