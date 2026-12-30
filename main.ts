import { watchJournal } from './src/tasks/focusJournal';
import { checkRecovery } from './src/projects/Maintenance';
import type { ProjectRegistry } from './src/projects/registry';
import { membership } from './src/projects/model';
import { Pomodoro } from './src/tasks/pomodoro';
import { notifyTask } from './src/ui/mobile/feedback';
import { refreshTaskPalette } from './src/ui/taskPalette';
import { REVEAL_ICON, REVEAL_SVG } from './src/revealIcon';
import { Plugin, Platform, addIcon, removeIcon, setIcon } from 'obsidian';
import { GCMainView, GC_VIEW_ID } from './src/GCMainView';
import { GCSidebarView, GC_SIDEBAR_VIEW_ID } from './src/GCSidebarView';
import { GanttCalendarSettingTab } from './src/settings';
import type { GanttCalendarSettings } from './src/settings/types';
import { TaskStore } from './src/TaskStore';
import { registerAllCommands } from './src/commands/commandsIndex';
import { TooltipManager } from './src/utils/tooltipManager';
import { Logger } from './src/utils/logger';
import { setTimezoneOffset } from './src/dateUtils/timezone';
import { i18n, initializeI18n, setLanguage, isChineseLanguage } from './src/i18n/i18n';
import { refreshPresetStatusNames } from './src/tasks/taskStatus';

import { SettingsManager } from './src/managers/SettingsManager';
import { ThemeManager } from './src/managers/ThemeManager';
import { ViewManager, activateSidebarView } from './src/managers/ViewManager';
import { SyncManagerBridge } from './src/managers/SyncManagerBridge';
import { DailyNoteIndex } from './src/utils/dailyNoteSettingsBridge';
import { initModalHost, destroyModalHost } from './src/ui/modals/modalHost';
import { useCalendarStore } from './src/ui/store/calendarStore';
import { wireDayExecutionSlots } from './src/ui/views/dayExecutionWiring';
import { createDayExecutionFocusController, type DayExecutionFocusController } from './src/ui/views/DayExecutionFocus';
import { bindCompletionSettlement } from './src/tasks/completionSettlement';
import { StatusBarPresenter } from './src/statusBar/statusBarPresenter';

/** 视图筛选变更写回 data.json 的防抖间隔（点击级频率，无需即时时效） */
const VIEW_FILTERS_SAVE_DEBOUNCE_MS = 800;

export default class GanttCalendarPlugin extends Plugin {
	settings: GanttCalendarSettings;
	taskCache: TaskStore;
	pomodoro: Pomodoro;
	private stopJournal?: () => void;
	/** 日视图执行面板子票区块的统一退订句柄，onunload 时调用 */
	private unwireDayExecution?: () => void;
	/** TSK-222 专注控制器：把专注服务会话关联到任务；onunload 释放订阅（不停会话） */
	private dayExecutionFocus?: DayExecutionFocusController;
	/** 共享完成入口的结算绑定退订句柄，onunload 时解绑 */
	private unbindCompletionSettlement?: () => void;
	updateFocusJournal(){
		this.stopJournal?.();
		this.stopJournal = undefined;
		if (this.settings.focusJournal === false) return;
		const failed = () => notifyTask(i18n.t('home.journalError'));
		try {
			this.stopJournal = watchJournal(this.app, this.pomodoro, failed, this.settings.focusJournalPath);
		} catch { failed(); }
	}
	projects: ProjectRegistry;
	/** taskCache 初始化延迟句柄，onunload 时取消 */
	private initTimeout: number | null = null;
	/** store 订阅退订句柄，onunload 时取消 */
	private viewFiltersUnsubscribe: (() => void) | null = null;
	/** 视图筛选写回防抖句柄，onunload 时冲刷 */
	private viewFiltersSaveTimer: number | null = null;
	private preferencesDirty = false;
	dailyNoteIndex: DailyNoteIndex;

	private settingsManager: SettingsManager;
	private themeManager: ThemeManager;
	private viewManager: ViewManager;
	private syncManagerBridge: SyncManagerBridge;
	private syncLifetime = new AbortController();

	get taskSyncSignal(): AbortSignal {
		return this.syncLifetime.signal;
	}

	async setTaskSyncEnabled(enabled: boolean): Promise<void> {
		this.settings.taskSyncEnabled = enabled;
		this.syncLifetime.abort();
		this.syncLifetime = new AbortController();
		this.clearSyncStatus();
		this.syncManagerBridge.initialize(this.settings.syncConfiguration);
		await this.settingsManager.saveSettings(this.settings);
	}

	// 状态栏：独立的图标和文字元素，互不覆盖
	private statusBarItemEl: HTMLElement;
	private statusBarIcon: HTMLElement;
	private statusBarText: HTMLElement;
	private statusBarPresenter: StatusBarPresenter | null = null;
	private syncStatusText = '';
	private lastSyncTime = '';

	async onload() {
		useCalendarStore.setState({homeFilters:undefined});
		await initializeI18n();

		this.settingsManager = new SettingsManager(this);
		this.settings = await this.settingsManager.loadSettings();

		// 视图筛选偏好：从 data.json 水合进 store（先水合后订阅，
		// 避免水合触发的首次 set 被当成变更写回）；
		// 后续筛选变更经订阅防抖写回 data.json
		useCalendarStore.getState().hydrateViewFilters(this.settings.viewFilters);
		useCalendarStore.setState({ listPrefs: this.settings.listPrefs ?? {} });
		useCalendarStore.getState().hydrateGanttCollapsed(this.settings.ganttCollapsedTids);
		useCalendarStore.getState().setGanttColumnWidth(this.settings.ganttColumnWidth);
		this.viewFiltersUnsubscribe = useCalendarStore.subscribe((state, prev) => {
			if (state.listPrefs !== prev.listPrefs || state.viewFilters !== prev.viewFilters || state.ganttCollapsedTids !== prev.ganttCollapsedTids || state.ganttColumnWidth !== prev.ganttColumnWidth) {
				this.settings.ganttColumnWidth = state.ganttColumnWidth;
				this.settings.listPrefs = state.listPrefs;
				this.settings.viewFilters = state.viewFilters;
				this.settings.ganttCollapsedTids = state.ganttCollapsedTids;
				this.preferencesDirty = true;
				this.scheduleViewFiltersSave();
			}
			if (state.hierarchy !== prev.hierarchy && this.settings.enableTaskHierarchy &&
				this.taskCache?.getStatus().initialized) {
				state.pruneGanttCollapsed();
			}
		});

		// 应用用户设置的语言（覆盖系统检测）
		if (this.settings.language && this.settings.language !== 'system') {
			setLanguage(this.settings.language);
		}
		// 刷新预设状态名称以匹配当前语言
		refreshPresetStatusNames(this.settings.taskStatuses);
		// 英文模式下自动关闭农历显示
		this.settings.showLunar = isChineseLanguage();

		Logger.init(this);
		setTimezoneOffset(this.settings.timezoneOffset);
		this.pomodoro = new Pomodoro(this.app, event => {
			notifyTask(i18n.t(event === 'storageError' ? 'home.storageError' : event === 'focus' ? 'home.focusDone' : 'home.breakDone'));
		});

		this.taskCache = new TaskStore(this.app);
		this.scheduleTaskCacheInit();

		this.dailyNoteIndex = new DailyNoteIndex(this.app);
		this.dailyNoteIndex.initialize();

		this.viewManager = new ViewManager(this.app);

		this.themeManager = new ThemeManager();
		this.themeManager.initialize(() => this.viewManager?.refreshAllViews());

		// 日视图执行面板子票区块（TSK-220 当前与下一项、TSK-223 快速随想/日记）经统一接线注册。
		// 注册表是模块级的，这里只接一次；onunload 清理，重复注册按 id 幂等替换。
		// TSK-222：专注控制器由插件持有、注入选择/待处理/专注区块；共享完成入口经模块级回调结算，
		// 因此不必给卡片、甘特、随想、移动端任务行各加一个可选参数。
		this.dayExecutionFocus = createDayExecutionFocusController({
			clock: this.pomodoro,
			// 与 Home 的专注统计同源：关联会话补项目归属，Home 按项目汇总时能对上
			storage: this.app,
			projectIdForTask: (task) => {
				const index = this.projects?.snapshot();
				if (!index) return undefined;
				const id = membership(task, index);
				return id === 'none' || id === ':missing' || id === ':conflict' ? undefined : id;
			},
		});
		this.unbindCompletionSettlement = bindCompletionSettlement(
			(task) => this.dayExecutionFocus?.settleOnCompleted(task),
		);
		this.unwireDayExecution = wireDayExecutionSlots({
			settings: this.settings,
			focus: this.dayExecutionFocus.source,
			focusController: this.dayExecutionFocus,
		});

		addIcon(REVEAL_ICON, REVEAL_SVG);
		this.registerEvent(this.app.workspace.on('active-leaf-change', leaf => TooltipManager.changeLeaf(leaf?.view.containerEl.ownerDocument)));
		this.registerEvent(this.app.workspace.on('window-close', (_, win) => TooltipManager.release(win.document)));
		this.registerView(GC_VIEW_ID, (leaf) => new GCMainView(leaf, this));
		this.registerView(GC_SIDEBAR_VIEW_ID, (leaf) => new GCSidebarView(leaf, this));

		this.registerUIElements();

		registerAllCommands(this);
		this.addCommand({
			id: 'disable-task-snapshot',
			name: 'Disable and clear local task snapshot',
			callback: () => this.taskCache.setSnapshotEnabled(false),
		});
		this.addCommand({
			id: 'enable-task-snapshot',
			name: 'Enable local task snapshot on next scan',
			callback: () => this.taskCache.setSnapshotEnabled(true),
		});

		this.addSettingTab(new GanttCalendarSettingTab(this.app, this));

		this.syncManagerBridge = new SyncManagerBridge(this);
		this.syncManagerBridge.initialize(this.settings.syncConfiguration);

		// 全局 React Modal 宿主（设置面板等非 React 环境也需打开 React 模态框）
		initModalHost(this);

		// 启动时自动打开侧边栏
		this.app.workspace.onLayoutReady(() => {
			this.updateFocusJournal();
			void checkRecovery(this).catch((e:Error)=>notifyTask(e.message));
			void activateSidebarView(this.app);
		});
	}

	onunload() {
		removeIcon(REVEAL_ICON);
		this.stopJournal?.();
		// 先解绑共享完成结算，再退订区块：卸载期间的写回不得再回调已销毁的控制器
		this.unbindCompletionSettlement?.();
		this.unbindCompletionSettlement = undefined;
		this.unwireDayExecution?.();
		this.unwireDayExecution = undefined;
		// 只释放订阅与监听，不停正在进行的专注会话（会话归专注服务，Home 仍在计时）
		this.dayExecutionFocus?.dispose();
		this.dayExecutionFocus = undefined;
		this.pomodoro?.dispose();
		// 取消尚未触发的初始化，防止卸载后对已销毁对象调用 initialize
		if (this.initTimeout !== null) {
			window.clearTimeout(this.initTimeout);
			this.initTimeout = null;
		}
		// 退订筛选 store，冲刷未落盘的筛选变更
		if (this.viewFiltersUnsubscribe) {
			this.viewFiltersUnsubscribe();
			this.viewFiltersUnsubscribe = null;
		}
		if (this.viewFiltersSaveTimer !== null) {
			window.clearTimeout(this.viewFiltersSaveTimer);
			this.viewFiltersSaveTimer = null;
		}
		if (this.preferencesDirty) void this.flushPreferences();
		this.statusBarPresenter?.cancelScheduledUpdate();
		this.syncLifetime.abort();
		this.syncManagerBridge?.destroy();
		this.dailyNoteIndex?.destroy();
		this.themeManager?.destroy();
		this.taskCache?.clear();
		TooltipManager.reset();
		destroyModalHost();
		this.app.workspace.getLeavesOfType(GC_VIEW_ID).forEach(leaf => leaf.detach());
		this.app.workspace.getLeavesOfType(GC_SIDEBAR_VIEW_ID).forEach(leaf => leaf.detach());
	}

	// ===== 公共方法 =====

	savePalette(): void {
		refreshTaskPalette(this.settings);
		this.preferencesDirty = true;
		this.scheduleViewFiltersSave();
	}

	async saveMemoSettings(): Promise<void> {
		await this.settingsManager.saveSettings(this.settings);
	}

	async saveHomeLayouts(value:unknown):Promise<void> {
		const previous=this.settings.homeLayouts;
		this.settings.homeLayouts=value;
		try {
			await this.settingsManager.saveSettings(this.settings);
			useCalendarStore.getState().bumpSettings();
		} catch(error) {
			if(this.settings.homeLayouts===value)this.settings.homeLayouts=previous;
			throw error;
		}
	}

	async saveSettings(): Promise<void> {
		refreshTaskPalette(this.settings);
		if (this.settings.enableTaskHierarchy && this.taskCache?.getStatus().initialized) {
			useCalendarStore.getState().pruneGanttCollapsed();
		}
		await this.settingsManager.saveSettings(this.settings);
		if (this.taskCache) {
			await this.taskCache.updateSettings(
				this.settings.globalTaskFilter,
				this.settings.enabledTaskFormats
			);
		}
		if (this.syncManagerBridge && !this.taskSyncSignal.aborted) {
			await this.syncManagerBridge.updateConfiguration(this.settings.syncConfiguration);
		}
	}

	async activateView(): Promise<void> {
		return this.viewManager.activateView();
	}

	/**
	 * 视图筛选变更防抖写回 data.json（只走 SettingsManager.saveData 落盘，
	 * 不经 saveSettings 的 taskCache/syncManager 重配置副作用）
	 */
	private scheduleViewFiltersSave(): void {
		if (this.viewFiltersSaveTimer !== null) {
			window.clearTimeout(this.viewFiltersSaveTimer);
		}
		this.viewFiltersSaveTimer = window.setTimeout(() => {
			this.viewFiltersSaveTimer = null;
			void this.flushPreferences();
		}, VIEW_FILTERS_SAVE_DEBOUNCE_MS);
	}

	private async flushPreferences(): Promise<void> {
		const { listPrefs, viewFilters, ganttCollapsedTids, ganttColumnWidth } = this.settings;
		try {
			await this.settingsManager.saveSettings(this.settings);
			if (listPrefs === this.settings.listPrefs && viewFilters === this.settings.viewFilters && ganttCollapsedTids === this.settings.ganttCollapsedTids && ganttColumnWidth === this.settings.ganttColumnWidth) {
				this.preferencesDirty = false;
			}
		} catch (error) {
			Logger.error('Main', 'Saving view preferences failed', error);
			notifyTask(i18n.t('gantt.preferenceSaveFailed'));
		}
	}

	refreshCalendarViews(): void {
		this.viewManager.refreshAllViews();
	}

	// ===== 状态栏 =====

	setSyncStatus(text: string): void {
		this.syncStatusText = text;
		if (text.includes('\u2705') || text.includes('\u274C')) {
			this.lastSyncTime = new Date().toISOString();
		}
		Logger.info('StatusBar', 'setSyncStatus: ' + text);
		this.renderStatusBar();
	}

	clearSyncStatus(): void {
		this.syncStatusText = '';
		this.renderStatusBar();
	}

	// ===== 私有方法 =====

	private async loadLastSyncTime(): Promise<void> {
		try {
			const path = '.feishu-sync-state.json';
			if (await this.app.vault.adapter.exists(path)) {
				const raw = await this.app.vault.adapter.read(path);
				const data = JSON.parse(raw) as Record<string, { lastSyncAt?: string }>;
				const times = Object.values(data);
				const latest = times
					.map(r => r.lastSyncAt || '')
					.filter(t => t)
					.sort()
					.pop();
				if (latest) {
					this.lastSyncTime = latest;
				}
			}
		} catch {
			// ignore
		}
		this.renderStatusBar();
	}

	private formatLastSync(): string {
		const pad = (n: number) => String(n).padStart(2, '0');
		if (!this.lastSyncTime) return `— ${i18n.t('common.notSynced')}`;
		const d = new Date(this.lastSyncTime);
		const now = new Date();
		const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

		if (d.toDateString() === now.toDateString()) return i18n.t('common.syncedAt', { time: hhmm });

		const yesterday = new Date(now);
		yesterday.setDate(yesterday.getDate() - 1);
		if (d.toDateString() === yesterday.toDateString()) return i18n.t('common.syncedYesterdayAt', { time: hhmm });

		return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hhmm}`;
	}

	private scheduleTaskCacheInit(): void {
		// onLayoutReady 即 vault/metadataCache 就绪信号，无需额外固定延迟。
		// 视图通过 taskCache.whenReady() 等待扫描完成（取代此前的 800ms
		// 魔法延迟 + 空首屏等待事件回流的做法）。
		// initTimeout 保存句柄：插件卸载时取消，防止对已销毁对象调用 initialize
		this.app.workspace.onLayoutReady(() => {
			this.initTimeout = window.setTimeout(() => {
				this.initTimeout = null;
				this.taskCache.initialize(
					this.settings.globalTaskFilter,
					this.settings.enabledTaskFormats
				).then(async () => {
					Logger.stats('Main', 'Task cache initialized');
					// P1：此处不再 refreshCalendarViews()——数据推送已由
					// TaskStore.notifyListeners()（onUpdate）与视图 whenReady 订阅
					// 承担；旧实现经 bumpSettings()++settingsVersion 触发
					// AnimatePresence 整视图卸载重挂，数据刚填充即闪烁重排。
					await this.loadLastSyncTime();
				}).catch(error => {
					Logger.error('Main', 'Failed to initialize task cache:', error);
					notifyTask(i18n.t('main.taskCacheInitFailed'));
				});
			}, 0);
		});
	}

	private registerUIElements(): void {
		const ribbonIconEl = this.addRibbonIcon(REVEAL_ICON, i18n.t('main.ribbonTooltip'), () => {
			void this.activateView();
		});
		ribbonIconEl.addClass('gantt-calendar-ribbon');

		// 状态栏：图标和文字用独立子元素，更新时互不干扰。
		// 移动端无可见状态栏，不注册（同步状态经 Notice 与视图内呈现）
		if (Platform.isMobile) return;

		this.statusBarItemEl = this.addStatusBarItem();
		this.statusBarIcon = this.statusBarItemEl.createSpan({ cls: 'gc-status-bar-icon' });
		setIcon(this.statusBarIcon, 'goal');
		this.statusBarText = this.statusBarItemEl.createSpan();
		this.statusBarText.setText('...');

		if (this.taskCache) {
			this.statusBarPresenter = new StatusBarPresenter(
				this.statusBarText,
				() => this.taskCache.getAllTasks('StatusBarPresenter'),
				() => !this.settings.taskSyncEnabled ? null : ({ lastSync: this.formatLastSync(), syncStatus: this.syncStatusText || i18n.t('common.ready') }),
			);
			this.taskCache.onUpdate(() => this.statusBarPresenter?.scheduleUpdate());
			this.renderStatusBar();
		}
	}

	private renderStatusBar(): void {
		if (this.taskCache?.getStatus().initialized) this.statusBarPresenter?.renderNow();
		else this.statusBarText?.setText('...');
	}
}
