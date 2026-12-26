import type { DateFieldType } from '../../settings/types';
import type { GCTask } from '../../types';
import { DayExecutionJournal } from './DayExecutionJournal';
import { registerDayExecutionJournalSlot } from './DayExecutionJournalQuickMemoSlot';
import { registerDayExecutionSelectionSlot } from './DayExecutionSelectionSlot';
import { registerDayExecutionScheduleSlot } from './DayExecutionSchedulePanel';
import { registerDayExecutionFocusSlot } from './DayExecutionFocusPanel';
import type { DayExecutionFocusController } from './DayExecutionFocus';
import type { DayExecutionContext } from './dayExecutionSlots';
import type { DayExecutionFocusLink } from './DayExecutionSelection';
import { dayExecutionCurrentTask } from './useDayExecutionSelection';

/**
 * 日视图执行面板的共享接线入口（TSK-218 扩展接口的集成层）。
 *
 * 子票（220 / 221 / 222 / 223）各自只交付以 DayExecution* 前缀命名的独立模块，不碰共享文件；
 * 本模块是唯一把它们注册进 DayView 的地方，由 main.ts 在 onload 调用一次、onunload 清理。
 * 集成测试 tests/dayExecutionWiring.test.ts 直接调用同一函数，守住的是插件真实加载路径。
 *
 * 约束：
 * - 注册表按 id 幂等替换，重复接线不叠加；
 * - 起止字段与 DayView 的 ganttStartField / ganttEndField 同源（经 settings 读取，不在此时快照）；
 * - 专注控制器由调用方创建并持有（main.ts），本模块只把它注入选择区块、待处理区块与专注区块。
 */

/** TSK-222 的专注关联输入：把专注服务快照映射为「会话 → 任务稳定键」的关联。 */
export interface DayExecutionFocusSource {
	/**
	 * 返回当前专注会话与任务的关联；未关联任务的会话（如 Home 手动计时）或无活动会话时返回 undefined。
	 * 222 需维护「会话标识 → executionKeyOf(task)」的关联表；规格明确不能以标题匹配。
	 */
	(context: DayExecutionContext): DayExecutionFocusLink | undefined;
}

export interface DayExecutionWiringOptions {
	/** 插件设置（读取起止字段；与 DayView 同源） */
	settings: { ganttStartField?: string; ganttEndField?: string };
	/** TSK-222 专注关联输入；缺省不关联（当前项只由固定与自动决定） */
	focus?: DayExecutionFocusSource;
	/**
	 * TSK-222 专注控制器。传入后：
	 * - 选择区块订阅控制器，开始/暂停/继续/结束专注即时切换当前项；
	 * - 待处理区块完成写回成功后调用控制器结算；
	 * - 注册独立专注区块（`day-execution-focus`），有活动会话或今天执行模式时渲染。
	 * 不传（未接线、测试只验证选择）时不注册专注区块，行为与接入前一致。
	 */
	focusController?: DayExecutionFocusController;
	/** 覆盖打开详情的入口（缺省用 DayExecutionContext.openItem）；测试可注入 */
	openItem?: (task: GCTask) => void;
}

/** 与 DayView 同源的起止字段解析：设置缺省回退 startDate / dueDate */
export function resolveDayExecutionFields(settings: { ganttStartField?: string; ganttEndField?: string }): { startField: DateFieldType; endField: DateFieldType } {
	return {
		startField: (settings.ganttStartField || 'startDate') as DateFieldType,
		endField: (settings.ganttEndField || 'dueDate') as DateFieldType,
	};
}

/**
 * 执行面板共用的按日状态（TSK-223）：快速随想区块（经注册表渲染）与日记内容（DayView 渲染）
 * 必须读写同一个实例，草稿才能在「执行 ↔ 日记 ↔ 收起」与跨窗口搬运中保留。
 * 实例由接线层持有、在最后一次清理时释放；DayView 在未接线的测试环境也会惰性拿到一个默认实例。
 */
let activeJournal: DayExecutionJournal | null = null;

export function getDayExecutionJournal(): DayExecutionJournal {
	if (!activeJournal) activeJournal = new DayExecutionJournal();
	return activeJournal;
}

/** 当前生效的注册清理：注册表按 id 替换区块，只有「最后一次注册」的清理才有效 */
let unregisterActive: (() => void) | null = null;

/**
 * 注册全部已交付的子票区块，返回统一的清理函数。
 *
 * 幂等语义（集成测试守住）：重复接线不叠加——注册表按 id 替换区块，但被替换的旧注册的
 * 清理函数会对新区块失效。所以这里只保存「当前生效注册」的清理；任何一次返回的清理函数
 * 都清理当前生效的那一个（而不是各自记 done），调用方丢弃或重复调用都不会泄漏。
 *
 * 当前接入（order 即面板内显示顺序）：
 * - TSK-220 当前与下一项（order 10，仅今天渲染，由区块自身的 when 守卫决定）。
 * - TSK-222 今日专注（order 15，今天或有活动会话时渲染；需要 focusController）。
 * - TSK-221 待处理 / 延长 / 重排（order 30，仅今天；完成写回成功后用控制器结算）。
 * - TSK-223 快速随想（order 90，按选中日期，区块自身按随想配置决定是否渲染）。
 */
export function wireDayExecutionSlots(options: DayExecutionWiringOptions): () => void {
	const { settings, focus, focusController, openItem } = options;
	const journal = getDayExecutionJournal();
	const fieldsOf = () => resolveDayExecutionFields(settings);
	/**
	 * 当前事项只解析一次、供专注区块复用：选择卡片与专注区块若各算一套，
	 * 固定/专注优先的分支稍有出入就会互相打架。这里取与 useDayExecutionSelection 相同的规则，
	 * 含模块级固定状态与专注优先。
	 */
	const resolveCurrentTask = (context: DayExecutionContext): GCTask | undefined => {
		const fields = fieldsOf();
		return dayExecutionCurrentTask({
			day: context.day,
			tasks: context.tasks,
			model: context.model,
			focus: focus?.(context),
			startField: fields.startField,
			endField: fields.endField,
		});
	};
	const unregisterSelection = registerDayExecutionSelectionSlot({
		fields: fieldsOf,
		focus: (context) => focus?.(context),
		controller: focusController,
		openItem,
	});
	const unregisterSchedule = registerDayExecutionScheduleSlot({
		// 完成写回成功后结算关联会话（失败不回调，由待处理区块负责不误报）
		onCompleted: focusController ? (task) => focusController.settleOnCompleted(task) : undefined,
	});
	const unregisterFocus = focusController
		? registerDayExecutionFocusSlot({
			controller: focusController,
			// 与选择面板同源：当前项已由 TSK-220 解析（含固定/专注优先），这里不再重复一套自动规则
			resolveCurrentTask,
			// 当前事项卡片内已有「开始专注」等入口，独立区块只在已有活动会话时作为状态卡出现
			when: (context) => focusController.hasActiveSession()
				|| (context.mode === 'execution' && resolveCurrentTask(context) !== undefined),
		})
		: null;
	const unregisterJournal = registerDayExecutionJournalSlot(journal);
	const unregisterAll = (): void => {
		unregisterSelection();
		unregisterSchedule();
		unregisterFocus?.();
		unregisterJournal();
	};
	// 被替换的旧注册已不可能再被它的清理函数移除，直接作废
	unregisterActive = unregisterAll;
	return () => {
		const current = unregisterActive;
		unregisterActive = null;
		current?.();
		// 最后一次清理后释放按日状态，下次加载/重接线从干净实例开始
		activeJournal = null;
	};
}
