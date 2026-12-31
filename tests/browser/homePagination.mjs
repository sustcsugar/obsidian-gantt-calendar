import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

// Isolated Obsidian fixture. Never run against a personal vault.
export async function checkPagination(page, dir, mode) {
	page.setDefaultTimeout(5500);
	const cdp = await page.context().newCDPSession(page),
		wait = () => page.waitForTimeout(320);
	const size = async (width) => {
		await cdp.send('Emulation.setDeviceMetricsOverride', {
			width,
			height: 960,
			deviceScaleFactor: 1,
			mobile: false,
		});
		await wait();
	};
	const el = (s) => page.locator(s),
		click = (s) => el(s).click(),
		snap = (name) => page.screenshot({ path: dir + '/' + mode + '-' + name + '.png', scale: 'css' });
	const report = {},
		edit = '.gc-toolbar__right [data-home-edit]',
		tasks = el('[data-widget=tasks]'),
		handle = tasks.locator('[data-resize]');
	const checkDock = async () => {
		const [edge, clear] = await el('[data-layout-panel]').evaluate((panel) => {
			const rect = panel.getBoundingClientRect();
			const grid = panel.closest('[data-dashboard]').querySelector('[data-layout-grid]').getBoundingClientRect();
			const leaf = panel.closest('.calendar-content');
			const view = leaf.getBoundingClientRect();
			return [
				view.left + leaf.clientLeft + leaf.clientWidth - rect.right,
				grid.right <= rect.left + 0.1 || rect.bottom <= view.top,
			];
		});
		assert(Math.abs(edge - 8) < 1);
		assert(clear);
	};
	const geo = () =>
		el('[data-layout-grid]').evaluate((e) => [
			e.getBoundingClientRect().x,
			getComputedStyle(e).gridTemplateColumns.split(' ').length,
			...Array.from(e.children, (c) =>
				['x', 'y', 'w', 'h'].map((key) => c.style.getPropertyValue('--widget-' + key)),
			),
		]);
	const info = () =>
		tasks.evaluate((e) => [
			e.clientWidth,
			e.clientHeight,
			e.querySelectorAll('[data-task-row]').length,
			e.style.getPropertyValue('--widget-w'),
			e.style.getPropertyValue('--widget-h'),
		]);
	const change = async (patch) => {
		await page.evaluate((patch) => {
			const p = app.plugins.plugins['gantt-calendar'],
				raw = p.settings.homeLayouts;
			return p.saveHomeLayouts({
				...raw,
				desktop: raw.desktop.map((c) => (c.kind === 'tasks' ? { ...c, ...patch } : c)),
			});
		}, patch);
		await wait();
	};
	const drag = async (dx, dy) => {
		await handle.scrollIntoViewIfNeeded();
		const b = await handle.boundingBox();
		const x = b.x + b.width - 9,
			y = b.y + b.height - 9;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + dx, y + dy, { steps: 18 });
		await page.mouse.up();
		await wait();
		return info();
	};
	try {
		await size(1750);
		await el(edit).waitFor();
		assert.equal(await el(edit).getAttribute('aria-label'), '编辑布局');
		assert.equal(await el(edit).getAttribute('title'), null);
		await click('.gc-toolbar [data-view=day]');
		await el('[data-home-edit]').waitFor({ state: 'detached' });
		await click('.gc-toolbar [data-view=home]');
		await el(edit).waitFor();
		await wait();
		const gridTop = async () => (await el('[data-layout-grid]').boundingBox()).y;
		report.titleTops = await el('[data-task-widget] header h3,[data-timer] header h3').evaluateAll((nodes) =>
			nodes.map((node) => node.getBoundingClientRect().top),
		);
		report.initial = await info();
		const browse = await gridTop();
		await snap('browse');
		await click(edit);
		await wait();
		await checkDock();
		report.open = await geo();
		report.gridTops = [browse, await gridTop()];
		console.log(report.titleTops, report.gridTops);
		assert.equal(await el('.gc-toolbar__right [data-layout-save]').count(), 1);
		assert.deepEqual(report.gridTops, [browse, browse]);
		assert.equal(report.titleTops.length, 2);
		assert(Math.abs(report.titleTops[0] - report.titleTops[1]) < 1);
		await click('[data-layout-reset]');
		await wait();
		assert.equal(await el('[data-widget=memo]').count(), 0);
		await click('[data-layout-cancel]');
		await wait();
		assert.equal(await el('[data-widget=memo]').count(), 1);
		await click(edit);
		await tasks.locator('[data-move]').hover();
		await tasks.locator('[data-layout-controls] button:nth-child(2)').click();
		await wait();
		await snap('edit');
		assert.deepEqual(await geo(), report.open);
		await click('[data-panel-close]');
		report.closed = await geo();
		assert.deepEqual(report.closed, report.open);
		await el('[data-widget=focus] [data-move]').hover();
		await click('[data-widget=focus] [data-layout-controls] button:nth-child(2)');
		assert.equal(await el('[data-layout-panel] input').first().getAttribute('placeholder'), '番茄时钟与统计');
		await click('[data-panel-close]');
		await handle.hover();
		const b = await handle.boundingBox();
		await page.screenshot({
			path: dir + '/' + mode + '-arc.png',
			clip: { x: b.x - 125, y: b.y - 90, width: 195, height: 155 },
		});
		const normal = await info(),
			tall = await drag(-112, 192),
			short = await drag(112, -192);
		report.drag = [normal, tall, short];
		console.log(report.drag);
		assert(tall[2] > normal[2] && short[2] < tall[2] && tall[0] < normal[0]);
		assert.deepEqual(short, normal);
		await drag(-112, 128);
		await click('[data-layout-cancel]');
		await wait();
		assert.deepEqual(await info(), report.initial);
		await size(980);
		const narrowTop = await gridTop();
		await click(edit);
		await wait();
		await checkDock();
		report.narrow = await geo();
		assert.equal(await gridTop(), narrowTop);
		assert(await el('.gc-toolbar__right [data-layout-save]').isVisible());
		await snap('narrow');
		await click('[data-panel-close]');
		assert.deepEqual(await geo(), report.narrow);
		assert.equal(await handle.isVisible(), false);
		await click('[data-layout-cancel]');
		await size(1750);
		await change({ limit: 10000, status: 'all', day: 'all', sort: 'source' });
		await page.mouse.move(10, 10);
		await wait();
		await snap('long');
		report.full = await tasks.evaluate(async (e) => {
			const names = [],
				counts = [];
			let maxHeight = 0;
			for (let i = 0; i < 318; i++) {
				const slot = e.querySelector('[data-task-rows]'),
					rows = [...slot.querySelectorAll('[data-task-row]')],
					pager = slot.querySelector('[data-task-pages]'),
					next = pager.lastElementChild;
				if (
					rows.at(-1).getBoundingClientRect().bottom > pager.getBoundingClientRect().top + 1 ||
					pager.getBoundingClientRect().bottom > slot.getBoundingClientRect().bottom + 1 ||
					slot.scrollWidth > slot.clientWidth + 1
				)
					throw Error('partial row ' + i);
				maxHeight = Math.max(maxHeight, e.clientHeight);
				counts.push(rows.length);
				names.push(...rows.map((r) => r.textContent));
				if (
					pager.querySelector('small').textContent !==
					names.length - rows.length + 1 + '–' + names.length + ' / 317'
				)
					throw Error(pager.textContent);
				if (next.disabled) break;
				next.click();
				await new Promise(requestAnimationFrame);
			}
			return {
				pages: counts.length,
				unique: new Set(names).size,
				total: names.length,
				first: names[0],
				last: names.at(-1),
				maxHeight,
				maxRows: Math.max(...counts),
			};
		});
		console.log(report.full);
		assert.equal(report.full.unique, 317);
		assert.equal(report.full.total, 317);
		assert(report.full.last.includes('往期任务 300'));
		assert(report.full.maxHeight < 390);
		await snap('last');
		await change({ status: 'open', limit: 2 });
		assert.equal(await el('[data-task-pages]').count(), 0);
		assert.equal((await info())[2], 2);
		report.filtered = await info();
		await change({ limit: 6 });
		await click('[data-task-pages] button:last-child');
		await change({ status: 'done', limit: 3 });
		assert.equal((await info())[2], 3);
		assert.equal(await el('[data-task-pages]').count(), 0);
		report.index = await page.evaluate(() => app.plugins.plugins['gantt-calendar'].taskCache.getAllTasks().length);
		assert.equal(report.index, 317);
		console.log('PASS');
	} finally {
		await writeFile(dir + '/' + mode + '.json', JSON.stringify(report, null, 2));
		await cdp.detach();
	}
}
