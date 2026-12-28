import { SubmenuIntent } from '../src/ui/components/submenuIntent';
import { placeSubmenu, buildSafePolygon, pointInPolygon, exitDirection, type RectLike } from '../src/ui/components/submenuGeometry';

const rect = (left:number, top:number, width:number, height:number):RectLike => ({ left, top, width, height, right:left+width, bottom:top+height });
const vw = { width: 1200, height: 800 };

describe('TSK-231 submenu placement', () => {
	const trigger = rect(100, 100, 160, 28), panel = { width: 220, height: 300 };
	it('opens to the right by default', () => {
		expect(placeSubmenu(trigger, panel, vw)).toEqual({ side:'right', x:264, y:100 });
	});
	it('flips left at the right edge', () => {
		const p = placeSubmenu(rect(1000, 100, 160, 28), panel, vw);
		expect(p.side).toBe('left');
		expect(p.x + panel.width).toBe(1000 - 4);
	});
	it('shifts up at the bottom edge and clamps on narrow windows', () => {
		expect(placeSubmenu(rect(100, 700, 160, 28), panel, vw).y).toBe(800 - 8 - 300);
		const narrow = placeSubmenu(rect(150, 100, 160, 28), panel, { width: 400, height: 800 });
		expect(narrow.side).toBe('left');
		expect(narrow.x).toBeGreaterThanOrEqual(8);
	});
});

describe('TSK-232 safe polygon', () => {
	const trigger = rect(100, 100, 160, 28);
	const panelRight = rect(264, 100, 220, 300);
	it.each([panelRight, rect(-124, 100, 220, 300)])('switches at 90ms after an unambiguous vertical exit (panel left=$left)', panel => {
		const intent = new SubmenuIntent();
		intent.bind(trigger, panel);
		intent.sample(180, 114, 0, { row: true, panel: false, candidate: null });
		const move = (ms: number) => intent.sample(180, 145, ms, { row: false, panel: false, candidate: 'priority' });
		expect(move(10)).toEqual({ action: null, deadline: 100 });
		expect(move(99).action).toBeNull();
		expect(move(100).action).toEqual({ type: 'switch', key: 'priority' });
	});

	it('keeps a diagonal path to a lower target inside (right side)', () => {
		const poly = buildSafePolygon(trigger, panelRight, 'right', 'down', 200);
		for (let t = 0; t <= 1; t += 0.05) {
			const x = 200 + (264 - 200) * t, y = 128 + (240 - 128) * t;
			expect(pointInPolygon([x, y], poly)).toBe(true);
		}
		expect(pointInPolygon([250, 200], poly)).toBe(true); // inside the wedge
	});
	it('releases immediately when moving straight down to the adjacent item', () => {
		const poly = buildSafePolygon(trigger, panelRight, 'right', 'down', 120);
		expect(pointInPolygon([120, 134], poly)).toBe(false);
		expect(pointInPolygon([120, 140], poly)).toBe(false);
	});
	it('mirrors for the left side and bounds the extension', () => {
		const panelLeft = rect(0, 100, 96, 400);
		const poly = buildSafePolygon(rect(200, 100, 160, 28), panelLeft, 'left', 'down', 300);
		expect(pointInPolygon([205, 150], poly)).toBe(true);
		expect(pointInPolygon([350, 134], poly)).toBe(false);
		const ext = buildSafePolygon(trigger, rect(264, 100, 220, 600), 'right', 'down', 200);
		expect(ext).toContainEqual([264, 128 + 160]);
		expect(buildSafePolygon(trigger, rect(264, 0, 220, 300), 'right', 'up', 200)).toContainEqual([264, 0]);
	});
	it('has no extension for a neutral/horizontal exit', () => {
		expect(buildSafePolygon(trigger, panelRight, 'right', 'none')).toHaveLength(4);
		expect(exitDirection([150, 110], [260, 112])).toBe('none');
		expect(exitDirection([150, 110], [152, 125])).toBe('down');
		expect(exitDirection([150, 125], [151, 110])).toBe('up');
	});
});
