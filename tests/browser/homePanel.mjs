import assert from 'node:assert/strict';

// Called with a Home fixture already in edit mode, inside a scrollable desktop leaf.
export async function checkHomePanel(page, root = '', capture = async () => {}) {
	const el = (name) => page.locator(root + '[data-' + name + ']').first();
	const panel = el('layout-panel'),
		grip = el('panel-actions');
	const frame = () =>
		page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	const bounds = () =>
		panel.evaluate((node) => {
			const view = node.closest('.calendar-content'),
				v = view.getBoundingClientRect(),
				b = node.getBoundingClientRect();
			return [
				b.left - v.left - view.clientLeft,
				v.left + view.clientLeft + view.clientWidth - b.right,
				b.top - v.top,
				v.bottom - b.bottom,
			];
		});
	const drag = async (x, y, interrupt) => {
		const g = await grip.boundingBox();
		await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
		await page.mouse.down();
		assert(await grip.evaluate((e) => e.hasAttribute('data-dragging')));
		await page.mouse.move(x, y, { steps: 5 });
		if (interrupt) await interrupt();
		await page.mouse.up();
		await frame();
		assert(!(await grip.evaluate((e) => e.hasAttribute('data-dragging'))));
		return bounds();
	};
	// Wait for the menu inset and the grid ResizeObserver before taking the baseline.
	await frame();
	await frame();
	const box = await panel.boundingBox();
	const original = await el('layout-grid').evaluate((e) => [...e.children].map((n) => n.style.cssText));
	const [w, h] = await page.evaluate(() => [innerWidth, innerHeight]);
	const first = await drag(1, 1);
	const last = await drag(w - 1, h - 1);
	assert([first[0], first[2], last[1], last[3]].every((n) => Math.abs(n - 8) < 1));
	await capture('bottom-right');
	await drag(100, 240, () => page.evaluate(() => window.dispatchEvent(new Event('blur'))));
	await drag(320, 320);
	const moved = await panel.boundingBox();
	assert(moved.x < box.x);
	await capture('moved');
	assert.deepEqual(await el('layout-grid').evaluate((e) => [...e.children].map((n) => n.style.cssText)), original);
	await el('panel-close').click();
	await el('panel-toggle').click();
	await frame();
	assert.deepEqual(await panel.boundingBox(), moved);
	const count = await page.locator(root + '[data-widget]').count();
	await el('add-card=tasks').click();
	await frame();
	assert.equal(await page.locator(root + '[data-widget]').count(), count + 1);
	await el('panel-back').click();
	await frame();
	assert.deepEqual(await panel.boundingBox(), moved);
	await el('layout-cancel').click();
	await frame();
	assert.equal(await el('home-dots').count(), 0);
	assert.equal(await panel.count(), 0);
	await el('home-edit').click();
	await frame();
	assert(Math.abs((await bounds())[1] - 8) < 1);
	assert.equal(await page.locator(root + '[data-widget]').count(), count);
	await el('layout-save').click();
	await frame();
	assert.equal(await panel.count(), 0);
	await el('home-edit').click();
	await frame();
	assert(Math.abs((await bounds())[1] - 8) < 1);
	return { first, last, moved };
}

async function checkGrid(page) {
	const click = (name) => page.locator('[data-' + name + ']').click();
	await click('add-card=tasks');
	await click('panel-close');
	const frame = () =>
		page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	const measure = async () => {
		await frame();
		return page.evaluate(() => {
			const rect = (s) => document.querySelector('[data-' + s + ']').getBoundingClientRect();
			const g = rect('home-dots'),
				a = rect('widget=focus'),
				b = rect('widget=projects'),
				c = rect('widget=tasks');
			return {
				origin: [g.x, g.y],
				width: rect('layout-grid').width,
				right: a.right - g.x,
				bottom: a.bottom - g.y,
				gaps: [b.left - a.right, c.top - a.bottom],
			};
		});
	};
	const drag = async (selector, x, y) => {
		const b = await page.locator('[data-widget=focus] [data-' + selector + ']').boundingBox();
		const left = b.x + b.width / 2,
			top = b.y + b.height / 2;
		await page.mouse.move(left, top);
		await page.mouse.down();
		await page.mouse.move(left + x, top + y, { steps: 6 });
		const preview = await measure();
		await page.mouse.up();
		assert.deepEqual(await measure(), preview);
		return preview;
	};
	const shot = async (name) => {
		if (process.env.GRID_SHOTS)
			await page.screenshot({
				path: process.env.GRID_SHOTS + '-' + name + '.png',
			});
	};
	const start = await measure();
	await shot('contact');
	assert.equal(start.right, 384);
	// The first card touches the project board on its right and the task list below.
	// Keep each grip and each adjacent resize target on its own side of the seam.
	for (const selector of [
		'[data-widget=focus] [data-move]',
		'[data-widget=projects] [data-move]',
		'[data-widget=tasks] [data-move]',
		'[data-widget=focus] [data-edge=right]',
		'[data-widget=focus] [data-edge=bottom]',
		'[data-widget=focus] [data-resize]',
	]) {
		const button = page.locator(selector);
		await button.hover();
		assert(
			await button.evaluate((node) => {
				const r = node.getBoundingClientRect();
				const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
				return node.contains(hit);
			}),
			selector,
		);
	}
	const intrinsic = await page.addStyleTag({ content: '[data-widget=focus]{min-height:398.78125px!important}' });
	await frame();
	assert.deepEqual((await measure()).gaps, [0, 0]);
	assert.equal((await measure()).bottom, 408);
	await intrinsic.evaluate((n) => n.remove());
	await frame();

	const first = await drag('resize', -24, -24);
	const next = await drag('resize', -24, -24);
	await shot('resize');
	console.log({ start, first, next });
	assert.deepEqual(start.gaps, [0, 0]);
	assert(Math.abs(first.right - next.right - 24) < 0.03);
	assert.equal(first.bottom - next.bottom, 24);
	assert(Math.abs(next.right - 24 * Math.round(next.right / 24)) < 0.03);
	assert.equal(next.bottom % 24, 0);
	assert.deepEqual(await drag('edge=right', 11, 19), next);
	assert.equal((await drag('edge=right', 24, 30)).right, 360);
	assert.equal((await drag('edge=bottom', 30, 24)).bottom, 360);
	assert.deepEqual((await drag('move', 24, 24)).gaps, [0, 0]);
	assert.deepEqual((await drag('move', -24, -24)).gaps, [24, 24]);
	assert.deepEqual((await drag('resize', 24, 24)).gaps, [0, 0]);
	await drag('edge=right', -48, 0);
	await click('layout-cancel');
	await click('home-edit');
	assert.equal(await page.locator('[data-widget=tasks]').count(), 0);
	await click('add-card=tasks');
	await click('panel-close');
	assert.deepEqual(await measure(), start);
	const saved = await drag('resize', -56, -48);
	await click('layout-save');
	await click('home-edit');
	await click('panel-close');
	assert.deepEqual(await measure(), saved);
	const cdp = await page.context().newCDPSession(page);
	try {
		await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
		const tools = page.locator('[data-widget=focus] [data-layout-controls]');
		const grip = tools.locator('[data-move]');
		const settings = tools.locator('button').nth(1);
		await frame();
		const b = await grip.boundingBox();
		const tap = async (button) => {
			const r = await button.boundingBox();
			await cdp.send('Input.dispatchTouchEvent', {
				type: 'touchStart',
				touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }],
			});
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			await frame();
		};
		const origin = await page.locator('[data-widget=focus]').boundingBox();
		assert(b.height >= 44 && b.width >= 24);
		assert.equal(b.x, origin.x);
		assert.equal(b.y, origin.y);
		for (const dx of [24, -24]) {
			const box = await grip.boundingBox();
			for (const [type, offset] of [
				['touchStart', 0],
				['touchMove', dx],
				['touchEnd', dx],
			]) {
				await cdp.send('Input.dispatchTouchEvent', {
					type,
					touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + 8 + offset, y: box.y + 22 }],
				});
				await frame();
			}
			assert.equal((await measure()).right, saved.right + Math.max(0, dx));
		}
		await tap(grip);
		assert.equal(await settings.evaluate((n) => getComputedStyle(n).opacity), '1');
		await tap(settings);
		await page.locator('[data-layout-panel] input').first().waitFor();
		await click('panel-close');
		await frame();
		await frame();
		assert.deepEqual(await measure(), saved);
		const handle = await page.locator('[data-widget=focus] [data-edge=right]').boundingBox();
		for (const [type, dx] of [
			['touchStart', 0],
			['touchMove', 24],
			['touchEnd', 24],
		]) {
			await cdp.send('Input.dispatchTouchEvent', {
				type,
				touchPoints: type === 'touchEnd' ? [] : [{ x: handle.x + 7 + dx, y: handle.y + 18 }],
			});
			await frame();
		}
		assert.equal((await measure()).right, saved.right + 24);
	} finally {
		await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
		await cdp.detach();
	}
	await drag('edge=right', -24, 0);
	const view = page.locator('.calendar-content');
	await page.locator('.gantt-calendar-app').evaluate((n) => (n.style.height = '620px'));
	const grip = await page.locator('[data-widget=focus] [data-edge=bottom]').boundingBox();
	await page.mouse.move(grip.x + 10, grip.y + 6);
	await page.mouse.down();
	await view.evaluate((n) => (n.scrollTop = 24));
	await frame();
	await page.mouse.up();
	assert.equal((await measure()).bottom, saved.bottom + 24);
	await view.evaluate((n) => (n.scrollTop = 0));
	for (const [width, zoom] of [
		[1013, 0.8],
		[937, 1.25],
	]) {
		await page.locator('.gantt-calendar-app').evaluate(
			(n, [w, z]) => {
				n.style.width = w + 'px';
				n.style.zoom = String(z);
			},
			[width, zoom],
		);
		await frame();
		const aligned = await drag('edge=right', 24 * zoom, 0);
		const moved = await drag('edge=right', 24 * zoom, 0);
		assert(Math.abs((moved.right - aligned.right) / zoom - 24) < 0.05);
		assert(Math.abs(moved.right / zoom - Math.round(moved.right / zoom / 24) * 24) < 0.05);
	}
	await page.locator('.gantt-calendar-app').evaluate((n) => {
		n.style.width = '520px';
		n.style.height = '900px';
		n.style.zoom = '1';
	});
	await frame();
	assert.equal(await page.locator('[data-edge]:visible').count(), 0);
	assert(await page.locator('[data-layout-grid]').evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
	await page.locator('.gantt-calendar-app').evaluate((n) => (n.style.width = '1200px'));
	await click('layout-cancel');
	await click('home-edit');
}

if (import.meta.main) {
	const { build } = await import('esbuild');
	const { chromium } = await import('playwright-core');
	const { resolve } = await import('node:path');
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
		const page = await browser.newPage({ viewport: { width: 1740, height: 965 } });
		page.setDefaultTimeout(4000);
		await page.setContent(
			'<!doctype html><html lang="en"><body class="theme-light"><section class="gantt-calendar-app" style="height:900px;width:1200px;margin-left:120px"><header data-fixture-toolbar></header><main class="calendar-content"></main></section></body></html>',
		);
		for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
		await page.evaluate(() => {
			HTMLElement.prototype.setCssProps = function (props) {
				for (const [key, value] of Object.entries(props)) this.style.setProperty(key, value);
			};
		});
		await page.addScriptTag({ content: bundle.outputFiles[0].text });
		await page.locator('[data-home-edit]').click();
		await checkGrid(page);
		await checkHomePanel(page);
		const state = await page.locator('[data-layout-panel]').evaluate((panel) => {
			const view = panel.closest('.calendar-content');
			return [
				view.getBoundingClientRect().left + view.clientWidth - panel.getBoundingClientRect().right,
				...Array.from(document.querySelectorAll('[data-home-dots] pattern'), (p) => [
					p.width.baseVal.value,
					p.height.baseVal.value,
				]),
			];
		});
		assert.deepEqual(state, [8, [24, 24]]);
		console.log('Leaf, drag, focus loss, add, cancel, save and re-entry passed');
	} finally {
		await browser.close();
	}
}
