import { bem, type BlockType } from '../../utils/bem';

/**
 * TSK-221 · 已过时段 / 延长 / 重排组件的类名常量。
 *
 * 独立成 .ts（而非写进 src/utils/bem.ts 的 BLOCKS）：本轮不共享写入范围。
 * 仍走 bem() 生成，严格遵守项目 BEM 规范 gc-{block}__{element}--{modifier}，
 * 静态规则（project/conventions · bem）要求 .tsx 只能查表、不得出现 gc- 字面量。
 * 集成代理如需并入 BLOCKS，可把 DAY_EXECUTION_SCHEDULE_BLOCK 换成 BLOCKS 的新键。
 */

/** BEM block 名（不含 gc- 前缀） */
export const DAY_EXECUTION_SCHEDULE_BLOCK = 'day-exec-schedule' as const;

function cls(element?: string, modifier?: string): string {
	// bem() 的入参类型是 BLOCKS 的键联合；本票不改共享 BLOCKS，故以同形态的 block 名调用。
	return bem(DAY_EXECUTION_SCHEDULE_BLOCK as BlockType, element, modifier);
}

export const DayExecutionScheduleClasses = {
	block: cls(),
	elements: {
		/** 待处理列表 */
		list: cls('list'),
		/** 一条待处理项（可点击打开处理对话框） */
		item: cls('item'),
		/** 项内的时间标签 */
		itemTime: cls('item-time'),
		/** 项内标题 */
		itemTitle: cls('item-title'),
		/** 项内状态 / 已过分钟 */
		itemStatus: cls('item-status'),
		/** 行内动作组（完成 / 重排 / 延长） */
		actions: cls('actions'),
		/** 区块头部的计数 */
		count: cls('count'),
		/** 空态 */
		empty: cls('empty'),
		/** 区块说明 */
		hint: cls('hint'),
		/** 对话框（面板内嵌的确认区，非 Obsidian Modal） */
		dialog: cls('dialog'),
		dialogHeader: cls('dialog-header'),
		dialogTitle: cls('dialog-title'),
		dialogMeta: cls('dialog-meta'),
		dialogBody: cls('dialog-body'),
		field: cls('field'),
		fieldLabel: cls('field-label'),
		select: cls('select'),
		input: cls('input'),
		/** 预览行 */
		proposal: cls('proposal'),
		proposalRow: cls('proposal-row'),
		/** 冲突警示 */
		conflict: cls('conflict'),
		conflictItem: cls('conflict-item'),
		/** 底部按钮组 */
		footer: cls('footer'),
		/** 保存中 / 失败状态 */
		status: cls('status'),
		/** 只读标记 */
		readonly: cls('readonly'),
		/** 区块头部 */
		header: cls('header'),
		headerTitle: cls('header-title'),
	},
	modifiers: {
		/** 主按钮（确认） */
		primary: cls('action', 'primary'),
		/** 预览失效 / 不可用 */
		disabled: cls(undefined, 'disabled'),
		/** 冲突警示的强调态 */
		danger: cls('conflict', 'danger'),
		/** 对话框正在保存 */
		busy: cls('dialog', 'busy'),
	},
} as const;
