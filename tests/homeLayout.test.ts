import { movePatch, projectBoxes, resizePatch } from '../src/ui/views/home/geometry';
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
	const drag = movePatch(
		cards,
		cards.map((c) => positions.get(c.id)!),
		3,
		0,
		-10,
	);
	expect(drag).toEqual({ x: 0, y: 6 });
	const placed = place(cards, 'lower', drag);
	const after = projectBoxes(placed, heights);
	expect(after.get('lower')).toEqual({ top: 431, height: 513 });
	const grown = place(placed, 'right', resizePatch(cards[2], 765, 0, 20));
	heights.set('right', 845);
	const resized = projectBoxes(grown, heights);
	for (const id of ['left', 'middle', 'lower']) expect(resized.get(id)).toEqual(after.get(id));
	const settings = { homeLayouts: readLayout({}, false).save(grown) };
	expect(readLayout(settings, false).cards).toEqual(grown);
	expect(resizePatch(cards[3], 513, -1, 1)).toMatchObject({ w: 7.875, h: (513 + 4 + 12) / 64 });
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

test('one eighth column and four pixel moves persist without rounding old coordinates', () => {
	const c = { ...defaults(null)[0], x: 0.25, y: 1.125 };
	const patch = movePatch([c], [{ top: 72, height: 372 }], 0, 1, 1);
	expect(patch).toEqual({ x: 0.375, y: 1.1875 });
	const moved = place([c], c.id, patch);
	expect(readLayout({ homeLayouts: readLayout({}, false).save(moved) }, false).cards).toEqual(moved);
	expect(place(moved, c.id, { x: 15, y: -1 })[0]).toMatchObject({ x: 4, y: 0 });
});

test('compact minima round up at the current pitch, switch columns and survive a reload', () => {
	const [task, focus, , projects] = defaults(null);
	const clock = resizePatch(focus, 372, -100, -100, 1212);
	expect(clock).toMatchObject({ w: 2.5, h: 4.875 });
	expect(resizePatch({ ...focus, ...clock }, 318, 0, 1, 1212).h).toBe(4.9375);
	const single = resizePatch({ ...projects, projectColumns: 1 }, 372, -100, 0, 1212);
	expect(single.w).toBe(2.375);
	const pair = resizePatch({ ...projects, projectColumns: 2 }, 372, -100, 0, 1212);
	expect(pair.w).toBe(4.25);
	const cards = place([task, focus, projects], focus.id, clock);
	const saved = readLayout({}, false).save(place(cards, projects.id, { ...single, projectColumns: 1 }));
	expect(readLayout({ homeLayouts: saved }, false).cards).toEqual(saved.desktop);
	expect(
		readLayout({ homeLayouts: { ...saved, desktop: [{ ...projects, projectColumns: 3 }] } }, false).invalid,
	).toBe(true);
	expect(resizePatch(task, 372, -100, 0, 1212).w).toBe(4);
});
