import type GanttCalendarPlugin from '../../main';
import type { CalendarViewType, SortState, SortField, SortOrder, TagFilterOperator } from '../types';
import type { TaskStatus } from '../tasks/taskStatus';
import type { FeishuTaskList } from '../data-layer/sources/api/providers/feishu/FeishuTypes';
import type { ViewFilterState, ViewScope } from '../ui/store/calendarStore';
import type { MobileSortRule } from '../ui/mobile/model';
import type { TablePreferences } from '../ui/views/table/layout';
import type { TaskQueryPreferences } from '../ui/views/taskTable/query/preferences';

export interface ListPreferences {
	flat?: boolean;
	collapsed?: string[];
	sort?: string;
	sortRules?: MobileSortRule[];
	table?: TablePreferences;
	query?: TaskQueryPreferences;
	querySort?: SortState;
}

/**
 * 日期字段类型
 */
export type DateFieldType = 'createdDate' | 'startDate' | 'scheduledDate' | 'dueDate' | 'completionDate' | 'cancelledDate';

/**
 * Gantt Calendar Plugin Settings Interface
 */
export interface GanttCalendarSettings {
	homeLayouts?: unknown;
	startOnMonday: boolean;
	showLunar: boolean;
	showFestivals: boolean;
	yearLunarFontSize: number;
	monthLunarFontSize: number;
	solarFestivalColor: string;
	lunarFestivalColor: string;
	solarTermColor: string;
	globalTaskFilter: string;
	enabledTaskFormats: string[];
	showGlobalFilterInTaskText: boolean; // 是否在任务列表文本中显示 global filter 前缀
	enableDailyNote: boolean; // 是否在日视图中显示 Daily Note
	/**
	 * 日视图「左右 / 上下分屏」偏好。
	 * R07-01 之后宽窄由 leaf 可用空间决定，此值暂无可观察效果，设置页已隐藏入口；
	 * 为不丢失用户已有偏好而保留在数据模型中（只读不写，不迁移删除）。
	 */
	dayViewLayout: 'horizontal' | 'vertical';
	dailyNotePath: string; // Daily note 文件夹路径
	dailyNoteNameFormat: string; // Daily note 文件名格式 (如 yyyy-MM-dd)
	followObsidianDailyNote: boolean; // 是否跟随 Obsidian 核心/Periodic Notes 插件的日记设置
	yearShowTaskCount: boolean; // 年视图是否显示每日任务数量
	yearHeatmapEnabled: boolean; // 年视图是否启用任务热力图
	yearHeatmapPalette: 'blue' | 'green' | 'red' | 'purple' | 'orange' | 'cyan' | 'pink' | 'yellow'; // 热力图色卡选择
	yearHeatmap3DEnabled: 0 | 1 | 2; // 年视图热力图3D效果：0=关闭，1=轻微突起，2=明显突起
	taskNotePath: string; // 任务笔记默认文件夹路径
	taskStatuses: TaskStatus[]; // 任务状态配置（包含颜色）
	taskSortField: SortField; // 任务排序字段
	taskSortOrder: SortOrder; // 任务排序顺序
	disabledViews?: string[];
	focusJournal?: boolean;
	focusJournalPath?: string;
	homeHideFocus?: boolean;
	homeHideAnnual?: boolean;
	homeHideProjects?: boolean;
	memo?: import('../memo').MemoSettings;
	defaultView: CalendarViewType; // 默认视图
	projectFolder?: string;
	projectTemplate?: string;
	projectHeading?: string;
	newTaskHeading?: string; // 新任务插入的标题（留空则添加到文件末尾）
	dailyNoteTemplatePath: string;
	defaultTaskPriority: 'highest' | 'high' | 'medium' | 'low' | 'lowest' | 'normal'; // 默认任务优先级
	enableDebugMode: boolean; // 是否启用开发者模式（详细日志）
	/** 启用任务父子关系（悬浮提示中的父/子区块 + 甘特图分组聚合）；关闭后回到平铺 */
	enableTaskHierarchy: boolean;
	ganttCollapsedTids: string[];
	listPrefs?: Record<string, ListPreferences>;
	ganttColumnWidth: number;
	showViewNavButtonText: boolean; // 是否显示视图导航按钮文本
	taskCardClickAction: 'openFile' | 'editModal'; // 点击任务卡片行为：跳转 Markdown 源文件 / 弹出编辑面板
	timezoneOffset: number | null; // 时区偏移量（分钟），null 表示跟随系统
	timeFormat: '24h' | '12h'; // 时间显示格式
	recurringTaskDisplayLimit: number; // 周期任务虚拟实例显示数量上限
	language: 'system' | 'en' | 'zh'; // 插件界面语言

	// ========== 持久化筛选和排序状态 ==========

	// TaskView 状态
	taskViewSortField: SortField;
	taskViewSortOrder: SortOrder;
	taskViewSelectedStatuses: string[];
	taskViewSelectedTags: string[];
	taskViewTagOperator: TagFilterOperator;
	taskViewTimeFieldFilter: DateFieldType;
	taskViewDateRangeMode: 'all' | 'day' | 'week' | 'month' | 'custom';
	// TaskView 表格显示控制
	taskViewShowCheckbox: boolean;
	taskViewShowTags: boolean;
	taskViewShowPriority: boolean;
	taskViewShowProject: boolean;

	// DayView 状态
	dayViewSortField: SortField;
	dayViewSortOrder: SortOrder;
	dayViewSelectedStatuses: string[];
	dayViewSelectedTags: string[];
	dayViewTagOperator: TagFilterOperator;
	// DayView 卡片显示控制（与其他时间线视图对齐）
	dayViewShowCheckbox: boolean;
	dayViewShowTags: boolean;
	dayViewShowPriority: boolean;
	dayViewShowTicktick: boolean;
	dayViewShowProject: boolean;

	// WeekView 状态
	weekViewSortField: SortField;
	weekViewSortOrder: SortOrder;
	weekViewSelectedStatuses: string[];
	weekViewSelectedTags: string[];
	weekViewTagOperator: TagFilterOperator;
	// WeekView 卡片显示控制
	weekViewShowCheckbox: boolean;
	weekViewShowTags: boolean;
	weekViewShowPriority: boolean;
	weekViewShowTicktick: boolean;
	weekViewShowProject: boolean;

	// MonthView 状态
	monthViewSortField: SortField;
	monthViewSortOrder: SortOrder;
	monthViewSelectedStatuses: string[];
	monthViewSelectedTags: string[];
	monthViewTagOperator: TagFilterOperator;
	// MonthView 卡片显示控制
	monthViewShowCheckbox: boolean;
	monthViewShowTags: boolean;
	monthViewShowPriority: boolean;
	monthViewShowTicktick: boolean;
	monthViewShowProject: boolean;

	// YearView 状态
	yearViewSelectedTags: string[];
	yearViewTagOperator: TagFilterOperator;

	// ========== 侧边栏设置 ==========
	sidebarShowCheckbox: boolean;
	sidebarShowTags: boolean;
	sidebarShowPriority: boolean;
	sidebarShowTicktick: boolean;
	sidebarShowProject: boolean;
	sidebarShowFileLocation: boolean;
	sidebarShowDueDate: boolean;

	// ========== 甘特图设置 ==========

	ganttStartField: DateFieldType;  // 甘特图开始时间字段
	ganttEndField: DateFieldType;    // 甘特图结束时间字段

	// ========== 同步设置 ==========
	taskSyncEnabled?: boolean;
	syncConfiguration?: SyncConfiguration;

	// ========== 视图筛选/排序持久化 ==========
	// 各视图作用域的筛选与排序状态，随插件设置落 data.json（按 vault 隔离、随库同步）。
	// 运行时以 calendarStore 为准，main.ts 订阅写回；loadSettings 会按 scope 补全缺省
	viewFilters?: Record<ViewScope, ViewFilterState>;
}

/**
 * 同步配置
 */
export interface SyncConfiguration {
    markdownTargetFile?: string;
	enabledSources: {
		api?: boolean;
		caldav?: boolean;
	};
	syncDirection: 'bidirectional' | 'import-only' | 'export-only';
	syncInterval: number;
	conflictResolution: 'local-win' | 'remote-win' | 'newest-win' | 'manual';
	feishuSyncTargetFile: string;
	api?: {
		provider: 'feishu' | 'microsoft-todo' | 'custom';
		apiKey?: string;
		endpoint?: string;

		// OAuth 配置
		clientId?: string;
		clientSecret?: string;
		redirectUri?: string;

		// Token
		accessToken?: string;
		refreshToken?: string;
		tokenExpireAt?: number;
		refreshTokenExpireAt?: number;

		// 用户信息
		userId?: string;
		userOpenId?: string;
		userName?: string;

		// 旧字段保留兼容（飞书）
		appId?: string;
		appSecret?: string;
		tenantId?: string;

		// 飞书任务清单
		tasklistGuid?: string;
		taskLists?: FeishuTaskList[];
		taskListsFetchedAt?: number;
	};
	caldav?: {
		provider: 'google' | 'outlook' | 'apple' | 'custom';
		url?: string;
		username?: string;
		password?: string;
		clientId?: string;
		clientSecret?: string;
		redirectUri?: string;
		accessToken?: string;
		refreshToken?: string;
	};
	fieldMergeRules?: Array<{
		field: 'description' | 'completed' | 'dueDate' | 'startDate' | 'priority' | 'status' | 'tags';
		winner: 'local' | 'remote' | 'newest';
	}>;
	pushFilter?: {
		enabled: boolean;
		paths: string[];
		completionStatus: 'all' | 'incomplete-only';
		sinceDate: string;
	};
}

/**
 * 构建器配置接口
 */
export interface BuilderConfig {
	containerEl: HTMLElement;
	plugin: GanttCalendarPlugin;
	onRefreshSettings?: () => void; // 刷新设置面板的回调函数
}

/**
 * 颜色设置配置接口
 */
export interface ColorSettingConfig {
	name: string;
	description: string;
	settingKey: keyof GanttCalendarSettings;
}

/**
 * 热力图色卡配置接口
 */
export interface HeatmapPalette {
	key: 'blue' | 'green' | 'red' | 'purple' | 'orange' | 'cyan' | 'pink' | 'yellow';
	label: string;
	colors: string[];
}
