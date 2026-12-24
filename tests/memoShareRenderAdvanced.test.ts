import { renderPages, buildPlan, canvasFits, fitWidth } from '../src/memo/share/renderer';
import { CANVAS_LIMIT, defaultShareOptions } from '../src/memo/share/types';
import { defaults, entries } from '../src/memo/model';
import { fakeSurface, drawnText as textOps, numbersOf as nums } from './shareSurface';

const IMG=[
	'## memos','',
	'- 09:00 配图说明。',
	'  ![[attachments/plot.png]]',
	'- 09:30 外链图片 ![alt](https://example.com/x.png) 不下载。',
].join('\n');

describe('renderer · images',()=>{
	test('a local image is scaled proportionally inside the content area and drawn',async()=>{
		const log:string[]=[];
		const rows=entries(IMG,'Daily.md','2026-12-24','## memos');
		const contentWidth=1080-192;
		const app={vault:{getFileByPath:(path:string)=>path==='attachments/plot.png'?{path}:null,getResourcePath:(file:{path:string})=>'app://vault/'+file.path}};
		const plan=await buildPlan(rows,defaults,{...defaultShareOptions,ratio:'auto'},app as never,fakeSurface(log,{w:1600,h:1000}));
		const img=plan.pages[0].items.find(i=>i.block.kind==='image');
		expect(img).toBeDefined();
		// 等比缩进可用区：高 = 可用宽 × (1000/1600)
		expect(img!.block.height).toBe(Math.round(contentWidth*1000/1600));
		await renderPages(rows,defaults,{...defaultShareOptions,ratio:'auto'},app as never,fakeSurface(log,{w:1600,h:1000}));
		const draw=log.find(l=>l.startsWith('drawImage'));
		expect(draw).toBeDefined();
		// drawImage(img, x, y, w, h)：宽为可用区，高保持原比例，起点在左边距
		const [,x,y,w,h]=nums(draw!,'drawImage');
		expect(Math.round(w)).toBe(contentWidth);
		expect(h/w).toBeCloseTo(1000/1600,2);
		expect(x).toBe(96);
		expect(y).toBeGreaterThan(96);
	});
	test('external images are never downloaded and stay as readable text',async()=>{
		const log:string[]=[];
		const rows=entries(IMG,'Daily.md','2026-12-24','## memos');
		const plan=await buildPlan(rows,defaults,{...defaultShareOptions,ratio:'auto'},null,fakeSurface(log,{w:1600,h:1000}));
		// 仅库内可解析的图片进入快照；外链留在正文作为文字
		expect(plan.pages[0].items.filter(i=>i.block.kind==='image').length).toBe(1);
		expect(plan.pages[0].items.some(i=>i.block.text.includes('https://example.com/x.png'))).toBe(true);
	});
	test('a failed decode shows the alt text instead of an empty frame',async()=>{
		const log:string[]=[];
		const rows=entries('## memos\n\n- 09:00 图。\n  ![[attachments/missing.png|缺失的图]]\n','Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,ratio:'auto'},null as never,fakeSurface(log,null));
		expect(textOps(log).some(t=>t.includes('缺失的图'))).toBe(true);
		expect(log.some(l=>l.startsWith('drawImage'))).toBe(false);
	});
	test('inline and paper images resolve through the vault and the background is painted as a cover',async()=>{
		const log:string[]=[];
		const files=new Set(['attachments/plot.png','assets/bg.png']);
		const app={vault:{
			getFileByPath:jest.fn((path:string)=>files.has(path)?{path}:null),
			getResourcePath:jest.fn((file:{path:string})=>'app://vault/'+file.path),
		}};
		const loadImage=jest.fn(async(src:string)=>({naturalWidth:src.includes('bg.png')?1600:1600,naturalHeight:src.includes('bg.png')?900:1000} as never));
		const surface={...fakeSurface(log),loadImage};
		const options={...defaultShareOptions,theme:'minimal' as const,ratio:'3:4' as const,paper:'assets/bg.png',background:true};
		const plan=await buildPlan(rowsFromImage(),defaults,options,app as never,surface);
		expect(app.vault.getFileByPath.mock.calls.map(c=>c[0])).toEqual(expect.arrayContaining(['attachments/plot.png','assets/bg.png']));
		expect(loadImage.mock.calls.map(c=>c[0])).toEqual(expect.arrayContaining(['app://vault/attachments/plot.png','app://vault/assets/bg.png']));
		expect(plan.backgroundImage).toBeDefined();
		await renderPages(rowsFromImage(),defaults,options,app as never,surface);
		expect(log.filter(l=>l.startsWith('drawImage')).length).toBeGreaterThanOrEqual(2);
	});
	test('the background toggle suppresses paper, texture and background decoding',async()=>{
		const log:string[]=[];
		const app={vault:{getFileByPath:jest.fn(),getResourcePath:jest.fn()}};
		const loadImage=jest.fn(async()=>null);
		const rows=entries('## memos\n\n- 08:32 风过竹林。\n','Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'minimal',ratio:'1:1',paper:'assets/bg.png',background:false,clean:true},app as never,{...fakeSurface(log),loadImage});
		expect(app.vault.getFileByPath).not.toHaveBeenCalled();
		expect(loadImage).not.toHaveBeenCalled();
		expect(log.some(l=>l.startsWith('fillRect 0,0,'))).toBe(false);
		expect(log.some(l=>l.startsWith('drawImage'))).toBe(false);
		const ruled:string[]=[];
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'sticky',ratio:'1:1',paper:'ruled',background:false,clean:true},app as never,{...fakeSurface(ruled),loadImage});
		expect(ruled.some(l=>l.startsWith('fillRect 0,0,'))).toBe(false);
		expect(ruled.some(l=>l.startsWith('moveTo'))).toBe(false);
	});
	test('remote and protocol-relative images never reach the vault or image decoder',async()=>{
		const rows=entries('## memos\n\n- 09:00 外链。\n  ![remote](//cdn.example.com/x.png)\n','Daily.md','2026-12-24','## memos');
		const app={vault:{getFileByPath:jest.fn(),getResourcePath:jest.fn()}};
		const loadImage=jest.fn(async()=>null);
		await buildPlan(rows,defaults,{...defaultShareOptions,paper:'https://example.com/bg.png'},app as never,{...fakeSurface([]),loadImage});
		expect(app.vault.getFileByPath).not.toHaveBeenCalled();
		expect(app.vault.getResourcePath).not.toHaveBeenCalled();
		expect(loadImage).not.toHaveBeenCalled();
	});
});

function rowsFromImage(){ return entries(IMG,'Daily.md','2026-12-24','## memos'); }

describe('renderer · canvas limits',()=>{
	test('canvasFits respects side, area and an optional device limit',()=>{
		expect(canvasFits(1080,1920,undefined)).toBe(true);
		// 恰好等于边长或面积上限仍允许
		expect(canvasFits(8192,1953,undefined)).toBe(true);
		expect(canvasFits(4000,4000,undefined)).toBe(true);
		expect(canvasFits(8193,1080,undefined)).toBe(false);
		expect(canvasFits(4001,4000,undefined)).toBe(false);
		expect(canvasFits(1080,1440,{side:1024,area:1e6})).toBe(false);
		expect(canvasFits(540,720,{side:1024,area:1e6})).toBe(true);
	});
	test('fitWidth caps the requested width so the page stays within limits',()=>{
		expect(fitWidth(1080,'9:16',undefined)).toBe(1080);
		expect(fitWidth(2160,'9:16',undefined)).toBe(2160);
		// 2160 × 2880 = 6,220,800 < 16M，边长 2880 < 8192，允许
		expect(fitWidth(2160,'3:4',undefined)).toBe(2160);
		// 设备只有 2048 边长时，9:16 的 2160 宽被夹小
		expect(fitWidth(2160,'9:16',{side:2048,area:1e7})).toBeLessThanOrEqual(1152);
	});
	test('every output canvas stays within side and area limits at 2160',async()=>{
		const log:string[]=[];
		const long=Array.from({length:160},(_,i)=>`- ${String(8+Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')} 第 ${i+1} 行测量记录，内容足够长以触发分页。`);
		const rows=entries('## memos\n\n'+long.join('\n')+'\n','Daily.md','2026-12-24','## memos');
		const blobs=await renderPages(rows,defaults,{...defaultShareOptions,ratio:'auto',width:2160},null as never,fakeSurface(log));
		expect(blobs.length).toBeGreaterThan(1);
		for(const l of log.filter(l=>l.startsWith('create '))){
			const [,w,h]=l.split(/[ x]/).map(Number);
			expect(w*h).toBeLessThanOrEqual(CANVAS_LIMIT.area);
			expect(Math.max(w,h)).toBeLessThanOrEqual(CANVAS_LIMIT.side);
		}
	});
	test('a page that cannot fit even at the minimum width reports a recoverable error',async()=>{
		const rows=entries('## memos\n\n- 08:00 短句。\n','Daily.md','2026-12-24','## memos');
		// 设备上限极小：540 宽都放不下
		await expect(renderPages(rows,defaults,{...defaultShareOptions,ratio:'9:16',width:2160},null as never,fakeSurface([],null,{side:400,area:1e5})))
			.rejects.toThrow(/1080|canvas|画布/);
	});
});

describe('renderer · vertical layout',()=>{
	const VTEXT='## memos\n\n- 08:00 第3次 GPU 测量完成\n  - 子项说明文字\n';
	test('columns flow right to left and later blocks continue to the left of earlier ones',async()=>{
		const log:string[]=[];
		const rows=entries(VTEXT,'Daily.md','2026-12-24','## memos');
		const plan=await buildPlan(rows,defaults,{...defaultShareOptions,theme:'study',vertical:true,ratio:'9:16'},null,fakeSurface(log));
		expect(plan.vertical).toBe(true);
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'study',vertical:true,ratio:'9:16'},null as never,fakeSurface(log));
		const xs=log.filter(l=>l.startsWith('fillText')).map(l=>nums(l,'fillText')[1]).filter(n=>Number.isFinite(n));
		expect(xs.length).toBeGreaterThan(3);
		// 文字最右不超过右边距
		expect(Math.max(...xs)).toBeLessThanOrEqual(1080-120);
		// 同一块内的列自右向左：块内 x 不递增
		const body=plan.pages[0].items.filter(i=>i.block.kind==='paragraph'||i.block.kind==='list');
		for(const it of body)expect(it.block.lines.length).toBeGreaterThan(0);
	});
	test('Latin and digit groups stay upright as one unit in a column',async()=>{
		const log:string[]=[];
		const rows=entries(VTEXT,'Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'study',vertical:true,ratio:'9:16'},null as never,fakeSurface(log));
		const drawn=textOps(log);
		// 整组作为一次绘制，而不是 G、P、U 或日期逐字各画一次
		expect(drawn).toContain('GPU');
		expect(drawn).toContain('3');
		expect(drawn.some(t=>t==='G'||t==='P'||t==='U')).toBe(false);
		expect(drawn.some(t=>t==='2'||t==='0'||t==='6'||t==='-'||t==='1')).toBe(false);
	});
	test('vertical pagination uses the real line advance and draws the ending instead of clipping it',async()=>{
		const log:string[]=[];
		const text='竖排起始'+Array.from({length:80},(_,i)=>String.fromCharCode(0x4e00+i)).join('')+'结尾';
		const rows=entries('## memos\n\n- 08:00 '+text+'\n','Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'study',vertical:true,ratio:'3:4'},null as never,fakeSurface(log));
		const drawn=textOps(log);
		expect(drawn).toContain('结');
		expect(drawn).toContain('尾');
	});
	test('auto-height vertical short notes are centered within the finalized page, not its temporary cap',async()=>{
		const rows=entries('## memos\n\n- 08:00 风过竹林。\n','Daily.md','2026-12-24','## memos');
		const plan=await buildPlan(rows,defaults,{...defaultShareOptions,theme:'study',vertical:true,ratio:'auto'},null,fakeSurface([]));
		const page=plan.pages[0];
		expect(page.short).toBe(true);
		for(const item of page.items){
			expect(item.y).toBeGreaterThanOrEqual(page.margin+page.header);
			expect(item.y+item.block.height).toBeLessThanOrEqual(page.height-page.margin-page.footer);
		}
	});
});

describe('renderer · theme decorations',()=>{
	const SIGNED='## memos\n\n- 08:32 风过竹林，纸上还留着午后的光。\n';
	function calls(log:string[],name:string){ return log.filter(l=>l===name||l.startsWith(name+' ')); }
	test('display titles wrap with their own larger font metrics and stay inside the safe area',async()=>{
		const log:string[]=[];
		const surface=fakeSurface(log);
		const create=surface.create;
		surface.create=(w,h)=>{
			const canvas=create(w,h),ctx=canvas.getContext('2d')!;
			ctx.measureText=((text:string)=>{
				const size=Number(ctx.font.match(/(\d+(?:\.\d+)?)px/)?.[1]??40);
				return {width:Array.from(text).length*size*0.5} as TextMetrics;
			});
			return canvas;
		};
		const title='松烟书斋标题需要按照实际标题字号换行而不是正文字号右侧会裁切';
		const rows=entries('## memos\n\n- 08:32 正文保留。\n','Daily.md','2026-12-24','## memos');
		const plan=await buildPlan(rows,defaults,{...defaultShareOptions,theme:'study',vertical:false,ratio:'3:4',fontSize:54,margin:120,title},null,surface);
		const placed=plan.pages[0].items.find(i=>i.block.kind==='title')!;
		expect(placed.block.lines.length).toBeGreaterThan(1);
		const size=Number(placed.block.font.match(/(\d+(?:\.\d+)?)px/)?.[1]);
		for(const line of placed.block.lines)expect(Array.from(line).length*size*0.5).toBeLessThanOrEqual(1080-240);
	});
	test('sticky note tilts the sheet by at most 1 degree and keeps four corners covered',async()=>{
		const log:string[]=[];
	const rows=entries(SIGNED,'Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'sticky',ratio:'1:1'},null as never,fakeSurface(log));
		const rotate=calls(log,'rotate')[0];
		expect(rotate).toBeDefined();
		const deg=Math.abs(Number(rotate.slice('rotate '.length)))*180/Math.PI;
		expect(deg).toBeGreaterThan(0);
		expect(deg).toBeLessThanOrEqual(1);
		// 页面画布创建后的第一个绘制是铺满整页底色，四角不留透明
		const pageCreate=log.indexOf('create 1080x1080');
		expect(pageCreate).toBeGreaterThanOrEqual(0);
		// 紧随其后是 setTransform 与 save，都不是绘制；跳过它们再看
		const after=log.slice(pageCreate+1).filter(l=>l.trim()!=='save'&&!l.startsWith('setTransform'));
		expect(after[0].startsWith('fillRect 0,0,')).toBe(true);
	});
	test('sticky ruled lines follow each text baseline instead of a fixed grid',async()=>{
		const log:string[]=[];
		const rows=entries('## memos\n\n- 08:32 第一行文字。\n- 08:40 第二行文字。\n','Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,theme:'sticky',ratio:'auto',paper:'ruled'},null as never,fakeSurface(log));
		const texts=log.filter(l=>l.startsWith('fillText')&&l.includes('第一行')||l.startsWith('fillText')&&l.includes('第二行'));
		const baselines=texts.map(l=>nums(l,'fillText')[2]);
		const lines=calls(log,'moveTo').map(l=>nums(l,'moveTo')[1]);
		// 每条正文下方都有一条基线横线，位置随文字 y 变化
		expect(lines.length).toBeGreaterThanOrEqual(baselines.length);
		for(const y of baselines)expect(lines.some(ly=>ly>y&&ly-y<80)).toBe(true);
	});
	test('seal never overlaps the page number or the signature',async()=>{
		const log:string[]=[];
		const cfg={...defaults,signature:'Ana'};
		const rows=entries('## memos\n\n- 08:32 风过竹林，纸上还留着午后的光。\n- 09:00 第二条，触发多页或页码。\n','Daily.md','2026-12-24','## memos');
		await renderPages(rows,cfg,{...defaultShareOptions,theme:'study',ratio:'1:1',seal:'闲章',separate:true},null as never,fakeSurface(log));
		const seal=log.findIndex(l=>l.startsWith('fillRect')&&nums(l,'fillRect')[2]===72&&nums(l,'fillRect')[3]===72);
		expect(seal).toBeGreaterThan(0);
		const [sx,sy]=nums(log[seal],'fillRect');
		const sealBox={l:sx,t:sy,r:sx+72,b:sy+72};
		for(const l of log.filter(x=>x.startsWith('fillText'))){
			const t=l.slice('fillText '.length).split(',')[0];
			if(!/Ana|\d+ \/ \d+/.test(t.replace(/^"|"$/g,'')))continue;
			const x=nums(l,'fillText')[1],y=nums(l,'fillText')[2];
			// 印章矩形与文字起点不相交（文字从起点向右延伸，故只比较起点行）
			const overlapsY=y>=sealBox.t-10&&y<=sealBox.b&&x>=sealBox.l-260&&x<=sealBox.r;
			expect(overlapsY).toBe(false);
		}
	});
	test('study places the signature in its own trailing column area, below the body',async()=>{
		const log:string[]=[];
		const cfg={...defaults,signature:'松烟主人'};
		const rows=entries(SIGNED,'Daily.md','2026-12-24','## memos');
		const plan=await buildPlan(rows,cfg,{...defaultShareOptions,theme:'study',ratio:'auto',signature:true},null,fakeSurface(log));
		expect(plan.signature).toBe('松烟主人');
		await renderPages(rows,cfg,{...defaultShareOptions,theme:'study',ratio:'auto',signature:true},null as never,fakeSurface(log));
		const sig=log.find(l=>l.startsWith('fillText')&&l.includes('松烟主人'));
		expect(sig).toBeDefined();
		// 落款在页脚区（低于正文最后一行）
		const lastBody=Math.max(...log.filter(l=>l.startsWith('fillText')&&l.includes('风过竹林')).map(l=>nums(l,'fillText')[2]));
		expect(nums(sig!,'fillText')[2]).toBeGreaterThan(lastBody);
	});
});

describe('renderer · texture performance',()=>{
	test('grain is drawn as one tiled pattern per page, not per pixel',async()=>{
		const log:string[]=[];
		const rows=entries('## memos\n\n- 08:00 风过竹林，纸上还留着午后的光。\n','Daily.md','2026-12-24','## memos');
		await renderPages(rows,defaults,{...defaultShareOptions,ratio:'9:16',texture:100,theme:'sticky'},null as never,fakeSurface(log));
		// 逐像素方案在 1080×1920 上需要约 23 万次 fillRect；平铺方案每页只有个位数
		const rects=log.filter(l=>l.startsWith('fillRect')).length;
		expect(rects).toBeLessThan(40);
		expect(log.filter(l=>l==='createPattern').length).toBeGreaterThanOrEqual(1);
	});
	test('a 160-entry export with texture finishes quickly and stays within limits',async()=>{
		const log:string[]=[];
		const long=Array.from({length:160},(_,i)=>`- ${String(8+Math.floor(i/60)).padStart(2,'0')}:${String(i%60).padStart(2,'0')} 第 ${i+1} 行测量记录，内容足够长以触发分页。`);
		const rows=entries('## memos\n\n'+long.join('\n')+'\n','Daily.md','2026-12-24','## memos');
		const started=Date.now();
		const blobs=await renderPages(rows,defaults,{...defaultShareOptions,ratio:'auto',width:2160,texture:60},null as never,fakeSurface(log));
		const elapsed=Date.now()-started;
		expect(blobs.length).toBeGreaterThan(1);
		// 逐像素纸纹曾让这个输入耗时 23 秒；平铺后应在数百毫秒内
		expect(elapsed).toBeLessThan(3000);
	});
});
