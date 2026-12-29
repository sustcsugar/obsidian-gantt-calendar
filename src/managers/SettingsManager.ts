import { taskSyncEnabled } from '../settings/taskSync';
/**
 * 设置管理器
 *
 * 负责设置的加载、保存、迁移和 CSS 变量更新
 */

import type GanttCalendarPlugin from '../../main';
import { DEFAULT_SETTINGS } from '../settings/constants';
import type { GanttCalendarSettings } from '../settings/types';
import { ThemeColors, deleteLegacyColors } from '../tasks/taskStatus';
import { setTimezoneOffset } from '../dateUtils/timezone';
import { mergeViewFilters, normalizeCollapsedTids } from '../ui/store/calendarStore';
import { readLegacyViewFilters } from '../utils/legacyViewFilters';

import { defaults } from '../ui/views/home/layout';

/**
 * 设置管理器
 */
export class SettingsManager {
	private plugin: GanttCalendarPlugin;
	private pendingSave?: Promise<void>;

	constructor(plugin: GanttCalendarPlugin) {
		this.plugin = plugin;
	}

	/**
	 * 加载设置（包含迁移逻辑）
	 */
	async loadSettings(): Promise<GanttCalendarSettings> {
		const stored: unknown = await this.plugin.loadData();
		const settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			stored ?? {homeLayouts:{version:1,desktop:defaults(null)}}
		) as GanttCalendarSettings;

		// The standalone task list has one presentation. Retire only its old card options
		// in memory and let the next normal save persist the change.
		Reflect.deleteProperty(settings, 'taskViewShowTicktick');
		const task = settings.listPrefs?.task;
		if (task?.table && typeof task.table === 'object' && 'mode' in task.table) {
			const table = { ...task.table };
			Reflect.deleteProperty(table, 'mode');
			settings.listPrefs = { ...settings.listPrefs, task: { ...task, table } };
		}

		settings.taskSyncEnabled = taskSyncEnabled(settings);
		settings.ganttCollapsedTids = normalizeCollapsedTids(settings.ganttCollapsedTids);

		// 迁移旧的颜色格式到新的主题分离格式
		await this.migrateTaskStatusColors(settings);

		// 迁移 Templater 设置到新的模板文件路径
		await this.migrateTemplaterSettings(settings);

		// 迁移：将非核心默认状态降级为自定义状态
		await this.migratePresetStatuses(settings);

		// 视图筛选偏好归一化 + 旧 localStorage 键一次性导入
		await this.migrateViewFilters(settings);

		// 更新 CSS 变量
		this.updateCSSVariables(settings);

		return settings;
	}

	/**
	 * 保存设置
	 */
	async saveSettings(settings: GanttCalendarSettings): Promise<void> {
		// 防抖触发、手动保存和卸载冲刷可能交错。同一仓库只允许顺序写入。
		const snapshot = { ...settings };
		const save = () => this.plugin.saveData(snapshot);
		const pending = this.pendingSave ? this.pendingSave.then(save, save) : save();
		this.pendingSave = pending;
		try {
			await pending;
		} finally {
			if (this.pendingSave === pending) this.pendingSave = undefined;
		}
		this.updateCSSVariables(settings);
		// 同步时区设置到时区模块
		setTimezoneOffset(settings.timezoneOffset);
	}

	/**
	 * 更新 CSS 变量
	 */
	updateCSSVariables(settings: GanttCalendarSettings): void {
		activeDocument.documentElement.style.setProperty('--gc-festival-solar', settings.solarFestivalColor);
		activeDocument.documentElement.style.setProperty('--gc-festival-lunar', settings.lunarFestivalColor);
		activeDocument.documentElement.style.setProperty('--gc-festival-solar-term', settings.solarTermColor);
	}

	/**
	 * 迁移 Templater 设置到新的模板文件路径
	 */
	private async migrateTemplaterSettings(settings: GanttCalendarSettings): Promise<void> {
		const data = await this.plugin.loadData() as Record<string, unknown> || {};
		if ('templaterTemplatePath' in data && !('dailyNoteTemplatePath' in data)) {
			settings.dailyNoteTemplatePath = (data as Record<string, string>).templaterTemplatePath || '';
			await this.plugin.saveData(settings);
		}
	}

	/**
	 * 视图筛选偏好：按 scope 补全缺省字段；
	 * data.json 尚无该数据时尝试导入旧 localStorage 键（导入后清除并落盘）
	 */
	private async migrateViewFilters(settings: GanttCalendarSettings): Promise<void> {
		if (settings.viewFilters) {
			settings.viewFilters = mergeViewFilters(settings.viewFilters);
			return;
		}
		const legacy = readLegacyViewFilters();
		if (!legacy) return;
		settings.viewFilters = mergeViewFilters(legacy);
		await this.plugin.saveData(settings);
	}

	/**
	 * 迁移非核心默认状态为自定义状态
	 * 将 important、canceled、in_progress、question、start 从 isDefault:true 改为 isDefault:false
	 */
	private async migratePresetStatuses(settings: GanttCalendarSettings): Promise<void> {
		const presetKeys = ['important', 'canceled', 'in_progress', 'question', 'start'];
		let needsSave = false;

		for (const status of settings.taskStatuses) {
			if (presetKeys.includes(status.key) && status.isDefault) {
				status.isDefault = false;
				needsSave = true;
			}
		}

		if (needsSave) {
			await this.plugin.saveData(settings);
		}
	}

	/**
	 * 迁移任务状态颜色格式
	 * 将旧的 backgroundColor/textColor 迁移到 lightColors/darkColors
	 * 确保所有状态都有完整的主题颜色配置
	 */
	private async migrateTaskStatusColors(settings: GanttCalendarSettings): Promise<void> {
		let needsSave = false;

		for (const status of settings.taskStatuses) {
			// 检查是否需要迁移（存在旧的已弃用属性）
			const hasOldColors = 'backgroundColor' in status || 'textColor' in status;
			const needsInitialization = !status.lightColors || !status.darkColors;

			if (hasOldColors && needsInitialization) {
				// 将旧颜色作为亮色主题的默认值
				if (!status.lightColors) {
					status.lightColors = {
						backgroundColor: '#FFFFFF',
						textColor: '#333333'
					};
				}

				// 为暗色主题生成默认值
				if (!status.darkColors) {
					status.darkColors = this.generateDarkThemeColors(
						status.lightColors.backgroundColor,
						status.lightColors.textColor
					);
				}

				// 清理已弃用的属性
				deleteLegacyColors(status);

				needsSave = true;
			} else if (needsInitialization) {
				// 对于没有颜色配置的状态，初始化为默认值
				if (!status.lightColors) {
					status.lightColors = {
						backgroundColor: '#FFFFFF',
						textColor: '#333333'
					};
				}

				if (!status.darkColors) {
					status.darkColors = {
						backgroundColor: '#2d333b',
						textColor: '#adbac7'
					};
				}

				needsSave = true;
			} else if (hasOldColors) {
				// 即使已有新格式，也清理已弃用的属性
				deleteLegacyColors(status);
				needsSave = true;
			}
		}

		if (needsSave) {
			await this.plugin.saveData(settings);
		}
	}

	/**
	 * 根据亮色主题颜色生成暗色主题颜色
	 */
	private generateDarkThemeColors(lightBg: string, lightText: string): ThemeColors {
		// 简单的颜色反转逻辑
		// 对于大多数情况，使用预设的暗色主题默认值
		return {
			backgroundColor: '#2d333b',
			textColor: '#adbac7'
		};
	}
}
