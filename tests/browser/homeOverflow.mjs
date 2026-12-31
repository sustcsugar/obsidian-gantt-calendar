import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

// A synthetic vault contains ten open tasks, seven completed this week and 300 older ones.
export async function checkHomeOverflow(page, dir, mode) {
	page.setDefaultTimeout(6000);
	const cdp = await page.context().newCDPSession(page),
		wait = () => page.waitForTimeout(350);
	const size = async (width) => {
		await cdp.send('Emulation.setDeviceMetricsOverride', {
			width,
			height: 960,
			deviceScaleFactor: 1,
			mobile: false,
		});
		await wait();
	};
	const widget = (k) => page.locator('[data-widget="' + k + '"]'),
		history = widget('history'),
		list = history.locator('.gc-home__records');
	const snap = async (name) => page.screenshot({ path: dir + '/' + mode + '-' + name + '.png' });
	const report = {};
	const center = async (el) => {
		await el.evaluate((node) => node.scrollIntoView({ block: 'center' }));
		await wait();
	};
	async function measure(key) {
		const rows = await page.locator('[data-widget]').evaluateAll((els) =>
			els.map((el) => {
				const css = getComputedStyle(el);
				const inner = [...el.querySelectorAll('*')].filter(
					(e) =>
						e.clientHeight &&
						e.scrollHeight > e.clientHeight + 1 &&
						['auto', 'scroll'].includes(getComputedStyle(e).overflowY),
				);
				const rect = el.getBoundingClientRect(),
					bottom = Math.max(...[...el.children].map((c) => c.getBoundingClientRect().bottom));
				return {
					kind: el.dataset.widget,
					width: el.clientWidth,
					scrollWidth: el.scrollWidth,
					height: el.clientHeight,
					scrollHeight: el.scrollHeight,
					border: css.borderTopWidth,
					outline: css.outlineWidth,
					overflow: css.overflowY,
					over: Math.round(bottom - rect.bottom),
					inner: inner.map((e) => e.className || e.tagName),
				};
			}),
		);
		report[key] = rows;
		console.log(
			key,
			rows.map((r) => [r.kind, r.width, r.scrollWidth, r.height, r.scrollHeight, r.over, r.inner].join('/')),
		);
		return rows;
	}
	function check(rows) {
		assert.equal(rows.length, 7);
		for (const r of rows) {
			assert.equal(r.border, '0px', r.kind);
			assert.equal(r.outline, '1px', r.kind);
			assert.equal(r.overflow, 'visible', r.kind);
			assert(r.scrollWidth <= r.width + 1 && r.scrollHeight <= r.height + 1 && r.over <= 1, JSON.stringify(r));
			if (r.kind !== 'history') assert.deepEqual(r.inner, [], r.kind);
		}
	}
	try {
		if (mode.startsWith('tiny')) {
			await size(1260);
			await center(widget('annual'));
			await center(widget('projects'));
			await center(widget('focus'));
			const normal = await measure('minimum');
			await snap('minimum');
			await page.locator('[data-mode-choice=stats]').click();
			await wait();
			await widget('review').locator('summary').click();
			await wait();
			const stats = await measure('min-stats');
			await snap('min-stats');
			await page.locator('[data-home-edit]').click();
			await wait();
			const editing = await measure('min-edit');
			await snap('min-edit');
			await page.locator('[data-layout-cancel]').click();
			await wait();
			check(normal);
			check(stats);
			check(editing);
			await size(800);
			await center(history);
			check(await measure('phone-width'));
			await snap('phone-width');
			console.log('PASS');
			return;
		}
		await size(1750);
		await center(widget('annual'));
		await center(widget('projects'));
		await center(widget('tasks'));
		await snap('desktop');
		await center(history);
		await snap('history');
		await history.screenshot({ path: dir + '/' + mode + '-card.png', scale: 'css' });
		const wide = await measure('wide');
		assert.equal(await list.locator('[data-record]').count(), 7);
		const dimensions = () =>
			list.evaluate((el) => ({ height: el.clientHeight, scroll: el.scrollHeight, top: el.scrollTop }));
		report.seven = await dimensions();
		console.log('seven', report.seven);
		check(wide);
		const tasks = widget('tasks');
		const rows = tasks.locator('[data-task-rows] .gc-task-card');
		const pageInfo = tasks.locator('[data-task-pages]');
		assert(wide.find((w) => w.kind === 'tasks').height <= 390, 'ten tasks should not grow a six-row clock');
		assert(wide.find((w) => w.kind === 'focus').height <= 390);
		assert((await rows.count()) > 0 && (await rows.count()) < 10);
		assert.equal(await pageInfo.count(), 1);
		const head = await rows.first().textContent();
		const firstCount = await rows.count();
		for (let i = 0; i < 10 && !(await pageInfo.locator('button').last().isDisabled()); i++)
			await pageInfo.locator('button').last().click();
		assert((await rows.last().textContent()).includes('计划任务 10'));
		await snap('last-task');
		while (!(await pageInfo.locator('button').first().isDisabled()))
			await pageInfo.locator('button').first().click();
		assert.equal(await rows.first().textContent(), head);
		assert.equal(await rows.count(), firstCount);
		report.defaultPage = firstCount;
		const box = async (el) =>
			el.evaluate((e) => {
				const r = e.getBoundingClientRect();
				return [Math.round(r.top), Math.round(r.bottom)];
			});
		const header = () =>
			history
				.locator('header, .gc-home__segments, input[type=search]')
				.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
		const wheel = async (el, delta) => {
			await el.hover();
			await page.mouse.wheel(0, delta);
			await wait();
		};
		async function listCheck(name, count) {
			await center(history);
			const prev = await header();
			const before = await dimensions();
			assert(before.scroll > before.height && before.height > 80);
			for (let n = 0; n < 4; n++) {
				await wheel(list, 20000);
				const d = await dimensions();
				if (d.scroll - d.height - d.top < 2) break;
			}
			const bottom = await dimensions(),
				after = await header();
			report[name] = { before, bottom, prev, after };
			assert.equal(after.length, 3);
			assert.deepEqual(after, prev);
			assert(Math.abs(bottom.height + bottom.top - bottom.scroll) < 2);
			const last = list.locator('[data-record]').last(),
				lr = await box(last),
				bounds = await box(list);
			assert(lr[0] >= bounds[0] - 1 && lr[1] <= bounds[1] + 1);
			if (count === 7) assert.equal(await list.locator('[data-record]').count(), 7);
			else
				assert.equal(
					await list.locator('[data-window-row]').last().getAttribute('data-window-row'),
					String(count - 1),
				);
			await snap(name);
			await wheel(list, 460);
			const tail = await header();
			report[name].pageShift = prev[0] - tail[0];
			assert(tail[0] < prev[0] - 1, 'wheel at end should reach home');
			await center(history);
			await wheel(list, -20000);
			await wheel(list, -400);
			assert((await header())[0] > prev[0] + 1, 'wheel at top should reach home');
		}
		await listCheck('seven-bottom', 7);
		await history.locator('[data-scope=all]').click();
		await wait();
		await listCheck('long-bottom', 307);
		await history.locator('[data-scope=period]').click();
		await center(widget('focus'));
		const start = page.locator('[data-clock-action=start]');
		assert((await box(start))[1] < (await box(widget('focus')))[1]);
		await start.click();
		await page.locator('[data-clock-action=pause]').click();
		await page.locator('[data-mode-choice=stats]').click();
		await wait();
		await center(widget('review'));
		await widget('review').locator('summary').click();
		await wait();
		await snap('review');
		check(await measure('expanded'));
		await center(widget('focus'));
		await snap('stats');
		await center(widget('tasks'));
		await wheel(widget('tasks').locator('.gc-task-card').first(), 430);
		assert((await box(widget('tasks')))[0] < 0);
		await size(980);
		await center(history);
		check(await measure('narrow'));
		await snap('narrow');
		await size(1750);
		await center(page.locator('[data-home-edit]'));
		await page.locator('[data-home-edit]').click();
		await wait();
		const drag = async (el, dx, dy) => {
			await center(el);
			const { x, y } = await el.boundingBox();
			await page.mouse.move(x + 9, y + 11);
			await page.mouse.down();
			await page.mouse.move(x + 9 + dx, y + 11 + dy, { steps: 25 });
			await page.mouse.up();
			await wait();
		};
		await page.locator('[data-panel-close]').click();
		const handle = history.locator('[data-resize]');
		const a = await dimensions();
		await drag(handle, -176, 192);
		const b = await dimensions();
		await drag(handle, 0, -128);
		const c = await dimensions();
		report.heights = [a, b, c];
		assert(b.height > a.height + 130 && c.height < b.height - 95, JSON.stringify(report.heights));
		await history.locator('[data-move]').hover();
		await history.locator('[data-layout-controls] button:nth-child(2)').click();
		const title = '本周完成记录 · 设计与研发小组'.repeat(4);
		await page.locator('[data-layout-panel] input').first().fill(title);
		await wait();
		await center(history);
		check(await measure('custom'));
		await snap('edited');
		const coord = () =>
			history.evaluate((e) => ['x', 'y', 'w', 'h'].map((k) => e.style.getPropertyValue('--widget-' + k)));
		const left = await coord();
		await drag(history.locator('[data-move]'), 88, 0);
		const right = await coord();
		report.positions = [left, right];
		assert.notEqual(left[0], right[0]);
		await page.locator('[data-layout-save]').click();
		await page.locator('[data-home-edit]').waitFor();
		await wait();
		await page.reload({ waitUntil: 'domcontentloaded' });
		await history.locator('[data-record]').first().waitFor({ timeout: 12000 });
		await center(history);
		assert.deepEqual(await coord(), right);
		assert.equal(await history.locator(':scope > h3').textContent(), title);
		assert.equal(await list.locator('[data-record]').count(), 7);
		check(await measure('restored'));
		await snap('restored');
		console.log('PASS');
	} finally {
		await writeFile(dir + '/' + mode + '-metrics.json', JSON.stringify(report, null, 2));
	}
}
