/**
 * BEM命名规范工具函数
 *
 * 命名格式: gc-{block}__{element}--{modifier}
 * - block: 块名称（不含前缀）
 * - element: 元素名称（可选）
 * - modifier: 修饰符名称（可选）
 *
 * @example
 * bem(BLOCKS.TASK_CARD) → 'gc-task-card'
 * bem(BLOCKS.TASK_CARD, 'text') → 'gc-task-card__text'
 * bem(BLOCKS.TASK_CARD, undefined, 'month') → 'gc-task-card--month'
 * bem(BLOCKS.TASK_CARD, 'priority', 'high') → 'gc-task-card__priority--high'
 */

/**
 * BEM Block 常量定义
 *
 * 集中管理所有 BEM block 名称，确保命名统一且易于维护
 */
export const BLOCKS = {
	TREE_ENTRY: 'tree-entry',
	TREE_LEADING: 'tree-leading',
	TREE_CONTENT: 'tree-content',
	TREE_LINE: 'tree-line',
	TREE_ARROW: 'tree-arrow',
	TREE_SLOT: 'tree-slot',
	TREE_BODY: 'tree-body',
	TREE_CONTEXT: 'tree-context',
	TREE_CONTEXT_ROW: 'tree-context-row',
	TREE_STATUS: 'tree-status',
	TREE_ACTIONS: 'tree-actions',
	TREE_CONTROLS: 'tree-controls',
	TREE_SCROLL: 'tree-scroll',
	TREE_TASK: 'tree-task',
	TREE_MOBILE: 'tree-mobile',
	TREE_SIDEBAR: 'tree-sidebar',

	HOME: 'home',
	MOBILE: 'mobile',
	MONTH_PANEL: 'month-panel',
	/** 视图容器 */
	VIEW: 'view',
	/** 日视图 */
	DAY_VIEW: 'day-view',
	DAY_CANVAS: 'day-canvas',
	/** 周视图 */
	WEEK_VIEW: 'week-view',
	/** 月视图 */
	MONTH_VIEW: 'month-view',
	/** 年视图 */
	YEAR_VIEW: 'year-view',
	/** 任务视图 */
	TASK_VIEW: 'task-view',
	/** 甘特图 */
	GANTT: 'gantt-view',

	/** 工具栏 */
	TOOLBAR: 'toolbar',

	/** 启动期任务加载骨架（P0 骨架先行） */
	CALENDAR_SKELETON: 'calendar-skeleton',

	/** 任务卡片 */
	TASK_CARD: 'task-card',
	/** 任务工具提示 */
	TASK_TOOLTIP: 'task-tooltip',
	/** 标签 */
	TAG: 'tag',
	/** 标签树形结构（多级标签） */
	TAG_HIERARCHY: 'tag-hierarchy',
	/** 链接 */
	LINK: 'link',

	/** 创建任务弹窗 */
	CREATE_TASK_MODAL: 'create-task-modal',
	/** 创建任务按钮 */
	CREATE_TASK_BUTTON: 'create-task-btn',
	/** 编辑任务弹窗 */
	EDIT_TASK_MODAL: 'edit-task-modal',
	/** 日期时间选择器（Linear 风格） */
	DATE_TIME_PICKER: 'date-time-picker',
	/** 确认弹窗 */
	CONFIRM_MODAL: 'confirm-modal',

	/** 嵌入式编辑器 */
	EMBEDDED_EDITOR: 'embedded-editor',

	/** 侧边栏视图 */
	SIDEBAR: 'sidebar',

	/** 设置页卡片元素开关 */
	SETTINGS_CARD_CHIP: 'settings-card-chip',

	/** 设置页任务状态卡片 */
	SETTINGS_STATUS_CARD: 'settings-status-card',


	/** 设置页添加状态弹窗 */
	SETTINGS_STATUS_MODAL: 'settings-status-modal',
	/** 设置页热力图色卡选择器 */
	SETTINGS_HEATMAP_CHIP: 'settings-heatmap-chip',
	/** 设置页同步免责声明 */
	SETTINGS_SYNC_WARNING: 'settings-sync-warning',
	/** 同步结果弹窗 */
	SYNC_RESULT_MODAL: 'sync-result-modal',
	/** 标签选择器 */
	TAG_SELECTOR: 'tag-selector',
	/** 父任务选择器 */
	PARENT_SELECTOR: 'parent-selector',
	/** 设置页 */
	SETTINGS: 'settings',
	/** 同步设置 */
	SYNC_HINT: 'sync-hint',
	SYNC_TASKLIST: 'sync-tasklist',
	/** 下拉菜单 */
	DROPDOWN_MENU: 'dropdown-menu',
	/** 任务优先级下拉菜单 */
	PRIORITY_MENU: 'priority-menu',
	/** React 模态框 */
	MODAL: 'modal',
	/** React 右键菜单 */
	CONTEXT_MENU: 'context-menu',
} as const;

/**
 * Block 类型定义
 */
export type BlockType = typeof BLOCKS[keyof typeof BLOCKS];

/**
 * 生成BEM规范的CSS类名
 */
export function bem(block: BlockType, element?: string, modifier?: string): string {
	let className = `gc-${block}`;

	if (element) {
		className += `__${element}`;
	}
	if (modifier) {
		className += `--${modifier}`;
	}
	return className;
}

/**
 * 任务卡片类名常量
 */
export const TaskCardClasses = {
	/** Block名称 */
	block: bem(BLOCKS.TASK_CARD),

	/** Elements */
	elements: {
		checkbox: bem(BLOCKS.TASK_CARD, 'checkbox'),
		text: bem(BLOCKS.TASK_CARD, 'text'),
		/** 分支进度（完成叶子/叶子总数），渲染在描述之后 */
		progress: bem(BLOCKS.TASK_CARD, 'progress'),
		/** 描述 + 进度的包裹行 */
		heading: bem(BLOCKS.TASK_CARD, 'heading'),
		/** 任务卡片内的父子关系异常提示 */
		relationWarning: bem(BLOCKS.TASK_CARD, 'relation-warning'),
		/** 任务卡片内的搜索命中片段 */
		searchHit: bem(BLOCKS.TASK_CARD, 'search-hit'),
		/** 任务卡片内的隐藏子项计数与展开按钮 */
		reveal: bem(BLOCKS.TASK_CARD, 'reveal'),
		tags: bem(BLOCKS.TASK_CARD, 'tags'),
		priority: bem(BLOCKS.TASK_CARD, 'priority'),
		priorityBadge: bem(BLOCKS.TASK_CARD, 'priority-badge'),
		times: bem(BLOCKS.TASK_CARD, 'times'),
		timeBadge: bem(BLOCKS.TASK_CARD, 'time-badge'),
		file: bem(BLOCKS.TASK_CARD, 'file'),
		warning: bem(BLOCKS.TASK_CARD, 'warning'),
		ticktick: bem(BLOCKS.TASK_CARD, 'ticktick'),
		repeatIndicator: bem(BLOCKS.TASK_CARD, 'repeat-indicator'),
		relationships: bem(BLOCKS.TASK_CARD, 'relationships'),
		metadata: bem(BLOCKS.TASK_CARD, 'metadata'),
		metadataItem: bem(BLOCKS.TASK_CARD, 'metadata-item'),
		metadataKey: bem(BLOCKS.TASK_CARD, 'metadata-key'),
		metadataValue: bem(BLOCKS.TASK_CARD, 'metadata-value'),
	},

	/** Modifiers */
	modifiers: {
		// 视图相关修饰符（添加 view 后缀区分）
		monthView: bem(BLOCKS.TASK_CARD, undefined, 'month'),
		weekView: bem(BLOCKS.TASK_CARD, undefined, 'week'),
		dayView: bem(BLOCKS.TASK_CARD, undefined, 'day'),
		taskView: bem(BLOCKS.TASK_CARD, undefined, 'task'),
		// 布局变体修饰符（由 config.variant 声明，与视图修饰符正交）
		timeline: bem(BLOCKS.TASK_CARD, undefined, 'timeline'),
		// 状态修饰符
		completed: bem(BLOCKS.TASK_CARD, undefined, 'completed'),
		pending: bem(BLOCKS.TASK_CARD, undefined, 'pending'),
		// 周期任务修饰符
		recurring: bem(BLOCKS.TASK_CARD, undefined, 'recurring'),
		virtual: bem(BLOCKS.TASK_CARD, undefined, 'virtual'),
		// 显示修饰符
		compact: bem(BLOCKS.TASK_CARD, undefined, 'compact'),
		textLimited: bem(BLOCKS.TASK_CARD, 'text', 'limited'),
	}
};

/**
 * 时间徽章类型常量
 */
export const TimeBadgeClasses = {
	created: bem(BLOCKS.TASK_CARD, 'time-badge', 'created'),
	start: bem(BLOCKS.TASK_CARD, 'time-badge', 'start'),
	scheduled: bem(BLOCKS.TASK_CARD, 'time-badge', 'scheduled'),
	due: bem(BLOCKS.TASK_CARD, 'time-badge', 'due'),
	cancelled: bem(BLOCKS.TASK_CARD, 'time-badge', 'cancelled'),
	completion: bem(BLOCKS.TASK_CARD, 'time-badge', 'completion'),
	overdue: bem(BLOCKS.TASK_CARD, 'time-badge', 'overdue'),
};

/**
 * 优先级类名常量
 */
export const PriorityClasses = {
	highest: bem(BLOCKS.TASK_CARD, 'priority-badge', 'highest'),
	high: bem(BLOCKS.TASK_CARD, 'priority-badge', 'high'),
	medium: bem(BLOCKS.TASK_CARD, 'priority-badge', 'medium'),
	low: bem(BLOCKS.TASK_CARD, 'priority-badge', 'low'),
	lowest: bem(BLOCKS.TASK_CARD, 'priority-badge', 'lowest'),
};



/**
 * Tooltip类名常量
 */
export const TooltipClasses = {
	block: bem(BLOCKS.TASK_TOOLTIP),

	elements: {
		description: bem(BLOCKS.TASK_TOOLTIP, 'description'),
		properties: bem(BLOCKS.TASK_TOOLTIP, 'properties'),
		propertySection: bem(BLOCKS.TASK_TOOLTIP, 'property-section'),
		propertyRow: bem(BLOCKS.TASK_TOOLTIP, 'property-row'),
		propertyLabel: bem(BLOCKS.TASK_TOOLTIP, 'property-label'),
		propertyValue: bem(BLOCKS.TASK_TOOLTIP, 'property-value'),
		propertyDivider: bem(BLOCKS.TASK_TOOLTIP, 'property-divider'),
		tags: bem(BLOCKS.TASK_TOOLTIP, 'tags'),
		file: bem(BLOCKS.TASK_TOOLTIP, 'file'),
		fileLocation: bem(BLOCKS.TASK_TOOLTIP, 'file-location'),
	},

		modifiers: {
			visible: bem(BLOCKS.TASK_TOOLTIP, undefined, 'visible'),
			propertyValueOverdue: bem(BLOCKS.TASK_TOOLTIP, 'property-value', 'overdue'),
			/** 父/子任务已完成 */
			propertyValueChildDone: bem(BLOCKS.TASK_TOOLTIP, 'property-value', 'child-done'),
			/** 父任务断链（引用的 tid 已不存在） */
			propertyValueMissing: bem(BLOCKS.TASK_TOOLTIP, 'property-value', 'missing'),
		},
	};

/**
 * 下拉菜单类名常量（React DropdownMenu 组件）
 */
export const DropdownMenuClasses = {
	container: bem(BLOCKS.DROPDOWN_MENU),
	section: bem(BLOCKS.DROPDOWN_MENU, 'section'),
	header: bem(BLOCKS.DROPDOWN_MENU, 'header'),
	empty: bem(BLOCKS.DROPDOWN_MENU, 'empty'),
	item: bem(BLOCKS.DROPDOWN_MENU, 'item'),
	itemChecked: bem(BLOCKS.DROPDOWN_MENU, 'item', 'checked'),
	itemDisabled: bem(BLOCKS.DROPDOWN_MENU, 'item', 'disabled'),
	itemIcon: bem(BLOCKS.DROPDOWN_MENU, 'item-icon'),
	itemLabel: bem(BLOCKS.DROPDOWN_MENU, 'item-label'),
	itemCheck: bem(BLOCKS.DROPDOWN_MENU, 'item-check'),
};

export const PriorityMenuClasses = {
	block: bem(BLOCKS.PRIORITY_MENU),
	icon: bem(BLOCKS.PRIORITY_MENU, 'icon'),
};

/**
 * React 模态框类名常量
 */
export const ModalClasses = {
	keyboardOpen: 'gc-kb-open',
	host: bem(BLOCKS.MODAL, 'host'),
	entry: bem(BLOCKS.MODAL, 'entry'),
	overlay: bem(BLOCKS.MODAL, 'overlay'),
	panel: bem(BLOCKS.MODAL, 'panel'),
	header: bem(BLOCKS.MODAL, 'header'),
	title: bem(BLOCKS.MODAL, 'title'),
	closeBtn: bem(BLOCKS.MODAL, 'close-btn'),
	content: bem(BLOCKS.MODAL, 'content'),
};

/**
 * React 右键菜单类名常量
 */
export const ContextMenuClasses = {
	container: bem(BLOCKS.CONTEXT_MENU),
	section: bem(BLOCKS.CONTEXT_MENU, 'section'),
	item: bem(BLOCKS.CONTEXT_MENU, 'item'),
	itemDisabled: bem(BLOCKS.CONTEXT_MENU, 'item', 'disabled'),
	itemIcon: bem(BLOCKS.CONTEXT_MENU, 'item-icon'),
	itemLabel: bem(BLOCKS.CONTEXT_MENU, 'item-label'),
	// 手机端底部操作面板
	sheet: bem(BLOCKS.CONTEXT_MENU, 'sheet'),
	sheetOverlay: bem(BLOCKS.CONTEXT_MENU, 'sheet-overlay'),
	sheetGrabber: bem(BLOCKS.CONTEXT_MENU, 'sheet-grabber'),
};

/**
 * 标签类名常量
 * 统一管理所有标签胶囊的样式类名
 */
export const TagClasses = {
	/** Block 基础类名 */
	block: bem(BLOCKS.TAG),

	/** Elements */
	elements: {
		label: bem(BLOCKS.TAG, 'label'),
		suffix: bem(BLOCKS.TAG, 'suffix'),
	},

	/** States（状态修饰符） */
	states: {
		selectable: bem(BLOCKS.TAG, undefined, 'selectable'),
		selected: bem(BLOCKS.TAG, undefined, 'selected'),
	},

	/** 颜色修饰符 (0-5) */
	colors: [0, 1, 2, 3, 4, 5].map(i => bem(BLOCKS.TAG, undefined, `color-${i}`)),
};

/**
 * 标签树形结构（多级标签）类名常量
 */
export const TagHierarchyClasses = {
	block: bem(BLOCKS.TAG_HIERARCHY),

	elements: {
		container: bem(BLOCKS.TAG_HIERARCHY, 'container'),
		item: bem(BLOCKS.TAG_HIERARCHY, 'item'),
		toggleBtn: bem(BLOCKS.TAG_HIERARCHY, 'toggle-btn'),
		label: bem(BLOCKS.TAG_HIERARCHY, 'label'),
		counter: bem(BLOCKS.TAG_HIERARCHY, 'counter'),
	},

	/** 状态修饰符 */
	modifiers: {
		expanded: bem(BLOCKS.TAG_HIERARCHY, undefined, 'expanded'),
		collapsed: bem(BLOCKS.TAG_HIERARCHY, undefined, 'collapsed'),
	},

	/** 深度修饰符工厂函数 */
	levelModifier: (level: number) => bem(BLOCKS.TAG_HIERARCHY, undefined, `level-${level}`),
};

/**
 * 日视图类名常量
 */
export const DayViewClasses = {
	block: bem(BLOCKS.DAY_VIEW),

	/** 布局模式修饰符 */
	modifiers: {
		horizontal: bem(BLOCKS.DAY_VIEW, undefined, 'horizontal'),
		vertical: bem(BLOCKS.DAY_VIEW, undefined, 'vertical'),
		tasksOnly: bem(BLOCKS.DAY_VIEW, undefined, 'tasks-only'),
	},

	/** Elements */
	elements: {
		sectionTasks: bem(BLOCKS.DAY_VIEW, 'section', 'tasks'),
		sectionNotes: bem(BLOCKS.DAY_VIEW, 'section', 'notes'),
		title: bem(BLOCKS.DAY_VIEW, 'title'),
		notesHeader: bem(BLOCKS.DAY_VIEW, 'notes-header'),
		taskList: bem(BLOCKS.DAY_VIEW, 'task-list'),
		notesContent: bem(BLOCKS.DAY_VIEW, 'notes-content'),
		notesBody: bem(BLOCKS.DAY_VIEW, 'notes-body'),
		divider: bem(BLOCKS.DAY_VIEW, 'divider'),
		dividerVertical: bem(BLOCKS.DAY_VIEW, 'divider', 'vertical'),
			// 全天区（任务区已改用共享连续画布 DayTimelineCanvas）
			alldaySection: bem(BLOCKS.DAY_VIEW, 'allday'),
			alldayLabel: bem(BLOCKS.DAY_VIEW, 'allday-label'),
			alldayTasks: bem(BLOCKS.DAY_VIEW, 'allday-tasks'),
			alldayItem: bem(BLOCKS.DAY_VIEW, 'allday-item'),
			alldayTime: bem(BLOCKS.DAY_VIEW, 'allday-time'),
	},
};

/**
 * 嵌入式编辑器类名常量
 */
export const EmbeddedEditorClasses = {
    block: bem(BLOCKS.EMBEDDED_EDITOR),
    elements: {
        modeToggle: bem(BLOCKS.EMBEDDED_EDITOR, 'mode-toggle'),
    },
};

/**
 * 视图容器类名常量
 */
export const ViewClasses = {
	block: bem(BLOCKS.VIEW),

	/** 视图类型修饰符 */
	modifiers: {
		year: bem(BLOCKS.VIEW, undefined, 'year'),
		month: bem(BLOCKS.VIEW, undefined, 'month'),
		week: bem(BLOCKS.VIEW, undefined, 'week'),
		day: bem(BLOCKS.VIEW, undefined, 'day'),
		task: bem(BLOCKS.VIEW, undefined, 'task'),
		gantt: bem(BLOCKS.VIEW, undefined, 'gantt'),
	},
};

/**
 * 启动期任务加载骨架类名（P0：tasksReady=false 时内容区占位）
 */
export const CalendarSkeletonClasses = {
	block: bem(BLOCKS.CALENDAR_SKELETON),

	elements: {
		bar: bem(BLOCKS.CALENDAR_SKELETON, 'bar'),
	},
};

/**
 * 链接类名常量
 */
export const LinkClasses = {
	block: bem(BLOCKS.LINK),

	/** 链接类型修饰符 */
	modifiers: {
	    obsidian: bem(BLOCKS.LINK, undefined, 'obsidian'),
		markdown: bem(BLOCKS.LINK, undefined, 'markdown'),
		url: bem(BLOCKS.LINK, undefined, 'url'),
	},
};

/**
 * 甘特图类名常量
 */
export const GanttClasses = {
	block: bem(BLOCKS.GANTT),

	/** Elements */
	elements: {
		mainGrid: bem(BLOCKS.GANTT, 'main-grid'),
		layout: bem(BLOCKS.GANTT, 'layout'),
		corner: bem(BLOCKS.GANTT, 'corner'),
		cornerSvg: bem(BLOCKS.GANTT, 'corner-svg'),
		header: bem(BLOCKS.GANTT, 'header'),
		headerSvg: bem(BLOCKS.GANTT, 'header-svg'),
		tasklist: bem(BLOCKS.GANTT, 'tasklist'),
		tasklistSvg: bem(BLOCKS.GANTT, 'tasklist-svg'),
		taskNumberCell: bem(BLOCKS.GANTT, 'task-number-cell'),
		taskNumberText: bem(BLOCKS.GANTT, 'task-number-text'),
		taskContentCell: bem(BLOCKS.GANTT, 'task-content-cell'),
		taskBar: 'task-bar',
		taskProgress: 'task-progress',
		taskTitle: bem(BLOCKS.GANTT, 'task-title'),
		guide: bem(BLOCKS.GANTT, 'guide'),
		rowMenu: bem(BLOCKS.GANTT, 'row-menu'),
		rowNotice: bem(BLOCKS.GANTT, 'row-notice'),
		preview: bem(BLOCKS.GANTT, 'preview'),
		checkTarget: bem(BLOCKS.GANTT, 'check-target'),
		taskCheckbox: bem(BLOCKS.GANTT, 'task-checkbox'),
		chart: bem(BLOCKS.GANTT, 'chart'),
		chartSvg: bem(BLOCKS.GANTT, 'chart-svg'),
		resizer: bem(BLOCKS.GANTT, 'resizer'),
		grid: bem(BLOCKS.GANTT, 'grid'),
		tasks: bem(BLOCKS.GANTT, 'tasks'),
		barGroup: bem(BLOCKS.GANTT, 'bar-group'),
		container: bem(BLOCKS.GANTT, 'container'),
		root: bem(BLOCKS.GANTT, 'root'),
		rowBg: bem(BLOCKS.GANTT, 'row-bg'),
		rowHighlight: bem(BLOCKS.GANTT, 'row-highlight'),
		// 保留旧类名以兼容
		headerContainer: bem(BLOCKS.GANTT, 'header-container'),
		tasklistContainer: bem(BLOCKS.GANTT, 'tasklist-container'),
		chartContainer: bem(BLOCKS.GANTT, 'chart-container'),
		stickyHeader: bem(BLOCKS.GANTT, 'sticky-header'),
		leadBar: bem(BLOCKS.GANTT, 'lead-bar'),
		handleLeft: bem(BLOCKS.GANTT, 'handle-left'),
		barTime: bem(BLOCKS.GANTT, 'bar-time'),
		handleRight: bem(BLOCKS.GANTT, 'handle-right'),
		/** 父任务聚合条的填充部分 */
		barProgress: bem(BLOCKS.GANTT, 'bar-progress'),
		/** 折叠/展开箭头 */
		collapseToggle: bem(BLOCKS.GANTT, 'collapse-toggle'),
		/** 无子任务行的箭头占位（保证所有行内容左缘对齐） */
		collapsePlaceholder: bem(BLOCKS.GANTT, 'collapse-toggle', 'placeholder'),
		/** 子任务/父任务进度徽标（3/5） */
		progressBadge: bem(BLOCKS.GANTT, 'progress-badge'),
		emptyState: 'gantt-empty-state',
		emptyIcon: 'gantt-empty-icon',
		emptyTitle: 'gantt-empty-title',
		emptyReason: 'gantt-empty-reason',
		emptyHint: 'gantt-empty-hint',
		error: 'gantt-error',
	},

	/** Modifiers */
	modifiers: {
		dayView: bem(BLOCKS.GANTT, undefined, 'day-view'),
		chartDropTarget: bem(BLOCKS.GANTT, 'chart', 'drop-target'),
		/** 父任务聚合行（视觉上与普通任务条区分） */
		aggregateBar: bem(BLOCKS.GANTT, 'bar-group', 'aggregate'),
		parentRow: bem(BLOCKS.GANTT, 'task-content-cell', 'parent'),
		doneRow: bem(BLOCKS.GANTT, 'task-content-cell', 'done'),
		continues: bem(BLOCKS.GANTT, 'guide', 'continues'),
		branch: bem(BLOCKS.GANTT, 'guide', 'branch'),
		childRow: bem(BLOCKS.GANTT, 'task-content-cell', 'child'),
	},
};


/**
 * 工具栏类名常量
 * 包含工具栏容器、区域和所有内部组件
 */
export const ToolbarClasses = {
	/** Block 名称 */
	block: bem(BLOCKS.TOOLBAR),

	/** Elements - 工具栏区域 */
	elements: {
		left: bem(BLOCKS.TOOLBAR, 'left'),
		center: bem(BLOCKS.TOOLBAR, 'center'),
		right: bem(BLOCKS.TOOLBAR, 'right'),
	},

	/** Modifiers - 视图修饰符 */
	modifiers: {
		gantt: bem(BLOCKS.TOOLBAR, undefined, 'gantt'),
		task: bem(BLOCKS.TOOLBAR, undefined, 'task'),
		/** 响应式紧凑模式 - 左侧按钮只显示图标 */
		compact: bem(BLOCKS.TOOLBAR, undefined, 'compact'),
	},

	/** 响应式项目优先级类 */
	priority: {
		hidden: bem(BLOCKS.TOOLBAR, 'item', 'hidden'),
		priority1: bem(BLOCKS.TOOLBAR, 'item', 'priority-1'),
		priority2: bem(BLOCKS.TOOLBAR, 'item', 'priority-2'),
		priority3: bem(BLOCKS.TOOLBAR, 'item', 'priority-3'),
	},

	/** Components - 工具栏内部组件 */
	components: {
		/** 视图切换器 */
		viewToggle: {
			group: bem(BLOCKS.TOOLBAR, 'view-toggle-group'),
			btn: bem(BLOCKS.TOOLBAR, 'view-toggle-btn'),
			btnActive: bem(BLOCKS.TOOLBAR, 'view-toggle-btn', 'active'),
		},

		/** 日期显示 */
		titleDisplay: bem(BLOCKS.TOOLBAR, 'title-display'),

		/** 状态筛选（复选框多选模式） */
		statusFilter: {
			container: bem(BLOCKS.TOOLBAR, 'status-filter-container'),
			btn: bem(BLOCKS.TOOLBAR, 'status-filter-btn'),
			icon: bem(BLOCKS.TOOLBAR, 'status-filter-icon'),
			btnHasSelection: bem(BLOCKS.TOOLBAR, 'status-filter-btn', 'has-selection'),
			dropdown: bem(BLOCKS.TOOLBAR, 'status-filter-dropdown'),
			dropdownHeader: bem(BLOCKS.TOOLBAR, 'status-filter-dropdown-header'),
			dropdownActions: bem(BLOCKS.TOOLBAR, 'status-filter-dropdown-actions'),
			statusList: bem(BLOCKS.TOOLBAR, 'status-filter-list'),
			empty: bem(BLOCKS.TOOLBAR, 'status-filter-empty'),
			statusItem: bem(BLOCKS.TOOLBAR, 'status-filter-item'),
			statusItemSelected: bem(BLOCKS.TOOLBAR, 'status-filter-item', 'selected'),
			statusCheckbox: bem(BLOCKS.TOOLBAR, 'status-checkbox'),
			statusLabel: bem(BLOCKS.TOOLBAR, 'status-label'),
		},

		/** 排序按钮 */
		sort: {
			container: bem(BLOCKS.TOOLBAR, 'sort-container'),
			btn: bem(BLOCKS.TOOLBAR, 'sort-btn'),
			icon: bem(BLOCKS.TOOLBAR, 'sort-icon'),
			dropdownIcon: bem(BLOCKS.TOOLBAR, 'sort-dropdown-icon'),
			dropdown: bem(BLOCKS.TOOLBAR, 'sort-dropdown'),
			dropdownHeader: bem(BLOCKS.TOOLBAR, 'sort-dropdown-header'),
			menuItem: bem(BLOCKS.TOOLBAR, 'sort-menu-item'),
			menuItemActive: bem(BLOCKS.TOOLBAR, 'sort-menu-item', 'active'),
			optionIcon: bem(BLOCKS.TOOLBAR, 'sort-option-icon'),
			optionLabel: bem(BLOCKS.TOOLBAR, 'sort-option-label'),
			optionIndicator: bem(BLOCKS.TOOLBAR, 'sort-option-indicator'),
		},

		/** 标签筛选 */
		tagFilter: {
			icon: bem(BLOCKS.TOOLBAR, 'tag-filter-icon'),
			pane: bem(BLOCKS.TOOLBAR, 'tag-filter-pane'),
			dropdownHeader: bem(BLOCKS.TOOLBAR, 'tag-filter-dropdown-header'),
			operators: bem(BLOCKS.TOOLBAR, 'tag-filter-operators'),
			operatorBtn: bem(BLOCKS.TOOLBAR, 'tag-filter-operator-btn'),
			operatorBtnActive: bem(BLOCKS.TOOLBAR, 'tag-filter-operator-btn', 'active'),
			tagsGrid: bem(BLOCKS.TOOLBAR, 'tag-filter-tags-grid'),
			tagItem: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-item'),
			tagItemSelected: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-item', 'selected'),
			tagItemHasChildren: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-item', 'has-children'),
			tagToggle: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-toggle'),
			tagToggleExpanded: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-toggle', 'expanded'),
			tagChildren: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-children'),
			tagCheckbox: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-checkbox'),
			tagName: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-name'),
			tagCount: bem(BLOCKS.TOOLBAR, 'tag-filter-tag-count'),
			tagLevel: (level: number) => bem(BLOCKS.TOOLBAR, 'tag-filter-tag-item', `level-${level}`),
			empty: bem(BLOCKS.TOOLBAR, 'tag-filter-empty'),
		},

		/** 字段选择器 */
		fieldSelector: {
			group: bem(BLOCKS.TOOLBAR, 'field-selector-group'),
			groupGantt: bem(BLOCKS.TOOLBAR, 'field-selector-group', 'gantt'),
			label: bem(BLOCKS.TOOLBAR, 'field-selector-label'),
			select: bem(BLOCKS.TOOLBAR, 'field-selector-select'),
			dualWrapper: bem(BLOCKS.TOOLBAR, 'field-selector-dual-wrapper'),
			dualWrapperGantt: bem(BLOCKS.TOOLBAR, 'field-selector-dual-wrapper', 'gantt'),
		},

		/** 导航按钮组 */
		navButtons: {
			group: bem(BLOCKS.TOOLBAR, 'nav-buttons'),
			btn: bem(BLOCKS.TOOLBAR, 'btn'),
			btnIcon: bem(BLOCKS.TOOLBAR, 'btn', 'icon'),
		},

		/** 视图选择器 */
		viewSelector: {
			group: bem(BLOCKS.TOOLBAR, 'view-selector'),
		},

		/** 6视图按钮组 */
		viewSelectorGroup: {
			group: bem(BLOCKS.TOOLBAR, 'view-selector-group'),
			iconOnly: bem(BLOCKS.TOOLBAR, 'view-selector-group', 'icon-only'),
			btn: bem(BLOCKS.TOOLBAR, 'view-selector-btn'),
			btnActive: bem(BLOCKS.TOOLBAR, 'view-selector-btn', 'active'),
			icon: bem(BLOCKS.TOOLBAR, 'view-selector-icon'),
			label: bem(BLOCKS.TOOLBAR, 'view-selector-label'),
		},

		/** 通用按钮组 */
		buttonGroup: {
			group: bem(BLOCKS.TOOLBAR, 'button-group'),
			horizontal: bem(BLOCKS.TOOLBAR, 'button-group', 'horizontal'),
			vertical: bem(BLOCKS.TOOLBAR, 'button-group', 'vertical'),
		},

		/** 输入组 */
		inputGroup: {
			group: bem(BLOCKS.TOOLBAR, 'input-group'),
		},

		/** 模式切换组 */
		modeToggle: {
			group: bem(BLOCKS.TOOLBAR, 'mode-toggle-group'),
			icon: bem(BLOCKS.TOOLBAR, 'mode-icon'),
			label: bem(BLOCKS.TOOLBAR, 'mode-label'),
		},

		/** 日期范围筛选器 */
		dateFilter: {
			group: bem(BLOCKS.TOOLBAR, 'date-filter-group'),
			input: bem(BLOCKS.TOOLBAR, 'date-input'),
			modeBtn: bem(BLOCKS.TOOLBAR, 'date-mode-btn'),
		},

		/** 字段筛选组 */
		fieldFilter: {
			group: bem(BLOCKS.TOOLBAR, 'field-filter-group'),
		},
	},
};


/**
 * 创建任务弹窗类名常量
 */
export const CreateTaskModalClasses = {
	block: bem(BLOCKS.CREATE_TASK_MODAL),

	elements: {
		form: bem(BLOCKS.CREATE_TASK_MODAL, 'form'),
		field: bem(BLOCKS.CREATE_TASK_MODAL, 'field'),
		label: bem(BLOCKS.CREATE_TASK_MODAL, 'label'),
		input: bem(BLOCKS.CREATE_TASK_MODAL, 'input'),
		textarea: bem(BLOCKS.CREATE_TASK_MODAL, 'textarea'),
		tagsContainer: bem(BLOCKS.CREATE_TASK_MODAL, 'tags-container'),
		tagItem: bem(BLOCKS.CREATE_TASK_MODAL, 'tag-item'),
		tagItemSelected: bem(BLOCKS.CREATE_TASK_MODAL, 'tag-item', 'selected'),
		tagInput: bem(BLOCKS.CREATE_TASK_MODAL, 'tag-input'),
		buttons: bem(BLOCKS.CREATE_TASK_MODAL, 'buttons'),
	},
};

/**
 * 创建任务按钮类名常量
 */
export const CreateTaskButtonClasses = {
	block: bem(BLOCKS.CREATE_TASK_BUTTON),
	modifiers: {
		toolbar: bem(BLOCKS.CREATE_TASK_BUTTON, undefined, 'toolbar'),
	},
};

/**
 * 编辑任务弹窗类名常量
 */
export const EditTaskModalClasses = {
	block: bem(BLOCKS.EDIT_TASK_MODAL),

	elements: {
		popup: bem(BLOCKS.EDIT_TASK_MODAL, 'popup'),
		popupBar: bem(BLOCKS.EDIT_TASK_MODAL, 'popup-bar'),
		source: bem(BLOCKS.EDIT_TASK_MODAL, 'source'),
		headline: bem(BLOCKS.EDIT_TASK_MODAL, 'headline'),
		attributes: bem(BLOCKS.EDIT_TASK_MODAL, 'attributes'),
		attribute: bem(BLOCKS.EDIT_TASK_MODAL, 'attribute'),
		schedule: bem(BLOCKS.EDIT_TASK_MODAL, 'schedule'),
		secondary: bem(BLOCKS.EDIT_TASK_MODAL, 'secondary'),
		limit: bem(BLOCKS.EDIT_TASK_MODAL, 'limit'),
		container: bem(BLOCKS.EDIT_TASK_MODAL, 'container'),
		title: bem(BLOCKS.EDIT_TASK_MODAL, 'title'),
		section: bem(BLOCKS.EDIT_TASK_MODAL, 'section'),
		sectionLabel: bem(BLOCKS.EDIT_TASK_MODAL, 'section-label'),
		sectionHint: bem(BLOCKS.EDIT_TASK_MODAL, 'section-hint'),

		// 任务描述板块
		descContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'desc-container'),
		descTextarea: bem(BLOCKS.EDIT_TASK_MODAL, 'desc-textarea'),

		// 优先级板块
		priorityContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'priority-container'),
		priorityGrid: bem(BLOCKS.EDIT_TASK_MODAL, 'priority-grid'),
		priorityBtn: bem(BLOCKS.EDIT_TASK_MODAL, 'priority-btn'),
		priorityBtnSelected: bem(BLOCKS.EDIT_TASK_MODAL, 'priority-btn', 'selected'),

		// 日期设置板块
		datesContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'dates-container'),
		datesGrid: bem(BLOCKS.EDIT_TASK_MODAL, 'dates-grid'),
		dateItem: bem(BLOCKS.EDIT_TASK_MODAL, 'date-item'),
		dateLabel: bem(BLOCKS.EDIT_TASK_MODAL, 'date-label'),
		dateInputContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'date-input-container'),
			dateAddTime: bem(BLOCKS.EDIT_TASK_MODAL, 'date-add-time'),

		// 标签选择器板块
		tagsSection: bem(BLOCKS.EDIT_TASK_MODAL, 'tags-section'),

		// 周期设置板块
		repeatSection: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-section'),
		repeatLabel: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-label'),
		repeatHint: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-hint'),
		repeatGrid: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-grid'),
		repeatRow: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-row'),
		repeatFreqSelect: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-freq-select'),
		repeatIntervalInput: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-interval'),
		repeatDaysContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-days-container'),
		repeatDayCheckbox: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-day-checkbox'),
		repeatDayLabel: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-day-label'),
		repeatMonthContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-month-container'),
		repeatMonthSelect: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-month-select'),
		repeatWhenDoneContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-when-done-container'),
		repeatWhenDoneToggle: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-when-done-toggle'),
		repeatClearBtn: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-clear-btn'),
		repeatErrorMsg: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-error-msg'),
		repeatManualInput: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-manual-input'),
		repeatRulesHint: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-rules-hint'),
		repeatRulesHintTitle: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-rules-hint-title'),
		repeatRulesHintList: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-rules-hint-list'),
		repeatWhenDoneHint: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-when-done-hint'),

		// 预设按钮
		repeatPresetContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-preset-container'),
		repeatPresetBtn: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-preset-btn'),
		repeatPresetBtnActive: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-preset-btn', 'active'),

		// 自定义设置
		repeatCustomSection: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-custom-section'),
		repeatCustomRow: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-custom-row'),
		repeatCustomInterval: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-custom-interval'),
		repeatCustomUnit: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-custom-unit'),

		// 预览摘要
		repeatPreview: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-preview'),
		repeatPreviewText: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-preview-text'),

		// 高级选项
		repeatAdvancedSection: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-advanced-section'),
		repeatAdvancedHeader: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-advanced-header'),
		repeatAdvancedContent: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-advanced-content'),
		repeatWeekdayQuickBtn: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-weekday-quick-btn'),
		repeatMonthDateOption: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-month-date-option'),
		repeatMonthDateRadio: bem(BLOCKS.EDIT_TASK_MODAL, 'repeat-month-date-radio'),

		// 按钮
		buttons: bem(BLOCKS.EDIT_TASK_MODAL, 'buttons'),

		// 滚动容器
		scrollContainer: bem(BLOCKS.EDIT_TASK_MODAL, 'scroll-container'),
	},
};

/**
 * 年视图类名常量
 */
export const YearViewClasses = {
	block: bem(BLOCKS.YEAR_VIEW),

	/** Elements */
	elements: {
		months: bem(BLOCKS.YEAR_VIEW, 'months'),
		monthCard: bem(BLOCKS.YEAR_VIEW, 'month-card'),
		monthHeader: bem(BLOCKS.YEAR_VIEW, 'month-header'),
		weekdays: bem(BLOCKS.YEAR_VIEW, 'weekdays'),
		weekday: bem(BLOCKS.YEAR_VIEW, 'weekday'),
		daysGrid: bem(BLOCKS.YEAR_VIEW, 'days-grid'),
		day: bem(BLOCKS.YEAR_VIEW, 'day'),
		dayNumber: bem(BLOCKS.YEAR_VIEW, 'day-number'),
		lunarText: bem(BLOCKS.YEAR_VIEW, 'lunar-text'),
		taskCount: bem(BLOCKS.YEAR_VIEW, 'task-count'),
	},

	/** Modifiers */
	modifiers: {
		showLunar: bem(BLOCKS.YEAR_VIEW, undefined, 'show-lunar'),
		monthCardShowLunar: bem(BLOCKS.YEAR_VIEW, 'month-card', 'show-lunar'),
	},
};

/**
 * 月视图类名常量
 */
export const MonthPanelClasses = {
	block: bem(BLOCKS.MONTH_PANEL),
	bar: bem(BLOCKS.MONTH_PANEL, 'bar'),
	scroll: bem(BLOCKS.MONTH_PANEL, 'scroll'),
};

export const MonthViewClasses = {
	block: bem(BLOCKS.MONTH_VIEW),

	/** Elements */
	elements: {
		weekdays: bem(BLOCKS.MONTH_VIEW, 'weekdays'),
		weekday: bem(BLOCKS.MONTH_VIEW, 'weekday'),
		weeks: bem(BLOCKS.MONTH_VIEW, 'weeks'),
		weekRow: bem(BLOCKS.MONTH_VIEW, 'week-row'),
		weekNumber: bem(BLOCKS.MONTH_VIEW, 'week-number'),
		weekDays: bem(BLOCKS.MONTH_VIEW, 'week-days'),
		dayCell: bem(BLOCKS.MONTH_VIEW, 'day-cell'),
		dayHeader: bem(BLOCKS.MONTH_VIEW, 'day-header'),
		dayHeaderSeparator: bem(BLOCKS.MONTH_VIEW, 'day-header-separator'),
		dayNumber: bem(BLOCKS.MONTH_VIEW, 'day-number'),
		lunarText: bem(BLOCKS.MONTH_VIEW, 'lunar-text'),
		tasks: bem(BLOCKS.MONTH_VIEW, 'tasks'),
		slot: bem(BLOCKS.MONTH_VIEW, 'slot'),
		taskItem: bem(BLOCKS.MONTH_VIEW, 'task-item'),
		taskMore: bem(BLOCKS.MONTH_VIEW, 'task-more'),
		// 跨日横跨条带
		spanStrip: bem(BLOCKS.MONTH_VIEW, 'span-strip'),
		spanBar: bem(BLOCKS.MONTH_VIEW, 'span-bar'),
		spanBarTime: bem(BLOCKS.MONTH_VIEW, 'span-bar-time'),
	},

	/** Modifiers */
	modifiers: {
		outsideMonth: bem(BLOCKS.MONTH_VIEW, 'day-cell', 'outside-month'),
		today: bem(BLOCKS.MONTH_VIEW, 'day-cell', 'today'),
		festival: bem(BLOCKS.MONTH_VIEW, 'lunar-text', 'festival'),
		festivalSolar: bem(BLOCKS.MONTH_VIEW, 'lunar-text', 'festival-solar'),
		festivalLunar: bem(BLOCKS.MONTH_VIEW, 'lunar-text', 'festival-lunar'),
		festivalSolarTerm: bem(BLOCKS.MONTH_VIEW, 'lunar-text', 'festival-solar-term'),
		spanBarContinuesBefore: bem(BLOCKS.MONTH_VIEW, 'span-bar', 'continues-before'),
		spanBarContinuesAfter: bem(BLOCKS.MONTH_VIEW, 'span-bar', 'continues-after'),
		spanBarStacked: bem(BLOCKS.MONTH_VIEW, 'span-bar', 'stacked'),
		weekdayEmpty: bem(BLOCKS.MONTH_VIEW, 'weekday', 'empty'),
	},
};

/**
 * 周视图类名常量（连续时间画布，仅时间线模式）
 */
export const WeekViewClasses = {
	block: bem(BLOCKS.WEEK_VIEW),

	/** Elements */
	elements: {
		grid: bem(BLOCKS.WEEK_VIEW, 'grid'),
		headerCell: bem(BLOCKS.WEEK_VIEW, 'header-cell'),
		headerSpacer: bem(BLOCKS.WEEK_VIEW, 'header-spacer'),
		dayName: bem(BLOCKS.WEEK_VIEW, 'day-name'),
		dayNumber: bem(BLOCKS.WEEK_VIEW, 'day-number'),
		lunarText: bem(BLOCKS.WEEK_VIEW, 'lunar-text'),
		tasksGrid: bem(BLOCKS.WEEK_VIEW, 'tasks-grid'),
		// 时间画布
		timeGutterSlot: bem(BLOCKS.WEEK_VIEW, 'time-gutter-slot'),
		timeGutterLabel: bem(BLOCKS.WEEK_VIEW, 'time-gutter-label'),
		dayCol: bem(BLOCKS.WEEK_VIEW, 'day-col'),
		// 时间块
		timeBlock: bem(BLOCKS.WEEK_VIEW, 'time-block'),
		timeBlockTime: bem(BLOCKS.WEEK_VIEW, 'time-block-time'),
		timeBlockArrow: bem(BLOCKS.WEEK_VIEW, 'time-block-arrow'),
		handle: bem(BLOCKS.WEEK_VIEW, 'handle'),
		// 空白创建 ghost
		ghost: bem(BLOCKS.WEEK_VIEW, 'ghost'),
		ghostLabel: bem(BLOCKS.WEEK_VIEW, 'ghost-label'),
		ghostPlus: bem(BLOCKS.WEEK_VIEW, 'ghost-plus'),
		// 拖放指示线 / 落点预览块 / resize 时间气泡
		dropLine: bem(BLOCKS.WEEK_VIEW, 'drop-line'),
		dropPreview: bem(BLOCKS.WEEK_VIEW, 'drop-preview'),
		resizeTip: bem(BLOCKS.WEEK_VIEW, 'resize-tip'),
		// 全天行
		alldayGutter: bem(BLOCKS.WEEK_VIEW, 'allday-gutter'),
		alldayRow: bem(BLOCKS.WEEK_VIEW, 'allday-row'),
		alldayCell: bem(BLOCKS.WEEK_VIEW, 'allday-cell'),
		alldayBar: bem(BLOCKS.WEEK_VIEW, 'allday-bar'),
		alldayBarTime: bem(BLOCKS.WEEK_VIEW, 'allday-bar-time'),
		alldayMore: bem(BLOCKS.WEEK_VIEW, 'allday-more'),
		currentTimeLine: bem(BLOCKS.WEEK_VIEW, 'timeline-current-time'),
	},

	/** Modifiers */
	modifiers: {
		today: bem(BLOCKS.WEEK_VIEW, 'header-cell', 'today'),
		dayColToday: bem(BLOCKS.WEEK_VIEW, 'day-col', 'today'),
		dayColDragOver: bem(BLOCKS.WEEK_VIEW, 'day-col', 'drag-over'),
		timeBlockContinuesBefore: bem(BLOCKS.WEEK_VIEW, 'time-block', 'continues-before'),
		timeBlockContinuesAfter: bem(BLOCKS.WEEK_VIEW, 'time-block', 'continues-after'),
		timeBlockStacked: bem(BLOCKS.WEEK_VIEW, 'time-block', 'stacked'),
		handleTop: bem(BLOCKS.WEEK_VIEW, 'handle', 'top'),
		handleBottom: bem(BLOCKS.WEEK_VIEW, 'handle', 'bottom'),
		ghostDragging: bem(BLOCKS.WEEK_VIEW, 'ghost', 'dragging'),
		alldayCellToday: bem(BLOCKS.WEEK_VIEW, 'allday-cell', 'today'),
		alldayCellDragOver: bem(BLOCKS.WEEK_VIEW, 'allday-cell', 'drag-over'),
		alldayBarContinuesBefore: bem(BLOCKS.WEEK_VIEW, 'allday-bar', 'continues-before'),
		alldayBarContinuesAfter: bem(BLOCKS.WEEK_VIEW, 'allday-bar', 'continues-after'),
		alldayBarStacked: bem(BLOCKS.WEEK_VIEW, 'allday-bar', 'stacked'),
	},
};

/**
 * 任务视图类名常量
 */
/**
 * 单日连续时间画布类名常量（日视图任务区与侧栏每日时间线共用组件）
 */
export const DayCanvasClasses = {
	block: bem(BLOCKS.DAY_CANVAS),

	/** Elements */
	elements: {
		body: bem(BLOCKS.DAY_CANVAS, 'body'),
		gutter: bem(BLOCKS.DAY_CANVAS, 'gutter'),
		timeLabel: bem(BLOCKS.DAY_CANVAS, 'time-label'),
		canvas: bem(BLOCKS.DAY_CANVAS, 'canvas'),
		block: bem(BLOCKS.DAY_CANVAS, 'block'),
		blockTime: bem(BLOCKS.DAY_CANVAS, 'block-time'),
		handle: bem(BLOCKS.DAY_CANVAS, 'handle'),
		ghost: bem(BLOCKS.DAY_CANVAS, 'ghost'),
		ghostLabel: bem(BLOCKS.DAY_CANVAS, 'ghost-label'),
		ghostPlus: bem(BLOCKS.DAY_CANVAS, 'ghost-plus'),
		dropLine: bem(BLOCKS.DAY_CANVAS, 'drop-line'),
		dropPreview: bem(BLOCKS.DAY_CANVAS, 'drop-preview'),
		currentTime: bem(BLOCKS.DAY_CANVAS, 'current-time'),
	},

	/** Modifiers */
	modifiers: {
		canvasDragOver: bem(BLOCKS.DAY_CANVAS, 'canvas', 'drag-over'),
		blockContinuesBefore: bem(BLOCKS.DAY_CANVAS, 'block', 'continues-before'),
		blockContinuesAfter: bem(BLOCKS.DAY_CANVAS, 'block', 'continues-after'),
		blockStacked: bem(BLOCKS.DAY_CANVAS, 'block', 'stacked'),
		handleTop: bem(BLOCKS.DAY_CANVAS, 'handle', 'top'),
		handleBottom: bem(BLOCKS.DAY_CANVAS, 'handle', 'bottom'),
		ghostDragging: bem(BLOCKS.DAY_CANVAS, 'ghost', 'dragging'),
	},
};

export const TaskViewClasses = {
	block: bem(BLOCKS.TASK_VIEW),

	elements: {
		empty: 'gantt-task-empty',
		/** 任务行（序号 + 卡片） */
		row: bem(BLOCKS.TASK_VIEW, 'row'),
		/** 左侧序号 */
		index: bem(BLOCKS.TASK_VIEW, 'index'),
	},
};

/**
 * 侧边栏视图类名常量
 */
export const SidebarClasses = {
	block: bem(BLOCKS.SIDEBAR),

	/** Elements */
	elements: {
		tabBar: bem(BLOCKS.SIDEBAR, 'tab-bar'),
		tabBtn: bem(BLOCKS.SIDEBAR, 'tab-btn'),
		tabBtnActive: bem(BLOCKS.SIDEBAR, 'tab-btn', 'active'),
		content: bem(BLOCKS.SIDEBAR, 'content'),
		// 任务列表
		searchInput: bem(BLOCKS.SIDEBAR, 'search-input'),
		filterBar: bem(BLOCKS.SIDEBAR, 'filter-bar'),
		taskList: bem(BLOCKS.SIDEBAR, 'task-list'),
		taskItem: bem(BLOCKS.SIDEBAR, 'task-item'),
		emptyState: bem(BLOCKS.SIDEBAR, 'empty-state'),
		// 每日时间线（连续画布，与周视图同语义）
		timelineHeader: bem(BLOCKS.SIDEBAR, 'timeline-header'),
		timelineTitle: bem(BLOCKS.SIDEBAR, 'timeline-title'),
		timelineNav: bem(BLOCKS.SIDEBAR, 'timeline-nav'),
		timelineTodayBtn: bem(BLOCKS.SIDEBAR, 'timeline-today-btn'),
		timelineAllDay: bem(BLOCKS.SIDEBAR, 'timeline-allday'),
		timelineAllDayLabel: bem(BLOCKS.SIDEBAR, 'timeline-allday-label'),
		timelineAllDayTasks: bem(BLOCKS.SIDEBAR, 'timeline-allday-tasks'),
		timelineAllDayItem: bem(BLOCKS.SIDEBAR, 'timeline-allday-item'),
		timelineAllDayTime: bem(BLOCKS.SIDEBAR, 'timeline-allday-time'),
		// 下拉菜单
		dropdown: 'sidebar-dropdown',
		dropdownItem: 'sidebar-dropdown-item',
	},

	/** Modifiers */
	modifiers: {
		taskListTab: bem(BLOCKS.SIDEBAR, undefined, 'task-list'),
		timelineTab: bem(BLOCKS.SIDEBAR, undefined, 'timeline'),
		// 每日时间线连续画布
	},
};

/**
 * 设置页卡片元素开关类名常量
 */
export const SettingsCardChipClasses = {
	block: bem(BLOCKS.SETTINGS_CARD_CHIP),

	elements: {
		chipRow: bem(BLOCKS.SETTINGS_CARD_CHIP, 'chip-row'),
		chip: bem(BLOCKS.SETTINGS_CARD_CHIP, 'chip'),
	},

	modifiers: {
		chipActive: bem(BLOCKS.SETTINGS_CARD_CHIP, 'chip', 'active'),
	},
};

/**
 * 设置页任务状态卡片类名常量
 */
export const SettingsStatusCardClasses = {
	block: bem(BLOCKS.SETTINGS_STATUS_CARD),

	elements: {
		grid: bem(BLOCKS.SETTINGS_STATUS_CARD, 'grid'),
		card: bem(BLOCKS.SETTINGS_STATUS_CARD, 'card'),
		header: bem(BLOCKS.SETTINGS_STATUS_CARD, 'header'),
		dot: bem(BLOCKS.SETTINGS_STATUS_CARD, 'dot'),
		key: bem(BLOCKS.SETTINGS_STATUS_CARD, 'key'),
		deleteBtn: bem(BLOCKS.SETTINGS_STATUS_CARD, 'delete-btn'),
		editBtn: bem(BLOCKS.SETTINGS_STATUS_CARD, 'edit-btn'),
		btnGroup: bem(BLOCKS.SETTINGS_STATUS_CARD, 'btn-group'),
		body: bem(BLOCKS.SETTINGS_STATUS_CARD, 'body'),
		themeSection: bem(BLOCKS.SETTINGS_STATUS_CARD, 'theme-section'),
		themeLabel: bem(BLOCKS.SETTINGS_STATUS_CARD, 'theme-label'),
		divider: bem(BLOCKS.SETTINGS_STATUS_CARD, 'divider'),
		colorRow: bem(BLOCKS.SETTINGS_STATUS_CARD, 'color-row'),
		colorField: bem(BLOCKS.SETTINGS_STATUS_CARD, 'color-field'),
		colorLabel: bem(BLOCKS.SETTINGS_STATUS_CARD, 'color-label'),
		colorLabelText: bem(BLOCKS.SETTINGS_STATUS_CARD, 'color-label-text'),
		swatchWrapper: bem(BLOCKS.SETTINGS_STATUS_CARD, 'swatch-wrapper'),
		hiddenInput: bem(BLOCKS.SETTINGS_STATUS_CARD, 'hidden-input'),
		swatch: bem(BLOCKS.SETTINGS_STATUS_CARD, 'swatch'),
		macaron: bem(BLOCKS.SETTINGS_STATUS_CARD, 'macaron-grid'),
		macaronSwatch: bem(BLOCKS.SETTINGS_STATUS_CARD, 'macaron-swatch'),
	},
};

/**
 * 获取带修饰符的完整类名
 * @param baseClass 基础类名
 * @param modifiers 修饰符列表
 * @returns 空格分隔的类名字符串
 */
export function withModifiers(baseClass: string, ...modifiers: (string | undefined)[]): string {
	const classes = [baseClass];
	for (const mod of modifiers) {
		if (mod) {
			classes.push(mod);
		}
	}
	return classes.join(' ');
}

/**
 * 设置页添加状态弹窗类名常量
 */
export const SettingsStatusModalClasses = {
	block: bem(BLOCKS.SETTINGS_STATUS_MODAL),

	elements: {
		title: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'title'),
		field: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'field'),
		label: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'label'),
		input: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'input'),
		textarea: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'textarea'),
		hint: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'hint'),
		error: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'error'),
		themeSection: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'theme-section'),
		themeHeader: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'theme-header'),
		colorRow: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'color-row'),
		colorField: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'color-field'),
		colorLabel: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'color-label'),
		swatchWrapper: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'swatch-wrapper'),
		hiddenInput: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'hidden-input'),
		swatch: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'swatch'),
		footer: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'footer'),
		btn: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'btn'),
	},

	modifiers: {
		btnPrimary: bem(BLOCKS.SETTINGS_STATUS_MODAL, 'btn', 'primary'),
	},
};

/**
 * 设置页热力图色卡选择器类名常量
 */
export const SettingsHeatmapChipClasses = {
	block: bem(BLOCKS.SETTINGS_HEATMAP_CHIP),

	elements: {
		row: bem(BLOCKS.SETTINGS_HEATMAP_CHIP, 'row'),
		chip: bem(BLOCKS.SETTINGS_HEATMAP_CHIP, 'chip'),
		preview: bem(BLOCKS.SETTINGS_HEATMAP_CHIP, 'preview'),
		label: bem(BLOCKS.SETTINGS_HEATMAP_CHIP, 'label'),
	},

	modifiers: {
		active: bem(BLOCKS.SETTINGS_HEATMAP_CHIP, 'chip', 'active'),
	},
};

/**
 * 同步结果弹窗类名常量
 */
export const SyncResultModalClasses = {
	block: bem(BLOCKS.SYNC_RESULT_MODAL),

	elements: {
		summary: bem(BLOCKS.SYNC_RESULT_MODAL, 'summary'),
		summaryItem: bem(BLOCKS.SYNC_RESULT_MODAL, 'summary-item'),
		detailList: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-list'),
		detailItem: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-item'),
		detailIcon: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-icon'),
		detailLabel: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-label'),
		detailDesc: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-desc'),
		detailError: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-error'),
		footer: bem(BLOCKS.SYNC_RESULT_MODAL, 'footer'),
		footerButton: bem(BLOCKS.SYNC_RESULT_MODAL, 'footer-button'),
	},

	modifiers: {
		success: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-item', 'success'),
		failed: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-item', 'failed'),
		push: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-item', 'push'),
		pull: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-item', 'pull'),
		summaryMuted: bem(BLOCKS.SYNC_RESULT_MODAL, 'summary', 'muted'),
		detailLabelConflict: bem(BLOCKS.SYNC_RESULT_MODAL, 'detail-label', 'conflict'),
	},
};

/**
 * 标签选择器类名常量
 */
export const TagSelectorClasses = {
	block: bem(BLOCKS.TAG_SELECTOR),

	elements: {
		recommendedSection: bem(BLOCKS.TAG_SELECTOR, 'recommended-section'),
		selectedSection: bem(BLOCKS.TAG_SELECTOR, 'selected-section'),
		label: bem(BLOCKS.TAG_SELECTOR, 'label'),
		/** 搜索/创建合一输入框 */
		searchInput: bem(BLOCKS.TAG_SELECTOR, 'search-input'),
		/** 流式胶囊容器（flex-wrap 铺满行宽） */
		pills: bem(BLOCKS.TAG_SELECTOR, 'pills'),
		pill: bem(BLOCKS.TAG_SELECTOR, 'pill'),
		pillCount: bem(BLOCKS.TAG_SELECTOR, 'pill-count'),
	},

	modifiers: {
		pillSelected: bem(BLOCKS.TAG_SELECTOR, 'pill', 'selected'),
	},
};

/**
 * 父任务选择器类名常量（搜索 + 结果列表，参照 TagSelector）
 */
export const ParentSelectorClasses = {
	block: bem(BLOCKS.PARENT_SELECTOR),

	elements: {
		searchInput: bem(BLOCKS.PARENT_SELECTOR, 'search-input'),
		list: bem(BLOCKS.PARENT_SELECTOR, 'list'),
		item: bem(BLOCKS.PARENT_SELECTOR, 'item'),
		itemTitle: bem(BLOCKS.PARENT_SELECTOR, 'item-title'),
		itemMeta: bem(BLOCKS.PARENT_SELECTOR, 'item-meta'),
		empty: bem(BLOCKS.PARENT_SELECTOR, 'empty'),
		current: bem(BLOCKS.PARENT_SELECTOR, 'current'),
		currentLabel: bem(BLOCKS.PARENT_SELECTOR, 'current-label'),
		clearButton: bem(BLOCKS.PARENT_SELECTOR, 'clear'),
	},

	modifiers: {
		itemSelected: bem(BLOCKS.PARENT_SELECTOR, 'item', 'selected'),
	},
};

/**
 * 日期时间选择器类名常量（Linear 风格：触发按钮 + 日历弹层）
 */
export const DateTimePickerClasses = {
	block: bem(BLOCKS.DATE_TIME_PICKER),

	elements: {
		trigger: bem(BLOCKS.DATE_TIME_PICKER, 'trigger'),
		input: bem(BLOCKS.DATE_TIME_PICKER, 'input'),
		triggerIcon: bem(BLOCKS.DATE_TIME_PICKER, 'trigger-icon'),
		triggerClear: bem(BLOCKS.DATE_TIME_PICKER, 'trigger-clear'),
		popover: bem(BLOCKS.DATE_TIME_PICKER, 'popover'),
		body: bem(BLOCKS.DATE_TIME_PICKER, 'body'),
		calendar: bem(BLOCKS.DATE_TIME_PICKER, 'calendar'),
		header: bem(BLOCKS.DATE_TIME_PICKER, 'header'),
		monthLabel: bem(BLOCKS.DATE_TIME_PICKER, 'month-label'),
		navButton: bem(BLOCKS.DATE_TIME_PICKER, 'nav-button'),
		weekdays: bem(BLOCKS.DATE_TIME_PICKER, 'weekdays'),
		weekday: bem(BLOCKS.DATE_TIME_PICKER, 'weekday'),
		dayGrid: bem(BLOCKS.DATE_TIME_PICKER, 'day-grid'),
		dayCell: bem(BLOCKS.DATE_TIME_PICKER, 'day-cell'),
		tabs: bem(BLOCKS.DATE_TIME_PICKER, 'tabs'),
		shortcuts: bem(BLOCKS.DATE_TIME_PICKER, 'shortcuts'),
		dial: bem(BLOCKS.DATE_TIME_PICKER, 'dial'),
		quickTimes: bem(BLOCKS.DATE_TIME_PICKER, 'quick-times'),
		timePanel: bem(BLOCKS.DATE_TIME_PICKER, 'time-panel'),
		timeColumn: bem(BLOCKS.DATE_TIME_PICKER, 'time-column'),
		timeCell: bem(BLOCKS.DATE_TIME_PICKER, 'time-cell'),
		footer: bem(BLOCKS.DATE_TIME_PICKER, 'footer'),
		nowButton: bem(BLOCKS.DATE_TIME_PICKER, 'now-button'),
		okButton: bem(BLOCKS.DATE_TIME_PICKER, 'ok-button'),
	},

	modifiers: {
		daySelected: bem(BLOCKS.DATE_TIME_PICKER, 'day-cell', 'selected'),
		dayToday: bem(BLOCKS.DATE_TIME_PICKER, 'day-cell', 'today'),
		dayOtherMonth: bem(BLOCKS.DATE_TIME_PICKER, 'day-cell', 'other-month'),
		timeCellSelected: bem(BLOCKS.DATE_TIME_PICKER, 'time-cell', 'selected'),
	},
};

/**
 * 设置页类名常量
 */
export const SettingsClasses = {
	block: bem(BLOCKS.SETTINGS),

	elements: {
		tabNav: bem(BLOCKS.SETTINGS, 'tab-nav'),
		tabButton: bem(BLOCKS.SETTINGS, 'tab-button'),
		tabContent: bem(BLOCKS.SETTINGS, 'tab-content'),
		sectionHidden: bem(BLOCKS.SETTINGS, 'section-hidden'),
		syncTargetInput: bem(BLOCKS.SETTINGS, 'sync-target-input'),
	},
};

/**
 * 同步设置类名常量
 */
export const SyncHintClasses = {
	block: bem(BLOCKS.SYNC_HINT),

	modifiers: {
		warning: bem(BLOCKS.SYNC_HINT, undefined, 'warning'),
		success: bem(BLOCKS.SYNC_HINT, undefined, 'success'),
	},

	elements: {
		listName: bem(BLOCKS.SYNC_HINT, 'list-name'),
	},
};

export const SyncTasklistClasses = {
	block: bem(BLOCKS.SYNC_TASKLIST),

	elements: {
		header: bem(BLOCKS.SYNC_TASKLIST, 'header'),
		grid: bem(BLOCKS.SYNC_TASKLIST, 'grid'),
		card: bem(BLOCKS.SYNC_TASKLIST, 'card'),
		cardSelected: bem(BLOCKS.SYNC_TASKLIST, 'card', 'selected'),
		cardName: bem(BLOCKS.SYNC_TASKLIST, 'card-name'),
		cardGuid: bem(BLOCKS.SYNC_TASKLIST, 'card-guid'),
		cardMeta: bem(BLOCKS.SYNC_TASKLIST, 'card-meta'),
		cardActions: bem(BLOCKS.SYNC_TASKLIST, 'card-actions'),
	},
};

/**
 * camelCase 转 kebab-case
 * gridColumn → grid-column, backgroundColor → background-color
 */
function toKebabCase(str: string): string {
	return str.replace(/([A-Z])/g, '-$1').toLowerCase();
}

/**
 * 批量设置 CSS 属性（动态样式）
 *
 * 用于需要运行时计算值的场景。静态样式应优先使用 CSS 类。
 * 支持 camelCase 和 kebab-case 属性名，自动转换为 kebab-case。
 *
 * @param el 目标元素
 * @param props CSS 属性键值对（camelCase 或 kebab-case 均可）
 *
 * @example
 * setCssProps(el, { display: 'flex', alignItems: 'center', '--task-color': color });
 */
export function setCssProps(el: HTMLElement, props: Record<string, string | number>): void {
	for (const [key, value] of Object.entries(props)) {
		el.style.setProperty(toKebabCase(key), String(value));
	}
}


export const TreeClasses = {
	entry: bem(BLOCKS.TREE_ENTRY),
	/** 行首固定列（任务视图序号），不参与缩进 */
	leading: bem(BLOCKS.TREE_LEADING),
	/** 缩进容器：按深度留白，内含箭头槽位与正文 */
	content: bem(BLOCKS.TREE_CONTENT),
	/** 手机紧凑树：取消深度缩进、树线与左侧箭头槽位，箭头交给任务行尾操作区 */
	mobileCompact: bem(BLOCKS.TREE_MOBILE, undefined, 'compact'),
	compactContext: bem(BLOCKS.TREE_MOBILE, 'compact-context'),
	/** 树状父子连接线；当前行及仍有后续兄弟的祖先各占一列 */
	line: bem(BLOCKS.TREE_LINE),
	arrow: bem(BLOCKS.TREE_ARROW),
	slot: bem(BLOCKS.TREE_SLOT),
	body: bem(BLOCKS.TREE_BODY),
	context: bem(BLOCKS.TREE_CONTEXT),
	contextRow: bem(BLOCKS.TREE_CONTEXT_ROW),
	status: bem(BLOCKS.TREE_STATUS),
	warning: bem(BLOCKS.TREE_CONTEXT_ROW, 'warning'),
	reveal: bem(BLOCKS.TREE_CONTEXT_ROW, 'reveal'),
	actions: bem(BLOCKS.TREE_ACTIONS),
	controls: bem(BLOCKS.TREE_CONTROLS),
	scroll: bem(BLOCKS.TREE_SCROLL),
	task: bem(BLOCKS.TREE_TASK),
	mobile: bem(BLOCKS.TREE_MOBILE),
	sidebar: bem(BLOCKS.TREE_SIDEBAR),
} as const;
