import { App } from 'obsidian';
import { GCTask, MetadataField } from '../types';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import { TaskStatusType, ALL_BUILTIN_STATUSES } from './taskStatus';
import { removeMetadataField, setMetadataField } from './taskMetadata';
import type { DateFieldType } from '../settings/types';

/** Minimal plugin settings shape needed for serialization */
interface SerializerPluginSettings {
	globalTaskFilter?: string;
	taskStatuses?: Array<{ key: TaskStatusType; symbol: string }>;
}

/** 各日期字段的时间精度（'time' = 日期+HH:mm，'day' = 仅日期） */
type DatePrecisionMap = Partial<Record<DateFieldType, 'day' | 'time'>>;

/**
 * 任务更新参数
 */
export interface TaskUpdates {
	projectLink?: string | null;
	checkboxSymbol?: string;
	completed?: boolean;
	cancelled?: boolean;  // 取消状态，使用 [-] 复选框
	status?: TaskStatusType;  // 任务状态类型
	priority?: 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'normal';
	repeat?: string | null;  // 周期规则，null 表示清除
	createdDate?: Date | null;
	startDate?: Date | null;
	scheduledDate?: Date | null;
	dueDate?: Date | null;
	cancelledDate?: Date | null;
	completionDate?: Date | null;
	content?: string;
	tags?: string[];
	metadataFields?: MetadataField[] | null;
	feishuGuid?: string | null;  // 飞书任务 GUID（同步系统直接写入时使用）
	datePrecision?: DatePrecisionMap;
}

/**
 * 合并后的任务数据
 */
interface MergedTask {
	completed: boolean;
	cancelled?: boolean;  // 取消状态
	status?: TaskStatusType;  // 任务状态类型
	priority?: string;
	description: string;
	tags?: string[];  // 任务标签
	metadataFields?: MetadataField[];  // 统一内联元数据字段列表
	feishuGuid?: string;  // 飞书任务 GUID（fallback 用）
	createdDate?: Date;
	startDate?: Date;
	scheduledDate?: Date;
	dueDate?: Date;
	cancelledDate?: Date;
	completionDate?: Date;
	datePrecision?: DatePrecisionMap;
}

/**
 * 获取日期字段的 emoji（Tasks 格式）
 */
function getDateEmoji(field: keyof MergedTask): string {
	const map: Record<string, string> = {
		createdDate: '➕',
		startDate: '🛫',
		scheduledDate: '⏳',
		dueDate: '📅',
		cancelledDate: '❌',
		completionDate: '✅',
	};
	return map[field] || '';
}

/**
 * 获取日期字段名（Dataview 格式）
 */
function getDataviewField(field: keyof MergedTask): string {
	const map: Record<string, string> = {
		createdDate: 'created',
		startDate: 'start',
		scheduledDate: 'scheduled',
		dueDate: 'due',
		cancelledDate: 'cancelled',
		completionDate: 'completion',
	};
	return map[field] || '';
}

/**
 * 获取优先级 emoji（Tasks 格式）
 */
function getPriorityEmoji(priority: 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'normal' | undefined): string {
	const map: Record<string, string> = {
		highest: '🔺',
		high: '⏫',
		medium: '🔼',
		low: '🔽',
		lowest: '⏬',
		normal: '',
	};
	return map[priority || ''] || '';
}

/**
 * 序列化任务为文本行
 *
 * 按照固定顺序构建任务行：
 * Tasks 格式: [复选框] [全局过滤] [标签] [描述] [元数据字段] [优先级] [创建] [开始] [计划] [截止] [取消] [完成]
 * Dataview 格式: [复选框] [全局过滤] [标签] [描述] [元数据字段] [priority] [created] [start] [scheduled] [due] [cancelled] [completion]
 *
 * @param app Obsidian App 实例（用于访问插件设置）
 * @param task 原始任务对象
 * @param updates 更新参数
 * @param format 格式 ('tasks' | 'dataview')
 * @returns 序列化后的任务行文本
 */
export function serializeTask(
	app: App,
	task: GCTask,
	updates: TaskUpdates,
	format: 'tasks' | 'dataview'
): string {
	// 1. 合并原始数据和更新数据
	// 注意：updates 中的日期字段可能是 null（表示清除），task 中的日期字段是 undefined（表示不存在）

	// 确定描述文本：优先使用更新内容，否则使用原始描述
	// 如果都为空，尝试从原始 content 中提取（移除元数据后的纯文本）
	let finalDescription = updates.content !== undefined ? updates.content : task.description;

	// 如果描述为空，尝试从原始 content 中提取一个备用描述
	// 这是防止字段丢失的关键修复
	if (!finalDescription || finalDescription.trim() === '') {
		if (task.content && task.content.trim() !== '') {
			let fallbackDesc = task.content;
			fallbackDesc = fallbackDesc.replace(/[🔺⏫🔼🔽⏬]/gu, ' ');
			fallbackDesc = fallbackDesc.replace(/[➕🛫⏳📅❌✅]\s*\d{4}-\d{2}-\d{2}/gu, ' ');
			fallbackDesc = fallbackDesc.replace(/\[(priority|created|start|scheduled|due|cancelled|completion)::\s*[^\]]+\]/gi, ' ');
			fallbackDesc = fallbackDesc.replace(/%%.+?%%/g, " ");
			fallbackDesc = fallbackDesc.replace(/#[一-龥a-zA-Z0-9_]+/g, ' ');
			finalDescription = fallbackDesc.replace(/\s+/g, ' ').trim();
		}
	}

	const merged: MergedTask = {
		completed: updates.completed !== undefined ? updates.completed : task.completed,
		cancelled: updates.cancelled !== undefined ? updates.cancelled : task.cancelled,
		status: updates.status !== undefined ? updates.status : task.status,
		priority: updates.priority !== undefined
			? getPriorityEmoji(updates.priority)
			: getPriorityEmoji((task.priority || 'normal') as 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'normal'),
		description: finalDescription,
		tags: updates.tags !== undefined ? updates.tags : task.tags,
		metadataFields: updates.metadataFields !== undefined ? (updates.metadataFields || undefined) : task.metadataFields,
		feishuGuid: updates.feishuGuid !== undefined ? (updates.feishuGuid || undefined) : task.feishuGuid,
		// 处理日期字段：undefined 使用原始值，null 转为 undefined（表示清除）
		createdDate: updates.createdDate !== undefined ? (updates.createdDate || undefined) : task.createdDate,
		startDate: updates.startDate !== undefined ? (updates.startDate || undefined) : task.startDate,
		scheduledDate: updates.scheduledDate !== undefined ? (updates.scheduledDate || undefined) : task.scheduledDate,
		dueDate: updates.dueDate !== undefined ? (updates.dueDate || undefined) : task.dueDate,
		cancelledDate: updates.cancelledDate !== undefined ? (updates.cancelledDate || undefined) : task.cancelledDate,
		completionDate: updates.completionDate !== undefined ? (updates.completionDate || undefined) : task.completionDate,
		datePrecision: updates.datePrecision !== undefined ? updates.datePrecision : task.datePrecision,
	};

	// 2. 从插件设置中获取全局过滤器和任务状态配置（官方 API）
	const appWithPlugins = app as App & { plugins?: { getPlugin?: (id: string) => { settings?: SerializerPluginSettings } | null } };
	const ganttPlugin = appWithPlugins.plugins?.getPlugin?.('gantt-calendar');
	const pluginSettings: SerializerPluginSettings = ganttPlugin?.settings ?? {};
	const globalFilter = (pluginSettings.globalTaskFilter || '').trim();
	const taskStatuses: Array<{ key: TaskStatusType; symbol: string }> = pluginSettings.taskStatuses ?? ALL_BUILTIN_STATUSES;

	// 3. 构建任务行的各个部分
	const parts: string[] = [];

	// 复选框
	let checkboxSymbol = ' ';
	if (merged.status) {
		const statusConfig = taskStatuses.find((s: { key: TaskStatusType; symbol: string }) => s.key === merged.status)
			?? ALL_BUILTIN_STATUSES.find(s => s.key === merged.status);
		if (statusConfig) {
			checkboxSymbol = statusConfig.symbol;
		}
	} else {
		if (merged.cancelled) {
			checkboxSymbol = '-';
		} else if (merged.completed) {
			checkboxSymbol = 'x';
		}
	}

	// 非状态操作沿用原始字符（含设置里已配置的自定义状态），
	// 大写完成符号 [X] 按项目约定归一为 [x]。
	if (updates.status === undefined && task.checkboxSymbol) {
		checkboxSymbol = task.checkboxSymbol === 'X' ? 'x' : task.checkboxSymbol;
	}

	parts.push(`[${updates.checkboxSymbol ?? checkboxSymbol}]`);

	// 全局过滤器
	if (globalFilter) {
		parts.push(globalFilter);
	}

	// 标签（复选框之后，任务描述之前）
	if (merged.tags && merged.tags.length > 0) {
		const tagsStr = merged.tags.map(tag => `#${tag.trim()}`).join(' ');
		parts.push(tagsStr);
	}

	// 任务描述（trim 防止 join(' ') 产生双空格）
	if (merged.description) {
		parts.push(merged.description.trim());
	}

	// 统一的内联元数据字段 %%[key::value]%%
	// guid 与 metadataFields 以同一份数组输出：
	// 旧实现只在 metadataFields 为空时才写 guid（已有其它 %%[..]%% 时新增 guid 被静默丢弃），
	// 且清除 guid 时旧值会被原样写回。这里改为「以 metadataFields 为底 + 按 updates 增删 guid」。
	let outputMetadata = merged.metadataFields ?? [];
	if (updates.metadataFields === null) {
		outputMetadata = [];
	}
	if (updates.projectLink !== undefined) outputMetadata = updates.projectLink === null
		? removeMetadataField(outputMetadata, 'gc-project')
		: setMetadataField(outputMetadata, 'gc-project', updates.projectLink);
	// updates 未提及 guid 时沿用任务自身的 feishuGuid（兼容同步系统只写字段、不写 metadata 的历史数据）
	const effectiveGuid = updates.feishuGuid !== undefined ? updates.feishuGuid : merged.feishuGuid;
	if (effectiveGuid === null) {
		outputMetadata = removeMetadataField(outputMetadata, 'guid');
	} else if (effectiveGuid) {
		outputMetadata = setMetadataField(outputMetadata, 'guid', effectiveGuid);
	}
	for (const field of outputMetadata) {
		parts.push(`%%[${field.key}:: ${field.value}]%%`);
	}

	// 优先级（放在描述后）
	if (format === 'tasks') {
		const shouldOutputPriority =
			(updates.priority === undefined && merged.priority && merged.priority !== 'none') ||
			(updates.priority !== undefined && updates.priority !== 'normal');

		if (shouldOutputPriority && merged.priority) {
			parts.push(merged.priority);
		}
	}

	// 优先级（Dataview 格式）
	if (format === 'dataview') {
		const shouldOutputPriority =
			(updates.priority === undefined && task.priority && task.priority !== 'normal') ||
			(updates.priority !== undefined && updates.priority !== 'normal');

		if (shouldOutputPriority) {
			const priorityValue = updates.priority !== undefined ? updates.priority : task.priority;
			parts.push(`[priority:: ${priorityValue}]`);
		}
	}

	// 周期任务规则
	const repeatValue = updates.repeat !== undefined
		? (updates.repeat || undefined)
		: task.repeat;

	if (repeatValue) {
		if (format === 'tasks') {
			parts.push(`🔁 ${repeatValue}`);
		} else {
			parts.push(`[repeat:: ${repeatValue}]`);
		}
	}

	// 日期字段（固定顺序）
	const dateOrder: DateFieldType[] = [
		'createdDate',
		'startDate',
		'scheduledDate',
		'dueDate',
		'cancelledDate',
		'completionDate'
	];

	for (const field of dateOrder) {
		const date = merged[field];

		if (date instanceof Date) {
			const precision = merged.datePrecision?.[field];
			const formatStr = precision === 'time' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd';
			const dateStr = formatDate(date, formatStr);
			if (format === 'tasks' && !task.dataviewDateFields?.includes(field)) {
				parts.push(`${getDateEmoji(field)} ${dateStr}`);
			} else {
				parts.push(`[${getDataviewField(field)}:: ${dateStr}]`);
			}
		}
	}

	return parts.join(' ');
}
