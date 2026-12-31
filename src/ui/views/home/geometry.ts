import { widgetMinimum } from './widgetMinimum';
import { column, minimumWidth, projectColumns, scale, intersectsX, order, type Card } from './layout';
export const step = 24;
// Chromium resolves CSS layout to 1/64 px. Keep fractional content ledges.
export const pixel = (value: number) => Math.round(value * 64) / 64;
export const wholeWidth = (width: number) => Math.floor(width / step) * step;
export const roundHeight = (height: number) => Math.ceil((height - 0.0001) / step) * step;

// Each distinct boundary gets one column number. Reserve enough space for
// every span before choosing the nearest line, including adjoining minima.
function horizontalEdges(cards: Card[], count: number) {
	const edges = [...new Set(cards.flatMap((c) => [c.x, c.x + c.w]))].sort((a, b) => a - b);
	const spans = cards.map((c) => ({ left: c.x, right: c.x + c.w, min: minimumCells(c, count) }));
	const limits = new Map<number, number>();
	let max = count;
	for (const edge of [...edges].reverse()) {
		for (const span of spans) if (span.left === edge) max = Math.min(max, limits.get(span.right)! - span.min);
		limits.set(edge, max);
	}
	const result = new Map<number, number>();
	let low = 0;
	for (const edge of edges) {
		for (const span of spans) if (span.right === edge) low = Math.max(low, result.get(span.left)! + span.min);
		low = Math.max(low, Math.min(limits.get(edge)!, Math.round((edge * count) / 12)));
		result.set(edge, low);
	}
	return result;
}
function minimumCells(card: Card, count: number) {
	const min = widgetMinimum(card.kind, projectColumns(card));
	return Math.min(count, min ? Math.ceil(min.width / step) : Math.floor(count / 3));
}

// Project from the unchanged source each time the pane changes. Rounding a
// previous projection would drift on repeated sidebar toggles.
export function snapLayout(cards: Card[], width: number) {
	const count = Math.floor(width / step);
	if (count < 3) return cards;
	const active = cards.filter((c) => !c.off);
	const edges = horizontalEdges(active, count);
	const position = (i: number) => column((i * 12) / count);
	const placed: Card[] = [];
	const projected = new Map<string, Card>();
	for (const c of active.sort(order)) {
		const left = edges.get(c.x)!,
			right = edges.get(c.x + c.w)!;
		const x = position(Math.min(left, count - minimumCells(c, count)));
		const w = position(Math.min(right, count)) - x;
		const top = Math.round((c.y * scale) / step),
			end = Math.round(((c.y + c.h) * scale) / step);
		const min = Math.ceil((widgetMinimum(c.kind)?.height ?? 3 * scale) / step);
		const next = { ...c, x, w, y: (top * step) / scale, h: (Math.max(min, end - top) * step) / scale };
		// When a narrow pane cannot fit the combined minima, stack only collisions.
		for (const other of placed) if (intersectsX(next, other)) next.y = Math.max(next.y, other.y + other.h);
		placed.push(next);
		projected.set(c.id, next);
	}
	return cards.map((c) => projected.get(c.id) ?? c);
}

export type Box = { top: number; height: number };
// Content may exceed a preference. Only modules crossing the same columns
// need to clear its real bottom edge. These pixel offsets are never persisted.
export function projectBoxes(cards: Card[], heights: ReadonlyMap<string, number>) {
	const placed: Card[] = [];
	const boxes = new Map<string, Box>();
	for (const c of [...cards].sort(order)) {
		let top = c.y * scale;
		for (const previous of placed) {
			if (!intersectsX(c, previous)) continue;
			const box = boxes.get(previous.id)!;
			top = Math.max(top, box.top + box.height);
		}
		const height = Math.max(c.h * scale, heights.get(c.id) ?? 0);
		boxes.set(c.id, { top, height });
		placed.push(c);
	}
	return boxes;
}

// Start from the measured rectangle. All candidates, including the outer
// limit, are whole tracks. A shared edge is already a grid line.
export function gridPatch(
	cards: Card[],
	boxes: Box[],
	index: number,
	dx: number,
	dy: number,
	extent: number,
	resize = false,
): Partial<Card> {
	const c = cards[index],
		box = boxes[index];
	const count = Math.floor((extent || 1440) / step);
	if (!count) return {};
	const left = Math.round((c.x * count) / 12),
		right = Math.round(((c.x + c.w) * count) / 12);
	const top = Math.round(box.top / step),
		height = Math.round((box.height || c.h * scale) / step);
	const patch: Partial<Card> = {};
	const deltaX = Math.round(dx / step),
		deltaY = Math.round(dy / step);
	if (deltaX) {
		const x = resize
			? Math.min(
					count,
					Math.max(left + Math.ceil((minimumWidth(c, count * step) * count) / 12 - 0.00001), right + deltaX),
				)
			: Math.min(count - right + left, Math.max(0, left + deltaX));
		if (resize && x !== right) patch.w = column((x * 12) / count) - c.x;
		if (!resize && x !== left) {
			patch.x = column((x * 12) / count);
			patch.w = column(((x + right - left) * 12) / count) - patch.x;
		}
	}
	if (deltaY) {
		if (resize) {
			const min = Math.ceil((widgetMinimum(c.kind)?.height ?? 3 * scale) / step);
			const h = Math.min((30 * scale) / step, Math.max(min, height + deltaY));
			if (h !== height) {
				patch.h = (h * step) / scale;
				patch.sized = true;
			}
		} else {
			const y = Math.max(0, top + deltaY);
			if (y !== top) patch.y = (y * step) / scale;
		}
	}
	return patch;
}
