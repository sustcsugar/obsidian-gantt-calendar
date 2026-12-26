/**
 * TSK-221 · 已过时段 / 延长 / 重排的双语文案。
 *
 * 独立于语言包（src/i18n/locales）：本轮三代理并行、不共享写入范围，
 * 文案以 zh/en 对照表内聚在本模块；集成代理若决定并入语言包，
 * 可把 DAY_SCHEDULE_TEXT 的键逐条搬入 views.dayView.* 并让这里改读 i18n.t。
 * 语言判定沿用插件既有 isChineseLanguage()。
 */
import { isChineseLanguage } from '../../i18n/i18n';
import type { ScheduleRejectReason } from './DayExecutionSchedule';

interface ScheduleText {
	/** 区块标题 */
	sectionTitle: string;
	sectionHint: string;
	empty: string;
	countLabel: (n: number) => string;
	/** 待处理项 */
	statusOverdue: string;
	overdueBy: (min: number) => string;
	complete: string;
	reschedule: string;
	extend: string;
	/** 打开事项详情并定位（R07-01） */
	openDetail: string;
	/** 延长对话框 */
	extendTitle: string;
	extendHint: string;
	extendBy: string;
	minutes: (n: number) => string;
	/** 重排对话框 */
	rescheduleTitle: string;
	rescheduleHint: string;
	newStart: string;
	/** 预览 */
	proposal: string;
	original: string;
	conflictWith: string;
	conflictHint: string;
	apply: string;
	confirmOverlap: string;
	back: string;
	close: string;
	cancel: string;
	/** 结果 */
	saved: (span: string) => string;
	/** 拒绝原因 */
	rejectReason: Record<ScheduleRejectReason, string>;
	failedStale: string;
	failedWrite: string;
	readonlyTask: string;
	/** 时长标签 */
	span: (start: string, end: string) => string;
	/** 跨日词（相对选中日） */
	nextDay: string;
	previousDay: string;
	/** 无障碍 */
	openScheduleMenu: string;
	dialogLabel: string;
}

const zh: ScheduleText = {
	sectionTitle: '待处理',
	sectionHint: '今天已过时段且未完成的事项',
	empty: '暂无已过时段的未完成事项。',
	countLabel: (n) => `${n} 项`,
	statusOverdue: '时段已过',
	overdueBy: (min) => `已过 ${min} 分钟`,
	complete: '完成',
	reschedule: '重排',
	extend: '延长',
	openDetail: '详情',
	extendTitle: '延长时段',
	extendHint: '从当前时间与原结束时间的较晚者起算。',
	extendBy: '延长时长',
	minutes: (n) => `${n} 分钟`,
	rescheduleTitle: '重排时段',
	rescheduleHint: '保留原时长，整段移到新的开始时间。',
	newStart: '新的开始时间',
	proposal: '调整后',
	original: '原时段',
	conflictWith: '与以下占用时段重叠',
	conflictHint: '边界相接不算重叠。确认后才会保存。',
	apply: '应用调整',
	confirmOverlap: '确认安排重叠时段',
	back: '返回',
	close: '关闭',
	cancel: '取消',
	saved: (span) => `已更新为 ${span}`,
	rejectReason: {
		midnight: '调整后的结束晚于次日 24:00，请缩短时长或提前开始时间。',
		virtual: '周期任务的预览实例为只读，请在原任务上调整。',
		invalid: '这项任务没有可调整的时段，或不支持此操作。',
	},
	failedStale: '任务在预览后被改动，本次未保存。请重新打开后再试。',
	failedWrite: '保存失败，任务未改动。请检查文件是否可写后重试。',
	readonlyTask: '只读',
	span: (start, end) => `${start} – ${end}`,
	nextDay: '次日',
	previousDay: '昨日',
	openScheduleMenu: '处理已过时段',
	dialogLabel: '调整时段',
};

const en: ScheduleText = {
	sectionTitle: 'Needs attention',
	sectionHint: 'Unfinished slots that ended earlier today',
	empty: 'No unfinished slots have passed.',
	countLabel: (n) => `${n} item${n === 1 ? '' : 's'}`,
	statusOverdue: 'Slot passed',
	overdueBy: (min) => `${min} min overdue`,
	complete: 'Complete',
	reschedule: 'Reschedule',
	extend: 'Extend',
	openDetail: 'Open',
	extendTitle: 'Extend slot',
	extendHint: 'Starts from the later of now and the original end.',
	extendBy: 'Extend by',
	minutes: (n) => `${n} min`,
	rescheduleTitle: 'Reschedule slot',
	rescheduleHint: 'Keeps the duration and moves the whole slot to a new start.',
	newStart: 'New start time',
	proposal: 'Proposed',
	original: 'Original',
	conflictWith: 'Overlaps these occupied slots',
	conflictHint: 'Touching edges do not overlap. Nothing is saved until you confirm.',
	apply: 'Apply',
	confirmOverlap: 'Confirm overlapping slot',
	back: 'Back',
	close: 'Close',
	cancel: 'Cancel',
	saved: (span) => `Updated to ${span}`,
	rejectReason: {
		midnight: 'The new end goes past 24:00 of the next day. Shorten it or start earlier.',
		virtual: 'Recurring previews are read-only. Adjust the original task.',
		invalid: 'This task has no adjustable slot, or the action is not supported.',
	},
	failedStale: 'The task changed after the preview, so nothing was saved. Reopen it and try again.',
	failedWrite: 'Save failed and the task is unchanged. Check that the file is writable, then retry.',
	readonlyTask: 'Read-only',
	span: (start, end) => `${start} – ${end}`,
	nextDay: 'next day',
	previousDay: 'previous day',
	openScheduleMenu: 'Handle a passed slot',
	dialogLabel: 'Adjust slot',
};

/** 按当前界面语言取文案（与 DayView 的 zh ? … : … 写法同源） */
export function dayScheduleText(): ScheduleText {
	return isChineseLanguage() ? zh : en;
}
