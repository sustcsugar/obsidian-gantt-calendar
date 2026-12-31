// node tests/browser/homeCompact.mjs <screenshot directory>
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = process.argv[2];
const bundle = async (entry) =>
	(
		await build({
			entryPoints: [entry],
			alias: { obsidian: resolve('tests/browser/host.js') },
			bundle: true,
			write: false,
			define: { 'process.env.NODE_ENV': '"production"' },
		})
	).outputFiles[0].text;
const css = await bundle('src/styles/main.css'),
	script = await bundle('tests/browser/homeCompact.jsx');
const browser = await chromium.launch(
	process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
);
try {
	for (const lang of ['en', 'zh'])
		for (const theme of ['light', 'dark']) {
			const page = await browser.newPage({ viewport: { width: 1200, height: 940 } });
			page.setDefaultTimeout(4000);
			const errors = [];
			page.on('pageerror', (e) => errors.push(e.message));
			await page.clock.setFixedTime(new Date('2026-12-23T05:00:00Z'));
			await page.setContent(
				`<!doctype html><html lang="${lang}"><body class="theme-${theme}"><main class="gantt-calendar-app"></main></body></html>`,
			);
			await page.addStyleTag({ content: css });
			await page.addStyleTag({ path: 'tests/browser/host.css' });
			await page.addStyleTag({
				content: `
 [data-gc-icon]{display:inline-grid;place-content:center;width:17px;height:17px}
 [data-gc-icon=plus]::before{content:'+'}
 [data-gc-icon=pencil]::before{content:'✎'}
 [data-gc-icon=file-text]::before{content:'▤'}
 [data-gc-icon=play]::before{content:'▷'}
 [data-gc-icon=pause]::before{content:'Ⅱ'}
 [data-gc-icon=rotate-ccw]::before{content:'↺'}
 [data-gc-icon=chevron-right]::before{content:'›'}
 [data-gc-icon=chevron-left]::before{content:'‹'}
`,
			});
			await page.addScriptTag({ content: script });
			const timer = page.locator('[data-widget=focus]'),
				board = page.locator('[data-widget=projects]');
			const snap = async (name, loc = timer) => {
				await page.mouse.move(1, 1);
				await page.waitForTimeout(110);
				const b = await loc.boundingBox();
				console.log(lang, theme, name, b.width, b.height);
				if (root) await loc.screenshot({ path: resolve(root, [lang, theme, name].join('-') + '.png') });
				return b;
			};
			await page.locator('[data-project-row]').first().waitFor();
			const normal = await snap('normal');
			const checkRows = async (columns) => {
				assert.equal(
					await board
						.locator('[data-project-grid]')
						.evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(' ').length),
					columns,
				);
				assert.deepEqual(await board.locator('footer small').allTextContents(), ['105 / 120', '105 / 120']);
				assert(
					await board.locator('[data-project-row]').evaluateAll(
						(rows) =>
							rows.length === 2 &&
							rows.every((row) => {
								const rect = (s) => row.querySelector(s).getBoundingClientRect();
								return (
									rect('[data-project-name]').right + 4 <= rect('[data-project-add]').left &&
									rect('header').bottom <= rect('progress').top &&
									rect('progress').bottom <= rect('footer').top &&
									rect('footer small').right <= rect('footer button').left &&
									row.querySelectorAll('footer button').length === 2 &&
									row.scrollWidth <= row.clientWidth + 1
								);
							}),
					),
				);
			};
			const runClock = async () => {
				for (const action of ['start', 'pause', 'resume', 'stop'])
					await page.click('[data-clock-action=' + action + ']');
				await page.click('[role=dialog] [data-intent=primary]');
				await page.locator('[data-clock-action=start]').waitFor();
			};
			await runClock();
			await page.click('[data-home-edit]');
			const grip = timer.locator('[data-resize]');
			const b = await grip.boundingBox();
			await page.mouse.move(b.x + 8, b.y + 8);
			await page.mouse.down();
			await page.mouse.move(b.x - 180, b.y - 208, { steps: 5 });
			await page.waitForTimeout(80);
			await page.mouse.up();
			await snap('editor');
			await page.click('[data-layout-save]');
			const saved = await snap('saved');
			assert(saved.height < normal.height);
			assert.equal(saved.height % 24, 0);
			// Exercise the content in isolation from the editor's grid rounding.
			const [focus, single, double] = await page.evaluate(() => [
				window.widgetMinimum('focus'),
				window.widgetMinimum('projects', 1),
				window.widgetMinimum('projects', 2),
			]);
			assert.deepEqual([focus, single, double], [{ width: 240, height: 300 }, { width: 216 }, { width: 412 }]);
			const size = await page.addStyleTag({
				content: `[data-widget=focus]{width:${focus.width}px;min-height:${focus.height}px!important;padding-bottom:0!important}
					[data-widget=projects]{width:${double.width}px}`,
			});
			const small = await snap('small');
			await board.evaluate((n) => (n.dataset.projectColumns = '2'));
			await snap('double', board);
			assert.equal(small.height, 300);
			await checkRows(2);
			assert(
				await timer.evaluate((n) => {
					const rect = (s) => n.querySelector(s).getBoundingClientRect();
					return (
						rect('input[type=number]').bottom <= rect('input[type=text]').top &&
						rect('input[type=text]').bottom <= rect('[data-clock-action]').top &&
						parseFloat(getComputedStyle(n.querySelector('[role=timer] strong')).fontSize) >= 21
					);
				}),
			);
			const duration = timer.locator('input[type=number]');
			await duration.fill('180');
			await duration.press('Enter');
			assert.equal(await timer.locator('[role=timer]').textContent(), '180:00');
			await snap('maximum');
			await duration.fill('25');
			await duration.press('Enter');
			await runClock();
			for (const action of ['start', 'pause', 'resume', 'reset']) {
				await page.click('[data-clock-action=' + action + ']');
				assert.equal((await snap(action)).height, 300);
				assert(await timer.locator('.gc-home__actions').evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
			}
			for (const mode of ['break', 'longBreak', 'stats']) {
				await page.click('[data-mode-choice=' + mode + ']');
				assert.equal((await snap(mode)).height, 300);
			}
			await page.click('[data-all-focus]');
			await page.locator('[data-focus-item]').first().scrollIntoViewIfNeeded();
			await snap('history');
			await page.locator('[data-focus-range] .gc-home__segments button').last().click();
			assert.equal(await page.locator('[data-focus-day]').count(), 31);
			assert(await page.locator('[data-focus-history]').evaluate((n) => n.scrollWidth <= n.clientWidth + 1));
			await page.click('[data-mode-choice=focus]');
			await timer.evaluate((n) => (n.dataset.compact = 'true'));
			await snap('compact');
			await runClock();
			await board.evaluate((n, width) => {
				n.dataset.list = 'true';
				n.style.width = width + 'px';
				delete n.dataset.projectColumns;
			}, single.width);
			await snap('single', board);
			await checkRows(1);
			await board.evaluate((n) => {
				delete n.dataset.list;
				n.style.width = '780px';
				n.dataset.projectColumns = '2';
			});
			await checkRows(2);
			await board.evaluate((n) => {
				delete n.dataset.projectColumns;
				n.style.removeProperty('width');
			});
			await size.evaluate((n) => n.remove());
			await timer.evaluate((n) => {
				delete n.dataset.compact;
			});
			await page.click('[data-home-edit]');
			const restore = await grip.boundingBox();
			await page.mouse.move(restore.x + 8, restore.y + 8);
			await page.mouse.down();
			await page.mouse.move(restore.x + 8, restore.y + 64, { steps: 6 });
			await page.waitForTimeout(80);
			await page.mouse.up();
			await page.click('[data-layout-save]');
			assert((await snap('restored')).height > saved.height);
			await page.click('[data-home-edit]');
			const edge = await board.locator('[data-resize]').boundingBox();
			await page.mouse.move(edge.x + 8, edge.y + 8);
			await page.mouse.down();
			await page.mouse.move(edge.x - 500, edge.y + 8, { steps: 6 });
			await page.waitForTimeout(80);
			await page.mouse.up();
			await page.click('[data-layout-save]');
			assert((await snap('board-drag', board)).width < 796);
			assert.deepEqual(errors, []);
			await page.close();
		}
} finally {
	await browser.close();
}
