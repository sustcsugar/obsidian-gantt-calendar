import { i18n } from '../../i18n/i18n';
import type { DateFieldType } from '../../settings/types';

const states = new Map([
	['todo','circle'], ['done','check-circle'], ['important','star'], ['canceled','ban'],
	['in_progress','clock'], ['question','help-circle'], ['start','play-circle'],
]);
export const statusIcon = (key: string) => states.get(key) ?? 'bookmark';

export const priorityIcons: Record<string,string> = {
	'': 'layers', highest: 'chevrons-up', high: 'chevron-up', medium: 'arrow-up',
	normal: 'minus', low: 'arrow-down', lowest: 'chevrons-down',
};

// Resolve labels at render time so the editor and task rows follow language changes.
export const mobileDateFields: Record<DateFieldType, { icon: string; label: () => string }> = {
	createdDate: { icon: 'calendar-plus', label: () => i18n.t('common.dateLabels.created') },
	startDate: { icon: 'play-circle', label: () => i18n.t('common.dateLabels.start') },
	scheduledDate: { icon: 'calendar-clock', label: () => i18n.t('common.dateLabels.scheduled') },
	dueDate: { icon: 'calendar-check', label: () => i18n.t('common.dateLabels.due') },
	completionDate: { icon: 'check-circle', label: () => i18n.t('common.dateLabels.done') },
	cancelledDate: { icon: 'ban', label: () => i18n.t('common.dateLabels.cancelled') },
};

export function getPriorityOptions() {
	return (['highest','high','medium','normal','low','lowest'] as const).map(value=>({
		value, label:i18n.t(`common.priority.${value}`), icon:priorityIcons[value],
	}));
}
