import { mobileDateFields } from '../../ui/mobile/choiceIcons';
import { addSettingChoice } from '../settingChoice';
import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import type { BuilderConfig, DateFieldType } from '../types';
import { i18n } from '../../i18n/i18n';

/**
 * 甘特图构建器
 */
export class GanttViewSettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		const dates = (Object.keys(mobileDateFields) as DateFieldType[]).map(value => ({
			value, label: i18n.t(`settings.ganttView.dateFieldOptions.${value}`), icon: mobileDateFields[value].icon,
		}));
		this.createSettingGroup(i18n.t('settings.ganttView.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 起始字段
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.ganttView.startField.name'))
					.setDesc(i18n.t('settings.ganttView.startField.description')), drop => drop
						.addChoices(dates)
						.setValue(this.plugin.settings.ganttStartField)
						.onChange((value) => {
							void (async () => {
								this.plugin.settings.ganttStartField = value as DateFieldType;
								await this.saveAndRefreshViews();
							})();
						}));
			});

			// 结束字段
			addSetting(setting => {
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.ganttView.endField.name'))
					.setDesc(i18n.t('settings.ganttView.endField.description')), drop => drop
						.addChoices(dates)
						.setValue(this.plugin.settings.ganttEndField)
						.onChange((value) => {
							void (async () => {
								this.plugin.settings.ganttEndField = value as DateFieldType;
								await this.saveAndRefreshViews();
							})();
						}));
			});
		});
	}
}
