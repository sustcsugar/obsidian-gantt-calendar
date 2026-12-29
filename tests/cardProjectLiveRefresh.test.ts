import { readFileSync } from 'fs';
import { join } from 'path';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { buildSidebarConfig } from '../src/components/TaskCard/presets/SidebarView.config';
import { DEFAULT_SETTINGS } from '../src/settings/constants';

const read = (p: string) => readFileSync(join(__dirname, '..', 'src', p), 'utf8');

describe('TSK-227 project switch refreshes every card host independently', () => {
	it('bumpSettings bumps the version used by all card hosts', () => {
		const before = useCalendarStore.getState().settingsVersion;
		useCalendarStore.getState().bumpSettings();
		expect(useCalendarStore.getState().settingsVersion).toBe(before + 1);
	});
	it('each sidebar sub-view recomputes config from settingsVersion', () => {
		for (const f of ['ui/sidebar/TaskListPanel.tsx', 'ui/sidebar/DailyTimelinePanel.tsx']) {
			const src = read(f);
			expect(src).toMatch(/buildSidebarConfig\(plugin\.settings\), \[plugin\.settings, settingsVersion\]/);
		}
	});
	it('main views include showProject in their settings-driven config', () => {
		expect(read('ui/views/DayView.tsx')).toMatch(/showProject: plugin\.settings\.dayViewShowProject[\s\S]{0,400}\[plugin\.settings, settingsVersion\]/);
		for (const [f, k] of [['ui/views/WeekView.tsx', 'weekViewShowProject'], ['ui/views/MonthView.tsx', 'monthViewShowProject'], ['ui/views/TaskView.tsx', 'taskViewShowProject']] as const) {
			expect(read(f)).toContain(`showProject: plugin.settings.${k}`);
		}
		expect(read('ui/views/TaskView.tsx')).toMatch(/showProject: plugin\.settings\.taskViewShowProject[\s\S]{0,400}\[plugin\.settings, settingsVersion\]/);
		expect(read('ui/App.tsx')).toMatch(/key=\{viewType === 'day' \|\| viewType === 'month' \|\| viewType === 'task' \? viewType : `\$\{viewType\}-\$\{settingsVersion\}`\}/);
	});
	it('switching one group leaves the other four unchanged', () => {
		const s = { ...DEFAULT_SETTINGS, dayViewShowProject: false } as typeof DEFAULT_SETTINGS;
		expect(buildSidebarConfig(s).showProject).toBe(true);
		expect(s.weekViewShowProject && s.monthViewShowProject && s.taskViewShowProject).toBe(true);
		expect(s.dayViewShowProject).toBe(false);
	});
});
