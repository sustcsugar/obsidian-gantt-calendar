import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
export async function checkFine(page, root, mode) {
	page.setDefaultTimeout(8000);
	const cdp = await page.context().newCDPSession(page),
		wait = () => page.waitForTimeout(250);
	const size = async (width, deviceScaleFactor = 1) => {
		await cdp.send('Emulation.setDeviceMetricsOverride', {
			width,
			height: 1530,
			deviceScaleFactor,
			mobile: false,
		});
		await wait();
	};
	const el = (s) => page.locator(s),
		click = (s) => el(s).click(),
		card = (k) => el('[data-widget=' + k + ']');
	const snap = async (name) => {
		await page.mouse.move(5, 5);
		await wait();
		await page.screenshot({ path: root + '/' + mode + '-' + name + '.png', scale: 'css' });
	};
	const boxes = () =>
		el('[data-widget]').evaluateAll((els) =>
			Object.fromEntries(
				els.map((n) => {
					const b = n.getBoundingClientRect();
					return [n.dataset.widget, [b.x, b.y, b.width, b.height].map(Math.round)];
				}),
			),
		);
	const titles = () =>
		el('[data-project-row]').evaluateAll((rows) =>
			rows.map((r) => {
				const button = r.querySelector('header button'),
					add = r.querySelector('[data-project-add]'),
					range = document.createRange();
				range.selectNodeContents(button.querySelector('span') ?? button);
				const rects = Array.from(range.getClientRects());
				return [
					button.textContent,
					Math.min(...rects.map((b) => b.left)) - r.getBoundingClientRect().left,
					add.getBoundingClientRect().left - Math.max(...rects.map((b) => b.right)),
				];
			}),
		);
	const report = {};
	const drag = async (k, dx, dy, move = false) => {
		const h = card(k).locator(move ? '[data-move]' : '[data-resize]'),
			b = await h.boundingBox(),
			x = b.x + b.width / 2,
			y = b.y + b.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + dx, y + dy, { steps: 15 });
		await wait();
		const preview = await boxes();
		await page.mouse.up();
		await wait();
		assert.deepEqual(await boxes(), preview);
		return preview;
	};
	const edit = async () => {
		await click('[data-home-edit]');
		await click('[data-panel-close]');
		await wait();
	};
	const gap = (b) => b.projects[1] - Math.max(...['review', 'focus'].map((k) => b[k][1] + b[k][3]));
	try {
		await size(2050);
		await el('[data-project-row]').first().waitFor();
		await wait();
		await snap('browse');
		await edit();
		report.initial = await boxes();
		report.titles = await titles();
		await snap('initial');
		await card('projects')
			.locator('[data-project-grid]')
			.screenshot({ path: root + '/' + mode + '-names.png', scale: 'css' });
		report.direct = await drag('projects', 0, -gap(report.initial), true);
		report.gap = gap(report.direct);
		await snap('placed');
		report.down = await drag('annual', 0, 80);
		await snap('taller');
		report.up = await drag('annual', 0, -120);
		await snap('shorter');
		console.log(JSON.stringify(report));
		assert(report.titles.length >= 6 && report.titles.every(([, a, b]) => a > 10 && b >= 4));
		assert(Math.abs(report.gap) <= 1);
		assert.equal(report.direct.projects[2], report.initial.projects[2]);
		for (const k of ['review', 'focus', 'projects']) {
			assert.deepEqual(report.direct[k], report.down[k]);
			assert.deepEqual(report.up[k], report.down[k]);
		}
		assert(Math.abs(report.down.annual[3] - report.direct.annual[3] - 80) <= 12);
		assert(Math.abs(report.up.annual[3] - report.down.annual[3] + 120) <= 4);
		await click('[data-layout-cancel]');
		await edit();
		assert.deepEqual(await boxes(), report.initial);
		const smaller = await drag('projects', -121, 0);
		await drag('projects', 0, -gap(smaller), true);
		report.viaSmall = await drag('projects', 121, 0);
		assert.deepEqual(report.viaSmall.projects, report.direct.projects);
		report.fine = await drag('projects', -24, 24);
		assert(Math.abs(report.fine.projects[2] - report.direct.projects[2] + 24) <= 2);
		assert.equal(report.fine.projects[3] - report.direct.projects[3], 24);
		report.final = await drag('annual', 0, -64);
		assert(Math.abs(report.final.annual[3] - report.initial.annual[3] + 64) <= 12);
		assert.deepEqual(report.final.projects, report.fine.projects);
		await click('[data-layout-save]');
		await el('[data-home-edit]').waitFor();
		await wait();
		report.saved = await boxes();
		await snap('saved');
		await page.reload({ waitUntil: 'domcontentloaded' });
		await el('[data-project-row]').first().waitFor({ timeout: 15000 });
		await wait();
		report.reload = await boxes();
		assert.deepEqual(report.saved, report.reload);
		await edit();
		assert.deepEqual(await boxes(), report.final);
		await click('[data-layout-cancel]');
		await size(825);
		report.narrow = await titles();
		assert(report.narrow.every(([, a, b]) => a > 10 && b >= 4));
		await snap('narrow');
		await size(2050, 1.25);
		const outlines = () =>
			el('[data-widget]').evaluateAll((nodes) =>
				nodes.map((n) => {
					const c = getComputedStyle(n);
					return [
						c.outlineWidth,
						c.outlineColor,
						n.clientWidth,
						n.clientHeight,
						n.scrollWidth - n.clientWidth,
						n.scrollHeight - n.clientHeight,
					];
				}),
			);
		report.light = await outlines();
		assert.equal(report.light.length, 7);
		await page.evaluate(() => document.body.classList.replace('theme-light', 'theme-dark'));
		await wait();
		report.dark = await outlines();
		assert(
			report.light.every(
				([width, color, w, h, x, y], i) =>
					width === '1px' &&
					color !== report.dark[i][1] &&
					w === report.dark[i][2] &&
					h === report.dark[i][3] &&
					x <= 1 &&
					y <= 1,
			),
		);
		await snap('dark');
		await page.evaluate(() => document.body.classList.replace('theme-dark', 'theme-light'));
		await wait();
		await edit();
		const scaled = await boxes();
		report.scaled = await drag('annual', 0, 24);
		assert.equal(report.scaled.annual[3] - scaled.annual[3], 24);
		assert.deepEqual(report.scaled.projects, scaled.projects);
		await click('[data-layout-cancel]');
		console.log('PASS');
	} finally {
		await writeFile(root + '/' + mode + '.json', JSON.stringify(report, null, 2));
		await cdp.detach();
	}
}
