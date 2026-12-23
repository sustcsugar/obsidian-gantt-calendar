const states = new Map([
	['todo','circle'], ['done','check-circle'], ['important','star'], ['canceled','ban'],
	['in_progress','clock'], ['question','help-circle'], ['start','play-circle'],
]);
export const statusIcon = (key: string) => states.get(key) ?? 'bookmark';

export const priorityIcons: Record<string,string> = {
	'': 'layers', highest: 'chevrons-up', high: 'chevron-up', medium: 'arrow-up',
	normal: 'minus', low: 'arrow-down', lowest: 'chevrons-down',
};
