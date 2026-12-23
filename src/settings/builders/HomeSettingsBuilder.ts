import { addSettingChoice, addSettingSwitch, addSettingRange } from '../settingChoice';
import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import { HeatmapPalettePicker } from '../components';
import type { BuilderConfig } from '../types';
import { i18n } from '../../i18n/i18n';

/**
 * 首页年度画像设置构建器
 */
export class HomeSettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		this.createSettingGroup(i18n.t('settings.tabs.home'), group => {
			for (const key of ['homeHideFocus','homeHideProjects','homeHideAnnual'] as const) {
				group.addSetting(setting => {
					setting.setName(i18n.t(`settings.homeSections.${key}`));
					addSettingSwitch(this.containerEl, setting, !this.plugin.settings[key], visible => {
						this.plugin.settings[key] = !visible;
						void this.saveAndRefreshAll();
					});
				});
			}
		});
		if (this.plugin.settings.homeHideAnnual) return;
		this.createSettingGroup(i18n.t('settings.yearView.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// 首页年度画像每日任务数量显示
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.yearView.showTaskCount.name'))
					.setDesc(i18n.t('settings.yearView.showTaskCount.description')),
						this.plugin.settings.yearShowTaskCount, (value) => {
							this.plugin.settings.yearShowTaskCount = value;
							void this.saveAndRefreshViews();
						});
			});

			// 首页年度画像农历字号
			addSetting(setting => {
				addSettingRange(this.containerEl, setting.setName(i18n.t('settings.yearView.lunarFontSize.name'))
					.setDesc(i18n.t('settings.yearView.lunarFontSize.description')),
						8, 18, 1, this.plugin.settings.yearLunarFontSize, (value) => {
							this.plugin.settings.yearLunarFontSize = value;
							void this.saveAndRefreshViews();
						});
			});

			// 首页年度画像任务热力图开关
			addSetting(setting => {
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.yearView.heatmapEnabled.name'))
					.setDesc(i18n.t('settings.yearView.heatmapEnabled.description')),
						this.plugin.settings.yearHeatmapEnabled, (value) => {
							this.plugin.settings.yearHeatmapEnabled = value;
							void this.saveAndRefreshViews();
						});
			});

			// 热力图色卡选择
			if (this.plugin.settings.yearHeatmapEnabled) {
				addSetting(setting => {
					setting.setName(i18n.t('settings.yearView.heatmapPalette.name'))
						.setDesc(i18n.t('settings.yearView.heatmapPalette.description'));
					setting.controlEl.empty();
					new HeatmapPalettePicker({
						container: setting.controlEl,
						currentPalette: this.plugin.settings.yearHeatmapPalette,
						onPaletteChange: (paletteKey) => {
							this.plugin.settings.yearHeatmapPalette = paletteKey;
							void this.saveAndRefreshViews();
						},
					}).render();
				});

				// 热力图3D效果选择
				addSetting(setting => {
					addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.yearView.heatmap3D.name'))
						.setDesc(i18n.t('settings.yearView.heatmap3D.description')), dropdown => dropdown
							.addOption('0', i18n.t('settings.yearView.heatmap3D.options.off'))
							.addOption('1', i18n.t('settings.yearView.heatmap3D.options.slight'))
							.addOption('2', i18n.t('settings.yearView.heatmap3D.options.obvious'))
							.setValue(String(this.plugin.settings.yearHeatmap3DEnabled ?? 0))
							.onChange((value) => {
								this.plugin.settings.yearHeatmap3DEnabled = parseInt(value) as 0 | 1 | 2;
								void this.saveAndRefreshViews();
							}));
				});
			}
		});
	}

}
