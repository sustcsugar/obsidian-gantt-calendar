import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = process.env.REVIEW_SHOTS;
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
	for (const [lang, theme, mode] of [
		['zh', 'light', 'sample'],
		['en', 'dark', 'dense'],
		['en', 'light', 'empty'],
		['zh', 'dark', 'sample'],
	]) {
		const page = await browser.newPage({ viewport: { width: 1580, height: 950 } });
		const errors = [];
		page.on('pageerror', (e) => errors.push(e.message));
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text().slice(0, 120));
		});
		page.setDefaultTimeout(5000);
		await page.clock.setFixedTime(new Date('2026-12-31T05:00:00Z'));
		await page.route('http://review.test/', (route) =>
			route.fulfill({
				contentType: 'text/html',
				body:
					'<!doctype html><html lang="' +
					lang +
					'"><body class="theme-' +
					theme +
					'"><section style="width:840px;height:930px;margin-left:20px" class="gantt-calendar-app"><header data-fixture-toolbar></header><main class="calendar-content"></main></section></body></html>',
			}),
		);
		const card = page.locator('[data-widget=review]');
		const pager = card.locator('.gc-home__pager button'),
			period = card.locator('.gc-home__segments button');
		const bars = card.locator('[data-day]');
		const settle = () =>
			page.evaluate(async () => {
				for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
			});
		const resize = async (width) => {
			await page.locator('.gantt-calendar-app').evaluate((n, w) => (n.style.width = w + 'px'), width);
			await settle();
		};
		const shot = async (name) => {
			if (root) {
				await page.mouse.move(5, 5);
				await settle();
				await card.screenshot({ path: root + '-' + lang + '-' + theme + '-' + name + '.png' });
			}
		};
		async function mount() {
			for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
			await page.addStyleTag({
				content: `
 :root{--layer-modal:1000;--background-modifier-cover:rgba(0,0,0,.42);--font-ui-medium:15px}
 [data-gc-icon=x]::before{content:'×';font-size:20px}
 [data-gc-icon]{display:inline-grid;place-content:center;width:17px;height:17px}
 [data-gc-icon=chevron-left]::before{content:'‹';font-size:22px}
 [data-gc-icon=chevron-right]::before{content:'›';font-size:22px}
 [data-gc-icon=chart-no-axes-column]{background:linear-gradient(currentColor,currentColor) 2px 9px/2px 7px no-repeat,linear-gradient(currentColor,currentColor) 7px 1px/2px 15px no-repeat,linear-gradient(currentColor,currentColor) 12px 5px/2px 11px no-repeat;color:var(--interactive-accent)}
 `,
			});
			await page.evaluate((mode) => {
				HTMLElement.prototype.setCssProps = function (props) {
					for (const [k, v] of Object.entries(props)) this.style.setProperty(k, v);
				};
				window.fixtureLayout = JSON.parse(localStorage.getItem('layout')) ?? {
					version: 1,
					fineGrid: true,
					dotGrid: true,
					desktop: [
						{ kind: 'review', id: 'review', period: 'month', x: 0, y: 0, w: 12, h: 6.375, follow: true },
					],
				};
				window.persistHome = (value) => localStorage.setItem('layout', JSON.stringify(value));
				const counts = Array(31).fill(0);
				for (const [i, v] of [
					[13, 1],
					[14, 16],
					[15, 2],
					[16, 1],
					[18, 3],
					[19, 4],
					[20, 1],
					[22, 4],
					[23, 8],
					[26, 7],
					[27, 11],
					[29, 7],
				])
					counts[i] = v;
				if (mode === 'dense') counts.fill(123);
				if (mode === 'empty') counts.fill(0);
				const tasks = [];
				function add(day, done) {
					const date = new Date(2026, 11, day);
					tasks.push({
						filePath: 'Sample.md',
						fileName: 'Sample',
						lineNumber: tasks.length + 1,
						description: 'Example ' + tasks.length,
						content: 'Example',
						completed: done,
						completionDate: done ? date : undefined,
						dueDate: date,
						priority: 'normal',
						tags: [],
					});
				}
				counts.forEach((v, i) => {
					for (let j = 0; j < v; j++) add(i + 1, true);
				});
				for (let i = 0; i < (mode === 'dense' ? 6300 : mode === 'empty' ? 0 : 26); i++) add(30, false);
				window.fixtureTasks = tasks;
				window.fixtureSessions =
					mode === 'empty'
						? []
						: [
								{
									label: 'Example',
									day: '2026-12-30',
									minutes: mode === 'dense' ? 123456 : 50,
									end: Date.now(),
								},
							];
			}, mode);
			await page.addScriptTag({ content: bundle.outputFiles[0].text });
			await card.waitFor();
			await settle();
		}
		async function check(days) {
			await settle();
			const r = await card.evaluate((n) => {
				const el = (s) => n.querySelector(s),
					rect = (s) => el(s).getBoundingClientRect();
				const m = rect('.gc-home__metrics'),
					b = rect('.gc-home__bars'),
					p = rect('.gc-home__pager'),
					header = rect('[data-review] header');
				const buttons = [...n.querySelectorAll('.gc-home__metrics button')],
					rows = buttons.map((x) => x.getBoundingClientRect());
				const tracks = [...n.querySelectorAll('[data-day]>span')].map((x) => x.getBoundingClientRect());
				const labels = [...n.querySelectorAll('[data-day] b,[data-day] small')]
					.filter((x) => x.textContent && x.offsetWidth)
					.map((x) => x.getBoundingClientRect());
				const overlap = (x, y) =>
					x.left < y.right - 0.2 &&
					x.right > y.left + 0.2 &&
					x.top < y.bottom - 0.2 &&
					x.bottom > y.top + 0.2;
				const collisions = labels.filter(
					(a, i) =>
						a.top < b.top - 0.6 ||
						a.bottom > b.bottom + 0.6 ||
						a.left < b.left - 0.6 ||
						a.right > b.right + 0.6 ||
						labels.slice(i + 1).some((v) => overlap(a, v)),
				);
				const hit = [...n.querySelectorAll('[data-review] header button')].every(
					(x) => x.clientWidth >= 34 && x.clientHeight >= 34,
				);
				const overflow = [
					...n.querySelectorAll(
						'header,header h3,header button,.gc-home__pager,.gc-home__segments,.gc-home__metrics,.gc-home__metrics button,.gc-home__bars,[data-review],summary',
					),
				]
					.filter((x) => x.scrollWidth > x.clientWidth + 1)
					.map((x) => [x.className, x.scrollWidth, x.clientWidth]);
				return {
					width: n.clientWidth,
					height: n.clientHeight,
					hit,
					pager: !!el('header .gc-home__pager'),
					header: header.height,
					nav: p.top - header.top,
					side:
						m.right <= b.left &&
						b.width > m.width &&
						Math.abs(m.top - b.top) < 1 &&
						Math.abs(m.bottom - b.bottom) < 1 &&
						header.bottom <= m.top &&
						b.bottom <= rect('summary').top &&
						rows.at(-1).bottom <= m.bottom + 0.5,
					rows: rows.every((a, i) => !i || a.top >= rows[i - 1].bottom - 0.1),
					stats: buttons.map((x) => x.textContent.match(/\d+/)?.[0]),
					days: tracks.length,
					aligned: tracks.every(
						(a, i) =>
							a.width > 0 &&
							a.height > 35 &&
							Math.abs(a.top - tracks[0].top) < 0.1 &&
							(!i || a.left >= tracks[i - 1].right),
					),
					collisions: collisions.length,
					overflow,
				};
			});
			console.log(lang, theme, JSON.stringify(r));
			assert(r.hit && r.pager && r.side && r.rows && r.aligned && r.nav < 10);
			assert.equal(r.days, days);
			assert.equal(r.collisions, 0);
			assert.deepEqual(r.overflow, []);
			return r;
		}
		await page.goto('http://review.test/');
		await mount();
		await shot('month');
		await checkMetricDialogs(page, card, settle, lang, theme, mode);
		const initial = await check(31);
		assert.deepEqual(
			initial.stats,
			mode === 'empty'
				? ['0', '0', '0', '0']
				: mode === 'dense'
					? ['10113', '3813', '6300', '123456']
					: ['91', '65', '26', '50'],
		);
		assert(await pager.last().isDisabled());
		await pager.first().press('Enter');
		await check(30);
		assert(await pager.last().isEnabled());
		await pager.last().press('Space');
		await check(31);
		await pager.first().click();
		await pager.nth(1).click();
		assert(await pager.last().isDisabled());
		await period.first().click();
		await check(7);
		await shot('week');
		assert.match(await pager.nth(1).textContent(), /2026-12-\d+ . 01-\d+/);
		for (const width of [610, 512, 452, 414, 390, 355, 320]) {
			await resize(width);
			await check(7);
			if (width === 320 || width === 452) await shot('week-' + width);
			await period.last().click();
			await check(31);
			if (width === 320 || width === 452) await shot('month-' + width);
			await period.first().click();
		}
		await period.last().click();
		await resize(1224);
		await check(31);
		await card.locator('summary').click();
		assert(await card.locator('details small').isVisible());
		await card.locator('summary').click();
		await page.locator('[data-home-edit]').click();
		await page.locator('[data-panel-close]').click();
		await settle();
		const grip = card.locator('[data-edge=right]'),
			g = await grip.boundingBox();
		await page.mouse.move(g.x + 6, g.y + 12);
		await page.mouse.down();
		await page.mouse.move(g.x + 6 - 696, g.y + 12, { steps: 9 });
		const preview = await check(31);
		await page.mouse.up();
		assert.equal(preview.width, 504);
		assert.equal(preview.height % 24, 0);
		assert.deepEqual(await check(31), preview);
		await shot('edit');
		const bottom = await card.locator('[data-edge=bottom]').boundingBox();
		await page.mouse.move(bottom.x + 10, bottom.y + 7);
		await page.mouse.down();
		await page.mouse.move(bottom.x + 10, bottom.y - 245, { steps: 5 });
		await page.mouse.up();
		const minimum = await check(31);
		assert.equal(minimum.height % 24, 0);
		await shot('minimum');
		await page.locator('[data-layout-save]').click();
		await settle();
		const saved = await check(31);
		await page.reload();
		await mount();
		await resize(1224);
		assert.deepEqual(await check(31), saved);
		if (mode === 'sample') {
			await card.locator('[data-day="2026-12-15"]').click();
			await page.locator('[data-home-filters] button').last().waitFor();
			await page.locator('[data-details] [data-history]').waitFor();
			await card.locator('.gc-home__metrics button').nth(1).click();
			await page.locator('[data-review-detail=done]').waitFor();
			assert.equal(await page.locator('[data-details]').count(), 0);
			assert.equal(await page.locator('[data-review-detail] [data-record]').count(), 16);
			await page.keyboard.press('Escape');
		}
		if (mode === 'sample') await checkFloatingControls(page, mount, settle);
		assert.deepEqual(errors, []);
		await page.close();
	}
} finally {
	await browser.close();
}
async function checkFloatingControls(page, mount, settle) {
	const click = async (key) => {
		await page.locator('[data-' + key + ']').click();
		await settle();
	};
	const bounds = () =>
		page.evaluate(() => {
			const rect = (k) => document.querySelector('[data-widget=' + k + ']').getBoundingClientRect();
			const r = rect('review');
			return [r.width, r.height, rect('focus').top - r.top, rect('annual').top - r.top];
		});
	const check = async (width, top) => assert.deepEqual(await bounds(), [width, 312, 312, top]);
	const reload = async () => {
		await page.reload();
		await mount();
		await page.locator('.gantt-calendar-app').evaluate((n) => (n.style.width = '1888px'));
		await settle();
	};
	await page.setViewportSize({ width: 1980, height: 1150 });
	await page.evaluate(() => {
		localStorage.layout = JSON.stringify({
			version: 1,
			fineGrid: true,
			dotGrid: true,
			desktop: [
				['review', 0, 0, 6.875, 4.875],
				['focus', 0, 4.875, 2.875, 6.375],
				['annual', 2.875, 5.25, 4, 12],
				['projects', 6.875, 0, 5.125, 10.5],
			].map(([kind, x, y, w, h]) => ({ kind, id: kind, x, y, w, h, follow: true, period: 'month' })),
		});
	});
	await reload();
	await check(816, 336);
	// A real following clock is present. The modal must not switch its tab,
	// scroll the dashboard, move adjacent cards or persist a layout.
	const view = page.locator('.calendar-content');
	await view.evaluate((n) => Object.assign(n.style, { height: '460px', overflowY: 'auto' }));
	await view.evaluate((n) => (n.scrollTop = 60));
	await settle();
	const snapshot = () =>
		page.evaluate(() => [
			document.querySelector('.calendar-content').scrollTop,
			localStorage.layout,
			...[...document.querySelectorAll('[data-widget],.gc-home__bars')].map((n) =>
				n.getBoundingClientRect().toJSON(),
			),
		]);
	const prior = await snapshot();
	assert.equal(prior[0], 60);
	for (const button of await page.locator('[data-review] .gc-home__metrics button').all()) {
		await button.evaluate((n) => {
			n.click();
			n.click();
		});
		await settle();
		assert.equal(await page.locator('[data-gc-dialog]').count(), 1);
		assert.equal(
			await page.locator('main [data-focus-history],main [data-home-filters],main [data-details]').count(),
			0,
		);
		assert.deepEqual(await snapshot(), prior);
		await page.keyboard.press('Escape');
		await settle();
		assert.deepEqual(await snapshot(), prior);
	}
	await view.evaluate((n) => {
		n.scrollTop = 0;
		n.style.height = '';
		n.style.overflowY = '';
	});
	await settle();
	await click('home-edit');
	await check(792, 336);
	const tools = page.locator('[data-widget=review] [data-layout-controls]');
	await tools.locator('[data-move]').focus();
	await page.keyboard.press('Tab');
	assert(
		await tools
			.locator('button')
			.nth(1)
			.evaluate((n) => n === document.activeElement && getComputedStyle(n).opacity === '1'),
	);
	await page.keyboard.press('Enter');
	await page.locator('[data-layout-panel] input').first().waitFor();
	await settle();
	// Settings is 40 px wider than the picker. Only the horizontal projection changes.
	await check(768, 336);
	await click('panel-back');
	await check(792, 336);
	await click('panel-close');
	await check(816, 336);
	await click('panel-toggle');
	await check(792, 336);
	await click('layout-save');
	await check(816, 336);
	await reload();
	await check(816, 336);
	for (const finish of ['layout-cancel', 'layout-save']) {
		await click('home-edit');
		const grip = page.locator('[data-widget=annual] [data-move]');
		const b = await grip.boundingBox();
		const x = b.x + b.width / 2,
			y = b.y + b.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x, y - 24, { steps: 6 });
		await settle();
		await check(792, 312);
		await page.mouse.up();
		await settle();
		await check(792, 312);
		await click(finish);
		const top = finish === 'layout-save' ? 312 : 336;
		await check(816, top);
		await reload();
		await check(816, top);
	}
	await click('home-edit');
	await check(792, 312);
	await click('layout-save');
	await check(816, 312);
}

async function checkMetricDialogs(page, card, settle, lang, theme, mode) {
	const dialog = page.locator('[data-gc-dialog]');
	const metrics = card.locator('.gc-home__metrics button');
	const pager = card.locator('header .gc-home__pager button');
	const period = card.locator('header .gc-home__segments button');
	const kinds = ['all', 'done', 'open', 'focus'];
	const geometry = () =>
		page.evaluate(() => [
			document.querySelector('.calendar-content').scrollTop,
			scrollY,
			...[...document.querySelectorAll('[data-widget],.gc-home__bars')].map((n) =>
				n.getBoundingClientRect().toJSON(),
			),
		]);
	const capture = async (tag) => {
		if (process.env.DETAIL_SHOTS)
			await page.screenshot({ path: process.env.DETAIL_SHOTS + '/' + lang + '-' + theme + '-' + tag + '.png' });
	};
	await page.evaluate(() => {
		window.inlineDetails = 0;
		new MutationObserver((changes) => {
			for (const change of changes)
				for (const n of change.addedNodes)
					if (
						n.nodeType === 1 &&
						(n.matches('[data-details],[data-home-filters]') ||
							n.querySelector('[data-details],[data-home-filters]'))
					)
						window.inlineDetails++;
		}).observe(document.querySelector('main'), { subtree: true, childList: true });
	});
	const run = async (tag, expected) => {
		for (const [i, kind] of kinds.entries()) {
			const trigger = metrics.nth(i);
			const count = Number(await trigger.locator('strong').textContent());
			if (expected) assert.equal(count, expected[i]);
			const before = await geometry();
			if (i === 0) await trigger.press('Enter');
			else await trigger.click();
			await settle();
			await dialog.locator('[data-review-detail=' + kind + ']').waitFor();
			assert.equal(await dialog.count(), 1);
			assert.deepEqual(await geometry(), before);
			assert.equal(await page.locator('[data-details],[data-home-filters]').count(), 0);
			const title = await dialog.locator('h2').textContent();
			assert(title.includes(await trigger.locator('small').textContent()), title);
			assert(title.includes(await pager.nth(1).textContent()), title);
			assert(
				await dialog.evaluate((d) => d.contains(document.activeElement) && d.scrollWidth <= d.clientWidth + 1),
			);
			await capture(tag + '-' + kind);
			if (kind === 'focus') {
				assert((await dialog.locator('[data-focus-summary] strong').textContent()).includes(String(count)));
				assert.equal(await dialog.locator('[data-focus-item]').count(), count ? 1 : 0);
				assert.equal(await dialog.locator('[data-task-row]').count(), 0);
			} else {
				const rows = dialog.locator(kind === 'done' ? '[data-record]' : '[data-task-row]');
				const heading = await dialog.locator('header').textContent();
				assert(heading.includes(String(count)), heading);
				if (count <= 91) assert.equal(await rows.count(), count);
				if (count > 100) {
					const list = dialog.locator('.gc-home__records');
					assert(await list.evaluate((n) => n.scrollHeight > n.clientHeight));
					await list.evaluate((n) => (n.scrollTop = n.scrollHeight));
					await settle();
					assert.deepEqual(await geometry(), before);
				}
				if (kind === 'done' && count) {
					await dialog.locator('input[type=search]').fill('missing-term');
					assert.equal(await rows.count(), 0);
					await dialog.locator('input[type=search]').fill('');
					await dialog.locator('[data-scope=unknown]').click();
					assert.equal(await rows.count(), 0);
				}
			}
			if (i % 2) await dialog.locator('.gc-modal__close-btn').click();
			else await page.keyboard.press('Escape');
			await settle();
			assert.equal(await dialog.count(), 0);
			assert(await trigger.evaluate((n) => document.activeElement === n));
			assert.deepEqual(await geometry(), before);
			assert.equal(await page.evaluate(() => window.inlineDetails), 0);
		}
	};
	await page.setViewportSize({ width: 900, height: 720 });
	await run('month', mode === 'sample' ? [91, 65, 26, 50] : undefined);
	if (mode === 'sample') {
		await pager.first().click();
		await settle();
		await run('previous', [0, 0, 0, 0]);
		await pager.nth(1).click();
		await period.first().click();
		await settle();
		await page.setViewportSize({ width: 360, height: 640 });
		await page.locator('.gantt-calendar-app').evaluate((n) => (n.style.width = '350px'));
		await settle();
		await run('week', [44, 18, 26, 50]);
		await period.last().click();
		await page.locator('.gantt-calendar-app').evaluate((n) => (n.style.width = '840px'));
	}
	await page.setViewportSize({ width: 1580, height: 950 });
	await settle();
}
