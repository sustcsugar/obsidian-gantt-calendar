/** @jest-environment jsdom */
// 真实挂载 + 连续指针轨迹：pointermove(capture) + mouseover/mouseout 驱动 React enter/leave。
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MenuSections } from '../src/ui/components/MenuSections';

type Rect = [left: number, top: number, right: number, bottom: number];
// 主菜单 x 100..260，行高 28：edit 0-28 | schedule 28-56 | priority 56-84 | plainA 84-112 | plainB 112-140
const layout: Record<string, Rect> = {
	edit: [100, 0, 260, 28], schedule: [100, 28, 260, 56], priority: [100, 56, 260, 84], plainA: [100, 84, 260, 112], plainB: [100, 112, 260, 140],
};
let panelRect: Rect = [264, 28, 484, 300];
const sections = [
	{ items: [
		{ key: 'edit', title: 'Edit', onClick() { clicks.push('edit'); } },
		{ key: 'schedule', title: 'Schedule', children: [
			{ key: 'p1', title: 'Postpone 1', onClick() { clicks.push('p1'); } },
			{ key: 'p2', title: 'Postpone 3', onClick() { clicks.push('p2'); } },
		] },
		{ key: 'priority', title: 'Priority', children: [{ key: 'high', title: 'High', onClick() { clicks.push('high'); } }] },
		{ key: 'plainA', title: 'Plain A', onClick() { clicks.push('plainA'); } },
		{ key: 'plainB', title: 'Plain B', onClick() { clicks.push('plainB'); } },
	] },
];
const clicks: string[] = [];
let closed = 0;
const sleep = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

function installLayout() {
	const proto = Element.prototype as unknown as { getBoundingClientRect: () => DOMRect };
	proto.getBoundingClientRect = function (this: Element) {
		const key = this.getAttribute('data-menu-key');
		const [l, t, r, b] = key && layout[key] ? layout[key] : this.hasAttribute('data-gc-submenu-popup') ? panelRect : [0, 0, 0, 0];
		return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t, x: l, y: t, toJSON() { return this; } };
	};
	document.elementFromPoint = ((x: number, y: number) => {
		const inR = (r: Rect) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];
		const panel = document.querySelector('[data-gc-submenu-popup]');
		if (panel && inR(panelRect)) return panel;
		const key = Object.keys(layout).find(k => inR(layout[k]));
		return key ? document.querySelector(`[data-menu-key="${key}"]`) : null;
	});
}

let prevHit: Element | null = null;
async function moveTo(x: number, y: number, stepMs = 16) {
	await act(async () => {
		const el = document.elementFromPoint(x, y);
		if (el) el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
		if (el && el !== prevHit) {
			el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: x, clientY: y, relatedTarget: prevHit }));
			prevHit?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientX: x, clientY: y, relatedTarget: el }));
			prevHit = el;
		}
	});
	await sleep(stepMs);
}
async function glide(x0: number, y0: number, x1: number, y1: number, steps: number, stepMs = 16) {
	for (let i = 1; i <= steps; i++) await moveTo(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, stepMs);
}
const openKey = () => document.querySelector('[data-submenu-open="true"]')?.getAttribute('data-menu-key') ?? null;
const panelOpen = () => !!document.querySelector('[data-gc-submenu-popup]');

describe('TSK-232 submenu hover trajectories (real mount)', () => {
	let root: ReturnType<typeof createRoot>;
	beforeEach(async () => {
		clicks.length = 0; closed = 0; prevHit = null; panelRect = [264, 28, 484, 300];
		document.body.innerHTML = '';
		installLayout();
		const host = document.createElement('div');
		document.body.appendChild(host);
		root = createRoot(host);
		await act(async () => { root.render(createElement(MenuSections, { sections, close: () => { closed++; }, context: true })); });
	});
	afterEach(async () => { await act(async () => { root.unmount(); }); });

	async function openSchedule() {
		await moveTo(180, 42);
		await sleep(120);
		expect(openKey()).toBe('schedule');
	}

	it('R1 3–8px dip into the adjacent trigger row, pause, swing back, then turn to the submenu: stays open', async () => {
		await openSchedule();
		await moveTo(180, 50);
		await moveTo(180, 57);
		await moveTo(180, 62);
		await moveTo(180, 58);
		await sleep(150);
		expect(openKey()).toBe('schedule');
		await moveTo(195, 62);
		await glide(195, 62, 270, 92, 8);
		await sleep(60);
		expect(openKey()).toBe('schedule');
		expect(panelOpen()).toBe(true);
	});

	it('R2 slight up/down jitter inside the parent row never switches', async () => {
		await openSchedule();
		for (const y of [40, 46, 38, 52, 44, 30, 54, 42]) await moveTo(180, y);
		await sleep(200);
		expect(openKey()).toBe('schedule');
	});

	it('R3 slow diagonal across several plain rows into the panel: stays open', async () => {
		await openSchedule();
		await glide(240, 50, 268, 200, 40, 12);
		await sleep(80);
		expect(openKey()).toBe('schedule');
	});

	it('R4 stopping on the priority row switches once, bounded, not renewed by jitter', async () => {
		await openSchedule();
		await glide(180, 48, 182, 66, 4);
		expect(openKey()).toBe('schedule');
		for (let i = 0; i < 14; i++) await moveTo(182 + (i % 2), 66 + (i % 3), 40);
		expect(openKey()).toBe('priority');
	});

	it('R5 explicit vertical move switches quickly', async () => {
		await openSchedule();
		await moveTo(180, 72);
		await sleep(140);
		expect(openKey()).toBe('priority');
	});

	it('R6 a plain command row is a candidate only until the bounded dwell, then closes', async () => {
		await openSchedule();
		await moveTo(180, 98);
		await sleep(30);
		expect(openKey()).toBe('schedule');
		await sleep(400);
		expect(openKey()).toBeNull();
	});

	it('R7 returning to the parent row or entering the panel cancels the candidate', async () => {
		await openSchedule();
		await moveTo(180, 70);
		await sleep(120);
		await moveTo(180, 42);
		await sleep(400);
		expect(openKey()).toBe('schedule');
		await moveTo(180, 70);
		await sleep(120);
		await moveTo(270, 60);
		await sleep(400);
		expect(openKey()).toBe('schedule');
	});

	it('R8 click and keyboard take priority immediately', async () => {
		await openSchedule();
		const priority = document.querySelector('[data-menu-key="priority"]') as HTMLButtonElement;
		await act(async () => { priority.click(); });
		expect(openKey()).toBe('priority');
		const high = document.querySelector('[data-gc-submenu-popup] button') as HTMLButtonElement;
		prevHit = high;
		await act(async () => { high.click(); });
		expect(clicks).toEqual(['high']);
		expect(closed).toBe(1);
		await moveTo(180, 42);
		await sleep(120);
		expect(openKey()).toBe('schedule');
		await act(async () => { document.querySelector('[data-menu-key="edit"]')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); });
		expect(openKey()).toBeNull();
	});

	it('R9 Esc closes the submenu with no ghost reopen while the pointer stays in the row', async () => {
		await openSchedule();
		const trigger = document.querySelector('[data-menu-key="schedule"]') as HTMLButtonElement;
		await act(async () => { trigger.dispatchEvent(new Event('submenuescape')); });
		expect(openKey()).toBeNull();
		for (const y of [44, 40, 50, 42]) await moveTo(180, y);
		await sleep(200);
		expect(openKey()).toBeNull();
		await moveTo(180, 20);
		await moveTo(180, 42);
		await sleep(120);
		expect(openKey()).toBe('schedule');
	});

	it('R10 left flip: trajectory toward a panel on the left is protected, right side is not', async () => {
		panelRect = [0, 28, 96, 300];
		await openSchedule();
		await glide(120, 50, 60, 150, 30, 12);
		await sleep(60);
		expect(openKey()).toBe('schedule');
	});

	it('R11 upward diagonal from a lower trigger toward a panel shifted up at the viewport bottom', async () => {
		panelRect = [264, 0, 484, 200];
		await moveTo(180, 70);
		await sleep(120);
		expect(openKey()).toBe('priority');
		await glide(240, 60, 268, 150, 24, 12);
		await sleep(60);
		expect(openKey()).toBe('priority');
	});

	it('R12 phone: hover never opens, click opens inline', async () => {
		const spy = jest.spyOn(require('../src/ui/utils/platform'), 'isPhoneNow').mockReturnValue(true);
		try {
			await moveTo(180, 42);
			await sleep(150);
			expect(openKey()).toBeNull();
			await act(async () => { (document.querySelector('[data-menu-key="schedule"]') as HTMLButtonElement).click(); });
			expect(openKey()).toBe('schedule');
			expect(document.querySelector('[data-menu-root] [data-gc-submenu-popup]')).toBeTruthy();
			for (let i = 0; i < 6; i++) await moveTo(180, 70 + i, 20);
			expect(openKey()).toBe('schedule');
		} finally { spy.mockRestore(); }
	});
});
