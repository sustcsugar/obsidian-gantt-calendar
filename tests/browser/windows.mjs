import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
	entryPoints:['tests/browser/windows.jsx'], alias:{obsidian:resolve('tests/browser/host.js')},
	bundle:true, write:false, define:{'process.env.NODE_ENV':'"production"'},
});
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
try {
	const main = await browser.newPage();
	main.context().setDefaultTimeout(5000);
	const errors = [];
	main.on('pageerror',e=>errors.push(e.message));
	await main.addScriptTag({content:outputFiles[0].text});
	const pending = main.waitForEvent('popup');
	await main.evaluate(()=>{window.remote = window.open('about:blank');});
	const popup = await pending;
	popup.on('pageerror',e=>errors.push(e.message));
	await popup.evaluate(()=>{
		document.body.createDiv = cls => {
			const div = document.createElement('div');
			div.className = cls;
			document.body.append(div);
			return div;
		};
	});
	await main.evaluate(()=>window.mountGrid(window.remote));
	// An anchor in the popup must schedule and cancel the delay there, even
	// when the opener owns the plugin and remains focused.
	await main.bringToFront();
	assert(await popup.evaluate(()=>{
		const schedule = window.setTimeout;
		const clear = window.clearTimeout;
		let pending, cleared;
		window.setTimeout = (fn,ms,...args) => {
			const id = schedule.call(window,fn,ms,...args);
			if (ms===400) pending=id;
			return id;
		};
		window.clearTimeout = id => { cleared=id; clear.call(window,id); };
		try {
			window.showTip();
			window.dispatchEvent(new Event('blur'));
			return pending !== undefined && cleared===pending;
		} finally {
			window.setTimeout = schedule;
			window.clearTimeout = clear;
		}
	}));
	const tip = '.gc-task-tooltip';
	async function start(page) {
		const b = await page.locator('button').first().boundingBox();
		await page.mouse.move(b.x+5,b.y+5);
		await page.mouse.down();
		await page.mouse.move(b.x+5,b.y+85);
	}
	for (const page of [main,popup]) {
		await page.bringToFront();
		await page.waitForFunction(()=>document.hasFocus());
		await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
		await page.evaluate(()=>window.showTip());
		await page.waitForSelector(tip);
		await page.evaluate(sel=>{window.firstTip=document.querySelector(sel);window.hideTip();},tip);
		await page.waitForSelector(tip,{state:'detached'});
		await page.evaluate(()=>window.showTip());
		await page.waitForSelector(tip);
		assert(await page.evaluate(sel=>document.querySelector(sel)===window.firstTip,tip));
		await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
		assert.equal(await page.locator(tip).count(),0);
		await start(page);
		await page.waitForFunction(()=>document.querySelector('button').textContent==='B');
		await page.keyboard.press('Escape');
		await page.mouse.up();
		assert.deepEqual(await page.locator('button').allTextContents(),['A','B']);
		await start(page);
		await page.mouse.up();
		await page.waitForFunction(()=>document.querySelector('button').textContent==='B');
		await start(page);
		await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
		await page.mouse.up();
		assert.deepEqual(await page.locator('button').allTextContents(),['B','A']);
		assert(await page.evaluate(()=>document.querySelector('[data-layout-grid]').onpointermove===null));
	}
	// A host teardown can send pagehide before blur with a frame still pending.
	const button = await popup.locator('button').first().boundingBox();
	await popup.mouse.move(button.x+5,button.y+5);
	await popup.evaluate(()=>{
		document.addEventListener('pointerdown',e=>{window.dragPointer=e.pointerId;},{once:true});
	});
	await popup.mouse.down();
	assert(await popup.evaluate(()=>{
		const grid = document.querySelector('[data-layout-grid]');
		const request = window.requestAnimationFrame;
		const cancel = window.cancelAnimationFrame;
		let pending, cleared;
		window.requestAnimationFrame = cb => pending = request.call(window,cb);
		window.cancelAnimationFrame = id => { cleared=id; cancel.call(window,id); };
		try {
			grid.dispatchEvent(new PointerEvent('pointermove',{pointerId:window.dragPointer,clientY:1000}));
			window.dispatchEvent(new PageTransitionEvent('pagehide'));
			return grid.onpointermove===null && pending !== undefined && cleared===pending;
		} finally {
			window.requestAnimationFrame = request;
			window.cancelAnimationFrame = cancel;
		}
	}));
	await popup.mouse.up();
	await main.evaluate(()=>window.showTip());
	await popup.evaluate(()=>window.showTip());
	await popup.waitForSelector(tip);
	await main.waitForSelector(tip);
	await start(main);
	assert(await main.evaluate(()=>{
		const grid = document.querySelector('[data-layout-grid]');
		window.leave();
		return grid.onpointermove===null;
	}));
	await main.mouse.up();
	assert.equal(await main.locator(tip).count(),0);
	assert.equal(await popup.locator(tip).count(),1);
	await start(popup);
	await main.evaluate(()=>{window.grid=window.remote.document.querySelector('[data-layout-grid]');});
	await popup.close();
	await main.waitForFunction(()=>window.grid.onpointermove===null);
	assert.equal(await main.locator(tip).count(),0);
	assert.deepEqual(errors,[]);
	console.log(browser.version(),'shared opener and popup passed');
} finally { await browser.close(); }
