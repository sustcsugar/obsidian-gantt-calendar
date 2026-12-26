/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { GCMainView } from '../src/GCMainView';
import { GCSidebarView } from '../src/GCSidebarView';
import { REVEAL_ICON, REVEAL_SVG } from '../src/revealIcon';

it('uses the plugin-owned Reveal mark in both tabs', () => {
	expect(REVEAL_ICON).toBe('gantt-calendar-reveal');
	expect(GCMainView.prototype.getIcon()).toBe(REVEAL_ICON);
	expect(GCSidebarView.prototype.getIcon()).toBe(REVEAL_ICON);
	const source = readFileSync('brand/compact.svg', 'utf8').split('\r\n').join('\n');
	expect(source).toContain(REVEAL_SVG);
	const svg = new DOMParser().parseFromString(source, 'image/svg+xml');
	expect(svg.documentElement.localName).toBe('svg');
	expect(svg.querySelectorAll('[id],image,script')).toHaveLength(0);
	for (const fill of ['#7054ec', '#4889ff', '#19cbb1']) {
		expect(svg.querySelectorAll(`[fill="${fill}"]`)).toHaveLength(1);
	}
});
