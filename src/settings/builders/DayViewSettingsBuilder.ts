import { addSettingSwitch } from '../settingChoice';
import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import type { BuilderConfig } from '../types';
import { i18n } from '../../i18n/i18n';

/**
 * 日视图构建器
 */
export class DayViewSettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		this.createSettingGroup(i18n.t('settings.dayView.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 显示 Daily Note 开关
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.dayView.showDailyNote.name'))
					.setDesc(i18n.t('settings.dayView.showDailyNote.description')),
						this.plugin.settings.enableDailyNote, (value) => {
							void (async () => {
								this.plugin.settings.enableDailyNote = value;
								await this.saveAndRefreshViews();
							})();
						});
			});
			// 日视图不再提供「左右 / 上下分屏」偏好：R07-01 之后主区与右侧执行面板
			// 是否并排由 leaf 的可用空间决定，用户偏好没有可观察效果，故不保留该入口。
		});
	}
}
