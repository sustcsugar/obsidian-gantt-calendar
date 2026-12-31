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
		await page.locator('[data-choice-menu=gantt]').waitFor({timeout:3000});
		const commands = await page.locator('[data-choice-menu=gantt] button').allTextContents();
		assert(commands.length >= 4 && commands.every((t) => t && !/Task 300|2026|plan.md/.test(t)));
		assert.equal(await page.locator('[data-choice-menu=gantt] button:disabled').count(), 0);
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
		await page.setContent(`<!doctype html><html data-test-motion>
			<body data-hierarchy class="is-mobile is-phone" style="--background-modifier-cover:rgba(0,0,0,.4);--safe-area-inset-bottom:34px;--safe-area-inset-top:63px">
				<main style="height:calc(100vh - var(--keyboard-height, 0px))"></main>
			</body></html>`);
		for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
		await page.addScriptTag({ content: bundle });
		await page.locator('.gc-mobile__text').first().tap();
		const input = page.locator('.gc-edit-task-modal textarea').first();
		const keyboard = height => page.evaluate(h => document.body.style.setProperty('--keyboard-height', h + 'px'), height);
		const geometry = async () => page.evaluate(() => {
			const rect = selector => document.querySelector(selector).getBoundingClientRect();
			const field = rect('.gc-edit-task-modal textarea');
			const panel = rect('.gc-modal__panel');
			return [field.top, field.bottom, panel.bottom, panel.top, rect('[data-action="save"]').bottom].map(Math.round);
		});
		const sheet = page.locator('.gc-modal__panel');
		await page.waitForFunction(() => getComputedStyle(document.querySelector('.gc-modal__overlay')).opacity === '1');
		const initial = await geometry();
		assert.equal(initial[2], 874);
		await page.screenshot({ path: `${dir}/mobile-sheet-rest.png` });
		await input.tap();
		assert.deepEqual(await geometry(), initial, 'Focus alone must not guess a keyboard height');
		const middle = await sheet.evaluate(el => {
			document.body.style.setProperty('--keyboard-height', '362px');
			const slide = el.getAnimations().find(a => a instanceof CSSTransition && a.transitionProperty === 'translate');
			if (!slide) return null;
			slide.pause();
			slide.currentTime = slide.effect.getTiming().duration / 2;
			const bottom = el.getBoundingClientRect().bottom;
			slide.finish();
			return bottom;
		});
		const bounds = await geometry();
		const cover = await sheet.evaluate(el => getComputedStyle(el.parentElement).backgroundColor);
		console.log('mobile sheet background, halfway bottom', cover, middle);
		assert.equal(cover, 'rgba(0, 0, 0, 0)');
		assert(middle > 512 && middle < 874, 'The sheet should slide with the keyboard');
		assert.deepEqual(bounds, initial.map(y => y - 362), 'Move the entire sheet by the keyboard height');
		// Some hosts include the keyboard in the reported bottom safe area as well.
		const safeBottom = height => page.evaluate(h => document.body.style.setProperty('--safe-area-inset-bottom', h + 'px'), height);
		await safeBottom(356);
		console.log('mobile sheet with enlarged bottom inset', await geometry());
		assert.deepEqual(await geometry(), bounds, 'A keyboard-sized safe area must not expand the sheet');
		assert(await sheet.evaluate(el => {
			return ['textarea', '[data-action="save"]'].every(selector => {
				const child = el.querySelector(selector);
				const visible = child.closest('.gc-modal__content, .gc-modal__header').getBoundingClientRect();
				const rect = child.getBoundingClientRect();
				return rect.top >= visible.top && rect.bottom <= visible.bottom;
			});
		}), 'Description and save should both fit in the compact sheet');
		await safeBottom(0);
		assert.deepEqual(await geometry(), bounds, 'A cleared inset must not move the field independently');
		await safeBottom(34);
		await page.screenshot({ path: `${dir}/mobile-sheet-raised.png`, clip: { x: 0, y: 0, width: 402, height: 512 } });
		await input.fill('Early 修改');
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const resize = async height => {
			await page.setViewportSize({ width: 402, height });
			await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
		};
		await resize(700);
		assert.deepEqual(await geometry(), bounds, 'Only compensate the remaining obstruction');
		await resize(512);
		assert.deepEqual(await geometry(), bounds, 'A resized layout has already made room for the keyboard');
		await resize(874);
		console.log('mobile sheet [input top, input bottom, panel bottom, panel top, save bottom]', bounds);
		assert(bounds[0] >= 0 && bounds[1] <= 512 && bounds[2] <= 512, 'Keyboard covers the task editor');
		const viewport = (height, offsetTop) => page.evaluate(({ height, offsetTop }) => {
			Object.defineProperties(window.visualViewport, {
				height: { configurable: true, value: height },
				offsetTop: { configurable: true, value: offsetTop },
			});
			window.visualViewport.dispatchEvent(new Event('resize'));
		}, { height, offsetTop });
		await viewport(512, 0);
		await safeBottom(362);
		assert.deepEqual(await geometry(), bounds, 'Host and WebKit reported the same keyboard twice');
		await viewport(512, 280);
		const panned = await geometry();
		assert(panned[0] >= 280 && panned[1] <= 792 && panned[2] === 792, 'Panned viewport should retain its visible height');
		await keyboard(0);
		assert.deepEqual(await geometry(), panned, 'WebKit-only coverage');
		await safeBottom(34);
		await viewport(874, 0);
		assert.equal((await geometry())[2], 874);
		assert.equal(await input.inputValue(), 'Early 修改');
		assert(await input.evaluate(el => el === document.activeElement));
		await keyboard(620);
		await page.locator('[data-action="save"]').scrollIntoViewIfNeeded();
		assert(await page.locator('[data-action="save"]').evaluate(el => el.getBoundingClientRect().bottom <= 254));
		// Exercise a WebView without native textarea field-sizing.
		await keyboard(0);
		await page.addStyleTag({ content: 'textarea { field-sizing: fixed !important }' });
		await page.evaluate(() => {
			const supports = CSS.supports.bind(CSS);
			CSS.supports = (...args) => args[0].includes('field-sizing') ? false : supports(...args);
		});
		await input.fill('Choose one main course and write down the first question');
		await keyboard(362);
		assert(await input.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'A wrapped description should show both lines');
		await input.fill('Early');
		assert.deepEqual(await geometry(), bounds, 'Short descriptions return to compact height');
		await keyboard(0);
		await page.locator('[data-action=expand]').tap();
		const parent = page.locator('[data-action=parent]');
		await parent.tap();
		const dialog = page.locator('dialog[open]');
		const search = dialog.locator('.gc-parent-selector__search-input');
		const visibleSearch = async (top, bottom, field = search) => {
			const state = await field.evaluate(el => {
				const panel = el.closest('dialog');
				const r = panel.getBoundingClientRect();
				const field = el.getBoundingClientRect();
				return { open: panel.open, focused: document.activeElement === el, top: r.top, bottom: r.bottom,
					inputTop: field.top, inputBottom: field.bottom };
			});
			assert(state.open && state.focused && state.top >= top && Math.abs(state.bottom - bottom) < 1
				&& state.inputTop >= top && state.inputBottom <= bottom,
				'Attribute search should stay focused above the keyboard ' + JSON.stringify(state));
		};
		await search.tap();
		await keyboard(620);
		await visibleSearch(71, 254);
		await keyboard(362);
		await visibleSearch(71, 512);
		await viewport(512, 0);
		await search.fill('missing');
		await visibleSearch(71, 512);
		await search.fill('Late');
		await visibleSearch(71, 512);
		await viewport(512, 180);
		await visibleSearch(188, 692);
		await keyboard(0);
		await visibleSearch(188, 692);
		await viewport(874, 0);
		await visibleSearch(71, 874);
		await resize(512);
		await viewport(512, 0);
		await keyboard(362);
		await visibleSearch(71, 512);
		assert.equal(await search.inputValue(), 'Late');
		const match = dialog.getByRole('option');
		assert.equal(await match.count(), 1);
		const option = await match.boundingBox();
		assert(option.y + option.height <= 512);
		await match.tap();
		assert.equal(await dialog.count(), 0);
		assert.match(await parent.innerText(), /Late/);
		assert.equal(await input.inputValue(), 'Early');
		await keyboard(0);
		await resize(874);
		await viewport(874, 0);
		await parent.tap();
		await search.tap();
		await keyboard(362);
		await visibleSearch(71, 512);
		await dialog.locator('.gc-edit-task-modal__popup-bar button').tap();
		assert.equal(await dialog.count(), 0);
		assert.match(await parent.innerText(), /Late/);
		await keyboard(0);
		await page.locator('[data-action=tags]').tap();
		const tagSearch = dialog.locator('.gc-tag-selector__search-input');
		await tagSearch.tap();
		await viewport(512, 0);
		await visibleSearch(71, 512, tagSearch);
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

async function checkTaskActions(page, selector) {
	const bar = page.locator(selector);
	await bar.waitFor();
	assert(await bar.evaluate(el => {
		const buttons = Array.from(el.querySelectorAll('button'));
		if (buttons.length !== (el.querySelector('h2') ? 3 : 2)) return false;
		const title = el.querySelector('h2, strong').getBoundingClientRect();
		if (el.querySelector('h2')) {
			const toggle = buttons.shift();
			if (toggle?.dataset.action !== 'expand' || el.scrollWidth > el.clientWidth) return false;
			const rect = toggle.getBoundingClientRect();
			if (rect.left < title.right || rect.right >= buttons[0].getBoundingClientRect().left
				|| rect.height < 38 || toggle.scrollWidth > toggle.clientWidth) return false;
		}
		const [cancel, confirm] = buttons.map(b => b.getBoundingClientRect());
		return title.right <= cancel.left && cancel.right < confirm.left
			&& Math.abs(cancel.top - confirm.top) < 1 && cancel.height === confirm.height
			&& cancel.height >= 38 && Math.abs(confirm.right - el.getBoundingClientRect().right) <= 20;
	}), 'Group cancel and confirmation in the top right of ' + selector);
}

async function checkPriorityPosition(page, side, shortcut = false) {
	const trigger = page.locator(shortcut ? '.gc-edit-task-modal__attributes button:not([data-action])' : '[data-action=priority]');
	await trigger.scrollIntoViewIfNeeded();
	const r = await trigger.boundingBox();
	const x = r.x + (side === 'right' ? r.width - 12 : side === 'center' ? r.width / 2 : 12);
	await page.touchscreen.tap(x, r.y + r.height / 2);
	const menu = page.locator('[data-choice-menu=priority]');
	await menu.waitFor();
	const box = await menu.boundingBox();
	const { width, height } = page.viewportSize();
	const left = Math.max(8, Math.min(x - box.width / 2, width - box.width - 8));
	assert(Math.abs(box.x - left) < 2, 'Center priority choices at the tap within screen edges');
	assert(box.y >= 7 && box.y + box.height <= height - 7 && box.height >= 44);
	assert(box.y >= r.y + r.height || box.y + box.height <= r.y, 'Never overlap the priority row');
	await page.keyboard.press('Escape');
	assert(await page.locator('[data-action=priority]').evaluate(el => document.activeElement === el));
}

async function mobileChoicesCheck(page, width) {
	await page.locator('.gc-mobile__text').first().waitFor();
	if (width === 320) await page.evaluate(() => window.setSampleLanguage('en'));
	await page.evaluate(w => {
		document.body.classList.add('is-mobile', 'is-phone');
		document.body.style.padding = '0';
		document.body.style.setProperty('--text-accent', 'var(--interactive-accent)');
		if (w === 390) document.body.classList.add('theme-dark');
		window.showUndoSample('First');
		window.showUndoSample('Task updated');
	}, width);
	const bar = page.locator('[data-feedback-slot=undo]');
	await bar.waitFor();
	assert.equal(await bar.count(), 1);
	assert.match(await bar.innerText(), /Task updated/);
	assert.deepEqual(await bar.locator('button').evaluate(el => [
		el.offsetHeight, parseFloat(getComputedStyle(el, '::before').height),
	]), [44, 28]);
	await page.screenshot({ path: `${dir}/mobile-undo-${width}.png` });
	await page.locator('.gc-mobile__text').last().tap();
	await checkTaskActions(page, '.gc-modal__header');
	await checkPriorityPosition(page, 'right');
	const field = page.locator('.gc-edit-task-modal textarea').first();
	const original = await field.inputValue();
	await field.fill(original + ' !');
	await checkPriorityPosition(page, 'left', true);
	assert.equal(await field.inputValue(), original);
	await page.locator('[data-action=mobile-date]').tap();
	await checkTaskActions(page, '.gc-date-time-picker__footer');
	await page.locator('.gc-date-time-picker__footer button').first().tap();
	await page.locator('[data-action=tags]').tap();
	await checkTaskActions(page, 'dialog .gc-edit-task-modal__popup-bar');
	await page.locator('dialog .gc-edit-task-modal__popup-bar button').first().tap();
	await page.locator('[data-action=expand]').tap();
	await checkTaskActions(page, '.gc-modal__header');
	await checkPriorityPosition(page, 'right');
	await checkPriorityPosition(page, 'left');
	await checkPriorityPosition(page, 'center');
	const status = page.locator('[data-choice=status]');
	await status.waitFor();
	assert(await page.locator('.gc-edit-task-modal__schedule .gc-edit-task-modal__date-input-container')
		.evaluateAll(items => items.length === 3 && new Set(items.map(el => el.getBoundingClientRect().left)).size === 1));
	await status.tap();
	const menu = page.locator('[data-choice-menu=status]');
	await menu.waitFor();
	assert(await menu.evaluate(el => el.querySelector('[aria-checked=true]') === document.activeElement));
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Escape');
	assert(await status.evaluate(el => el === document.activeElement));
	await status.tap();
	await menu.waitFor();
	assert(await menu.evaluate(el => {
		const box = el.getBoundingClientRect();
		return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight && box.top >= 0
			&& el.querySelectorAll('[aria-checked=true]').length === 1
			&& el.querySelectorAll('[data-choice-icon]').length >= 7
			&& Array.from(el.querySelectorAll('button')).every(b => b.offsetHeight >= 44);
	}), 'Keep all status choices readable and reachable');
	await page.screenshot({ path: `${dir}/mobile-status-${width}.png` });
	await menu.locator('[data-value=important]').tap();
	await status.locator('[data-choice-icon=star]').waitFor({ state: 'attached' });
	await page.locator('[data-action=repeat]').tap();
	await checkTaskActions(page, 'dialog .gc-edit-task-modal__popup-bar');
	await page.locator('[data-choice=frequency]').tap();
	await page.locator('dialog [data-choice-menu=frequency] [data-value=weekly]').tap();
	assert(await page.locator('[data-choice=anchor]').evaluate(el =>
		el.getBoundingClientRect().right <= innerWidth && el.children[1].scrollWidth <= el.children[1].clientWidth));
	await page.locator('[data-choice=end]').tap();
	await page.locator('dialog [data-choice-menu=end] [data-value=until]').tap();
	await page.locator('[data-repeat-until] button').tap();
	await page.locator('dialog [data-day-only] button[aria-label*="-0"]').first().tap();
	assert.equal(await page.locator('select, input[type=date]').count(), 0);
	await page.screenshot({ path: `${dir}/mobile-repeat-${width}.png` });
	console.log('mobile feedback and choices passed', width);
}

async function memoSidebarCheck() {
	const { outputFiles } = await build({
		entryPoints: ['tests/browser/memoSidebar.jsx'], alias: { obsidian: resolve('tests/browser/host.js') },
		bundle: true, write: false, define: { 'process.env.NODE_ENV': '"production"' },
	});
	const page = await browser.newPage({ viewport: { width: 280, height: 740 } });
	try {
		page.setDefaultTimeout(3500);
		page.on('pageerror', e => console.error(e.message));
		await page.setContent('<!doctype html><main style="height:100dvh"></main>');
		for (const path of ['styles.css', 'tests/browser/host.css']) await page.addStyleTag({ path });
		await page.addScriptTag({ content: outputFiles[0].text });
		await page.locator('.gc-sidebar__tab-bar button').click();
		const feed = page.locator('[data-memo-feed] > div').first();
		await feed.locator('article').first().waitFor();
		assert(await feed.evaluate(el => el.clientHeight > 0 && el.scrollHeight > el.clientHeight),
			'Memo records must scroll inside the sidebar tab');
		for (const dark of [false, true]) {
			await page.evaluate(value => document.body.classList.toggle('theme-dark', value), dark);

			const field = page.locator('[data-memo-compose] textarea');
			const inspect = () => field.evaluate(el => {
				const style = getComputedStyle(el);
				const box = getComputedStyle(el.closest('[data-memo-input-box]'));
				return {
					outline: style.outline, shadow: style.boxShadow,
					surface: [style.width, style.height, style.backgroundColor, style.border,
						box.backgroundColor, box.border, box.outline, box.boxShadow],
				};
			});
			const empty = await inspect();
			assert.match(empty.outline, /none/);
			assert.equal(empty.shadow, 'none');
			await field.click();
			const clicked = await inspect();
			await page.keyboard.insertText('随想');
			await page.keyboard.press('1');
			const typed = await inspect();
			await page.keyboard.press('Tab');
			const blurred = await inspect();
			await page.keyboard.press('Shift+Tab');
			assert(await field.evaluate(el => el === document.activeElement && el.value === '随想1'));
			const existing = await inspect();
			await field.selectText();
			await page.keyboard.press('Backspace');
			assert.equal(await field.inputValue(), '');
			const cleared = await inspect();
			await page.keyboard.press('Tab');
			const search = page.locator('input[data-memo-search]');
			await page.locator('[data-memo-body] button[aria-expanded]').first().click();
			await search.press('Shift');
			assert.equal(await search.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
			await search.press('Escape');
			assert.deepEqual(clicked, empty);
			assert.deepEqual(blurred, empty);
			assert.deepEqual(await inspect(), empty);
			for (const state of [typed, existing, cleared]) {
				assert.deepEqual(state.surface, empty.surface);
				assert.equal(state.outline, empty.outline);
				assert.match(state.shadow, /2px 0px 0px 0px inset/);
			}
			const bubble = await feed.evaluate(el => {
				const [first, second] = el.querySelectorAll('article');
				const style = getComputedStyle(first);
				return {
					gap: second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
					radius: parseFloat(style.borderBottomLeftRadius),
					separate: style.backgroundColor !== getComputedStyle(el.closest('[data-memo]')).backgroundColor,
					fits: el.scrollWidth <= el.clientWidth + 1,
				};
			});
			assert(bubble.gap >= 8 && bubble.radius >= 12 && bubble.separate && bubble.fits,
				'List memos need distinct, spaced bubbles: ' + JSON.stringify(bubble));
		}
		console.log('Memo list bubbles passed');
		await feed.hover();
		await page.mouse.wheel(0, 320);
		await page.waitForFunction(() => document.querySelector('[data-memo-feed] > div').scrollTop > 0);
		await page.mouse.wheel(0, -640);
		await page.waitForFunction(() => document.querySelector('[data-memo-feed] > div').scrollTop === 0);
		assert.equal(await page.locator('.gc-sidebar__content').evaluate(el => el.scrollTop), 0);
		console.log('Memo sidebar wheel passed');
	} finally {
		await page.close();
	}
}

async function homeCheck(widths) {
	const { outputFiles } = await build({
		entryPoints:['tests/browser/home.jsx'], alias:{obsidian:resolve('tests/browser/host.js')},
		bundle:true,write:false,platform:'browser',define:{'process.env.NODE_ENV':'"production"'},
	});
	for(const width of widths) {
		const mobile = width < 500;
		const page = await browser.newPage({viewport:{width,height:960},hasTouch:mobile,timezoneId:'Asia/Shanghai'});
		page.setDefaultTimeout(4000);
		page.on('pageerror', e=>console.error(e.message));
		try {
			await page.clock.setFixedTime(new Date('2026-12-23T12:00:00Z'));
			await page.setContent(`<!doctype html><html lang="${width===320?'en':'zh'}"><body ${mobile?'data-mobile':''} class="${width===820||width===320?'theme-dark':'theme-light'}"><main class="gantt-calendar-app" style="height:100dvh"></main></body></html>`);
			for(const path of ['styles.css','tests/browser/host.css']) await page.addStyleTag({path});
			await page.addScriptTag({content:outputFiles[0].text});
			if(mobile){
				await page.locator('[data-title-action=more]').tap();
				await page.locator('[data-view=home]').tap();
				const nav = page.locator('.gc-home nav').filter({has:page.locator('[data-home-edit], [data-layout-bar]')});
				await nav.locator('[data-home-edit]').tap();
				await nav.locator('[data-layout-bar]').waitFor();
				assert.equal(await nav.locator('[data-nav-label]:visible').count(), 0);
				assert.equal(await nav.locator('h2').isVisible(), (await nav.boundingBox()).width > 370);
				assert(await nav.evaluate(el=>el.scrollWidth <= el.clientWidth + 1));
				await nav.screenshot({path:dir+'/home-edit-'+width+'.png'});
				await page.setViewportSize({width:480,height:960});
				assert(await nav.locator('h2').isVisible());
				await page.setViewportSize({width,height:960});
				await nav.locator('[data-layout-cancel]').tap();
				await nav.locator('[data-home-edit]').waitFor();
				assert(await nav.locator('h2').isVisible());
			}
			// The annual widget can mount on approach in narrow single-column layouts.
			await page.locator('[data-widget=annual]').scrollIntoViewIfNeeded();
			await page.locator('[data-portrait]').waitFor();
			await page.locator('[data-widget=review]').scrollIntoViewIfNeeded();
			assert(await page.locator('[data-widget]').evaluateAll(cards=>cards.length>0&&cards.every(card=>{
				const css=getComputedStyle(card);
				return css.borderTopWidth==='0px'&&css.overflowY==='visible'
					&&card.scrollHeight<=card.clientHeight+1&&card.scrollWidth<=card.clientWidth+1;
			})), 'Home modules must fit without outer scroll containers at '+width);
			const records=page.locator('[data-history] .gc-home__records').first();
			assert(await records.evaluate(el=>getComputedStyle(el).overscrollBehaviorY==='auto'
				&&el.clientHeight>0&&el.scrollHeight>=el.clientHeight));
			assert(await page.locator('.gc-home').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
			await page.screenshot({path:`${dir}/home-${width}.png`});
			const timer=page.locator('[data-timer]').first();
			const geometry=()=>timer.evaluate(el=>[el.offsetHeight,el.querySelector('[role=timer]')?.getBoundingClientRect().top-el.getBoundingClientRect().top]);
			const baseline=await geometry();
			for(const mode of ['break','longBreak','focus']){
				await timer.locator('[data-mode-choice='+mode+']').click();
				assert.deepEqual(await geometry(),baseline);
			}
			await page.locator('[data-mode-choice=stats]').click();
			assert.equal((await geometry())[0],baseline[0]);
			const focus=page.locator('[data-focus-history]');
			const board=page.locator('[data-project-board]');
			for(const block of [focus,board])assert(await block.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
			await board.screenshot({path:`${dir}/projects-${width}.png`});
			await focus.locator('[data-focus-day="2026-12-23"]').click();
			assert.equal(await focus.locator('[data-focus-item]').count(),3);
			await focus.screenshot({path:`${dir}/daily-focus-${width}.png`});
			await focus.locator('[aria-pressed=false]').first().click();
			assert.equal(await focus.locator('[data-focus-day]').count(),31);
			const fullWidth=await focus.locator('[data-focus-chart]').evaluate(el=>el.clientWidth);
			await focus.locator('[data-all-focus]').click();
			assert.equal((await geometry())[0],baseline[0]);
			const chart = await focus.locator('[data-focus-chart]').boundingBox();
			const log = await focus.locator('[data-focus-log]').boundingBox();
			if (!mobile && (await timer.boundingBox()).width <= 270) {
				assert(chart.height > 0 && log.height > 0 && chart.y + chart.height <= log.y);
				assert.equal(await focus.locator('[data-focus-chart]').evaluate(el=>el.clientWidth),fullWidth);
			} else {
				assert(chart.width < fullWidth && chart.x + chart.width <= log.x);
			}
			assert(await focus.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
			assert.equal(await focus.locator('[data-focus-item]').count(),40);
			const history=focus.locator('[data-focus-log]');
			await history.hover();
			await page.mouse.wheel(0,20000);
			await focus.locator('[data-focus-item]').nth(54).waitFor({state:'attached'});
			assert(await history.evaluate(el=>el.scrollTop>0));
			assert.equal((await geometry())[0],baseline[0]);
			await focus.locator('[data-all-focus]').click();
			assert.equal(await history.count(),0);
			await page.locator('[data-mode-choice=focus]').click();
			await page.locator('[data-clock-action=start]').click();
			await page.locator('[data-clock-action=pause]').click();
			await page.locator('[data-clock-action=resume]').click();
			await page.locator('[data-mode-choice=stats]').click();
			await focus.locator('[data-all-focus]').click();
			const trace=focus.locator('[data-focus-trace]').first();
			await trace.locator('summary').click();
			assert.equal(await trace.locator('li').count(),3);
			await page.locator('[data-mode-choice=focus]').click();
			await page.locator('[data-day="2026-12-23"]').click();
			await page.locator('[data-record]').first().waitFor();
			assert.equal(await page.locator('[data-record]').count(),3);
			if(mobile) await page.setViewportSize({width,height:1080});
			await page.locator('[data-portrait]').evaluate(el=>el.scrollIntoView({block:'start'}));
			await page.mouse.move(0,0);
			await page.locator('[data-portrait]').screenshot({path:`${dir}/annual-${width}.png`});
			if(mobile) await page.setViewportSize({width,height:960});
			const december = page.locator('[data-month="2026-12"]');
			if (mobile) await december.tap();
			else await december.press('Enter');
			assert.equal(await page.locator('[data-date], [data-details], .gc-home__dates').count(),0);
			assert.equal(await december.getAttribute('aria-pressed'),'true');
			assert(await page.locator('[data-portrait]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
			await december.press('Space');
			assert.equal(await december.getAttribute('aria-pressed'),'false');
			await december.click();
			await page.locator('[data-history] input').fill('CUDA');
			const matches=await page.locator('[data-record]').allTextContents();
			assert(matches.length>0 && matches.every(s=>s.includes('CUDA')));
			await page.locator('.gc-home__best').click();
			assert.equal(await page.locator('[data-record]').count(),5);
			await december.click();
			assert.equal(await page.locator('[data-history] [data-record]').count(),15);
			assert.equal(await page.locator('.gc-home__activity i').count(),365);
			await page.locator('[data-mode=planned]').click();
			assert(await page.locator('[data-plan-list] [data-record]').count() > 1);
			assert(await page.locator('[data-plan-detail]').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
			await page.locator('[data-plan-detail]').evaluate(el=>el.scrollIntoView({block:'start'}));
			await page.locator('[data-plan-detail]').screenshot({path:`${dir}/annual-plans-${width}.png`});
			await page.locator('[data-mode=completed]').click();
			await page.locator('[data-scope="unknown"]').click();
			await page.locator('[data-record]').filter({hasText:'Missing'}).waitFor();
			await page.locator('[data-review] [aria-pressed=false]').click();
			const checkMonth = async days => {
				const chart = page.locator('[data-review] .gc-home__bars');
				assert.equal(await chart.locator('[data-day]').count(),days);
				const bounds = await chart.evaluate(el=>{
					const frame = el.getBoundingClientRect();
					const tracks = Array.from(el.querySelectorAll('[data-day] > span'), bar=>bar.getBoundingClientRect());
					return {
						available:el.clientWidth, content:el.scrollWidth,
						fits:tracks.every((bar,i)=>bar.width>0 && bar.left>=frame.left && bar.right<=frame.right
							&& bar.top===tracks[0].top && (!i || tracks[i-1].right<bar.left)),
					};
				});
				assert(bounds.fits && bounds.content<=bounds.available,
					`${days} bars should fit a ${bounds.available}px card without scrolling, got ${bounds.content}px`);
			};
			await checkMonth(31);
			await page.locator('[data-review]').evaluate(el=>el.scrollIntoView({block:'center'}));
			await page.locator('[data-review]').screenshot({path:`${dir}/home-month-${width}.png`});
			await page.locator('[data-day="2026-12-23"]').click();
			assert.equal(await page.locator('[data-record]').count(),3);
			// Remove the temporary day filter before comparing other months.
			await page.locator('[data-home-filters] button').last().click();
			const previousMonth = page.locator('[data-review] .gc-home__pager button').first();
			await previousMonth.click();
			await checkMonth(30);
			if(width===320) {
				// From November 2026 to February 2026, then February 2024.
				for(let i=0;i<9;i++) await previousMonth.evaluate(button=>button.click());
				await checkMonth(28);
				for(let i=0;i<24;i++) await previousMonth.evaluate(button=>button.click());
				await checkMonth(29);
				const labels = await page.locator('[data-day] b').filter({hasText:'17'}).evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
				assert.equal(labels.length,3);
				assert(labels[0].y+labels[0].height<=labels[1].y || labels[1].y+labels[1].height<=labels[0].y);
			}
			if(mobile) {
				await page.locator('[data-view=task]').tap();
				await page.locator('[data-title-action=more]').tap();
				await page.locator('[data-view=home]').tap();
				await page.locator('[data-clock-action=pause]').waitFor();
			}
			assert.equal(await page.locator('[data-choice=project]').count(),0);
			await page.locator('[data-query-panel-toggle=filters]').click();
			await page.locator('[data-choice=query-filter]').click();
			await page.locator('[data-menu-key=project]').click();
			await page.locator('[data-choice-menu=query-filter] [data-value=project]').click();
			await page.locator('[data-choice=query-value]').click();
			await page.locator('[data-choice-menu=query-value] [data-value=none]').click();
			await page.locator('[data-query-action=done]').click();
			assert.equal(await page.locator('[data-record]').count(),0);
			await page.evaluate(()=>window.projectDraft());
			if(!mobile){
				const status=page.locator('.gc-edit-task-modal__headline [data-choice=status]');
				const choices=page.locator('[data-choice-menu=status]');
				await status.click();
				await choices.waitFor();
				assert.equal(await choices.locator('[role=menuitemradio] [data-choice-icon]').count(),7);
				assert.equal(await choices.locator('[aria-checked=true]').getAttribute('data-value'),'todo');
				const triggerBox=await status.boundingBox();
				const menuBox=await choices.boundingBox();
				assert(Math.abs(triggerBox.x-menuBox.x)<2 && menuBox.y>=triggerBox.y+triggerBox.height);
				await page.keyboard.press('Escape');
				assert(await status.evaluate(el=>el===document.activeElement));
				await page.keyboard.press('ArrowDown');
				await choices.waitFor();
				await page.keyboard.press('ArrowDown');
				await page.keyboard.press('Enter');
				await status.locator('[data-choice-icon=check-circle]').waitFor({state:'attached'});
				await status.click();
				await choices.locator('[data-value=todo]').click();
			}
			await page.locator('.gc-edit-task-modal textarea').first().fill('Draft stays here');
			await page.locator('[data-project-target]').first().click();
			await page.locator('[data-project-panel=choose] input').pressSequentially('Launch');
			await page.locator('[data-project-new]').click();
			const panel=page.locator('[data-project-panel=newProject]');
			await panel.waitFor();
			assert.equal(await panel.locator('input').first().inputValue(),'Launch');
			assert.equal(await panel.locator('[data-day-trigger]').count(),2);
			assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
			await page.screenshot({path:`${dir}/project-new-${width}.png`});
			await page.locator('.mod-cta:visible').last().click();
			await page.locator('[data-project-target]').filter({hasText:'Launch'}).waitFor();
			assert.equal(await page.locator('.gc-edit-task-modal textarea').first().inputValue(),'Draft stays here');
			await page.locator('[data-action=save]').click();
			await page.waitForFunction(()=>window.projectNotes['Diary.md'].includes('Draft stays here'));
			const notes=await page.evaluate(()=>window.projectNotes);
			const projectId=notes['Projects/Launch.md'].split('gc-project-id: ')[1].split('\n')[0];
			assert(notes['Diary.md'].includes('%%[gc-project:: '+projectId+']%%'));
			assert(!notes['Projects/Launch.md'].includes('Draft stays here'));
			console.log('Home and project draft passed', width);
		} finally { await page.close(); }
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
			// Keep the first sample task on today's agenda regardless of the runner date.
			await page.clock.setFixedTime(new Date(2027, 0, 1, 12));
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
			// Model a deliberate drop. An instantaneous swipe starts a Chromium fling
			// that consumes the next tap, even after switching views.
			const start = Date.now() / 1000 - 0.4;
			const touch = (type, box, elapsed) => client.send('Input.dispatchTouchEvent', {
				type, timestamp: start + elapsed, touchPoints: box ? [{ x: box.x + 12, y: box.y + 22 }] : [],
			});
			await touch('touchStart', second, 0);
			await touch('touchMove', first, 0.2);
			await panel.locator('[data-sort-live]').filter({ hasText: '已移到第 1 位' }).waitFor({ state: 'attached' });
			const announcement = panel.getByRole('status').filter({ hasText: '已移到第 1 位' });
			assert.equal(await announcement.getAttribute('aria-live'), 'polite');
			assert(await announcement.evaluate(el => {
				const style = getComputedStyle(el);
				return style.position === 'absolute' && style.overflow === 'hidden' &&
					el.offsetWidth <= 1 && el.offsetHeight <= 1 && style.visibility === 'visible';
			}), 'Sort announcements must remain accessible without consuming row space');
			assert.equal(await panel.locator('[data-dragging]').evaluate(el => getComputedStyle(el).transform), 'none');
			await touch('touchEnd', null, 0.4);
			assert.deepEqual(await rows(), ['Late', 'Early']);
			const mode = page.locator('[data-title-action="mode"]');
			await sort.click();
			await panel.waitFor({ state: 'hidden' });
			await mode.click();
			await page.locator('[data-main-top][data-mode="calendar"]').waitFor();
			const today = page.locator('[data-agenda-group="open"]');
			const content = page.locator('[data-agenda-group="open"] + .gc-mobile__group').getByText('Early', { exact: true });
			assert.equal(await today.getAttribute('aria-expanded'), 'true');
			assert(await content.isVisible());
			await today.tap();
			assert.equal(await today.getAttribute('aria-expanded'), 'false');
			assert.equal(await content.count(), 0);
			await today.tap();
			assert.equal(await today.getAttribute('aria-expanded'), 'true');
			assert(await content.isVisible());
			await mode.click();
			await page.locator('[data-main-top][data-mode="task"]').waitFor();
			await page.locator('.gc-mobile__text > span').first().waitFor();
			assert.deepEqual(await rows(), ['Late', 'Early']);
			await sort.click();
			await handles.first().focus();
			for (const key of ['Space', 'ArrowDown', 'Space']) await page.keyboard.press(key);
			assert.deepEqual(await rows(), ['Early', 'Late']);
			assert(await handles.nth(1).evaluate(el => el === document.activeElement));
			await page.evaluate(() => window.setSampleLanguage('en'));
			const trigger = panel.locator('[data-sort-field-trigger="0"]');
			await trigger.tap();
			await page.locator('[data-menu-key=createdDate]').tap();
			await page.locator('[data-sort-field-option="completionDate"]').tap();
			await trigger.getByText('Completion Date').waitFor();
			assert(await trigger.locator('span:first-child').first().evaluate(el =>
				el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.parentElement.clientHeight),
			'Completion Date must be fully readable');
			assert(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
			await page.screenshot({ path: `${dir}/mobile-completion-sort-${width}.png` });
			await trigger.tap();
			await page.locator('[data-menu-key=createdDate]').tap();
			await page.locator('[data-sort-field-option="dueDate"]').tap();
			await page.evaluate(() => window.setSampleLanguage('zh'));
			console.log('mobile sort passed', width);
			await page.keyboard.press('Escape');
			await panel.waitFor({ state: 'hidden' });
			await mobileChoicesCheck(page, width);
		} finally {
			await page.close();
		}
	}
}

try {
	if (process.argv.includes('--perf')) await performanceCheck();
	else {
		const platform = process.argv[2] ?? 'all';
		assert(['all', '--desktop', '--mobile'].includes(platform), 'Unknown browser test platform');
		if (platform !== '--desktop') {
			await homeCheck([390, 320]);
			await mobileWorkspaceCheck();
		}
		if (platform !== '--mobile') {
			await memoSidebarCheck();
			await homeCheck([1280, 820]);
			for (const opts of [
				{ width: 1848, scale: 1 },
				{ width: 850, scale: 1.25, scroll: true },
				{ width: 1848, scale: 2, dark: true, short: true },
			])
				await visual(opts);
		}
	}
} finally {
	await browser.close();
}
