import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const dir = '.sugar/reports/implement/home';
await mkdir(dir, { recursive: true });
const base = 'artifacts/home-fixtures';
await mkdir(base, { recursive: true });
const vault = await mkdtemp(base + '/home-');
const files = new Map();
for (let i = 0; i < 3100; i++) {
	const path = i + '.md';
	const body =
		i < 100
			? Array.from({ length: 100 }, (_, n) => '- [ ] Work item ' + (100 * i + n) + ' 📅 2026-12-29').join('\n')
			: '# Plain note ' + i;
	files.set(path, resolve(vault, path));
	await writeFile(files.get(path), body);
}
await build({ entryPoints: ['src/styles/main.css'], bundle: true, outfile: 'artifacts/home-acceptance.css' });
const { outputFiles } = await build({
	entryPoints: ['tests/browser/homeStartup.jsx'],
	alias: { obsidian: resolve('tests/browser/host.js') },
	bundle: true,
	write: false,
	platform: 'browser',
	define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch(
	process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
);
const report = { vault, chrome: browser.version(), samples: {}, summary: {} };
try {
	const page = await browser.newPage({
		viewport: { width: 1400, height: 960 },
		hasTouch: true,
		timezoneId: 'Asia/Shanghai',
	});
	page.on('pageerror', (e) => console.error(e.message));
	page.on('console', (m) => {
		if (m.type() === 'error') console.error(m.text().slice(0, 240));
	});
	await page.exposeFunction('readNote', (path) => readFile(files.get(path), 'utf8'));
	await page.clock.setFixedTime(new Date('2026-12-29T04:00:00Z'));
	await page.setContent(
		'<!doctype html><html lang="zh"><body class="theme-light"><main class="gantt-calendar-app" style="height:100dvh;overflow:auto"></main></body></html>',
	);
	for (const path of ['artifacts/home-acceptance.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
	await page.addScriptTag({ content: outputFiles[0].text });
	await page.evaluate(() => window.homeReady);
	const run = (mode, mobile = false) => page.evaluate(([m, p]) => window.runHome(m, p), [mode, mobile]);
	if (process.argv.includes('--drag')) {
		await run('cold');
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Performance.enable');
		const readMetrics = async () =>
			Object.fromEntries(
				(await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]),
			);
		for (const [action, dx, dy] of [
			['idle', 0, 0],
			['move', 90, 75],
			['resize', -210, 146],
			['moveControl', 90, 75],
			['resizeControl', -210, 146],
		]) {
			const samples = [];
			for (let i = 0; i < 10; i++) {
				await page.locator('[data-home-edit]').click();
				const control = action.endsWith('Control');
				const handle = page.locator('[data-' + (action.startsWith('resize') ? 'resize' : 'move') + ']').first();
				const unit = await page.locator('[data-layout-grid]').evaluate((e) => e.getBoundingClientRect().width / 96);
				const initialHeight = await page
					.locator('[data-widget=tasks]')
					.evaluate((e) => Math.round(e.getBoundingClientRect().height));
				const box = await handle.boundingBox();
				const x = box.x + 10,
					y = box.y + 12;
				await page.mouse.move(x, y);
				// Repeat the same CDP input and grid capture without the React drag handler.
				if (control)
					await page.evaluate(() =>
						window.addEventListener(
							'pointerdown',
							(e) => {
								e.stopPropagation();
								document.querySelector('[data-layout-grid]').setPointerCapture(e.pointerId);
							},
							{ capture: true, once: true },
						),
					);
				if (action !== 'idle') await page.mouse.down();
				const before = await readMetrics();
				await page.evaluate(() => {
					const times = (window.times = []);
					window.timer = requestAnimationFrame(function tick(t) {
						times.push(t);
						window.timer = requestAnimationFrame(tick);
					});
				});
				if (action === 'idle')
					await page.evaluate(
						() =>
							new Promise((resolve) => {
								const check = () =>
									window.times.length >= 91 ? resolve() : requestAnimationFrame(check);
								check();
							}),
					);
				else {
					await page.mouse.move(x + dx, y + dy, { steps: 90 });
					await page.mouse.up();
				}
				const times = await page.evaluate(() => {
					cancelAnimationFrame(window.timer);
					return window.times;
				});
				const after = await readMetrics();
				const metrics = Object.fromEntries(
					[
						'LayoutCount',
						'RecalcStyleCount',
						'ScriptDuration',
						'LayoutDuration',
						'RecalcStyleDuration',
						'TaskDuration',
					].map((k) => [k, after[k] - before[k]]),
				);
				const intervals = times
					.slice(1)
					.map((t, j) => t - times[j])
					.sort((a, b) => a - b);
				const p95 = intervals[Math.ceil(intervals.length * 0.95) - 1];
				const long = intervals.filter((d) => d > 33.34).length;
				await page.waitForTimeout(60);
				const shape = await page
					.locator('[data-widget=tasks]')
					.evaluate((el) => ['x', 'w', 'h', 'y'].map((k) => el.style.getPropertyValue('--widget-' + k)));
				console.log(action, i, shape);
				if (action === 'move')
					assert.deepEqual(shape, [
						String(1 + Math.round(dx / unit) / 8),
						'8',
						'6',
						String(1 + Math.round(dy / 4) / 16),
					]);
				else if (action === 'resize')
					assert.deepEqual(shape, [
						'1',
						String(8 + Math.round(dx / unit) / 8),
						String((initialHeight + 12 + 4 * Math.round(dy / 4)) / 64),
						'1',
					]);
				else assert.deepEqual(shape, ['1', '8', '6', '1']);
				samples.push({
					times,
					shape,
					p95,
					long,
					metrics,
					fps: (1000 * (times.length - 1)) / (times.at(-1) - times[0]),
				});
				await page.locator('[data-layout-cancel]').click();
			}
			const ordered = samples.map((s) => s.fps).sort((a, b) => a - b);
			report.summary[action] = { median: (ordered[4] + ordered[5]) / 2, min: ordered[0], max: ordered[9] };
			const all = samples.flatMap((s) => s.times.slice(1).map((t, i) => t - s.times[i])).sort((a, b) => a - b);
			Object.assign(report.summary[action], {
				p95: all[Math.ceil(all.length * 0.95) - 1],
				long: all.filter((t) => t > 33.34).length,
				frames: all.length,
				...Object.fromEntries(
					Object.keys(samples[0].metrics).map((k) => [
						k,
						samples.reduce((sum, s) => sum + s.metrics[k], 0) / 10,
					]),
				),
			});
			report.samples[action] = samples;
			console.log(report.summary);
		}
	} else {
		const count = Number(process.argv[2] || 10);
		for (const mode of ['cold', 'warm', 'reload']) {
			const samples = (report.samples[mode] = []);
			for (let i = 0; i < count; i++) {
				if (mode === 'warm') await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
				const sample = await run(mode);
				console.log(mode, i, sample);
				assert(sample.first && sample.opened && sample.count === 10000 && sample.matched === 10000);
				assert.equal(sample.reads, mode === 'cold' ? 3100 : 0);
				samples.push(sample);
			}
			report.summary[mode] = {};
			for (const key of ['first', 'full']) {
				const a = samples.map((s) => s[key]).sort((x, y) => x - y);
				report.summary[mode][key] = {
					median: (a[Math.floor((count - 1) / 2)] + a[Math.floor(count / 2)]) / 2,
					p95: a[Math.ceil(0.95 * count) - 1],
				};
			}
		}
		for (const width of [1400, 700, 390]) {
			await page.setViewportSize({ width, height: 960 });
			const phone = width === 390;
			if (phone) await run('warm', true);
			await page.screenshot({ path: dir + '/home-' + width + '.png' });
			await page.locator('[data-home-edit]').click();
			const handle = page.locator(phone ? '[data-move]' : '[data-resize]').first();
			if (width !== 700) {
				await handle.waitFor();
				const box = await handle.boundingBox();
				const x = box.x + 10,
					y = box.y + 12;
				if (phone) {
					const cdp = await page.context().newCDPSession(page);
					const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
					await send('touchStart', [{ x, y }]);
					for (let i = 1; i <= 20; i++) await send('touchMove', [{ x, y: y + i * 35 }]);
					await send('touchEnd', []);
				} else {
					await page.mouse.move(x, y);
					await page.mouse.down();
					await page.evaluate(() => {
						window.times = [];
						requestAnimationFrame(function tick(t) {
							window.times.push(t);
							if (window.times.length < 200) requestAnimationFrame(tick);
						});
					});
					await page.mouse.move(x - 210, y + 146, { steps: 90 });
					await page.mouse.up();
					report.fps = await page.evaluate(
						() => (1000 * (window.times.length - 1)) / (window.times.at(-1) - window.times[0]),
					);
				}
			}
			await page.waitForTimeout(100);
			const shape = await page
				.locator('[data-widget]')
				.evaluateAll((els) =>
					els.map((el) => [
						el.dataset.widget,
						el.style.getPropertyValue('--widget-w'),
						el.style.getPropertyValue('--widget-h'),
					]),
				);
			console.log(width, shape);
			if (width === 1400) assert(shape[0][1] !== '8' && shape[0][2] !== '6');
			if (phone) assert(shape[0][0] !== 'tasks');
			await page.locator('[data-layout-controls] button:nth-child(2)').first().click();
			await page.screenshot({ path: dir + '/edit-' + width + '.png' });
			await page.locator('[data-layout-cancel]').click();
			await page.locator('[data-home-edit]').waitFor();
			assert.equal(await page.locator('[data-widget]').first().getAttribute('data-widget'), 'tasks');
			assert.equal(
				await page
					.locator('[data-widget]')
					.first()
					.evaluate((el) => el.style.getPropertyValue('--widget-w')),
				'8',
			);
		}
		console.log(report.summary, report.fps);
	}
} finally {
	await writeFile(
		dir +
			(process.argv.includes('--drag')
				? process.argv.includes('--baseline')
					? '/frames-before.json'
					: '/frames-after.json'
				: '/samples.json'),
		JSON.stringify(report, null, 2),
	);
	await browser.close();
}
