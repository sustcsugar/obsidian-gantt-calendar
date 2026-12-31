import { widgetMinimum } from './widgetMinimum';
import type { GanttCalendarSettings } from '../../../settings/types';

// Binary fractions keep shared edges exact through addition and JSON round trips.
const precision = 2 ** 24;
export const column = (value: number) => Math.max(0, Math.round(value * precision) / precision);
export const kinds = ['tasks', 'focus', 'review', 'projects', 'annual', 'history', 'memo'] as const;
export type Kind = (typeof kinds)[number];
export type Card = {
	id: string;
	kind: Kind;
	x: number;
	y: number;
	w: number;
	h: number;
	follow: boolean;
	off?: boolean;
	title?: string;
	hideTitle?: boolean;
	project?: string;
	day?: string;
	status?: string;
	tag?: string;
	sort?: string;
	query?: import('../../../settings/types').ListPreferences['query'];
	querySort?: import('../../../types').SortState;
	limit?: number;
	period?: string;
	metrics?: string;
	compact?: boolean;
	stats?: boolean;
	progress?: boolean;
	list?: boolean;
	projectColumns?: 1 | 2;
	year?: number;
	palette?: string;
	flat?: boolean;
	latest?: boolean;
	sized?: boolean;
};
type Settings = Partial<GanttCalendarSettings>;
export const order = (a: Card, b: Card) => a.y - b.y || a.x - b.x;
export function defaults(old: Settings | null): Card[] {
	const result: Card[] = [];
	function push(kind: Kind, w = 12, x = 0, off = false) {
		result.push({ kind, id: kind, x, y: kind === 'focus' ? 0 : bottom(result), w, h: 6, off, follow: true });
	}
	if (old) push('review', old.homeHideFocus ? 12 : 8);
	else push('tasks', 8);
	push('focus', 4, 8, old?.homeHideFocus);
	if (!old) push('review');
	push('projects', 12, 0, old?.homeHideProjects);
	push('annual', 12, 0, old?.homeHideAnnual);
	push('history');
	if (old?.memo?.showHomeMemos) push('memo');
	if (!old) Object.assign(result[0], { day: 'today', status: 'open', limit: 10 });
	return result;
}
const bottom = (cards: Card[]) => cards.reduce((n, c) => (c.off ? n : Math.max(n, c.y + c.h)), 0);
export function addCard(cards: Card[], kind: Kind): Card[] {
	let i = cards.length;
	while (cards.some((c) => c.id === kind + i)) i++;
	return [...cards, { kind, id: kind + i, x: 0, y: bottom(cards), w: 12, h: 6, follow: false }];
}
export const intersectsX = (a: Card, b: Card) => a.x < b.x + b.w && a.x + a.w > b.x;
// Old layouts omitted wholly empty rows when rendering. Translate those rows
// once so changing a neighbour can never collapse an unrelated empty band.
function compactLegacy(cards: Card[]) {
	const next = new Map<string, number>();
	let end = 0,
		skip = 0;
	for (const c of cards.filter((c) => !c.off).sort(order)) {
		skip += Math.max(0, c.y - end);
		end = Math.max(end, c.y + c.h);
		next.set(c.id, c.y - skip);
	}
	return cards.map((c) => ({ ...c, y: next.get(c.id) ?? c.y }));
}
export const scale = 64;
export const projectColumns = (card: Card) => card.projectColumns ?? (card.list ? 1 : undefined);
// Persist in the original 12-column space. The widest dashboard sets the
// validation floor. Narrower panes project the same preference without saving it.
export function minimumWidth(card: Card, extent = 1440) {
	const min = widgetMinimum(card.kind, projectColumns(card));
	if (!min) return 4;
	return Math.min(12, Math.ceil((min.width * 12 * precision) / Math.min(1440, extent || 1440)) / precision);
}
export function fitWidth(card: Card, extent: number) {
	const w = Math.max(card.w, minimumWidth(card, extent));
	return w === card.w ? card : { ...card, w, x: Math.min(card.x, 12 - w) };
}
// A third of a pane can lose part of a cell when three neighbours
// share a row. Only accept such widths if they represent whole tracks.
function validWidth(card: Card) {
	if (card.w >= minimumWidth(card)) return true;
	if (widgetMinimum(card.kind, projectColumns(card))) return false;
	for (let cells = 16; cells <= 60; cells++) {
		const unit = cells / 12;
		const start = Math.round(card.x * unit);
		const end = start + Math.floor(cells / 3);
		if (column(start / unit) === card.x && column(end / unit) === card.x + card.w) return true;
	}
	return false;
}
export function place(cards: Card[], id: string, patch: Partial<Card>) {
	const target = { ...cards.find((c) => c.id === id)!, ...patch };
	target.w = Math.min(12, validWidth(target) ? target.w : minimumWidth(target));
	target.x = Math.max(0, Math.min(12 - target.w, target.x));
	target.h = Math.min(30, Math.max(3, target.h));
	target.y = Math.min(bottom(cards), Math.max(0, target.y));
	const placed = [target];
	for (const c of [...cards].sort(order)) {
		if (c.id === id) continue;
		const next = { ...c };
		for (const other of [...placed].sort(order)) {
			if (
				!other.off &&
				!next.off &&
				intersectsX(next, other) &&
				next.y < other.y + other.h &&
				next.y + next.h > other.y
			)
				next.y = other.y + other.h;
		}
		placed.push(next);
	}
	return placed.sort(order);
}
function valid(value: unknown, mobile = false): value is Card[] {
	if (!Array.isArray(value)) return false;
	const ids = new Set<string>();
	const slots: Card[] = [];
	return value.every((c: Card) => {
		if (!c || typeof c.id !== 'string' || !c.id || ids.has(c.id) || !kinds.includes(c.kind)) return false;
		ids.add(c.id);
		if (
			!['', 'blue', 'green', 'red', 'purple', 'orange', 'cyan', 'pink', 'yellow'].includes(c.palette ?? '') ||
			!['all', 'today', 'week', 'month'].includes(c.day ?? 'all') ||
			!['all', 'week', 'month'].includes(c.period ?? 'week') ||
			!['all', 'tasks', 'focus'].includes(c.metrics ?? 'all') ||
			!['all', 'done', 'open'].includes(c.status ?? 'all') ||
			!['source', 'priority', 'due'].includes(c.sort ?? 'source') ||
			(c.year ?? 0) > 9999 ||
			(c.limit ?? 0) > 10000
		)
			return false;
		if (!mobile && !c.off) {
			if (slots.some((other) => intersectsX(c, other) && c.y < other.y + other.h && c.y + c.h > other.y))
				return false;
			slots.push(c);
		}
		return (
			[c.x, c.w].every((v) => typeof v === 'number' && Number.isSafeInteger(v * precision)) &&
			[c.y, c.h].every((v) => typeof v === 'number' && Number.isSafeInteger(v * scale * 64)) &&
			c.x >= 0 &&
			c.y >= 0 &&
			c.y < 10000 &&
			(c.projectColumns === undefined || c.projectColumns === 1 || c.projectColumns === 2) &&
			validWidth(c) &&
			c.x + c.w <= 12 &&
			c.h >= 3 &&
			c.h <= 30 &&
			typeof c.follow === 'boolean' &&
			[c.title, c.project, c.day, c.status, c.tag, c.sort, c.period, c.metrics, c.palette].every(
				(v) => v === undefined || typeof v === 'string',
			) &&
			[c.off, c.hideTitle, c.compact, c.stats, c.progress, c.list, c.flat, c.latest, c.sized].every(
				(v) => v === undefined || typeof v === 'boolean',
			) &&
			[c.limit, c.year].every((v) => v === undefined || (Number.isSafeInteger(v) && v > 0))
		);
	});
}
export function readLayout(settings: Settings, mobile: boolean) {
	// Keep future named presets intact when replacing just the active layout.
	const raw = settings.homeLayouts as
		| {
				version?: number;
				fineGrid?: boolean;
				dotGrid?: boolean;
				desktop?: Card[];
				mobile?: Card[];
				presets?: Record<string, { desktop: Card[]; mobile?: Card[] }>;
		  }
		| undefined;
	const invalid =
		raw !== undefined &&
		(!raw ||
			raw.version !== 1 ||
			(raw.fineGrid !== undefined && typeof raw.fineGrid !== 'boolean') ||
			(raw.dotGrid !== undefined && typeof raw.dotGrid !== 'boolean') ||
			!valid(raw.desktop) ||
			(raw.mobile !== undefined && !valid(raw.mobile, true)));
	const original = invalid || !raw ? defaults(settings) : raw.desktop!;
	const desktop = raw?.fineGrid || invalid ? original : compactLegacy(original);
	const phone = invalid ? undefined : raw?.mobile;
	return {
		invalid,
		dotGrid: raw?.dotGrid === true,
		cards: mobile ? (phone ?? [...desktop].sort(order)) : desktop,
		save: (cards: Card[]) => ({
			...raw,
			version: 1,
			fineGrid: mobile ? raw?.fineGrid : true,
			desktop: mobile ? original : cards,
			mobile: mobile ? cards : phone,
		}),
	};
}
export function toggleModule(settings: Settings, mobile: boolean, kind: Kind, visible: boolean) {
	const layout = readLayout(settings, mobile);
	if (layout.invalid || settings.homeLayouts === undefined) return settings.homeLayouts;
	let cards = layout.cards;
	if (!visible) cards = cards.map((c) => (c.kind === kind ? { ...c, off: true } : c));
	else if (!cards.some((c) => c.kind === kind && !c.off)) {
		const target = cards.find((c) => c.kind === kind);
		if (!target) cards = addCard(cards, kind);
		else
			cards = mobile
				? cards.map((c) => (c === target ? { ...c, off: false } : c))
				: place(cards, target.id, { off: false });
	}
	return layout.save(cards);
}
