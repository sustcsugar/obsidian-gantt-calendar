/** @jest-environment jsdom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { MenuSections } from '../src/ui/components/MenuSections';

const sections = [
	{ items: [
		{ key: 'edit', title: 'Edit', onClick: () => { calls.push('edit'); } },
		{ key: 'schedule', title: 'Schedule', children: [
			{ key: 'p1', title: 'Postpone 1', onClick: () => { calls.push('p1'); } },
			{ key: 'p2', title: 'Postpone 3', onClick: () => { calls.push('p2'); } },
		] },
	] },
	{ items: [{ key: 'delete', title: 'Delete', onClick: () => { calls.push('delete'); } }] },
];
const calls: string[] = [];
let closed = 0;
const roots: ReturnType<typeof createRoot>[] = [];

async function setup() {
	const host = document.createElement('div');
	document.body.appendChild(host);
	const root = createRoot(host);
	await act(async () => { root.render(createElement(MenuSections, { sections, close: () => { closed++; }, context: true })); });
	roots.push(root);
	return { host, root };
}
const key = async (el: Element, k: string) => { await act(async () => { el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }); };
const tick = async (ms: number) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

describe('TSK-233 submenu keyboard and dismissal', () => {
	beforeEach(() => { calls.length = 0; closed = 0; document.body.innerHTML = ''; });
	afterEach(async () => { for (const r of roots.splice(0)) await act(async () => { r.unmount(); }); });

	it('ArrowRight opens the submenu and focuses its first item; clicking a child runs once and closes the menu', async () => {
		const { host } = await setup();
		const trigger = host.querySelector('[data-submenu-open]') as HTMLButtonElement;
		trigger.focus();
		await key(trigger, 'ArrowRight');
		await tick(20);
		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		const panel = document.querySelector('[data-gc-submenu-popup]') as HTMLElement;
		expect(panel).toBeTruthy();
		expect(document.activeElement?.textContent).toContain('Postpone 1');
		await act(async () => { (panel.querySelectorAll('button')[1] as HTMLButtonElement).click(); });
		expect(calls).toEqual(['p2']);
		expect(closed).toBe(1);
	});

	it('Escape in the submenu closes only that level and returns focus to the trigger', async () => {
		const { host } = await setup();
		const trigger = host.querySelector('[data-submenu-open]') as HTMLButtonElement;
		await key(trigger, 'Enter');
		await tick(20);
		const panel = document.querySelector('[data-gc-submenu-popup]')!;
		await key(panel.querySelector('button')!, 'Escape');
		await tick(20);
		expect(document.querySelector('[data-gc-submenu-popup]')).toBeNull();
		expect(closed).toBe(0);
		expect(document.activeElement).toBe(trigger);
		await key(trigger, 'ArrowLeft');
		expect(closed).toBe(0);
	});

	it('delegated Escape from the main menu handler and window resize close the submenu', async () => {
		const { host } = await setup();
		const trigger = host.querySelector('[data-submenu-open]') as HTMLButtonElement;
		await key(trigger, 'Enter');
		await tick(20);
		expect(document.querySelector('[data-gc-submenu-popup]')).toBeTruthy();
		await act(async () => { trigger.dispatchEvent(new Event('submenuescape')); });
		expect(document.querySelector('[data-gc-submenu-popup]')).toBeNull();
		expect(document.activeElement).toBe(trigger);
		await key(trigger, 'Enter');
		await tick(20);
		await act(async () => { window.dispatchEvent(new Event('resize')); });
		expect(document.querySelector('[data-gc-submenu-popup]')).toBeNull();
	});
});
