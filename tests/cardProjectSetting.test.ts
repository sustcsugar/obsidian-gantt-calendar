import { DEFAULT_SETTINGS } from '../src/settings/constants';
import type { GanttCalendarSettings } from '../src/settings/types';
import { buildSidebarConfig } from '../src/components/TaskCard/presets/SidebarView.config';
import { readFileSync } from 'fs';
import { join } from 'path';
import en from '../src/i18n/locales/en.json';
import zh from '../src/i18n/locales/zh.json';

const keys = ['taskViewShowProject', 'dayViewShowProject', 'weekViewShowProject', 'monthViewShowProject', 'sidebarShowProject'] as const;

describe('TSK-226 project column in card display settings', () => {
	it('defaults on for old configs', () => {
		for (const k of keys) expect((DEFAULT_SETTINGS as unknown as Record<string, unknown>)[k]).toBe(true);
		const legacy = { sidebarShowTags: false } as unknown as GanttCalendarSettings;
		expect(buildSidebarConfig(legacy).showProject).toBe(true);
		expect(buildSidebarConfig(legacy).showTags).toBe(false);
	});
	it('passes explicit false through', () => {
		expect(buildSidebarConfig({ sidebarShowProject: false } as unknown as GanttCalendarSettings).showProject).toBe(false);
	});
	it('wires all five keys into the settings chip row', () => {
		const src = readFileSync(join(__dirname, '../src/settings/builders/CardDisplaySettingsBuilder.ts'), 'utf8');
		for (const k of keys) expect(src).toContain("'" + k + "'");
		expect(src).toContain("chips.project");
		expect(zh.settings.cardDisplay.chips.project).toBe('项目');
		expect(en.settings.cardDisplay.chips.project).toBe('Project');
	});
});
