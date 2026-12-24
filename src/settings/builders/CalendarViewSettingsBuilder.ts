import { addSettingChoice, addSettingSwitch } from '../settingChoice';
import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import type { BuilderConfig } from '../types';
import { i18n } from '../../i18n/i18n';

/**
 * 日历视图构建器
 */
export class CalendarViewSettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		// 使用 SettingGroup 替代 h1 标题（兼容旧版本）
		this.createSettingGroup(i18n.t('settings.calendarView.groupTitle'), (group) => {
			// 统一添加设置项的方法
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 一周开始日
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.calendarView.weekStart.name'))
					.setDesc(i18n.t('settings.calendarView.weekStart.description')), drop => {
						drop.addOptions({ 'monday': i18n.t('settings.calendarView.weekStart.options.monday'), 'sunday': i18n.t('settings.calendarView.weekStart.options.sunday') });
						drop.setValue(this.plugin.settings.startOnMonday ? 'monday' : 'sunday');
						drop.onChange((value) => {
							void (async () => {
								this.plugin.settings.startOnMonday = (value === 'monday');
								await this.saveAndRefreshViews();
							})();
						});
					});
			});
		});

		// 农历与节日显示控制
		this.createSettingGroup(i18n.t('settings.calendarView.lunarFestival.groupTitle'), (group) => {
			group.listEl.dataset.gcGrid = 'paired';
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 显示农历日期
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.calendarView.lunarFestival.showLunar.name'))
					.setDesc(i18n.t('settings.calendarView.lunarFestival.showLunar.description')),
						this.plugin.settings.showLunar, (value) => {
							void (async () => {
								this.plugin.settings.showLunar = value;
								await this.saveAndRefreshViews();
							})();
						});
			});

			// 显示节日与节气
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.calendarView.lunarFestival.showFestivals.name'))
					.setDesc(i18n.t('settings.calendarView.lunarFestival.showFestivals.description')),
						this.plugin.settings.showFestivals, (value) => {
							void (async () => {
								this.plugin.settings.showFestivals = value;
								await this.saveAndRefreshViews();
							})();
						});
			});
		});
	}
}
