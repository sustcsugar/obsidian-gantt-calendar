import type { ReactNode } from 'react';
import type { GCTask } from '../../types';
import type { DayMode } from './dayMode';
import type { DayTimelineModel } from './week/timelineModel';

/**
 * TSK-218 扩展接口：子票（TSK-220/221/222/223）通过这里接入右侧执行面板，
 * 不改 DayView 的布局代码。DayView 只负责布局、挂载和把上下文传给区块。
 *
 * 注册表是模块级的：它和插件的 React 根一起存在，重复注册同一 id 会替换旧区块
 * （热重载、重进视图都不会叠加）。注册顺序即面板内的显示顺序，可用 order 调整。
 */

/** 当前选中的日期（本地 00:00）与时间线模型等只读上下文。 */
export interface DayExecutionContext {
	/** 选中的日期（00:00） */
	day: Date;
	/** R07-08：过去回顾 / 今天执行 / 未来预览 */
	mode: DayMode;
	/** 视图筛选后的单日时间线模型 */
	model: DayTimelineModel;
	/** 任务全集（含被筛选掉的；不含已取消） */
	tasks: GCTask[];
	/** 打开事项详情并定位原事项（文件:行号） */
	openItem: (task: GCTask) => void;
	/** 把时间线滚到指定分钟（past/future 也可用） */
	jumpTo: (minute: number) => void;
	/** 把右侧面板切到日记并展开（日记功能由 TSK-223 接管；不可用时无操作） */
	openJournal: () => void;
	/** 把右侧面板切回执行内容并展开 */
	openExecution: () => void;
	/** 写回成功后刷新视图 */
	refresh: () => void;
	/**
	 * 视图当前所属的文档（TSK-218 D2-R 接入契约）。
	 * Obsidian 把 leaf 搬进 / 移出分离窗口时不重建 React 树：区块若用首次求值的
	 * ownerDocument 绑定窗口级监听或挂载编辑器，搬运后就会滞留旧窗口。
	 * 区块应以它为 effect 依赖重新绑定；DayView 保证它随宿主 layout-change 及时更新，
	 * 区块本身不重挂载（key 稳定），组件状态得以保留。尚未挂载时为 null。
	 */
	doc: Document | null;
}

/** 面板内容区块。`when` 用来按日期模式决定是否渲染（例如专注入口只在今天和已启动会话时显示）。 */
export interface DayExecutionSlot {
	/** 稳定 id，同一 id 重复注册会替换 */
	id: string;
	/** 区块标题（屏幕阅读器和分区标题使用） */
	title: string;
	/** 显示顺序，小的在前；缺省按注册顺序 */
	order?: number;
	/** 缺省始终渲染 */
	when?: (context: DayExecutionContext) => boolean;
	render: (context: DayExecutionContext) => ReactNode;
}

const slots = new Map<string, DayExecutionSlot>();
const effects = new Set<(context: DayExecutionContext) => void | (() => void)>();

/** 注册或替换一个面板区块，返回取消注册函数。 */
export function registerDayExecutionSlot(slot: DayExecutionSlot): () => void {
	slots.set(slot.id, slot);
	return () => {
		if (slots.get(slot.id) === slot) slots.delete(slot.id);
	};
}

/** 按顺序返回已注册区块。测试与面板渲染共用。 */
export function listDayExecutionSlots(): DayExecutionSlot[] {
	return [...slots.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/**
 * 注册一个随选中日期/模式变化而执行的副作用（例如专注服务同步当前任务关联）。
 * 返回的清理函数在下次上下文变化和面板卸载时调用。返回取消注册函数。
 */
export function registerDayExecutionEffect(
	effect: (context: DayExecutionContext) => void | (() => void),
): () => void {
	effects.add(effect);
	return () => {
		effects.delete(effect);
	};
}

/** 仅供 DayView 调用：执行全部已注册副作用，返回统一的清理函数。 */
export function runDayExecutionEffects(context: DayExecutionContext): () => void {
	const cleanups = [...effects].map((effect) => effect(context) ?? (() => {}));
	return () => cleanups.forEach((cleanup) => cleanup());
}

/** 仅供测试：清空注册表，避免用例间串扰。 */
export function __resetDayExecutionSlots(): void {
	slots.clear();
	effects.clear();
}
