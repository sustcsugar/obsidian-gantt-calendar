import { paginate, ratioHeight, type Block, type PageSpec } from '../src/memo/share/pagination';

function blk(id:number,height:number,entry=1,kind:Block['kind']='paragraph',lines:string[]=[]):Block{
	return {id,kind,entry,height,lines,text:lines.join(''),indent:0};
}
function spec(over:Partial<PageSpec>={}):PageSpec{
	return {width:1080,ratio:'auto',height:0,minHeight:320,maxSide:8192,maxArea:16000000,margin:96,header:0,footer:0,separate:false,...over};
}

describe('pagination · page geometry',()=>{
	test('ratioHeight matches the spec table for fixed ratios',()=>{
		expect(ratioHeight('1:1',0,320)).toBe(1080);
		expect(ratioHeight('3:4',0,320)).toBe(1440);
		expect(ratioHeight('4:5',0,320)).toBe(1350);
		expect(ratioHeight('9:16',0,320)).toBe(1920);
	});
	test('auto takes the larger of content and the configured minimum',()=>{
		expect(ratioHeight('auto',0,320)).toBe(320);
		expect(ratioHeight('auto',500,320)).toBe(500);
		expect(ratioHeight('auto',100,600)).toBe(600);
	});
	test('fixed ratio ignores content height',()=>{
		const pages=paginate([blk(1,100),blk(2,100)],spec({ratio:'3:4'}));
		expect(pages).toHaveLength(1);
		expect(pages[0].height).toBe(1440);
		expect(pages[0].width).toBe(1080);
	});
});

describe('pagination · flow',()=>{
	test('auto ratio fits on one page and respects the minimum height',()=>{
		const pages=paginate([blk(1,100)],spec());
		expect(pages).toHaveLength(1);
		expect(pages[0].height).toBe(320);
	});
	test('content taller than one page splits, preserving order and losing nothing',()=>{
		const blocks=Array.from({length:12},(_,i)=>blk(i,300));
		const pages=paginate(blocks,spec({ratio:'1:1'}));
		expect(pages.length).toBeGreaterThan(1);
		expect(pages.flatMap(p=>p.items.map(i=>i.block.id))).toEqual(blocks.map(b=>b.id));
		for(const p of pages)expect(p.height).toBe(1080);
	});
	test('each page always consumes at least one unit',()=>{
		const pages=paginate([blk(1,5000)],spec({ratio:'1:1'}));
		expect(pages.length).toBeGreaterThan(1);
		for(const p of pages)expect(p.items.length).toBeGreaterThan(0);
	});
	test('header and footer are reserved before the body',()=>{
		const plain=paginate([blk(1,300),blk(2,300),blk(3,300),blk(4,300)],spec({ratio:'1:1'}));
		const decorated=paginate([blk(1,300),blk(2,300),blk(3,300),blk(4,300)],spec({ratio:'1:1',header:120,footer:200}));
		expect(decorated.length).toBeGreaterThanOrEqual(plain.length);
		for(const p of decorated)for(const it of p.items)expect(it.y).toBeGreaterThanOrEqual(96+120);
	});
	test('the leading timestamp belongs to the page header instead of occupying and repeating in the body',()=>{
		const meta=blk(0,40,1,'meta',['2026-12-24 08:32']);
		const pages=paginate([meta,blk(1,200)],spec({ratio:'3:4',header:80}));
		expect(pages[0].headerBlock).toBe(meta);
		expect(pages[0].items.map(i=>i.block.id)).toEqual([1]);
	});
	test('items carry x/y coordinates inside the body area',()=>{
		const pages=paginate([blk(1,200),blk(2,200)],spec({ratio:'1:1'}));
		for(const it of pages[0].items){
			expect(it.x).toBe(96);
			expect(it.y).toBeGreaterThanOrEqual(96);
			expect(it.y+it.block.height).toBeLessThanOrEqual(1080-96);
		}
	});
	test('a single short entry is optically placed without moving long or merged content',()=>{
		const short=paginate([blk(1,100)],spec({ratio:'3:4',header:80,footer:80,shortPlacement:0.5}));
		const top=paginate([blk(1,100)],spec({ratio:'3:4',header:80,footer:80}));
		expect(short[0].short).toBe(true);
		expect(short[0].items[0].y).toBeGreaterThan(top[0].items[0].y+300);
		const long=paginate([blk(1,900)],spec({ratio:'3:4',header:80,footer:80,shortPlacement:0.5}));
		expect(long[0].short).not.toBe(true);
		const merged=paginate([blk(1,100,1),blk(2,100,2)],spec({ratio:'3:4',shortPlacement:0.5}));
		expect(merged[0].short).not.toBe(true);
	});
});

describe('pagination · composition rules',()=>{
	test('title stays on the same page as the first paragraph',()=>{
		const title={...blk(0,80,1,'title'),keepWithNext:true} as Block;
		const pages=paginate([title,blk(1,600)],spec({ratio:'1:1'}));
		expect(pages).toHaveLength(1);
		expect(pages[0].items.map(i=>i.block.id)).toEqual([0,1]);
	});
	test('title follows the first fragment when the paragraph must split',()=>{
		const title={...blk(0,80,1,'title'),keepWithNext:true} as Block;
		const pages=paginate([title,blk(1,900)],spec({ratio:'1:1'}));
		expect(pages.length).toBeGreaterThan(1);
		// 标题与段落的第一片同页，不会被孤立在首页底部
		expect(pages[0].items[0].block.id).toBe(0);
		expect(pages[0].items[1].block.id).toBe(1);
		for(const p of pages)expect(p.items[p.items.length-1].block.kind).not.toBe('title');
	});
	test('title never orphans at the bottom of a page',()=>{
		const title={...blk(0,80,1,'title'),keepWithNext:true} as Block;
		const pages=paginate([blk(1,700),title,blk(2,300)],spec({ratio:'1:1'}));
		for(const p of pages){
			const last=p.items[p.items.length-1];
			expect(last?.block.kind).not.toBe('title');
		}
		expect(pages.flatMap(p=>p.items.map(i=>i.block.id))).toEqual([1,0,2]);
	});
	test('separate mode starts each entry on a new page',()=>{
		const blocks=[blk(1,100,1),blk(2,100,1),blk(3,100,2),blk(4,100,3)];
		const pages=paginate(blocks,spec({ratio:'1:1',separate:true}));
		expect(pages).toHaveLength(3);
		expect(pages.map(p=>p.items[0].block.entry)).toEqual([1,2,3]);
	});
	test('merged mode chains entries on the same page with a separator',()=>{
		const blocks=[blk(1,100,1),blk(2,100,1),blk(3,100,2),blk(4,100,3)];
		const pages=paginate(blocks,spec({ratio:'1:1',separate:false}));
		expect(pages).toHaveLength(1);
		expect(pages[0].items.map(i=>i.block.id)).toEqual([1,2,3,4]);
	});
	test('a long entry still spans pages in separate mode',()=>{
		const blocks=[blk(1,400,1),blk(2,400,1),blk(3,400,1),blk(4,100,2)];
		const pages=paginate(blocks,spec({ratio:'1:1',separate:true}));
		expect(pages.length).toBeGreaterThanOrEqual(3);
		expect(pages[pages.length-1].items[0].block.entry).toBe(2);
	});
	test('page numbers are assigned in reading order',()=>{
		const pages=paginate(Array.from({length:12},(_,i)=>blk(i,300)),spec({ratio:'1:1'}));
		expect(pages.map(p=>p.index)).toEqual(pages.map((_,i)=>i));
		expect(pages[0].total).toBe(pages.length);
	});
});
