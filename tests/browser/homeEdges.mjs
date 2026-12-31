import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';

const cards = [
	['annual', 1.375, 2.125, 5.625, 7.125],
	['history', 7, 1.125, 5, 8.6875],
	['tasks', 0, 10, 8, 6],
	['focus', 8, 10, 4, 6],
	['projects', 0, 16, 12, 6],
	['review', 0, 22, 6, 6],
	['memo', 6, 22, 6, 6],
].map(([kind, x, y, w, h]) => ({ kind, id: kind, x, y, w, h, follow: true }));
const bundle = await build({
	entryPoints: ['tests/browser/homeCompact.jsx'],
	alias: { obsidian: resolve('tests/browser/host.js') },
	bundle: true,
	write: false,
	define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch(
	process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
);
try {
	const page = await browser.newPage({ viewport: { width: 1690, height: 1090 } });
	page.setDefaultTimeout(5000);
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') errors.push(m.text().slice(0, 200));
	});
	await page.route('http://home.test/', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: '<!doctype html><html lang="zh"><body class="theme-light"><section class="gantt-calendar-app" style="height:1060px;width:1261px;margin-left:83px"><header data-fixture-toolbar></header><main class="calendar-content"></main></section></body></html>',
		}),
	);
	const settle = () =>
		page.evaluate(async () => {
			for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
		});
	const click = (s) => page.locator('[data-' + s + ']').click();
	const saved = () => page.evaluate(() => localStorage.getItem('cards'));
	async function mount() {
		for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
		await page.evaluate((seed) => {
			window.fixtureLayout = JSON.parse(localStorage.getItem('cards')) ?? {
				version: 1,
				fineGrid: true,
				desktop: seed,
			};
			window.persistHome = (value) => localStorage.setItem('cards', JSON.stringify(value));
			HTMLElement.prototype.setCssProps = function (props) {
				for (const [k, v] of Object.entries(props)) this.style.setProperty(k, v);
			};
		}, cards);
		await page.addScriptTag({ content: bundle.outputFiles[0].text });
		await page.locator('[data-widget=annual] [data-portrait]').waitFor();
		await page.locator('[data-widget=history] [data-history]').waitFor();
		await settle();
	}
	async function measure() {
		await settle();
		return page.evaluate(() => {
			const svg = document.querySelector('[data-home-dots]'),
				p = svg.querySelector('pattern'),
				circle = p.querySelector('circle');
			const matrix = svg.getScreenCTM();
			const center = new DOMPoint(
				p.x.baseVal.value + circle.cx.baseVal.value,
				p.y.baseVal.value + circle.cy.baseVal.value,
			).matrixTransform(matrix);
			const dx = p.width.baseVal.value * matrix.a,
				dy = p.height.baseVal.value * matrix.d;
			const grid = document.querySelector('[data-layout-grid]').getBoundingClientRect();
			const boxes = {},
				errors = {};
			for (const node of document.querySelectorAll('[data-widget]')) {
				const b = node.getBoundingClientRect(),
					id = node.dataset.widget;
				boxes[id] = [b.left, b.top, b.right, b.bottom].map((n, i) =>
					i % 2 ? (n - center.y) / matrix.d : (n - center.x) / matrix.a,
				);
				errors[id] = boxes[id].map((n, i) => {
					const pitch = i % 2 ? dy / matrix.d : dx / matrix.a;
					return Math.abs(n - Math.round(n / pitch) * pitch);
				});
			}
			return {
				origin: [center.x, center.y],
				grid: [grid.x, grid.y, grid.width],
				pitch: [dx, dy],
				boxes,
				errors,
				gap:
					getComputedStyle(document.querySelector('[data-layout-grid]')).display === 'flex'
						? boxes.history[1] - boxes.annual[3]
						: boxes.history[0] - boxes.annual[2],
			};
		});
	}
	function check(r, pair = true) {
		assert.equal(Object.keys(r.boxes).length, 7);
		assert.equal(r.pitch[0], r.pitch[1]);
		assert(Math.max(...Object.values(r.errors).flat()) < 0.5, JSON.stringify(r.errors));
		if (pair) assert(Math.abs(r.gap) < 0.05);
		const boxes = Object.values(r.boxes);
		for (const [i, a] of boxes.entries()) {
			assert(a[0] >= -0.05 && a[1] >= -0.05 && a[2] <= (r.grid[2] * 24) / r.pitch[0] + 0.05);
			for (const b of boxes.slice(i + 1))
				assert(a[2] <= b[0] + 0.05 || b[2] <= a[0] + 0.05 || a[3] <= b[1] + 0.05 || b[3] <= a[1] + 0.05);
		}
	}
	await page.goto('http://home.test/');
	await mount();
	const browse = () =>
		page.locator('[data-widget]').evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
	const original = await browse();
	await click('home-edit');
	const initial = await measure();
	const prefix = process.env.EDGE_SHOTS;
	if (prefix) {
		await page.screenshot({ path: prefix + '.png' });
		await writeFile(prefix + '.json', JSON.stringify(initial, null, 2));
	}
	console.log(initial, errors);
	check(initial);
	await click('panel-close');
	const expanded = await measure();
	check(expanded);
	await click('panel-toggle');
	assert.deepEqual((await measure()).boxes, initial.boxes);
	await click('panel-close');
	assert.deepEqual((await measure()).boxes, expanded.boxes);
	assert.equal(await saved(), null);
	await click('layout-cancel');
	await settle();
	assert.deepEqual(await browse(), original);
	assert.equal(await saved(), null);
	await click('home-edit');
	await click('panel-close');
	const app = page.locator('.gantt-calendar-app');
	for (const [width, zoom, left] of [
		[1019, 1.375, 134],
		[937, 0.85, 307],
		[804, 1.25, 210],
		[520, 1, 16],
		[1261, 1, 83],
	]) {
		await app.evaluate(
			(n, [w, z, l]) => Object.assign(n.style, { width: w + 'px', zoom: String(z), marginLeft: l + 'px' }),
			[width, zoom, left],
		);
		const r = await measure();
		check(r);
		console.log(width, zoom, Math.max(...Object.values(r.errors).flat()), r.gap);
	}
	assert.deepEqual((await measure()).boxes, expanded.boxes);
	const scroll = page.locator('.calendar-content');
	await scroll.evaluate((n) => (n.scrollTop = 77));
	check(await measure());
	await scroll.evaluate((n) => (n.scrollTop = 0));
	async function drag(kind, handle, x, y, contact) {
		const b = await page.locator('[data-widget=' + kind + '] [data-' + handle + ']').boundingBox();
		const left = b.x + b.width / 2,
			top = b.y + b.height / 2;
		await page.mouse.move(left, top);
		await page.mouse.down();
		await page.mouse.move(left + x, top + y, { steps: 6 });
		const preview = await measure();
		check(preview, contact);
		await page.mouse.up();
		assert.deepEqual((await measure()).boxes, preview.boxes);
		return preview;
	}
	await drag('annual', 'edge=right', -24, 0, false);
	await drag('annual', 'edge=right', 24, 0, true);
	await drag('history', 'resize', -24, 24, true);
	await drag('history', 'move', 24, 0, false);
	const last = await drag('history', 'move', -24, 0, true);
	assert.equal(await saved(), null);
	await click('layout-save');
	await settle();
	const persisted = await saved();
	assert(JSON.parse(persisted).dotGrid);
	const savedBrowse = await browse();
	await page.reload();
	await mount();
	assert.deepEqual(await browse(), savedBrowse);
	await click('home-edit');
	await click('panel-close');
	const reloaded = await measure();
	check(reloaded);
	// At the same pane width the editor must leave all seven card boxes unchanged.
	const relative = (rows) => rows.map((r) => [r.x, r.y - rows[0].y, r.width, r.height]);
	assert.deepEqual(relative(await browse()), relative(savedBrowse));
	const tools = page.locator('[data-layout-controls]');
	assert.equal(await tools.count(), 7);
	assert(
		await tools.evaluateAll((nodes) =>
			nodes.every((n) => {
				const r = n.getBoundingClientRect(),
					p = n.parentElement.getBoundingClientRect(),
					grip = n.querySelector('[data-move]').getBoundingClientRect();
				return (
					getComputedStyle(n).position === 'absolute' &&
					grip.left - p.left <= 2 &&
					grip.top - p.top <= 2 &&
					grip.width >= 24 &&
					grip.height >= 24 &&
					r.left >= p.left &&
					r.right <= p.right &&
					r.top >= p.top &&
					r.bottom <= p.bottom
				);
			}),
		),
	);
	// The mock host leaves icon spans empty. Sample the painted badge itself so
	// the six foreground dots cannot mask a transparent background regression.
	const grip = page.locator('[data-widget=annual] [data-move]');
	const badge = grip.locator('[data-gc-icon]');
	const sample = async () => {
		const { data, width, height } = PNG.sync.read(await badge.screenshot());
		const center = 4 * (Math.floor(height / 2) * width + Math.floor(width / 2));
		return [...data.subarray(center, center + 3)];
	};
	for (const theme of ['dark', 'light']) {
		await page.evaluate((t) => (document.body.className = 'theme-' + t), theme);
		await page.mouse.move(2, 2);
		const rest = await sample();
		assert(rest[2] - rest[1] >= 10, 'Missing purple grip tint in ' + theme);
		await grip.hover();
		assert.equal(await grip.evaluate((n) => getComputedStyle(n.nextElementSibling).opacity), '1');
		await page.mouse.move(2, 2);
		assert.deepEqual(await sample(), rest);
	}
	assert.deepEqual(reloaded.boxes, last.boxes);
	await click('layout-save');
	await settle();
	assert.equal(await saved(), persisted);
	await app.evaluate((n) => (n.style.width = '917px'));
	await settle();
	await click('home-edit');
	check(await measure());
	await click('layout-save');
	await settle();
	assert.equal(await saved(), persisted);
	await app.evaluate((n) => (n.style.width = '1261px'));
	await settle();
	await click('home-edit');
	await click('panel-close');
	assert.deepEqual((await measure()).boxes, last.boxes);
	assert.deepEqual(errors, []);
	console.log('PASS');
} finally {
	await browser.close();
}
