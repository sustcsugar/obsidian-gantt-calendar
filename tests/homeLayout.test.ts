import { gridPatch, projectBoxes, step, snapLayout } from '../src/ui/views/home/geometry';
import { filterRows, reviewFor } from '../src/ui/views/home/rows';
import type { GCTask } from '../src/types';
import { toggleModule, defaults, place, readLayout, addCard } from '../src/ui/views/home/layout';
test('fresh 8+4, legacy review, cancelled edits and separate mobile order', () => {
	const fresh = defaults(null),
		old = defaults({ homeHideAnnual: true });
	expect(fresh.slice(0, 2).map((c) => [c.kind, c.w])).toEqual([
		['tasks', 8],
		['focus', 4],
	]);
	expect(old[0].kind).toBe('review');
	expect(old.find((c) => c.kind === 'annual')?.off).toBe(true);
	const next = place(addCard(fresh, 'tasks'), fresh[0].id, { x: 10, w: 1, h: 1 });
	expect(next[0].w).toBeGreaterThanOrEqual(4);
	expect(next[0].x + next[0].w).toBeLessThanOrEqual(12);
	expect(fresh[0].w).toBe(8);
	expect(next.at(-1)?.follow).toBe(false);
	expect(readLayout({ homeLayouts: { version: 99 } }, false).invalid).toBe(true);
});
test('fixed conditions intersect only following selections and share review indices', () => {
	const today = new Date(2026, 11, 29);
	const tasks = [
		{ description: 'one', dueDate: today, tags: ['work'] },
		{ description: 'two', dueDate: new Date(2026, 11, 28), tags: ['work'] },
	] as GCTask[];
	const card = { ...addCard([], 'tasks')[0], tag: '#work' };
	const filters = { date: '2026-12-29' };
	expect(filterRows(tasks, card, today, filters, true)).toHaveLength(2);
	expect(filterRows(tasks, { ...card, follow: true }, today, filters, true)).toEqual([tasks[0]]);
	expect(reviewFor(tasks)).toBe(reviewFor(tasks));
});
test('phone snapshot survives desktop changes and settings toggles affect one device', () => {
	const desktop = defaults(null),
		raw = { version: 1, desktop };
	const phone = readLayout({ homeLayouts: raw }, true);
	const seeded = phone.save(phone.cards);
	const toggled = toggleModule({ homeLayouts: seeded }, false, 'focus', false);
	expect(readLayout({ homeLayouts: toggled }, false).cards.find((c) => c.kind === 'focus')?.off).toBe(true);
	expect(readLayout({ homeLayouts: toggled }, true).cards.find((c) => c.kind === 'focus')?.off).toBe(false);
	expect(readLayout({ homeLayouts: toggled }, true).cards.map((c) => c.kind)).toEqual(desktop.map((c) => c.kind));
});
test('corrupt fields and overlapping geometry are preserved for recovery', () => {
	const cards = defaults(null);
	const broken = { version: 1, desktop: [cards[0], { ...cards[1], x: 0 }] };
	expect(readLayout({ homeLayouts: broken }, false).invalid).toBe(true);
	expect(readLayout({ homeLayouts: { version: 1, desktop: [{ ...cards[0], palette: 'bad' }] } }, false).invalid).toBe(
		true,
	);
	expect(broken.desktop[1].x).toBe(0);
});

test('quarter columns and eighth rows round-trip and still reject fractional overlaps', () => {
	const first = defaults(null)[0];
	const grid = [
		{ ...first, w: 7.75, h: 6.125 },
		{ ...first, id: 'copy', x: 7.75, w: 4.25, h: 5.875 },
	];
	const saved = readLayout({}, false).save(grid);
	expect(readLayout({ homeLayouts: saved }, false).invalid).toBe(false);
	expect(readLayout({ homeLayouts: saved }, false).cards).toEqual(grid);
	expect(readLayout({ homeLayouts: { ...saved, desktop: [grid[0], { ...grid[1], x: 7.5 }] } }, false).invalid).toBe(
		true,
	);
});

test('a tall card slots under just the columns it crosses, even when the right card grows', () => {
	const template = defaults(null)[0];
	const cards = [
		{ ...template, id: 'left', w: 4 },
		{ ...template, id: 'middle', x: 4, w: 4 },
		{ ...template, id: 'right', x: 8, w: 4, h: 9 },
		{ ...template, id: 'lower', y: 9, h: 8 },
	];
	const heights = new Map([
		['left', 419],
		['middle', 410],
		['right', 765],
		['lower', 513],
	]);
	const positions = projectBoxes(cards, heights);
	const drag = gridPatch(
		cards,
		cards.map((c) => positions.get(c.id)!),
		3,
		0,
		-155,
		1200,
	);
	expect(drag.y).toBe(432 / 64);
	const placed = place(cards, 'lower', drag);
	const after = projectBoxes(placed, heights);
	expect(after.get('lower')).toEqual({ top: 432, height: 513 });
	const grown = place(placed, 'right', { h: 14 });
	for (const id of ['left', 'middle', 'lower']) expect(projectBoxes(grown, heights).get(id)).toEqual(after.get(id));
});
test('legacy empty bands compact once and fine grid gaps survive another save', () => {
	const legacy = defaults(null).slice(0, 3);
	legacy[2].y = 12;
	const layout = readLayout({ homeLayouts: { version: 1, desktop: legacy } }, false);
	expect(layout.cards[2].y).toBe(6);
	expect(legacy[2].y).toBe(12);
	const phone = readLayout({ homeLayouts: { version: 1, desktop: legacy } }, true);
	expect(phone.save(phone.cards).desktop).toEqual(legacy);
	const moved = layout.save(legacy);
	expect(readLayout({ homeLayouts: moved }, false).cards[2].y).toBe(12);
});

test('absolute edges snap to dots, bounds and legacy neighbours without drifting', () => {
	const c = { ...defaults(null)[0], x: 0, y: 1.125, w: 6 };
	const resize = (dx: number, dy: number) => gridPatch([c], [{ top: 72, height: 384 }], 0, dx, dy, 1200, true);
	expect(step).toBe(24);
	expect(resize(11, -11)).toEqual({});
	expect(resize(13, -13).w).toBeCloseTo(6.24, 5);
	expect(resize(13, -13).h).toBe(5.625);
	const other = { ...c, id: 'copy', x: 6.25, w: 4 };
	const boxes = [c, other].map(() => ({ top: 72, height: 384 }));
	for (const sizing of [true, false]) {
		const projected = snapLayout([c, other], 1200);
		const patch = gridPatch(projected, boxes, 0, 13, 0, 1200, sizing);
		const next = place(projected, c.id, patch);
		expect(next[0].x + next[0].w).toBe(projected[1].x);
		expect(next[1].y).toBe(c.y);
		expect(readLayout({ homeLayouts: readLayout({}, false).save(next) }, false).cards).toEqual(next);
	}
	let card = c;
	for (let i = 0; i < 100; i++) {
		const patch = gridPatch([card], boxes, 0, i % 2 ? -24 : 24, 0, 1177);
		card = { ...card, ...patch };
	}
	expect(card.x).toBe(0);
	expect(gridPatch([c], boxes, 0, 9999, 0, 1177, true).w).toBe(12);
});
test('compact minima round up on the visible grid and survive reload', () => {
	const [task, focus] = defaults(null);
	for (const [card, width] of [
		[{ ...focus, x: 0, w: 8 }, 240],
		[{ ...task, kind: 'projects', projectColumns: 1 }, 216],
		[{ ...task, kind: 'projects', projectColumns: 2 }, 432],
		[task, 408],
	] as const) {
		const patch = gridPatch([card], [{ top: 0, height: 384 }], 0, -9999, -9999, 1200, true);
		expect(patch.w! * 100).toBeCloseTo(width, 3);
		expect(patch.h! * 64).toBe(card.kind === 'focus' ? 312 : 192);
		const saved = readLayout({}, false).save(place([card], card.id, patch));
		expect(readLayout({ homeLayouts: saved }, false).cards).toEqual(saved.desktop);
		expect(
			readLayout(
				{
					homeLayouts: {
						...saved,
						desktop: [{ ...card, projectColumns: 3 }],
					},
				},
				false,
			).invalid,
		).toBe(true);
	}
});

test('corners may meet, but crossing an edge pushes only the intersecting neighbour', () => {
	const a = { ...defaults(null)[0], w: 6, h: 6 };
	const b = { ...a, id: 'other', x: 6, y: 6 };
	expect(place([a, b], a.id, {})).toEqual([a, b]);
	const sizes = [
		{ top: 0, height: 384 },
		{ top: 384, height: 384 },
	];
	for (const resize of [true, false]) {
		const patch = gridPatch([a, b], sizes, 0, 24, 24, 1200, resize);
		const moved = place([a, b], a.id, patch);
		expect(moved[1].y).toBe(moved[0].y + moved[0].h);
		expect(readLayout({ homeLayouts: readLayout({}, false).save(moved) }, false).invalid).toBe(false);
	}
});

test('whole shared tracks on entry, across responsive layouts and after saving', () => {
	const legacy = [
		{ ...defaults(null)[0], kind: 'annual' as const, x: 1.375, w: 5.625, y: 2.125, h: 7.125 },
		{ ...defaults(null)[2], kind: 'history' as const, x: 7, w: 5, y: 1.125, h: 8.6875 },
	];
	const before = JSON.stringify(legacy);
	for (const width of [981, 1199, 803, 1440]) {
		const next = snapLayout(legacy, width);
		expect(next[0].x + next[0].w).toBe(next[1].x);
		for (const c of next) {
			for (const v of [c.x, c.w])
				expect((v * Math.floor(width / 24)) / 12).toBeCloseTo(Math.round((v * Math.floor(width / 24)) / 12), 5);
			for (const v of [c.y, c.h]) expect((v * 64) % 24).toBe(0);
		}
		expect(snapLayout(next, width)).toEqual(next);
		expect(readLayout({ homeLayouts: readLayout({}, false).save(next) }, false).invalid).toBe(false);
	}
	expect(JSON.stringify(legacy)).toBe(before);
});

test('three shared thirds fit without a phantom wrap and compact widgets reserve whole cells', () => {
	const base = defaults(null)[0];
	const thirds = [0, 4, 8].map((x) => ({ ...base, id: String(x), x, w: 4 }));
	for (let count = 16; count <= 60; count++) {
		const result = snapLayout(thirds, count * 24 + 11);
		expect(result[0].x + result[0].w).toBe(result[1].x);
		expect(result[1].x + result[1].w).toBe(result[2].x);
		expect(result[2].x + result[2].w).toBe(12);
		expect(result.map((c) => c.y)).toEqual([0, 0, 0]);
		expect(readLayout({ homeLayouts: readLayout({}, false).save(result) }, false).invalid).toBe(false);
	}
	const compact = snapLayout(
		[
			{ ...base, kind: 'focus', w: 3, h: 3 },
			{ ...base, id: 'other', kind: 'projects', projectColumns: 2, x: 3, w: 9 },
		],
		701,
	);
	expect(compact[0].h * 64).toBe(312);
	expect((compact[0].w * 696) / 12).toBeCloseTo(240);
	expect(compact[0].w).toBe(compact[1].x);
	expect((compact[1].w * 696) / 12).toBeGreaterThan(412);
});
