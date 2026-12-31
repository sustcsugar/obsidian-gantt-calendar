// Standalone synthetic desktop fixture. Bundling stays in memory and never invokes the vault sync.
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const output = resolve(process.env.TABLE_TEST_OUTPUT ?? 'artifacts/task-table');
await mkdir(output, {recursive:true});
const { outputFiles } = await build({
	entryPoints:['tests/browser/taskTable.jsx','src/styles/main.css'], outdir:output, bundle:true, write:false,
	alias:{obsidian:resolve('tests/browser/host.js')}, jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},
});
const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:'chrome'});
try {
	const page = await browser.newPage({viewport:{width:1240,height:680},hasTouch:true});
	page.setDefaultTimeout(4000);
	const errors = [];
	page.on('pageerror', e=>errors.push(e.message));
	async function fixture(n, lang, prefs, sortState) {
		await page.goto('about:blank');
		await page.setContent('<div id="root"></div>');
		await page.addStyleTag({content:outputFiles.find(f=>f.path.endsWith('.css')).text});
		await page.addStyleTag({content:`
			* {box-sizing:border-box} body {margin:0; font:14px system-ui; background:var(--background-primary); color:var(--text-normal);
			--font-ui-small:13px; --font-ui-smaller:12px; --text-normal:#243042; --text-muted:#667283; --text-faint:#8290a1; --layer-popover:400;
			--background-primary:#fff; --background-secondary:#f6f7fa; --background-modifier-border:#dce1e7;
			--background-modifier-hover:#e9edf4; --interactive-accent:#5c50cf; --text-accent:#5c50cf; --text-on-accent:white;
			--color-orange:#ce630e; --color-red:#c94035; --color-blue:#357acc; --color-green:#14956b;
			--font-monospace:Consolas,monospace; --font-interface:system-ui; --icon-size:16px; }
			body.theme-dark {--background-primary:#212328; --background-secondary:#292d35; --text-normal:#e2e6ef;
			--background-modifier-border:#404551; --text-muted:#adb7c8; --background-modifier-hover:#393f4b; --text-accent:#b6a1ff;}
			#root {height:100vh; display:flex; flex-direction:column; padding:12px;}
			button {font:inherit; color:inherit; background:var(--background-secondary); border:0; cursor:pointer}
			input {background:var(--background-primary);color:inherit;border:1px solid var(--background-modifier-border);border-radius:5px;padding:4px 6px;}
			[data-gc-icon] {display:inline-flex;align-items:center;justify-content:center}
			svg {width:var(--icon-size);height:var(--icon-size)}
		`});
		// Optionally supply a local Lucide UMD build in place of the host's no-op setIcon.
		if (process.env.TABLE_TEST_ICONS) {
			await page.addScriptTag({path:process.env.TABLE_TEST_ICONS});
			await page.evaluate(()=>{
				new MutationObserver(records=>{
					for(const record of records) if(record.type === 'attributes') record.target.replaceChildren();
					for(const el of document.querySelectorAll('[data-gc-icon]:empty')) {
						const name = el.dataset.gcIcon.split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join('');
						const icon = window.lucide.icons[name];
						if(icon) el.append(window.lucide.createElement(icon));
					}
				}).observe(document.body,{subtree:true,childList:true,attributeFilter:['data-gc-icon']});
			});
		}
		await page.addScriptTag({content:outputFiles.find(f=>f.path.endsWith('.js')).text});
		await page.evaluate(args=>{performance.mark('start-view');window.mount(...args);},[n,lang,prefs,sortState]);
		await page.waitForSelector('[data-table-row]');
	}
	const scroll = page.locator('[data-task-table]');
	const rows = page.locator('[data-table-row]');
	const head = id => page.locator('[role=columnheader][data-field="'+id+'"]');
	const sort = id => head(id).locator('[data-sort]');
	const numbers = () => page.locator('[data-table-row] [role=rowheader]').allTextContents();
	const saved = () => page.evaluate(()=>window.state().listPrefs);
	const frame = ()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
	async function checkDateTargets(group) {
		const sizes = await group.evaluate(el=>{
			const ref = el.closest('.gc-toolbar__right').querySelector('.gc-toolbar__nav-buttons:not([data-date-navigation]) button');
			const size = matchMedia('(max-width: 520px), (pointer: coarse)').matches ? 34 : 30;
			const keys = Array.from(el.querySelectorAll('button'));
			const hits = keys.every((button,i)=>{
				const {left,right,y,width,height} = button.getBoundingClientRect();
				return (i===1 && button.textContent==='Today' ? width>size : width===size) && height===size &&
					button.scrollWidth<=button.clientWidth &&
					[left+1,left+width/2,right-1].every(x=>button.contains(document.elementFromPoint(x,y+height/2)));
			});
			return {size,ref:[ref.offsetWidth,ref.offsetHeight],hits};
		});
		assert.deepEqual(sizes.ref,[sizes.size,sizes.size]);
		assert.ok(sizes.hits,'each date segment must match the adjacent action and own both edges');
	}
	async function checkToolbar() {
		const right = page.locator('.gc-toolbar__right');
		assert.ok(await right.locator('[data-view-tools] button').count());
		assert.ok(await right.locator('.gc-toolbar__nav-buttons button').count());
		const heights = await right.locator('button:visible').evaluateAll(buttons=>buttons.map(button=>{
			const style = getComputedStyle(button);
			if (!style.boxShadow.includes('inset') || style.backgroundColor === 'rgba(0, 0, 0, 0)')
				throw Error('Missing recessed surface on '+button.getAttribute('aria-label'));
			return button.offsetHeight;
		}));
		assert.equal(new Set(heights).size,1);
		assert.ok(await right.evaluate(el=>el.scrollWidth <= el.clientWidth + 1));
		assert.ok(await right.locator('button:visible').evaluateAll(buttons=>buttons.every(button=>{
			const {x,y,width,height} = button.getBoundingClientRect();
			return button.contains(document.elementFromPoint(x + width/2, y + height/2));
		})), 'each action must have an unobstructed hit target');
		assert.ok(await right.locator('.gc-toolbar__nav-buttons').evaluateAll(groups=>
			groups.every(group=>getComputedStyle(group).boxShadow==='none')));
	}
	// An Obsidian leaf can report the whole content height before its flex layout settles.
	await fixture(410,'zh');
	const toolbar = page.locator('.gc-toolbar');
	const taskHeight = (await toolbar.boundingBox()).height;
	await page.setViewportSize({width:680,height:680});
	await frame();
	const wrappedHeight = (await toolbar.boundingBox()).height;
	assert.ok(wrappedHeight > taskHeight);
	await page.setViewportSize({width:1240,height:680});
	for (const view of ['day','week','month','gantt']) {
		await page.evaluate(v=>window.state().setViewType(v),view);
		await frame();
		assert.equal((await toolbar.boundingBox()).height,taskHeight,view);
		const group = toolbar.locator('[data-date-navigation]');
		assert.equal(await group.locator('button').count(),3);
		await checkDateTargets(group);
		assert.ok(await group.evaluate(el=>{
			const buttons = Array.from(el.querySelectorAll('button'));
			return getComputedStyle(el).boxShadow.includes('inset') && buttons.every((button,i)=>
				getComputedStyle(button).boxShadow==='none' &&
				getComputedStyle(button).backgroundColor==='rgba(0, 0, 0, 0)' &&
				(!i || button.offsetLeft===buttons[i-1].offsetLeft+buttons[i-1].offsetWidth));
		}));
		await page.setViewportSize({width:680,height:680});
		await frame();
		assert.equal((await toolbar.boundingBox()).height,wrappedHeight,view);
		assert.equal(await group.evaluate(el=>el.offsetHeight===el.firstElementChild.offsetHeight),true);
		await page.setViewportSize({width:1240,height:680});
		if (view==='gantt') assert.ok(await group.locator('+ div button').first().evaluate(el=>getComputedStyle(el).boxShadow.includes('inset')));
	}
	await page.evaluate(()=>window.state().setViewType('task'));
	await frame();
	await checkToolbar();
	await scroll.evaluate(el=>{el.style.flex='none'; el.style.height=el.scrollHeight+'px';});
	await frame();
	assert.ok(await scroll.evaluate(el=>el.clientHeight>innerHeight*5));
	assert.ok(await rows.count()<60,'an unconstrained first layout must not mount all rows');
	await scroll.evaluate(el=>{el.style.removeProperty('height');el.style.removeProperty('flex');});
	await frame();
	await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight;});
	await page.waitForSelector('[data-window-row="409"]');
	assert.equal((await numbers()).at(-1),'410');
	// A very narrow editor split can fit only the number column. Restore both pins on expansion.
	for (const [width, maxHeight] of [[320,146],[242,186]]) {
		await page.setViewportSize({width,height:640});
		await frame();
		await checkToolbar();
		assert.ok((await toolbar.boundingBox()).height <= maxHeight, 'no extra row at '+width);
	}
	for (const offset of [0, 80]) {
		await scroll.evaluate((el,x)=>{el.scrollLeft=x;},offset);
		await frame();
		const title = await rows.first().locator('[data-field=description]').boundingBox();
		const header = await head('description').boundingBox();
		assert.deepEqual([title.x,title.width],[header.x,header.width]);
		assert.equal((await rows.first().locator('[role=rowheader]').boundingBox()).x,(await scroll.boundingBox()).x);
	}
	await page.screenshot({path:resolve(output,'split-242.png')});
	await scroll.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
	await frame();
	assert.equal((await rows.first().locator('[role=rowheader]').boundingBox()).x,(await scroll.boundingBox()).x);
	assert.ok((await head('description').boundingBox()).x<(await scroll.boundingBox()).x);
	assert.equal((await head('tags').boundingBox()).x,(await rows.first().locator('[data-field=tags]').boundingBox()).x);
	await page.setViewportSize({width:1240,height:680});
	await frame();
	assert.equal((await head('description').boundingBox()).width,300);
	assert.equal((await head('description').boundingBox()).x,(await scroll.boundingBox()).x+44);
	// A tag pill stays inside a single fixed-height edit button, even when the column is narrow.
	await fixture(10,'zh',{task:{table:{layout:{density:32,columns:[{id:'tags',visible:true,width:72},{id:'status',visible:true,width:72}]}}}});
	await page.evaluate(()=>window.state().setTasks(window.state().tasks.map((task,i)=>({
		...task,status:i===0?'waiting-for-an-external-review':task.status,tags:i===0 ? ['发布','设计','文档','联调','原型'] : ['项目/春季版本/发布前跨平台回归测试与兼容性核对'],
	}))));
	await frame();
	const name = rows.nth(1).locator('button[data-gc-table-edit=description]');
	const before = await name.boundingBox();
	await name.hover();
	await frame();
	assert.deepEqual(await name.boundingBox(),before);
	assert.equal(await name.evaluate(el=>getComputedStyle(el).cursor),'pointer');
	assert.match(await head('description').textContent(),/任务描述/);
	await name.click();
	const editing = rows.nth(1).locator('[data-editing] input');
	assert.equal(await editing.evaluate(el=>getComputedStyle(el).cursor),'text');
	await editing.press('Escape');
	assert.ok(await name.evaluate(el=>el===document.activeElement));
	const settings = rows.nth(1).locator('[data-table-title] button[aria-haspopup=menu]');
	assert.equal(await settings.count(),1);
	assert.match(await settings.ariaSnapshot(),/设置任务/);
	assert.equal(await page.locator('[data-table-frame] :is([title],[aria-label],[role=tooltip])').count(),0);
	assert.equal(await settings.locator('[data-gc-icon]').getAttribute('data-gc-icon'),'ellipsis');
	assert.equal(await settings.evaluate(el=>getComputedStyle(el).opacity),'1');
	await page.mouse.move(0,0);
	await name.focus();
	assert.equal(await settings.evaluate(el=>getComputedStyle(el).opacity),'1');
	await page.keyboard.press('Tab');
	assert.ok(await settings.evaluate(el=>el===document.activeElement));
	await page.keyboard.press('Enter');
	await page.locator('[data-menu-key=edit]').waitFor();
	await page.keyboard.press('Escape');
	await name.hover();
	await frame();
	assert.ok(await name.evaluate(el=>{
		const style = getComputedStyle(el);
		return !el.closest('[title]') && style.backgroundColor==='rgba(0, 0, 0, 0)' && style.boxShadow==='none'
			&& getComputedStyle(el.closest('[data-table-title]')).transform==='none'
			&& getComputedStyle(el.closest('[data-table-row]')).backgroundColor!==getComputedStyle(document.body).backgroundColor;
	}));
	const statusCell = rows.first().locator('[data-field=status]');
	const statusLabel = statusCell.locator('[data-table-status] > span:last-child');
	assert.equal(await statusCell.locator('[data-gc-icon]').getAttribute('data-gc-icon'),'bookmark');
	assert.ok(await statusLabel.evaluate(el=>el.scrollWidth>el.clientWidth && el.clientWidth>=39 && getComputedStyle(el).textOverflow==='ellipsis'));
	assert.match(await statusCell.locator('button').ariaSnapshot(),/waiting-for-an-external-review/);
	await statusCell.locator('[data-gc-icon]').tap();
	await page.locator('[data-choice-menu=table-status]').waitFor();
	await page.keyboard.press('Escape');
	await head('status').locator('[role=separator]').dblclick();
	await frame();
	assert.ok(await statusLabel.evaluate(el=>el.scrollWidth<=el.clientWidth));
	const tagCell = rows.first().locator('[data-field=tags]');
	const longLabel = rows.nth(1).locator('[data-field=tags] .gc-tag__label');
	assert.equal(await tagCell.locator('[data-table-more-tags]').innerText(),'+4');
	assert.equal(await tagCell.getAttribute('title'),null);
	assert.match(await tagCell.locator('button').ariaSnapshot(),/#原型/);
	assert.equal(await longLabel.evaluate(el=>el.scrollWidth>el.clientWidth && getComputedStyle(el).textOverflow==='ellipsis'),true);
	assert.equal(await rows.locator('[data-field=tags] button button').count(),0);
	assert.ok(await rows.evaluateAll(els=>els.every(row=>{
		const cell=row.querySelector('[data-field=tags]');
		const pills=cell.querySelector('.gc-task-card__tags');
		return row.getBoundingClientRect().height===32 && pills.scrollWidth<=cell.clientWidth && pills.scrollHeight<=32;
	})));
	await tagCell.locator('.gc-tag__label').first().tap();
	await page.locator('dialog[open] [data-tag="原型"][aria-pressed=true]').first().waitFor();
	await page.keyboard.press('Escape');
	assert.equal(await page.locator('[data-table-row][aria-selected=true]').count(),0);
	await head('tags').locator('[role=separator]').dblclick();
	assert.equal(await tagCell.locator('.gc-tag').count(),5);
	assert.equal(await tagCell.locator('[data-table-more-tags]').count(),0);
	assert.equal(await longLabel.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
	await fixture(10,'zh');
	assert.deepEqual(await numbers(),Array.from({length:10},(_,i)=>String(i+1)));
	await page.screenshot({path:resolve(output,'table.png')});
	const rule = await page.locator('[data-table-frame]').evaluate(el=>{
		const after = getComputedStyle(el,'::after');
		return [after.width,after.left,after.top,after.bottom,after.pointerEvents];
	});
	assert.deepEqual(rule,['2px','42px','0px','0px','none']);
	const select = i=>rows.nth(i).locator('[data-gc-table-edit=index]');
	await select(1).click();
	await select(3).click({modifiers:['Shift']});
	assert.equal(await page.locator('[data-table-row][aria-selected=true]').count(),3);
	await page.screenshot({path:resolve(output,'batch.png')});
	await select(3).press('Escape');
	assert.equal(await page.locator('[data-gc-table-batch]').count(),0);
	await rows.first().locator('.gc-tree-arrow').click();
	assert.deepEqual(await numbers(),['1','2','3','4','5','6']);
	await rows.first().locator('.gc-tree-arrow').click();
	await head('tags').locator('[aria-haspopup]').click();
	await page.locator('[data-menu-key=sort-desc]').click();
	assert.equal(await head('tags').getAttribute('aria-sort'),'descending');
	await page.locator('.gc-toolbar [data-query-panel-toggle=sort]').click();
	await page.locator('[data-query-rule=tags] [data-choice=query-sort-field]').click();
	await page.locator('[data-menu-key=project]').click();
	assert.equal(await page.locator('[data-choice-menu=query-sort-field] [data-value=tags]').getAttribute('aria-checked'),'true');
	await page.locator('[data-choice-menu=query-sort-field] [data-value=project]').click();
	assert.equal(await head('project').getAttribute('aria-sort'),'descending');
	await page.locator('[data-query-action=done]').click();
	await head('project').locator('[aria-haspopup]').click();
	await page.locator('[data-menu-key=default-sort]').click();
	assert.equal(await head('dueDate').getAttribute('aria-sort'),'ascending');
	await sort('priority').click();
	assert.equal(await head('priority').getAttribute('aria-sort'),'ascending');
	await sort('priority').click();
	assert.equal(await head('priority').getAttribute('aria-sort'),'descending');
	assert.equal(await sort('priority').locator('[data-gc-icon]').getAttribute('data-gc-icon'),'arrow-down');
	await sort('description').click({modifiers:['Shift']});
	assert.equal(await sort('description').locator('[data-query-rank]').textContent(),'2');
	await sort('description').click({modifiers:['Shift']});
	assert.equal(await head('description').getAttribute('aria-sort'),'descending');
	const choose = async (kind,value)=>{
		await page.locator('[data-choice="'+kind+'"]').click();
		await page.locator('[data-choice-menu="'+kind+'"] [data-value="'+value+'"]').click();
	};
	const mode = page.locator('.gc-toolbar [data-task-list-mode]');
	const modeAction = key=>page.locator('[data-menu-key="list-'+key+'"]');
	assert.equal(await mode.count(),1);
	assert.match(await mode.ariaSnapshot(),/button "列表模式"/);
	assert.match(await mode.getAttribute('aria-label'),/列表模式 · /);
	assert.equal(await page.locator('[data-choice=levels],.gc-toolbar button[aria-label="层级列表"]').count(),0);
	await mode.press('ArrowDown');
	assert.ok(await modeAction('tree').evaluate(el=>el===document.activeElement));
	await page.keyboard.press('ArrowUp');
	assert.ok(await modeAction('flat').evaluate(el=>el===document.activeElement));
	await page.keyboard.press('Escape');
	assert.ok(await mode.evaluate(el=>el===document.activeElement));
	await mode.press('Enter');
	await page.keyboard.press('Home');
	await page.keyboard.press('Enter');
	assert.equal((await saved()).task.flat,true);
	assert.equal(await rows.locator('.gc-tree-arrow').count(),0);
	await mode.click();
	assert.equal(await modeAction('flat').getAttribute('aria-checked'),'true');
	await modeAction('collapse').click();
	assert.equal(await rows.count(),2);
	const folds = (await saved()).task.collapsed;
	await choose('query-group','project');
	assert.ok(await mode.isDisabled());
	assert.match(await mode.getAttribute('aria-label'),/取消分组/);
	assert.equal(await mode.getAttribute('title'),null);
	assert.equal(await page.locator('[data-query-group]').count(),2);
	assert.equal((await numbers()).at(-1),'10');
	await page.screenshot({path:resolve(output,'grouped.png')});
	await page.locator('[data-query-group]').first().click();
	assert.equal((await numbers()).at(-1),'5');
	await choose('query-group','tags');
	assert.equal(await rows.count(),20);
	assert.equal(new Set(await rows.evaluateAll(els=>els.map(el=>el.dataset.tableRow))).size,10);
	assert.equal((await numbers()).at(-1),'20');
	await select(0).click();
	assert.equal(await page.locator('[data-table-row][aria-selected=true]').count(),2);
	assert.equal(await page.locator('[data-gc-table-batch] strong').textContent(),'已选 1');
	const secondCopy = page.locator('[data-table-row][aria-selected=true]').last();
	await secondCopy.locator('[data-gc-table-edit=description]').click();
	assert.equal(await rows.locator('[data-editing] input').count(),1);
	await secondCopy.locator('[data-editing] input').press('Escape');
	await secondCopy.locator('[data-gc-table-edit=index]').press('Escape');
	await choose('query-group','none');
	assert.ok(await mode.isEnabled());
	assert.deepEqual((await saved()).task.collapsed,folds);
	assert.equal(await rows.count(),2);
	await mode.click();
	await modeAction('expand').click();
	assert.equal(await rows.count(),10);
	await page.locator('[data-query-panel-toggle=search]').click();
	await page.locator('[data-query-search]').fill('迁移');
	assert.equal(await rows.count(),2);
	assert.equal(await rows.first().getAttribute('data-context'),'true');
	await page.locator('[data-query-action=clearSearch]').click();
	await head('priority').locator('[aria-haspopup]').click();
	await page.locator('[data-menu-key=filter]').click();
	await choose('query-value','high');
	assert.equal(await rows.count(),2);
	await page.locator('[data-query-action=clearFilters]').click();
	await page.locator('[data-query-panel-toggle=filters]').click();
	assert.equal(await rows.count(),10);
	assert.equal(await page.locator('[data-task-query]').count(),1);
	assert.equal(await page.locator('.gc-toolbar [data-task-query]').count(),1);
	assert.equal(await page.locator('.gc-toolbar [data-gc-icon=filter]').count(),1);
	assert.equal(await page.locator('.gc-toolbar [data-gc-icon=arrow-down-up]').count(),1);
	assert.equal(await page.locator('.gc-toolbar [data-choice=project]').count(),0);
	await page.locator('[data-task-projects]').click();
	assert.equal(await page.locator('[data-menu-key=manage],[data-menu-key=newProject]').count(),2);
	await page.keyboard.press('Escape');

	const handle = head('project').locator('[role=separator]');
	const drag = async (locator, delta, cancel=false) => {
		const {x,y,width,height} = await locator.boundingBox();
		await page.mouse.move(x+width/2,y+height/2);
		await page.mouse.down();
		await page.mouse.move(x+width/2+delta,y+height/2,{steps:10});
		if(cancel)await page.keyboard.press('Escape');
		await page.mouse.up();
	};
	await drag(handle,52,true);
	assert.equal((await head('project').boundingBox()).width,128);
	await drag(handle,52);
	assert.equal((await head('project').boundingBox()).width,180);
	await handle.press('ArrowRight');
	assert.equal((await head('project').boundingBox()).width,188);
	await handle.press('Home');
	assert.equal((await head('project').boundingBox()).width,128);
	await handle.dblclick();
	assert.notEqual((await head('project').boundingBox()).width,128);
	await handle.press('Home');
	await drag(handle,52);
	await drag(sort('project'),-200);
	assert.equal(await sort('description').locator('[data-query-rank]').textContent(),'2');
	assert.deepEqual(await page.locator('[role=columnheader]').evaluateAll(nodes=>nodes.map(x=>x.dataset.field)),
		['number','description','priority','project','dueDate','tags']);
	assert.equal(await head('priority').getAttribute('aria-sort'),'descending');
	await page.locator('[data-columns-button]').click();
	await page.locator('[data-panel-field=tags] [draggable=true]').dragTo(page.locator('[data-panel-field=priority]'));
	assert.equal((await saved()).task.table.layout.columns[1].id,'tags');
	await page.locator('[data-panel-field=tags] button').last().click();
	assert.equal((await saved()).task.table.layout.columns[4].id,'tags');
	await page.locator('[data-panel-field=priority] input[type=checkbox]').uncheck();
	await page.locator('[data-density="32"]').click();
	await page.locator('[data-table-panel] input[type=search]').fill('owner');
	assert.equal(await page.locator('[data-panel-field]').count(),1);
	await page.locator('[data-table-panel] input[type=search]').clear();
	await page.locator('[data-table-tabs] button').nth(1).click();
	await page.locator('[data-table-layouts] form input').fill('Work');
	await page.locator('[data-table-layouts] form button').click();
	await page.locator('[data-preset=review]').click();
	assert.equal(await head('completionDate').count(),1);
	await page.locator('[data-saved-layout] button').first().click();
	assert.equal(await head('completionDate').count(),0);
	await page.locator('[data-table-tabs] button').first().click();
	await page.locator('[data-density="48"]').click();
	await page.locator('[data-table-tabs] button').nth(1).click();
	assert.equal(await page.locator('[data-table-layouts] form input').inputValue(),'Work');
	await page.locator('[data-table-layouts] form button').click();
	assert.equal((await saved()).task.table.saved[0].layout.density,48);
	await page.screenshot({path:resolve(output,'layouts.png')});
	await page.locator('[data-saved-layout] button').last().click();
	assert.equal((await saved()).task.table.saved.length,0);
	await page.locator('[data-table-tabs] button').first().click();
	await page.locator('[data-density="32"]').click();
	await frame();
	await page.screenshot({path:resolve(output,'columns.png')});
	await page.keyboard.press('Escape');
	assert.equal(await page.locator('[data-query-hidden-sort]').count(),1);
	const prefs = await saved();
	const legacy = {...prefs,task:{...prefs.task,table:{...prefs.task.table,mode:'cards'}}};
	await fixture(10000,'en',legacy,await page.evaluate(()=>window.state().viewFilters.task.sort));
	const mountMs = await page.evaluate(()=>performance.measure('mount','start-view').duration);
	assert.equal(await page.locator('[data-query-hidden-sort=priority]').count(),1);
	assert.equal(await sort('description').locator('[data-query-rank]').textContent(),'2');
	assert.equal(await head('priority').count(),0);
	assert.equal((await head('project').boundingBox()).width,180);
	assert.equal((await rows.first().boundingBox()).height,32);
	const focusedKey = await rows.first().getAttribute('data-table-row');
	await rows.first().locator('input[type=checkbox]').focus();
	await scroll.evaluate(el=>{el.scrollTop=3200;});
	await frame();
	assert.equal(await page.evaluate(()=>document.activeElement.closest('[data-table-row]')?.dataset.tableRow),focusedKey);
	await page.locator('[data-columns-button]').click();
	await page.locator('[data-density="48"]').click();
	assert.equal(await scroll.evaluate(el=>el.scrollTop),4800);
	await page.locator('[data-density="32"]').click();
	assert.equal(await scroll.evaluate(el=>el.scrollTop),3200);
	await page.keyboard.press('Escape');
	const stats = await scroll.evaluate(async el=>{
		const next = ()=>new Promise(resolve=>requestAnimationFrame(resolve));
		let before = await next(), maxMounted = 0;
		const elapsed = [];
		for (let i=0;i<60;i++) {
			el.scrollTop += 96;
			const now = await next();
			elapsed.push(now-before);
			before = now;
			maxMounted = Math.max(maxMounted,el.querySelectorAll('[data-table-row]').length);
		}
		elapsed.sort((a,b)=>a-b);
		return {maxMounted,scrollP50:elapsed[29],scrollP95:elapsed[56],scrollMax:elapsed[59]};
	});
	assert.ok(stats.maxMounted<60);
	console.log('10000 rows, 60 animation frames, ms',JSON.stringify({mountMs,...stats}));
	await page.setViewportSize({width:375,height:550});
	await page.evaluate(()=>document.body.classList.add('theme-dark'));
	await frame();
	await checkToolbar();
	await scroll.evaluate(el=>{el.scrollLeft=300;el.scrollTop=el.scrollHeight;});
	await page.waitForSelector('[data-window-row="9999"]');
	assert.ok(await rows.count()<60);
	const last = rows.last();
	const left = (await scroll.boundingBox()).x;
	assert.equal((await last.locator('[role=rowheader]').boundingBox()).x,left);
	assert.equal((await last.locator('.gc-tree-content').boundingBox()).x,left+44);
	assert.equal((await head('number').boundingBox()).y,(await scroll.boundingBox()).y);
	assert.equal((await head('tags').boundingBox()).x,(await last.locator('[data-field=tags]').boundingBox()).x);
	assert.equal((await numbers()).at(-1),'10000');
	await frame();
	await page.screenshot({path:resolve(output,'narrow.png')});
	assert.match(await head('description').textContent(),/Task description/);
	await last.locator('button[data-gc-table-edit=description]').tap();
	const narrowEditor = last.locator('[data-editing] input');
	assert.ok((await narrowEditor.boundingBox()).width>=64);
	await narrowEditor.press('Escape');
	await last.locator('button[data-gc-table-edit=project]').tap();
	assert.equal(await page.locator('[data-project-panel=bind] [aria-pressed=true]').count(),1);
	await page.keyboard.press('Escape');
	await frame();
	assert.match(await mode.ariaSnapshot(),/button "List mode"/);
	await mode.tap();
	const popup = modeAction('tree').locator('xpath=ancestor::*[@role="menu"]').first();
	const bounds = await popup.boundingBox();
	assert.ok(bounds.x>=0 && bounds.x+bounds.width<=375 && bounds.y>=0 && bounds.y+bounds.height<=550);
	await modeAction('flat').tap();
	await mode.tap();
	await modeAction('expand').tap();
	assert.equal((await saved()).task.flat,false);
	assert.equal(await mode.count(),1);
	const toggle=kind=>page.locator('[data-query-panel-toggle='+kind+']');
	const action=kind=>page.locator('[data-query-action='+kind+']');
	await toggle('search').tap();
	assert.ok(await page.locator('[data-query-search]').evaluate(input=>input===document.activeElement));
	await page.locator('[data-query-search]').fill('更新组件清单');
	await page.keyboard.press('Escape');
	await frame();
	assert.equal(await page.locator('[data-query-search]').count(),0);
	assert.equal(await toggle('search').getAttribute('data-active'),'false');
	await toggle('filters').tap();
	await page.locator('[data-choice=query-filter]').tap();
	await page.locator('[data-menu-key=project]').click();
	await page.locator('[data-choice-menu=query-filter] [data-value=project]').tap();
	await page.locator('[data-choice=query-value]').tap();
	const now=()=>page.evaluate(()=>performance.now());
	const filterStart=await now();
	await page.locator('[data-choice-menu=query-value] [data-value=alpha]').tap();
	await frame();
	assert.ok((await page.locator('[data-query-caption] [role=status]').textContent()).endsWith('5000'));
	const filterMs=(await now())-filterStart;
	await toggle('sort').tap();
	await action('use-filter').tap();
	await page.locator('[data-query-rule=expression] > [data-query-line] [data-query-action=up]').tap();
	await page.locator('[data-query-rule=expression] > [data-query-line] [data-query-action=up]').tap();
	await toggle('filters').tap();
	const rankStart=await now();
	await action('clearFilters').tap();
	await frame();
	assert.ok((await page.locator('[data-query-caption] [role=status]').textContent()).endsWith('10000'));
	console.log('10000 rows, touch incl. 2 frames, ms',JSON.stringify({filterMs,rankMs:(await now())-rankStart}));
	await toggle('sort').tap();
	assert.ok(await page.locator('[data-query-content]').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
	assert.ok(await page.locator('[data-query-caption]').evaluate(e=>{
		const r=e.getBoundingClientRect();
		return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
	}));
	assert.equal(await page.locator('[data-query-rule]').first().getAttribute('data-query-rule'),'expression');
	assert.equal(await sort('description').locator('[data-query-rank]').textContent(),'3');
	assert.ok(await rows.count()<60);
	await page.screenshot({path:resolve(output,'narrow-sort.png')});
	await action('done').tap();
	await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight;});
	await page.waitForSelector('[data-window-row="9999"]');
	await page.locator('[data-columns-button]').tap();
	const anchor = () => scroll.evaluate(el=>Math.floor(el.scrollTop / el.querySelector('[data-table-row]').getBoundingClientRect().height));
	const beforeResize = await anchor();
	await page.locator('[data-density="40"]').tap();
	await frame();
	assert.equal(await anchor(),beforeResize);
	assert.equal((await rows.last().boundingBox()).height,40);
	await page.locator('[data-density="32"]').tap();
	await page.locator('[data-table-tabs] button').last().tap();
	await page.keyboard.press('Escape');
	assert.equal(await page.locator('[data-mode-button], [data-table-row] .gc-task-card').count(),0);
	assert.equal(await page.locator('[data-task-query]').count(),1);
	assert.equal(await scroll.count(),1);
	assert.ok(!('mode' in (await saved()).task.table));
	assert.deepEqual((await saved()).task.table.layout,prefs.task.table.layout);
	await page.keyboard.press('Escape');
	await page.locator('[data-table-tabs]').waitFor({state:'hidden'});
	for (const view of ['day','gantt']) {
		await page.evaluate(v=>window.state().setViewType(v),view);
		await frame();
		const keys = toolbar.locator('[data-date-navigation] button');
		assert.equal(await keys.nth(1).textContent(),'Today');
		await checkDateTargets(toolbar.locator('[data-date-navigation]'));
	}
	assert.deepEqual(errors,[]);
	console.log(browser.version(),output);
} finally {await browser.close();}
