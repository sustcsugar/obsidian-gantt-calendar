import {readLayout,toggleModule} from '../../ui/views/home/layout';
import {isMobileWorkspace} from '../../ui/utils/platform';
import { FileSuggest } from '../components/FileSuggest';
import { journalPath, resolveJournalPath, readJournal } from '../../tasks/focusJournal';
import { notifyTask } from '../../ui/mobile/feedback';
import { addSettingChoice, addSettingSwitch, addSettingRange, addSettingTile } from '../settingChoice';
import { BaseBuilder } from './BaseBuilder';
import { HeatmapPalettePicker } from '../components';
import { i18n } from '../../i18n/i18n';

export class HomeSettingsBuilder extends BaseBuilder {
	render(): void {
		const s = this.plugin.settings;
		const page = this.containerEl;
		const mobile=isMobileWorkspace();
		const layout=readLayout(s,mobile);
		const active=(kind:string)=>layout.cards.some(c=>c.kind===kind&&!c.off);
		this.createSettingGroup(i18n.t('settings.compact.modules'), group => {
			group.listEl.dataset.gcGrid = 'modules';
			for (const [key, icon,kind] of [
				['homeHideFocus', 'timer','focus'], ['homeHideProjects', 'folders','projects'], ['homeHideAnnual', 'calendar-range','annual'],
			] as const) {
				group.addSetting(setting => {
					setting.setName(i18n.t(`settings.homeSections.${key}`));
					addSettingTile(page, setting, icon, active(kind), visible => {
						if(s.homeLayouts!==undefined)s.homeLayouts=toggleModule(s,mobile,kind,visible);
						s[key] = !visible;
						if (key === 'homeHideAnnual') void this.saveAndRefreshAll();
						else void this.saveAndRefreshViews();
					});
				});
			}
		});
		this.createSettingGroup(i18n.t('home.timer'), group => {
			group.addSetting(setting=>{
				setting.setName(i18n.t('home.journal')).setDesc(i18n.t('home.journalHint'));
				addSettingSwitch(page,setting,s.focusJournal !== false,value=>{
					s.focusJournal=value;
					this.plugin.updateFocusJournal();
					void this.plugin.saveSettings();
				});
			});
			group.addSetting(setting => {
				let draft = s.focusJournalPath ?? '';
				setting.setName(i18n.t('home.journalPath')).addText(input => {
					new FileSuggest(this.plugin.app, input.inputEl);
					input.setPlaceholder(journalPath).setValue(draft).onChange(value => { draft = value; });
				}).addButton(button => button.setButtonText(i18n.t('common.save')).onClick(async () => {
					const previous = s.focusJournalPath;
					button.setDisabled(true);
					try {
						const path = resolveJournalPath(draft);
						const vault = this.plugin.app.vault;
						const file = vault.getFileByPath(path);
						if (file) {
							const content = await vault.read(file);
							if (content) readJournal(content);
						} else if (vault.getAbstractFileByPath(path)) throw Error('Folder collision');
						s.focusJournalPath = path;
						await this.plugin.saveSettings();
						this.plugin.updateFocusJournal();
						this.onRefreshSettings?.();
					} catch {
						s.focusJournalPath = previous;
						notifyTask(i18n.t('home.journalError'));
					} finally { button.setDisabled(false); }
				}));
			});
		});
		if (!active('annual')) return;
		this.createSettingGroup(i18n.t('settings.homeSections.homeHideAnnual'), group => {
			group.listEl.dataset.gcGrid = 'annual';
			for (const [label, field, description] of [
				['count', 'yearShowTaskCount', 'showTaskCount'], ['heat', 'yearHeatmapEnabled', 'heatmapEnabled'],
			] as const) {
				group.addSetting(setting => {
					setting.setName(i18n.t(`settings.compact.${label}`));
					setting.setDesc(i18n.t(`settings.yearView.${description}.description`));
					addSettingSwitch(page, setting, s[field] ?? true, value => {
						s[field] = value;
						if (field === 'yearHeatmapEnabled') void this.saveAndRefreshAll();
						else void this.saveAndRefreshViews();
					});
				});
			}
			group.addSetting(setting => {
				setting.setName(i18n.t('settings.compact.lunar'));
				addSettingRange(page, setting, 8, 18, 1, s.yearLunarFontSize, value => {
					s.yearLunarFontSize = value;
					void this.saveAndRefreshViews();
				});
			});
			if (s.yearHeatmapEnabled === false) return;
			group.addSetting(setting => {
				setting.setName(i18n.t('settings.compact.depth'));
				addSettingChoice(page, setting, dropdown => dropdown
					.addOption('0', i18n.t('settings.yearView.heatmap3D.options.off'))
					.addOption('1', i18n.t('settings.yearView.heatmap3D.options.slight'))
					.addOption('2', i18n.t('settings.yearView.heatmap3D.options.obvious'))
					.setValue(String(s.yearHeatmap3DEnabled ?? 0))
					.onChange(value => {
						s.yearHeatmap3DEnabled = Number(value) as 0 | 1 | 2;
						void this.saveAndRefreshViews();
					}));
			});
			group.addSetting(setting => {
				setting.settingEl.dataset.gcField = 'palette';
				setting.setName(i18n.t('settings.compact.palette'));
				new HeatmapPalettePicker({
					container: setting.controlEl,
					currentPalette: s.yearHeatmapPalette,
					onPaletteChange: key => {
						s.yearHeatmapPalette = key;
						void this.saveAndRefreshViews();
					},
				}).render();
			});
		});
	}
}
