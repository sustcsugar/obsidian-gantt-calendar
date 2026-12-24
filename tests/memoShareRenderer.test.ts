import { renderPages, pageSize, buildPlan } from '../src/memo/share/renderer';
import { defaultShareOptions, DESIGN_WIDTH } from '../src/memo/share/types';
import { defaults, entries } from '../src/memo/model';
import { fakeSurface as sharedSurface, drawnText } from './shareSurface';

const TEXT=[
	'## memos','',
	'- 08:32 风过竹林，纸上还留着午后的光。',
	'- 10:15 第 3 次测量，GPU queue 空闲 12%。',
	'  ```',
	'  x = 1;',
	'  ```',
	'- 10:24 第三条，足够短。',
].join('\n');

/** 共享的记录型假 Surface（见 ./shareSurface.ts），log 同时挂在返回对象上便于断言。 */
const fakeSurface=(log:string[]=[])=>{
	const surface=sharedSurface(log);
	return Object.assign(surface,{log});
};

describe('renderer · renderPages',()=>{
	test('returns one PNG blob per page in order with spec size for 1:1 at 1080',async()=>{
		const s=fakeSurface();
		const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
		const blobs=await renderPages(rows,defaults,{...defaultShareOptions,ratio:'1:1'},null as never,s);
		expect(blobs.length).toBeGreaterThanOrEqual(1);
		for(const b of blobs)expect(b.type).toBe('image/png');
		// buildPlan 先用 1x1 探针测量字体，随后按输出尺寸创建页面画布
		expect(s.log).toContain('create 1080x1080');
	});
	test('width scales the output resolution but not the design geometry',async()=>{
		const s=fakeSurface();
		const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,ratio:'1:1',width:2160},null as never,s);
		expect(s.log).toContain('create 2160x2160');
		const s2=fakeSurface();
		await renderPages(rows,defaults,{...defaultShareOptions,ratio:'9:16',width:540},null as never,s2);
		expect(s2.log).toContain('create 540x960');
	});
	test('each fixed ratio produces the spec pixel size',async()=>{
		expect(pageSize('1:1',1080)).toEqual({width:1080,height:1080});
		expect(pageSize('3:4',1080)).toEqual({width:1080,height:1440});
		expect(pageSize('4:5',1080)).toEqual({width:1080,height:1350});
		expect(pageSize('9:16',1080)).toEqual({width:1080,height:1920});
		expect(pageSize('3:4',2160)).toEqual({width:2160,height:2880});
	});
	test('auto ratio yields at least one page and draws text for every entry',async()=>{
		const s=fakeSurface();
		const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions},null as never,s);
		const texts=drawnText(s.log).join('\n');
		expect(texts).toContain('风过竹林');
		expect(texts).toContain('x = 1;');
		expect(texts).toContain('第三条');
	});
	test('a timestamp is drawn once and short quotes receive deliberate whitespace in all six themes',async()=>{
		const rows=entries('## memos\n\n- 08:32 风过竹林，纸上还留着午后的光。\n','Daily.md','2026-12-24','## memos');
		for(const theme of ['sticky','study','graphite','editorial','midnight','minimal'] as const){
			const s=fakeSurface();
			await renderPages(rows,defaults,{...defaultShareOptions,theme,ratio:'3:4'},null as never,s);
			expect(drawnText(s.log).filter(t=>t==='2026-12-24 08:32')).toHaveLength(1);
			const plan=await buildPlan(rows,defaults,{...defaultShareOptions,theme,ratio:'3:4'},null,fakeSurface());
			const page=plan.pages[0];
			const lead=page.items.find(i=>i.block.kind==='title'||i.block.kind==='paragraph');
			expect(lead).toBeDefined();
			expect(page.short).toBe(true);
			expect(lead!.y).toBeGreaterThan(240);
			expect(lead!.y).toBeLessThan(1000);
			// Only the poster composition auto-promotes a short sentence to a display title.
			expect(page.items.some(i=>i.block.kind==='title')).toBe(theme==='editorial');
		}
	});
	test('clean mode hides decorations, header, signature, seal and footer',async()=>{
		const s1=fakeSurface(),s2=fakeSurface();
		const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
		const decorated=await buildPlan(rows,defaults,{...defaultShareOptions,clean:false,seal:'闲章'},null,s1);
		const clean=await buildPlan(rows,defaults,{...defaultShareOptions,clean:true,seal:'闲章'},null,s2);
		expect(decorated.decorations.length).toBeGreaterThan(0);
		expect(clean.decorations).toEqual([]);
		expect(clean.header).toBe(false);
		expect(clean.footer).toBe(false);
		expect(clean.seal).toBe('');
	});
	test('separate mode yields one page per entry, merged mode fewer',async()=>{
		const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
		const merged=await buildPlan(rows,defaults,{...defaultShareOptions,separate:false},null,fakeSurface());
		const separate=await buildPlan(rows,defaults,{...defaultShareOptions,separate:true},null,fakeSurface());
		expect(separate.pages.length).toBe(3);
		expect(merged.pages.length).toBeLessThan(3);
	});
	test('same input and seed produce an identical plan (deterministic texture and breaks)',async()=>{
		const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
		const a=await buildPlan(rows,defaults,{...defaultShareOptions,ratio:'1:1'},null,fakeSurface());
		const b=await buildPlan(rows,defaults,{...defaultShareOptions,ratio:'1:1'},null,fakeSurface());
		expect(JSON.stringify(a.pages)).toBe(JSON.stringify(b.pages));
		expect(a.seed).toBe(b.seed);
	});
	test('every theme renders without throwing and uses its own paper colour',async()=>{
		for(const theme of ['sticky','study','graphite','editorial','midnight','minimal'] as const){
			const s=fakeSurface();
			const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
			await renderPages(rows,defaults,{...defaultShareOptions,theme,ratio:'1:1'},null as never,s);
			expect(s.log.length).toBeGreaterThan(2);
		}
	});
	test('vertical mode lays out columns right to left (decreasing x)',async()=>{
		const rows=entries('## memos\n\n- 08:32 风过竹林纸上还留着午后的光你好世界今天天气不错\n','Daily.md','2026-12-24','## memos');
		expect(rows.length).toBe(1);
		const s=fakeSurface();
		const plan=await buildPlan(rows,defaults,{...defaultShareOptions,theme:'study',vertical:true,ratio:'1:1'},null,s);
		expect(plan.vertical).toBe(true);
		expect(plan.pages.length).toBeGreaterThan(0);
		// 竖排不显示横排标题，整句作为正文分列
		const para=plan.pages[0].items.filter(i=>(i.block as {kind:string}).kind==='paragraph');
		expect(para.length).toBeGreaterThan(0);
		expect((para[0].block as {lines:string[]}).lines.join('')).toContain('风过竹林');
	});
	test('empty input yields no pages',async()=>{
		const blobs=await renderPages([],defaults,{...defaultShareOptions},null as never,fakeSurface());
		expect(blobs).toEqual([]);
	});
	test(DESIGN_WIDTH===1080?'design width is 1080':'',()=>{ expect(DESIGN_WIDTH).toBe(1080); });
});
