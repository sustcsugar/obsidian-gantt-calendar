/**
 * @jest-environment jsdom
 *
 * TSK-218 回归：R07-01 之后日视图的宽窄由 leaf 可用空间决定，
 * 旧的「左右 / 上下分屏」偏好 dayViewLayout 在新界面里没有任何可观察效果。
 * 协调约定：失效入口可以隐藏，但必须保留用户已有的偏好值，不得迁移删除。
 * 这里守住三件事：设置页不再出现失效入口、用户的旧值原样保留、
 * 两个 locale 不残留孤儿文案。
 */
import { act } from 'react';
import { installObsidianDom } from './harness/obsidianDom';
import { initializeI18n } from '../src/i18n/i18n';
import { DayViewSettingsBuilder } from '../src/settings/builders/DayViewSettingsBuilder';
import { releaseSettingChoices } from '../src/settings/settingChoice';
import { DEFAULT_SETTINGS } from '../src/settings/constants';
import { SettingsManager } from '../src/managers/SettingsManager';
import type { BuilderConfig } from '../src/settings/types';

jest.mock('obsidian', () => ({
	...jest.requireActual<typeof import('obsidian')>('obsidian'), AbstractInputSuggest: class {}, setIcon: jest.fn(),
	SettingGroup: class {
		listEl: HTMLElement;
		constructor(el: HTMLElement) { this.listEl = el.createDiv(); }
		setHeading() { return this; }
		addSetting(build: (setting: unknown) => void) {
			const settingEl = this.listEl.createDiv('setting-item'), nameEl = settingEl.createDiv(), controlEl = settingEl.createDiv();
			build({ settingEl, nameEl, controlEl, setName(n: string) { nameEl.textContent = n; return this; }, setDesc() { return this; } });
			return this;
		}
	},
}));

const LEGACY_LAYOUT_KEY = 'dayViewLayout';

beforeAll(async () => {
	installObsidianDom();
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true, activeDocument: document });
	await initializeI18n('en');
});

function fixture(enableDailyNote: boolean) {
	const settings = { ...DEFAULT_SETTINGS, enableDailyNote };
	const containerEl = document.body.createDiv();
	const cfg = {
		containerEl,
		plugin: { settings, saveSettings: jest.fn(), refreshCalendarViews: jest.fn() },
		onRefreshSettings: jest.fn(),
	} as unknown as BuilderConfig;
	return { settings, containerEl, cfg };
}

describe('day view layout setting is hidden but preserved', () => {
	test('the settings schema still carries the split-screen preference so user data survives', () => {
		expect(LEGACY_LAYOUT_KEY in DEFAULT_SETTINGS).toBe(true);
	});

	test.each([true, false])('the day view settings expose no layout choice (daily note enabled: %s)', async (enableDailyNote) => {
		const { containerEl, cfg } = fixture(enableDailyNote);
		try {
			await act(async () => new DayViewSettingsBuilder(cfg).render());
			const names = [...containerEl.querySelectorAll('.setting-item')]
				.map((item) => item.firstElementChild?.textContent ?? '');
			// 只剩「显示 Daily Note」一个开关；启用日记时也不再追加分屏下拉
			expect(names).toHaveLength(1);
			expect(names[0]).toBe(labelFor('settings.dayView.showDailyNote.name'));
			expect(containerEl.querySelector('[data-gc-choice], select')).toBeNull();
		} finally {
			await act(async () => releaseSettingChoices(containerEl));
			containerEl.remove();
		}
	});

	test('a stored dayViewLayout value is preserved on load and nothing is rewritten', async () => {
		const disk: Record<string, unknown> = {
			...DEFAULT_SETTINGS,
			[LEGACY_LAYOUT_KEY]: 'vertical',
			enableDailyNote: false,
			globalTaskFilter: 'keep me',
			dayViewShowCheckbox: false,
		};
		const saved: Record<string, unknown>[] = [];
		const plugin = {
			loadData: async () => disk,
			saveData: async (data: Record<string, unknown>) => { saved.push({ ...data }); },
		};
		const settings = await new SettingsManager(plugin as never).loadSettings() as unknown as Record<string, unknown>;

		// 用户的旧偏好原样保留，不被迁移删除
		expect(settings[LEGACY_LAYOUT_KEY]).toBe('vertical');
		// 其他偏好与用户数据同样原样保留
		expect(settings.enableDailyNote).toBe(false);
		expect(settings.globalTaskFilter).toBe('keep me');
		expect(settings.dayViewShowCheckbox).toBe(false);
		// 隐藏入口不需要改写用户数据：加载不得触发任何落盘
		expect(saved).toHaveLength(0);
	});

	test('saving other settings later keeps the stored layout value', async () => {
		const save = jest.fn<void, [Record<string, unknown>]>();
		const disk = { ...DEFAULT_SETTINGS, [LEGACY_LAYOUT_KEY]: 'vertical' as const };
		const plugin = { loadData: async () => disk, saveData: save };
		const manager = new SettingsManager(plugin as never);
		const settings = await manager.loadSettings();

		// 用户之后改了别的设置：旧值不能在保存路径上被悄悄丢掉
		settings.enableDailyNote = false;
		await manager.saveSettings(settings);

		expect(save).toHaveBeenCalledTimes(1);
		const persisted = save.mock.calls[0][0];
		expect(persisted[LEGACY_LAYOUT_KEY]).toBe('vertical');
	});

	test.each(['zh', 'en'])('%s.json leaves no orphan copy for the retired choice', (lang) => {
		const json = require(`../src/i18n/locales/${lang}.json`) as Record<string, unknown>;
		const dayView = (json.settings as Record<string, unknown>).dayView as Record<string, unknown>;
		expect('layout' in dayView).toBe(false);
	});
});

function labelFor(key: string): string {
	// 设置项名称在渲染时已经过 i18n，这里直接取同一来源比对，避免把英文文案写死
	const { i18n } = jest.requireActual<typeof import('../src/i18n/i18n')>('../src/i18n/i18n');
	return i18n.t(key);
}
