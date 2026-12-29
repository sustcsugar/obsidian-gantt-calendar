import { Setting } from 'obsidian';
import { BaseBuilder } from './BaseBuilder';
import { SettingsCardChipClasses } from '../../utils/bem';
import type { BuilderConfig, GanttCalendarSettings } from '../types';
import { i18n } from '../../i18n/i18n';

type ViewType = 'day' | 'week' | 'month' | 'task' | 'sidebar';

interface ChipDef {
	label: string;
	keys: Record<ViewType, keyof GanttCalendarSettings | undefined>;
}

function getSharedChips(): ChipDef[] {
	return [
		{ label: i18n.t('settings.cardDisplay.chips.checkbox'), keys: { day: 'dayViewShowCheckbox', week: 'weekViewShowCheckbox', month: 'monthViewShowCheckbox', task: 'taskViewShowCheckbox', sidebar: 'sidebarShowCheckbox' } },
		{ label: i18n.t('settings.cardDisplay.chips.tags'), keys: { day: 'dayViewShowTags', week: 'weekViewShowTags', month: 'monthViewShowTags', task: 'taskViewShowTags', sidebar: 'sidebarShowTags' } },
		{ label: i18n.t('settings.cardDisplay.chips.priority'), keys: { day: 'dayViewShowPriority', week: 'weekViewShowPriority', month: 'monthViewShowPriority', task: 'taskViewShowPriority', sidebar: 'sidebarShowPriority' } },
		{ label: i18n.t('settings.cardDisplay.chips.extraContent'), keys: { day: 'dayViewShowTicktick', week: 'weekViewShowTicktick', month: 'monthViewShowTicktick', task: undefined, sidebar: 'sidebarShowTicktick' } },
		{ label: i18n.t('settings.cardDisplay.chips.project'), keys: { day: 'dayViewShowProject', week: 'weekViewShowProject', month: 'monthViewShowProject', task: 'taskViewShowProject', sidebar: 'sidebarShowProject' } },
	];
}

function getViewRows(): { view: ViewType; name: string }[] {
	return [
		{ view: 'day', name: i18n.t('settings.cardDisplay.views.day') },
		{ view: 'week', name: i18n.t('settings.cardDisplay.views.week') },
		{ view: 'month', name: i18n.t('settings.cardDisplay.views.month') },
		{ view: 'task', name: i18n.t('settings.cardDisplay.views.task') },
		{ view: 'sidebar', name: i18n.t('settings.cardDisplay.views.sidebar') },
	];
}

export class CardDisplaySettingsBuilder extends BaseBuilder {
	constructor(config: BuilderConfig) {
		super(config);
	}

	render(): void {
		this.createSettingGroup(i18n.t('settings.cardDisplay.groupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			const settings = this.plugin.settings as unknown as Record<string, unknown>;

			for (const { view, name } of getViewRows()) {
				addSetting(setting => {
					setting.setName(name);

					const row = setting.controlEl.createDiv(SettingsCardChipClasses.elements.chipRow);

					for (const chip of getSharedChips()) {
						const key = chip.keys[view];
						if (!key) continue;
						this.createChip(
							row,
							chip.label,
							!!settings[key as string],
							`${name} - ${chip.label}`,
							async (value) => {
								settings[key as string] = value;
								await this.saveAndRefreshViews();
							}
						);
					}
				});
			}
		});
	}

	private createChip(
		parent: HTMLElement,
		text: string,
		active: boolean,
		ariaLabel: string,
		onChange: (value: boolean) => Promise<void>
	): HTMLDivElement {
		const cls = SettingsCardChipClasses;
		const chip = parent.createDiv(cls.elements.chip);
		chip.setText(text);
		chip.setAttribute('role', 'switch');
		chip.setAttribute('aria-checked', String(active));
		chip.setAttribute('aria-label', ariaLabel);
		chip.setAttribute('tabindex', '0');
		if (active) chip.addClass(cls.modifiers.chipActive);

		chip.addEventListener('click', () => {
			const next = !chip.hasClass(cls.modifiers.chipActive);
			chip.toggleClass(cls.modifiers.chipActive, next);
			chip.setAttribute('aria-checked', String(next));
			void onChange(next);
		});
		chip.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				chip.click();
			}
		});
		return chip;
	}
}
