// Targeted browser regression for the Memo mask toggle (随想遮蔽).
// Usage: node scripts/browser-memo-mask.mjs
// Evidence goes to a temporary directory unless MEMO_MASK_OUT is set.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const dir = process.env.MEMO_MASK_OUT ?? mkdtempSync(resolve(tmpdir(), 'memo-mask-'));
console.log('Memo evidence', dir);
mkdirSync(dir, { recursive: true });
const save = (name, data) => writeFileSync(`${dir}/${name}.json`, JSON.stringify(data, null, 2));

const samples = [
	{ day: '2026-12-23', time: '08:10', body: '短句。' },
	{ day: '2026-12-23', time: '09:00', body: 'Mixed 中英文 with English words 混排 in one line, **bold 强调** and a [[wikilink]].' },
	{ day: '2026-12-23', time: '10:30', body: 'First line 手动换行\nSecond line after a hard break 第二行\nThird line 第三行' },
	{ day: '2026-12-23', time: '11:45', body: 'Long. '.repeat(40) + '结束。' },
	{ day: '2026-12-23', time: '13:20', body: '任务行 - [ ] todo 与 **粗体**、*斜体*、`code`、[link](https://example.com) 混合 富文本。' },
	{ day: '2026-12-22', time: '07:00', body: 'Yesterday 昨天 short.' },
	{ day: '2026-12-22', time: '20:00', body: 'A fairly long English-only sentence that should wrap across the card in a narrow sidebar but not in a wide panel. '.repeat(3) },
	{ day: '2026-12-21', time: '12:00', body: '尾条 tail。' },
];

// Bundle source in memory without touching shared build outputs.
const { outputFiles: js } = await build({
	entryPoints: ['tests/browser/memoMask.jsx'],
	alias: { obsidian: resolve('tests/browser/host.js') },
	bundle: true, platform: 'browser', write: false,
	define: { 'process.env.NODE_ENV': '"production"' },
});
const { outputFiles: css } = await build({
	entryPoints: ['src/styles/main.css'], bundle: true, write: false,
});

const browser = await chromium.launch(
	process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
);
const report = { chrome: browser.version(), scenarios: [] };

const measure = (feed, state) => feed.evaluate((feed, state) => {
	const cs = el => getComputedStyle(el);
	const round = n => Math.round(n * 100) / 100;
	const feedTop = feed.getBoundingClientRect().top;
	const cards = Array.from(feed.querySelectorAll('article'));
	const bodyOf = card => card.querySelector('[data-memo-markdown]');
	const dotsOf = card => card.querySelector('[data-memo-mask]');
	const lines = body => {
		const range = document.createRange();
		range.selectNodeContents(body);
		return [...range.getClientRects()].map(r => [round(r.x), round(r.y - body.getBoundingClientRect().y), round(r.width), round(r.height)]);
	};
	const glyphWidths = el => {
		const ctx = document.createElement('canvas').getContext('2d');
		ctx.font = cs(el).fontSize + ' ' + cs(el).fontFamily;
		return ['\u4e2d', 'W', 'i', '\u2022'].map(char => round(ctx.measureText(char).width));
	};
	const firstLine = card => {
		const body = bodyOf(card);
		if (!body) return null;
		const el = body.querySelector('p') ?? body;
		return { glyphWidths: glyphWidths(el), fontSize: cs(el).fontSize, lineHeight: cs(el).lineHeight, fontFamily: cs(el).fontFamily };
	};
	return {
		state,
		scrollTop: round(feed.scrollTop),
		scrollHeight: round(feed.scrollHeight),
		clientHeight: round(feed.clientHeight),
		cards: cards.map((card, index) => {
			const rect = card.getBoundingClientRect();
			const body = bodyOf(card);
			const dots = dotsOf(card);
			const dr = dots?.getBoundingClientRect();
			return {
				index,
				day: card.querySelector('time').textContent,
				// Identity token stamped once per element by the caller.
				id: card.dataset.maskProbeId,
				contentId: card.querySelector('[data-memo-content]')?.dataset.maskProbeId ?? null,
				markdownId: body?.dataset.maskProbeId ?? null,
				top: round(rect.top - feedTop + feed.scrollTop),
				height: round(rect.height),
				bodyWidth: body ? round(body.getBoundingClientRect().width) : null,
				bodyHeight: body ? round(body.getBoundingClientRect().height) : null,
				bodyType: firstLine(card),
				fragments: body && lines(body),
				masked: card.querySelector('[data-memo-content]')?.dataset.masked ?? null,
				inert: card.querySelector('[data-memo-content]')?.hasAttribute('inert') ?? null,
				ariaHidden: card.querySelector('[data-memo-content]')?.getAttribute('aria-hidden') ?? null,
				selectable: body ? cs(body).userSelect : null,
				display: body ? cs(card.querySelector('[data-memo-content]')).display : null,
				dots: dots ? {
					visible: dr.width > 0 && dr.height > 0 && dots.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && /^\u2022+$/.test(dots.textContent),
					inViewport: dr.top >= feedTop - 1 && dr.bottom <= feed.getBoundingClientRect().bottom + 1,
					glyphWidths: glyphWidths(dots), fontSize: cs(dots).fontSize, lineHeight: cs(dots).lineHeight,
					rows: Math.round(dr.height / parseFloat(cs(dots).lineHeight)),
					userSelect: cs(dots).userSelect, whiteSpace: cs(dots).whiteSpace,
					ariaHidden: dots.getAttribute('aria-hidden'),
				} : null,
			};
		}),
	};
}, state);

const stamp = feed => feed.evaluate(feed => {
	// Stamp a stable id on each card and its body nodes once, so later reads can
	// prove the very same elements survived the toggle.
	let n = 0;
	for (const card of feed.querySelectorAll('article')) {
		card.dataset.maskProbeId ??= 'card' + n++;
		card.querySelector('[data-memo-content]')?.setAttribute('data-mask-probe-id', card.dataset.maskProbeId + '-content');
		card.querySelector('[data-memo-markdown]')?.setAttribute('data-mask-probe-id', card.dataset.maskProbeId + '-markdown');
	}
});

for (const scenario of [
	{ name: 'wide', width: 1180, height: 720, sidebar: false },
	{ name: 'sidebar', width: 280, height: 740, sidebar: true },
]) {
	for (const fonts of [{ ui: 13, text: 16 }, { ui: 11, text: 14 }, { ui: 15, text: 18 }]) {
		const label = `${scenario.name}-${scenario.width}-ui${fonts.ui}-text${fonts.text}`;
		const page = await browser.newPage({ viewport: { width: scenario.width, height: scenario.height }, timezoneId: 'Asia/Shanghai', locale: 'zh-CN' });
		page.setDefaultTimeout(8000);
		const errors = [];
		page.on('pageerror', e => errors.push(e.message));
		try {
			await page.setContent('<!doctype html><meta charset="utf-8"><body><main style="height:100dvh"></main>');
			// Host typography: the body size comes from --font-text-size on the
			// host, the UI tokens vary per scenario, exactly like Obsidian.
			await page.addStyleTag({ content: css[0].text });
			await page.addStyleTag({ content: `
				html{font-family:Arial,"Microsoft YaHei",sans-serif;font-size:${fonts.text}px;
				--font-text-size:${fonts.text}px;--font-ui-small:${fonts.ui}px;--font-ui-smaller:${fonts.ui}px;}
				body{margin:0} *{box-sizing:border-box}` });
			await page.addScriptTag({ content: `window.memoMaskSamples=${JSON.stringify(samples)};window.memoMaskSidebar=${scenario.sidebar};` });
			await page.addScriptTag({ content: js[0].text });
			const feed = page.locator('[data-memo-feed] > div').first();
			await feed.locator('article').first().waitFor();
			await page.evaluate(() => document.fonts.ready.then(() => undefined));
			await feed.locator('article strong').first().waitFor();
			await feed.locator('article code').first().waitFor();
			assert.equal(await feed.locator('article').filter({ hasText: 'Third line' }).locator('p').count(), 3);
			await stamp(feed);
			// Scroll to the middle so a remount would be visible as a scroll jump.
			await feed.evaluate(el => { el.scrollTop = (el.scrollHeight - el.clientHeight) / 2; });
			const before = await measure(feed, 'before');
			// Real click on the global mask button.
			await page.locator('[data-memo-heading] [aria-label="Mask text"]').click();
			await feed.locator('article [data-memo-mask]').first().waitFor();
			const masked = await measure(feed, 'masked');
			assert.doesNotMatch(await feed.ariaSnapshot(), /First line|Third line|Mixed|Yesterday|Long\./);
			assert.equal(await feed.evaluate(feed => {
				const selection = getSelection();
				const content = feed.querySelector('[data-memo-content]');
				selection.selectAllChildren(content);
				const text = selection.toString();
				selection.removeAllRanges();
				const link = feed.querySelector('a[href]');
				link.focus();
				return text === '' && document.activeElement !== link;
			}), true);
			// Reveal the first visible card by clicking its own toggle.
			const firstVisible = masked.cards.findIndex(c => c.top >= masked.scrollTop && c.dots);
			await feed.locator('article').nth(firstVisible).locator('[aria-label="Toggle mask"]').click();
			await feed.locator('article').nth(firstVisible).locator('[data-memo-markdown]').waitFor();
			const revealed = await measure(feed, 'revealed');
			await feed.locator('article').nth(firstVisible).locator('[aria-label="Toggle mask"]').click();
			await feed.locator('article').nth(firstVisible).locator('[data-memo-mask]').waitFor();
			const remasked = await measure(feed, 'remasked');
			const result = { label, width: scenario.width, fonts, firstVisible, errors, before, masked, revealed, remasked };
			report.scenarios.push(result);
			await page.locator('[data-memo-heading] [aria-label="Mask text"]').click();
			await feed.locator('[data-memo-mask]').first().waitFor({ state: 'detached' });
			result.restored = await measure(feed, 'restored');
			save('memo-mask-' + label, result);
			assert(before.scrollTop > 0);
			assert(masked.cards.some(c => c.dots?.inViewport && c.dots.visible));
			for (const phase of [masked, revealed, remasked, result.restored]) {
				assert.equal(phase.scrollTop, before.scrollTop, label + ' ' + phase.state);
				assert.equal(phase.scrollHeight, before.scrollHeight);
				assert.equal(phase.cards.length, before.cards.length);
				for (const [i, card] of phase.cards.entries()) {
					const orig = before.cards[i];
					for (const key of ['id','contentId','markdownId','top','height','bodyWidth','bodyHeight','bodyType','fragments']) {
						assert.deepEqual(card[key], orig[key], label + ' ' + phase.state + ' card ' + i + ' ' + key);
					}
					const hidden = phase !== result.restored && (phase !== revealed || i !== firstVisible);
					assert.equal(card.inert, hidden);
					assert.equal(card.ariaHidden, String(hidden));
					assert.equal(!!card.dots, hidden);
					if (!hidden) continue;
					assert(card.dots.visible);
					assert.equal(card.dots.fontSize, orig.bodyType.fontSize);
					assert.equal(card.dots.lineHeight, orig.bodyType.lineHeight);
					assert.deepEqual(card.dots.glyphWidths, orig.bodyType.glyphWidths);
					assert.equal(card.dots.rows, 1);
					assert.equal(card.dots.userSelect, 'none');
					assert.equal(card.selectable, 'none');
				}
			}
			assert.deepEqual(errors, [], `${label}: page errors`);
			console.log('memo mask passed', label, 'scrollTop', before.scrollTop, '->', masked.scrollTop, '->', revealed.scrollTop, '->', remasked.scrollTop);
		} catch (error) {
			await page.screenshot({ path: `${dir}/memo-mask-${label}-failed.png` }).catch(() => {});
			save('memo-mask-' + label + '-error', { error: String(error), errors });
			throw error;
		} finally {
			await page.close();
		}
	}
}
save('memo-mask', report);
await browser.close();
