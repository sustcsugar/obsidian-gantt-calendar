import type { CalendarViewType } from '../types';

export const mainViews = ['home','day','week','month','task','gantt','memo'] as const;
type MainView = typeof mainViews[number];
type Preferences = {disabledViews?: string[]; defaultView?: CalendarViewType};

export function availableViews(settings: Preferences): MainView[] {
	const disabled = Array.isArray(settings.disabledViews) ? settings.disabledViews : [];
	const enabled = mainViews.filter(view => !disabled.includes(view));
	return enabled.length ? enabled : ['home'];
}

export function resolveView(settings: Preferences, requested?: CalendarViewType): CalendarViewType {
	const enabled = availableViews(settings);
	const valid = (view?: CalendarViewType) => view && enabled.includes(view === 'year' ? 'home' : view);
	if (requested && valid(requested)) return requested;
	if (settings.defaultView && valid(settings.defaultView)) return settings.defaultView;
	return enabled[0];
}

export function toggleView(settings: Preferences, view: MainView, enabled: boolean) {
	const active = new Set(availableViews(settings));
	if (enabled) active.add(view);
	else if (active.size > 1) active.delete(view);
	settings.disabledViews = mainViews.filter(item => !active.has(item));
	settings.defaultView = resolveView(settings, settings.defaultView);
}
