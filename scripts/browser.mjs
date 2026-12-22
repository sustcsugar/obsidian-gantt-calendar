import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const dir = 'artifacts';
mkdirSync(dir, { recursive: true });
const save = (name, data) => writeFileSync(`${dir}/${name}.json`, JSON.stringify(data, null, 2));
const { outputFiles } = await build({
	entryPoints: ['tests/browser/entry.js'],
	alias: { obsidian: resolve('tests/browser/host.js') },
	bundle: true,
	platform: 'browser',
	write: false,
	define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch(
	process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
);
const metadata = {
	run: process.env.VERIFY_RUN ?? null,
	commit: process.env.VERIFY_COMMIT || null,
	chrome: browser.version(),
};
save('browser', metadata);
async function setup(width, scale) {
	const page = await browser.newPage({
		viewport: { width, height: 650 },
		deviceScaleFactor: scale,
		timezoneId: 'Asia/Shanghai',
		locale: 'zh-CN',
	});
	page.on('pageerror', (e) => console.error(e.message));
	await page.clock.setFixedTime(new Date('2026-09-14T04:00:00Z'));
	await page.setContent('<!doctype html><meta charset="utf-8"><body></body>');
	for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
	await page.addScriptTag({ content: outputFiles[0].text });
	return page;
}

async function performanceCheck() {
	const results = {
		cpu: os.cpus()[0].model,
		os: process.platform,
		arch: process.arch,
		...metadata,
		samples: {},
		node: process.version,
		stages: {},
	};
	for (const count of [2000, 100000, 300000]) {
		const page = await setup(1064, 1);
		const run = () => page.evaluate((n) => window.benchmark(n), count);
		await run();
		const samples = results.samples[count] = [];
		for (let i = 0; i < 3; i++) {
			samples.push(await run());
			save('performance', results);
		}
		const stats = Object.fromEntries(
			Object.keys(samples[0]).map((key) => {
				const [min, median, max] = samples
					.map((s) => Number(s[key].toFixed(2)))
					.sort((a, b) => a - b);
				return [key, { min, median, max }];
			}),
		);
		results.stages[count] = stats;
		console.log(count, stats);
		save('performance', results);
		await page.close();
	}
	// Calibrated on M1 Pro. Keep structural limits identical across CPU profiles.
	const reference = results.cpu === 'Apple M1 Pro' && results.arch === 'arm64' && results.os === 'darwin';
	results.profile = reference ? 'm1-pro' : 'portable';
	results.limits = {};
	for (const [size, stages] of Object.entries(results.stages)) {
		const limits = {
			nodes: 1800,
			locate: 16,
			update: 32,
			mount: 80,
			...(size === '100000' ? { index: 180 } : {}),
			...(size === '300000' ? { total: 1800 } : {}),
		};
		if (!reference) for (const key of Object.keys(limits)) if (key !== 'nodes') limits[key] *= 3;
		results.limits[size] = limits;
		save('performance', results);
		for (const [key, limit] of Object.entries(limits)) {
			assert(stages[key].median < limit, `${size} ${key} ${stages[key].median} >= ${limit}`);
		}
	}
}

function measure() {
	const get = (key) => document.querySelector('.gc-gantt-view__' + key);
	const chart = get('chart'),
		header = get('header'),
		list = get('tasklist');
	const rows = Array.from(document.querySelectorAll('[data-task-row]')).map((row) => {
		const id = row.dataset.taskRow;
		const label = row.querySelector('label').getBoundingClientRect();
		const group = document.querySelector(`[data-task-bar="${id}"]`);
		const rect = group?.querySelector('rect')?.getBoundingClientRect();
		return {
			id,
			y: label.y + label.height / 2,
			delta: rect && label.y + label.height / 2 - rect.y - rect.height / 2,
			rect,
		};
	});
	const dates = Object.fromEntries(
		[...header.querySelectorAll('text')].map((t) => [
			t.textContent,
			t.getBoundingClientRect().left + t.getBoundingClientRect().width / 2,
		]),
	);
	return {
		chart: chart.getBoundingClientRect(),
		contentWidth: chart.clientWidth,
		width: chart.scrollWidth,
		top: chart.scrollTop,
		left: chart.scrollLeft,
		list: list.scrollTop,
		header: header.scrollLeft,
		rows,
		dates,
	};
}

// Sample every physical column, excluding vertical grid intersections and the scrollbar.
function lines(buffer, geom, scale, dark) {
	const image = PNG.sync.read(buffer);
	const pixel = (x, y) => image.data[4 * (image.width * y + x)];
	const { chart, contentWidth, rows, dates } = geom;
	const gaps = [];
	let samples = 0;
	for (const { y } of rows) {
		const edge = y + 20;
		if (edge < chart.top + 5 || edge > chart.bottom - 24 || edge >= rows.at(-1).y) continue;
		const py = Math.round(edge * scale);
		for (let x = Math.ceil((chart.left + 2) * scale); x < (chart.left + contentWidth - 2) * scale; x++) {
			if (Object.values(dates).some((center) => Math.abs(Math.abs(x / scale - center) - 20) < 2))
				continue;
			const bg = [pixel(x, py - 4), pixel(x, py + 3)];
			const line = [pixel(x, py - 2), pixel(x, py - 1), pixel(x, py)];
			const delta = dark ? Math.max(...line) - Math.max(...bg) : Math.min(...bg) - Math.min(...line);
			samples++;
			if (delta < 5 && gaps.length < 20) gaps.push({ x, py, delta });
		}
	}
	assert(samples > 1000, 'insufficient coverage');
	assert.deepEqual(gaps, [], 'missing separators ' + JSON.stringify(gaps));
	return samples;
}

async function visual(opts) {
	const { width, scale, dark, scroll, short } = opts;
	const name = `grid-${width}-${scale}`;
	const page = await setup(width, scale);
	try {
		const selectors = await page.evaluate((opts) => window.fixture(opts), opts);
		const split = await page.locator('.gc-gantt-view__resizer').boundingBox();
		const grid = await page.locator('.gc-gantt-view__main-grid').boundingBox();
		const target = width < 1000 ? 230 : 360;
		await page.mouse.move(split.x + 2, split.y + 80);
		await page.mouse.down();
		await page.mouse.move(grid.x + target, split.y + 80);
		await page.mouse.up();
		await page.mouse.move(0, 0);
		await page.locator('.gc-gantt-view__chart').evaluate((chart, scroll) => {
			chart.scrollLeft = scroll ? chart.scrollWidth - chart.clientWidth - 160 : chart.scrollWidth;
			chart.scrollTop = scroll ? 1573 : 0;
		}, scroll);
		// Browser scroll delivery and the renderer's viewport frame may span several frames.
		await page.waitForFunction(
			(scrolled) => {
				const get = (key) => document.querySelector('.gc-gantt-view__' + key);
				const chart = get('chart');
				const covered = [...get('header').querySelectorAll('text')].some(
					(el) => el.textContent === (scrolled ? '9/20' : '9/7'),
				);
				return (
					covered &&
					chart.scrollTop === get('tasklist').scrollTop &&
					chart.scrollLeft === get('header').scrollLeft &&
					(!scrolled || document.querySelector('[data-task-row="s-t41"]') !== null)
				);
			},
			!!scroll,
			{ timeout: 3000 },
		);
		await page.evaluate(() => document.fonts.ready.then(() => undefined));
		const g = await page.evaluate(measure);
		save(name, g);
		const png = await page.screenshot({ path: `${dir}/${name}.png` });
		assert(Math.abs(g.chart.left - grid.x - target) <= 5, 'split');
		assert.equal(g.list, g.top);
		assert.equal(g.header, g.left);
		if (short) assert.equal(g.width, g.contentWidth);
		if (scroll) assert(g.left > 0 && g.top > 0);
		const visible = g.rows.filter((r) => r.rect && r.y > g.chart.top && r.y < g.chart.bottom);
		assert(visible.length >= 2 && visible.every((r) => Math.abs(r.delta) <= 0.5), 'row centres');
		console.log(name, lines(png, g, scale, dark), 'pixels');
		if (scroll) return;
		const parent = g.rows.find((r) => r.id === 's-t300');
		assert(
			Math.abs(parent.rect.x + 20 - g.dates['9/2']) < 1 &&
				Math.abs(parent.rect.right - 20 - g.dates['9/7']) < 1,
			'dates',
		);
		const summary = page.locator('[data-task-bar="s-t300"]');
		assert.equal(await summary.locator('[data-endpoint]').count(), 2);
		// Fixture parent has no progress or time label. Only bar, caps and hit target remain.
		assert.equal(await summary.locator(':scope > *').count(), 4);
		assert.equal(
			await summary.locator('line,path,[data-plan],rect[width="1"],rect[width="2"]').count(),
			0,
		);
		await summary.hover();
		await page.locator(selectors.tooltip).waitFor({ state: 'visible', timeout: 3000 });
		assert.equal((await page.locator(selectors.tooltip).innerText()).trim(), 'Task 300');
		assert(await page.locator(selectors.properties).isVisible());
		await page.screenshot({ path: `${dir}/${name}-hover.png` });
		await page.locator('[data-task-row="s-t300"] [aria-haspopup="menu"]').click();
		const commands = await page.locator('menu button').allTextContents();
		assert(commands.length >= 4 && commands.every((t) => t && !/Task 300|2026|plan.md/.test(t)));
		assert.equal(await page.locator('menu button:disabled').count(), 0);
		await page.screenshot({ path: `${dir}/${name}-menu.png` });
	} catch (error) {
		await page.screenshot({ path: `${dir}/${name}-failed.png` });
		save(name + '-error', {
			error: error instanceof assert.AssertionError ? 'assertion' : 'browser',
			geometry: await page.evaluate(measure).catch(() => null),
		});
		throw error;
	} finally {
		await page.close();
	}
}
async function mobileSheetCheck(bundle) {
	const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
	page.setDefaultTimeout(4000);
	page.on('pageerror', error => console.error(error.message));
	try {
		await page.setContent('<!doctype html><body class="is-mobile is-phone"><main style="height:calc(100vh - var(--keyboard-height, 0px))"></main></body>');
		for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
		await page.addScriptTag({ content: bundle });
		await page.locator('.gc-mobile__text').first().tap();
		const input = page.locator('.gc-edit-task-modal textarea').first();
		await input.tap();
		await input.fill('Early 修改');
		const keyboard = height => page.evaluate(h => document.body.style.setProperty('--keyboard-height', h + 'px'), height);
		await keyboard(362);
		const geometry = async () => page.evaluate(() => {
			const rect = selector => document.querySelector(selector).getBoundingClientRect();
			const field = rect('.gc-edit-task-modal textarea');
			return [Math.round(field.top), Math.round(field.bottom), Math.round(rect('.gc-modal__panel').bottom)];
		});
		const bounds = await geometry();
		console.log('mobile sheet [input top, input bottom, panel bottom]', bounds);
		assert(bounds[0] >= 0 && bounds[1] <= 512 && bounds[2] <= 512, 'Keyboard covers the task editor');
		const viewport = (height, offsetTop) => page.evaluate(({ height, offsetTop }) => {
			Object.defineProperties(window.visualViewport, {
				height: { configurable: true, value: height },
				offsetTop: { configurable: true, value: offsetTop },
			});
			window.visualViewport.dispatchEvent(new Event('resize'));
		}, { height, offsetTop });
		await viewport(512, 0);
		assert.deepEqual(await geometry(), bounds, 'Host and WebKit reported the same keyboard twice');
		await viewport(512, 280);
		const panned = await geometry();
		assert(panned[0] >= 280 && panned[1] <= 792 && panned[2] === 792, 'Panned viewport should retain its visible height');
		await keyboard(0);
		assert.deepEqual(await geometry(), panned, 'WebKit-only coverage');
		await viewport(874, 0);
		assert.equal((await geometry())[2], 874);
		assert.equal(await input.inputValue(), 'Early 修改');
		assert(await input.evaluate(el => el === document.activeElement));
		await keyboard(620);
		await page.locator('[data-action="save"]').scrollIntoViewIfNeeded();
		assert(await page.locator('[data-action="save"]').evaluate(el => el.getBoundingClientRect().bottom <= 254));
		await page.goto('about:blank');
		await page.setContent('<!doctype html><body data-sidebar><main style="height:100dvh"></main></body>');
		for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
		await page.addScriptTag({ content: bundle });
		const sidebarTop = page.locator('[data-sidebar-top]');
		for (const width of [270, 314, 390]) {
			await page.setViewportSize({ width, height: 800 });
			const checkHeader = async () => sidebarTop.evaluate(top => {
				const [prev, month, next, ...rest] = Array.from(top.children, el => el.getBoundingClientRect());
				const [expand, menu] = rest.slice(-2);
				const bar = top.getBoundingClientRect();
				return month.width < 95 && prev.left - bar.left <= 8
					&& prev.right === month.left && month.right === next.left
					&& expand.left > (rest.length === 3 ? rest[0] : next).right
					&& expand.right === menu.left && bar.right - menu.right === 8;
			});
			assert(await checkHeader(), 'Sidebar date left, expand and menu right at ' + width);
			await sidebarTop.locator('button').first().click();
			assert(await checkHeader(), 'Today must not displace sidebar actions at ' + width);
			await sidebarTop.locator('[data-today]').click();
		}
	} finally {
		await page.close();
	}
}

async function mobileWorkspaceCheck() {
	const { outputFiles } = await build({
		entryPoints: ['tests/browser/mobileSort.jsx'],
		alias: { obsidian: resolve('tests/browser/host.js') },
		bundle: true, write: false, platform: 'browser',
		define: { 'process.env.NODE_ENV': '"production"' },
	});
	await mobileSheetCheck(outputFiles[0].text);
	for (const width of [320, 390, 430]) {
		const page = await browser.newPage({ viewport: { width, height: 650 }, hasTouch: true, reducedMotion: 'reduce' });
		page.setDefaultTimeout(4000);
		page.on('pageerror', (error) => console.error(error.message));
		try {
			await page.setContent('<!doctype html><body><main style="height:100dvh"></main></body>');
			for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
			await page.addScriptTag({ content: outputFiles[0].text });
			const sort = page.locator('[data-title-action="sort"]');
			const color = () => sort.evaluate(el => getComputedStyle(el).backgroundColor);
			const inactive = await color();
			await sort.tap();
			await page.waitForFunction(() => !document.querySelector('[data-title-action="sort"]:active'));
			assert.equal(await color(), inactive, 'Empty sort panel should not highlight the button');
			const add = page.locator('[data-sort-add]');
			const panel = page.locator('[data-sort-panel]');
			const rows = () => page.locator('.gc-mobile__text > span').allTextContents();
			for (let i = 0; i < 3; i++) await add.tap();
			assert(await add.isDisabled());
			assert.notEqual(await color(), inactive);
			assert.deepEqual(await rows(), ['Early', 'Late']);
			for (const dark of [false, true]) {
				await page.evaluate(dark => {
					document.body.className = dark ? 'theme-dark' : 'theme-light';
					document.body.style.setProperty('--font-ui-medium', dark ? '18.2px' : '14px');
				}, dark);
				for (const viewport of [{ width, height: 650 }, { width: 650, height: width }, { width, height: 240 }]) {
					await page.setViewportSize(viewport);
					await panel.locator('[data-sort-field-trigger="0"]').click();
					const menu = page.locator('[data-sort-field-menu]');
					assert(await menu.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight
						&& el.getBoundingClientRect().top >= 0), 'Sort fields must fit short screens');
					await page.keyboard.press('Escape');
					await menu.waitFor({ state: 'hidden' });
					assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
					const controls = await panel.locator('[data-sort-rule]').evaluateAll(rules =>
						rules.map(rule => [...rule.querySelectorAll('button')].map(b => b.getBoundingClientRect().toJSON())));
					assert.equal(controls.length, 3);
					for (const [grip, field, direction, remove] of controls) {
						assert.deepEqual([grip.width, grip.height, direction.width, direction.height, remove.width, remove.height],
							[24, 44, 44, 44, 44, 44]);
						assert(grip.right <= field.left && field.right <= direction.left && direction.right <= remove.left);
						assert.equal(grip.top, remove.top);
					}
				}
			}
			await page.setViewportSize({ width, height: 650 });
			const handles = panel.locator('[data-sort-drag]');
			const first = await handles.first().boundingBox();
			const second = await handles.nth(1).boundingBox();
			const client = await page.context().newCDPSession(page);
			const touch = (type, box) => client.send('Input.dispatchTouchEvent', {
				type, touchPoints: box ? [{ x: box.x + 12, y: box.y + 22 }] : [],
			});
			await touch('touchStart', second);
			await touch('touchMove', first);
			await panel.locator('[data-sort-live]').filter({ hasText: '已移到第 1 位' }).waitFor({ state: 'attached' });
			assert.equal(await panel.locator('[data-dragging]').evaluate(el => getComputedStyle(el).transform), 'none');
			await touch('touchEnd');
			assert.deepEqual(await rows(), ['Late', 'Early']);
			const mode = page.locator('[data-title-action="mode"]');
			await sort.click();
			await panel.waitFor({ state: 'hidden' });
			await mode.click();
			await page.locator('[data-main-top][data-mode="calendar"]').waitFor();
			await mode.click();
			await page.locator('[data-main-top][data-mode="task"]').waitFor();
			await page.locator('.gc-mobile__text > span').first().waitFor();
			assert.deepEqual(await rows(), ['Late', 'Early']);
			await sort.click();
			await handles.first().focus();
			for (const key of ['Space', 'ArrowDown', 'Space']) await page.keyboard.press(key);
			assert.deepEqual(await rows(), ['Early', 'Late']);
			assert(await handles.nth(1).evaluate(el => el === document.activeElement));
			console.log('mobile sort passed', width);
		} finally {
			await page.close();
		}
	}
}

try {
	if (process.argv.includes('--perf')) await performanceCheck();
	else {
		await mobileWorkspaceCheck();
		for (const opts of [
			{ width: 1848, scale: 1 },
			{ width: 850, scale: 1.25, scroll: true },
			{ width: 1848, scale: 2, dark: true, short: true },
		])
			await visual(opts);
	}
} finally {
	await browser.close();
}
