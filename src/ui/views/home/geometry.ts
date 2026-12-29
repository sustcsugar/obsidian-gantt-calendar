import { intersectsX, order, type Card } from './layout';

export const gap = 12;
export const scale = 64;
export const columns = 48;
export const step = 8;
export type Box = { top: number; height: number };
const row = (px: number) => (Math.round(px / step) * step) / scale;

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
			top = Math.max(top, box.top + box.height + gap);
		}
		const height = Math.max(c.h * scale - gap, heights.get(c.id) ?? 0);
		boxes.set(c.id, { top, height });
		placed.push(c);
	}
	return boxes;
}

export function resizePatch(c: Card, height: number, dx: number, dy: number): Partial<Card> {
	return {
		w: Math.max(4, Math.min(12 - c.x, c.w + dx / 4)),
		...(dy ? { h: (Math.round(height || c.h * scale - gap) + gap + dy * step) / scale, sized: true } : {}),
	};
}

export function movePatch(cards: Card[], boxes: Box[], index: number, dx: number, dy: number) {
	const card = cards[index],
		moving = { ...card, x: Math.max(0, Math.min(12 - card.w, card.x + dx / 4)) };
	if (!dy) return { x: moving.x, y: card.y };
	const top = boxes[index].top + dy * step;
	let below: number | undefined;
	for (const [i, other] of cards.entries()) {
		if (i === index || !intersectsX(moving, other)) continue;
		const box = boxes[i],
			bottom = box.top + box.height + gap;
		// A partial slot can accept a tall card: anchor to its nearest ledge
		// rather than testing whether the entire moving rectangle fits.
		const partial = dy < 0 && bottom <= boxes[index].top && boxes[index].top - bottom < boxes[index].height;
		if (top >= box.top + box.height / 2 && (top <= bottom + step || partial)) {
			below = Math.max(below ?? 0, other.y + other.h);
		}
	}
	return { x: moving.x, y: below ?? row(top) };
}
