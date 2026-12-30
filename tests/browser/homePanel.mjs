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
