import { refreshMemoRibbon } from '../../memo/settings';
import { useCalendarStore } from '../../ui/store/calendarStore';
import { addSettingTile, addSettingChoice, addSettingSwitch } from '../settingChoice';
import { mainViews, availableViews, resolveView, toggleView } from '../views';
import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import type { BuilderConfig } from '../types';
import { TIMEZONE_OPTIONS } from '../../dateUtils/timezone';
import { i18n } from '../../i18n/i18n';
import { setLanguage, isChineseLanguage } from '../../i18n/i18n';
import { refreshPresetStatusNames } from '../../tasks/taskStatus';

/**
 * 通用设置构建器
 */
export class GeneralSettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		this.createSettingGroup(i18n.t('settings.general.visibility'), group => {
			const settings = this.plugin.settings;
			const enabled = availableViews(settings);
			group.listEl.dataset.gcGrid = 'views';
			const icons = { home: 'house', day: 'sun', week: 'columns-3', month: 'calendar-days', task: 'list-checks', gantt: 'chart-gantt', memo: 'notebook-pen' };
			for (const view of mainViews) {
				group.addSetting(setting => {
					setting.setName(i18n.t(`toolbar.leftButtons.${view}.label`));

					addSettingTile(this.containerEl, setting, icons[view], enabled.includes(view), value => {
						toggleView(settings, view, value);
						refreshMemoRibbon(this.plugin);
						if (view === 'memo') useCalendarStore.getState().bumpSettings();
						void this.saveAndRefreshAll();
					});
				});
			}
			group.listEl.createDiv({ text: i18n.t('settings.general.keepOne') }).dataset.gcGridHint = '';
		});
		// ===== 通用 =====
		this.createSettingGroup(i18n.t('settings.general.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 默认视图
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.general.defaultView.name'))
					.setDesc(i18n.t('settings.general.defaultView.description')), drop => drop
						.addOptions(Object.fromEntries(availableViews(this.plugin.settings).map(view =>
							[view, i18n.t(`toolbar.leftButtons.${view}.label`)])))
						.setValue(this.plugin.settings.defaultView === 'year' ? 'home' : resolveView(this.plugin.settings))
						.onChange((value) => {
							this.plugin.settings.defaultView = value as typeof this.plugin.settings.defaultView;
							void this.saveAndRefreshViews();
						}));
			});

			// 点击任务卡片行为
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.general.taskCardClickAction.name'))
					.setDesc(i18n.t('settings.general.taskCardClickAction.description')), drop => drop
						.addOption('openFile', i18n.t('settings.general.taskCardClickAction.options.openFile'))
						.addOption('editModal', i18n.t('settings.general.taskCardClickAction.options.editModal'))
						.setValue(this.plugin.settings.taskCardClickAction || 'openFile')
						.onChange((value) => {
							this.plugin.settings.taskCardClickAction = value as 'openFile' | 'editModal';
							void this.saveAndRefreshViews();
						}));
			});

			// 开发者模式
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.general.debugMode.name'))
					.setDesc(i18n.t('settings.general.debugMode.description')),
						this.plugin.settings.enableDebugMode, (value) => {
							this.plugin.settings.enableDebugMode = value;
							void this.saveAndRefreshViews();
						});
			});

			// 任务父子关系
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.general.taskHierarchy.name'))
					.setDesc(i18n.t('settings.general.taskHierarchy.description')),
						this.plugin.settings.enableTaskHierarchy, (value) => {
							this.plugin.settings.enableTaskHierarchy = value;
							void this.saveAndRefreshViews();
						});
			});

			// 视图导航按钮显示文本
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.general.showNavButtonText.name'))
					.setDesc(i18n.t('settings.general.showNavButtonText.description')),
						this.plugin.settings.showViewNavButtonText, (value) => {
							this.plugin.settings.showViewNavButtonText = value;
							void this.saveAndRefreshViews();
						});
			});

			// 语言选择
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.general.language.name'))
					.setDesc(i18n.t('settings.general.language.description')), drop => drop
						.addOption('system', i18n.t('settings.general.language.options.system'))
						.addOption('en', i18n.t('settings.general.language.options.en'))
						.addOption('zh', i18n.t('settings.general.language.options.zh'))
						.setValue(this.plugin.settings.language || 'system')
						.onChange((value) => {
							this.plugin.settings.language = value as 'system' | 'en' | 'zh';
							setLanguage(value);
							refreshPresetStatusNames(this.plugin.settings.taskStatuses);
							this.plugin.settings.showLunar = isChineseLanguage();
							void this.saveAndRefreshAll();
						}));
			});
		});

		// ===== 时区与格式 =====
		this.createSettingGroup(i18n.t('settings.general.timezoneFormat.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 时区设置
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.general.timezoneFormat.timezone.name'))
					.setDesc(
						i18n.t('settings.general.timezoneFormat.timezone.description') +
						'\n\n' + i18n.t('settings.general.timezoneFormat.timezone.dstNote')
					), drop => {
						for (const [key, label] of Object.entries(TIMEZONE_OPTIONS)) {
							drop.addOption(key, key === 'null' ? i18n.t('settings.general.timezoneFormat.timezone.followSystem') : label);
						}
						const currentValue = this.plugin.settings.timezoneOffset;
						drop.setValue(currentValue === null ? 'null' : String(currentValue));
						drop.onChange((value) => {
							this.plugin.settings.timezoneOffset = value === 'null' ? null : parseInt(value, 10);
							void this.saveAndRefreshViews();
						});
					});
			});

			// 时间格式
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.general.timezoneFormat.timeFormat.name'))
					.setDesc(i18n.t('settings.general.timezoneFormat.timeFormat.description')), drop => drop
						.addOption('24h', i18n.t('settings.general.timezoneFormat.timeFormat.24h'))
						.addOption('12h', i18n.t('settings.general.timezoneFormat.timeFormat.12h'))
						.setValue(this.plugin.settings.timeFormat || '24h')
						.onChange((value) => {
							this.plugin.settings.timeFormat = value as '24h' | '12h';
							void this.saveAndRefreshViews();
						}));
			});
		});
	}
}
