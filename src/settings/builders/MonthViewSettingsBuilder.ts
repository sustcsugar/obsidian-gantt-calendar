import { addSettingRange } from '../settingChoice';
import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import type { BuilderConfig } from '../types';
import { i18n } from '../../i18n/i18n';

/**
 * 月视图设置构建器
 */
export class MonthViewSettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		this.createSettingGroup(i18n.t('settings.monthView.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 月视图农历字号
			addSetting(setting => {
				addSettingRange(this.containerEl, setting.setName(i18n.t('settings.monthView.lunarFontSize.name'))
					.setDesc(i18n.t('settings.monthView.lunarFontSize.description')),
						8, 18, 1, this.plugin.settings.monthLunarFontSize, (value) => {
							void (async () => {
								this.plugin.settings.monthLunarFontSize = value;
								await this.saveAndRefreshViews();
							})();
						});
			});
		});
	}
}
