import { contentSnapshot, deriveTitle, plainBody } from '../src/memo/share/content';
import { CANVAS_LIMIT, DESIGN_WIDTH, defaultOptions, defaultShareOptions, normalizeOptions, themeDefaults, themeIds } from '../src/memo/share/types';
import { defaults, entries } from '../src/memo/model';

const TEXT=[
	'## memos','',
	'- 08:32 风过竹林，纸上还留着午后的光。 #灵感',
	'- 10:15 第 3 次测量，GPU queue 空闲 12%。',
	'  #研究',
	'  ```',
	'  queue.depth = 0;',
	'  ```',
	'- 10:24 看 https://example.com/a/very/long/url?x=1#frag 不是 #标签',
	'  - 子项一',
	'  - 子项二',
].join('\n');

function sample(){ return entries(TEXT,'DailyNotes/2026-12-24.md','2026-12-24','## memos'); }
const opts={...defaultShareOptions};

describe('share contract (types.ts)',()=>{
	test('exports six themes in spec order with per-theme style resets',()=>{
		expect(themeIds).toEqual(['sticky','study','graphite','editorial','midnight','minimal']);
		for(const id of themeIds){
			const d=themeDefaults(id);
			expect(d.fontSize).toBeGreaterThanOrEqual(28);
			expect(d.fontSize).toBeLessThanOrEqual(72);
			expect(d.lineHeight).toBeGreaterThanOrEqual(1.25);
			expect(d.lineHeight).toBeLessThanOrEqual(2.2);
			expect(d.margin).toBeGreaterThanOrEqual(48);
			expect(d.margin).toBeLessThanOrEqual(160);
		}
		expect(themeDefaults('sticky')).toMatchObject({fontSize:44,lineHeight:1.65,margin:96});
		expect(themeDefaults('study')).toMatchObject({fontSize:54,margin:120});
		expect(themeDefaults('graphite')).toMatchObject({fontSize:40,margin:88});
		expect(themeDefaults('editorial')).toMatchObject({fontSize:42,margin:80,palette:'cream'});
		expect(themeDefaults('midnight')).toMatchObject({fontSize:46,lineHeight:1.8,margin:112});
		expect(themeDefaults('minimal')).toMatchObject({fontSize:48,margin:132,texture:0});
	});
	test('defaultOptions follows configured time, signature and background preference',()=>{
		expect(defaultOptions({...defaults,showDate:false,showTime:false,signature:'Ana',shareBackground:true}))
			.toMatchObject({theme:'sticky',ratio:'auto',width:1080,date:false,time:false,signature:true,background:false});
		expect(defaultOptions(defaults)).toMatchObject({date:true,time:true,signature:false,background:true});
		expect(DESIGN_WIDTH).toBe(1080);
		expect(CANVAS_LIMIT).toEqual({side:8192,area:16000000});
	});
	test('normalizeOptions clamps ranges and rejects unknown enums',()=>{
		const n=normalizeOptions({theme:'neon',ratio:'16:9',width:99999,fontSize:5,lineHeight:9,spacing:-3,margin:0,texture:500,seal:'一二三四五六'} as never);
		expect(n).toMatchObject({theme:'sticky',ratio:'auto',width:2160,fontSize:28,lineHeight:2.2,spacing:0,margin:48,texture:100,seal:'一二三四'});
		expect(normalizeOptions(null)).toEqual(defaultShareOptions);
		expect(normalizeOptions({theme:'midnight',date:false})).toMatchObject({theme:'midnight',date:false,time:true});
	});
});

describe('content snapshot',()=>{
	test('freezes entries in order, keeps children and tags, never leaks paths',()=>{
		const snap=contentSnapshot(sample(),defaults,opts);
		expect(snap.items.length).toBe(3);
		// 默认自动抽取标题，整句短句成为标题；原始正文保留在 text 中
		expect(snap.items[0].text).toBe('风过竹林，纸上还留着午后的光。');
		expect(snap.items[0].title).toBe('风过竹林，纸上还留着午后的光。');
		// 手动标题时不做正文去重，可完整检查块结构；代码围栏不出现，代码合并为单个 code 块
		const solid=contentSnapshot(sample(),defaults,{...opts,title:'固定标题'}).items[1];
		expect(solid.blocks.map(b=>b.kind+':'+b.text)).toEqual([
			'paragraph:第 3 次测量，GPU queue 空闲 12%。','paragraph:#研究','code:queue.depth = 0;',
		]);
		expect(snap.items[0].tags).toEqual(['#灵感']);
		expect(snap.items[2].tags).toEqual(['#标签']);
		expect(JSON.stringify(snap)).not.toContain('DailyNotes/');
		expect(snap.items[0]).toMatchObject({date:'2026-12-24',time:'08:32'});
	});
	test('deriveTitle takes the first sentence; body dedupes only when auto-extracted',()=>{
		expect(deriveTitle('风过竹林，纸上还留着午后的光。')).toBe('风过竹林，纸上还留着午后的光。');
		expect(deriveTitle('第 3 次测量，GPU queue 空闲 12%。后续还有内容')).toBe('第 3 次测量，GPU queue 空闲 12%。');
		expect(deriveTitle('  ')).toBe('');
		const auto=contentSnapshot(sample(),defaults,opts).items[0];
		expect(auto.title).toBe('风过竹林，纸上还留着午后的光。');
		expect(auto.body).not.toContain('风过竹林');
		const manual=contentSnapshot(sample(),defaults,{...opts,title:'我的标题'}).items[0];
		expect(manual.title).toBe('我的标题');
		expect(manual.body).toContain('风过竹林');
	});
	test('tag switch only affects recognised tags, keeping URL fragments and code',()=>{
		const on=contentSnapshot(sample(),defaults,{...opts,tags:true}).items;
		const off=contentSnapshot(sample(),defaults,{...opts,tags:false}).items;
		// 已识别标签永远从正文剥离；开关决定是否作为独立元素显示
		expect(on[2].tags).toEqual(['#标签']);
		expect(off[2].tags).toEqual([]);
		expect(on[2].text).not.toContain('#标签');
		expect(off[2].text).not.toContain('#标签');
		// URL 片段与代码里的 # 不受影响
		expect(on[2].text).toContain('?x=1#frag');
		expect(off[2].text).toContain('?x=1#frag');
		expect(on[1].text).toContain('queue 空闲');
		expect(off[1].text).toContain('queue 空闲');
	});
	test('plainBody strips inline markdown but keeps code, indentation and line breaks',()=>{
		expect(plainBody('**粗** *斜* ~~删~~ `code` [[Note|别名]] [链接](https://x.y)')).toBe('粗 斜 删 code 别名 链接');
		expect(plainBody('第一行\n第二行\n\n  缩进行')).toBe('第一行\n第二行\n\n  缩进行');
		expect(plainBody('a `#不是标签` b')).toBe('a #不是标签 b');
	});
	test('signature only from explicit setting; title edits never touch the source',()=>{
		const rows=sample();
		const before=JSON.stringify(rows);
		contentSnapshot(rows,defaults,{...opts,title:'改了',date:false,time:false});
		expect(JSON.stringify(rows)).toBe(before);
		expect(contentSnapshot(rows,defaults,{...opts,signature:true}).signature).toBe('');
		expect(contentSnapshot(rows,{...defaults,signature:'Ana'},{...opts,signature:true}).signature).toBe('Ana');
		expect(contentSnapshot(rows,{...defaults,signature:'Ana'},{...opts,signature:false}).signature).toBe('');
	});
});
