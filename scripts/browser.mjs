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
try {
	if (process.argv.includes('--perf')) await performanceCheck();
	else
		for (const opts of [
			{ width: 1848, scale: 1 },
			{ width: 850, scale: 1.25, scroll: true },
			{ width: 1848, scale: 2, dark: true, short: true },
		])
			await visual(opts);
} finally {
	await browser.close();
}
