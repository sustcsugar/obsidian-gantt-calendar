import type { RatioId } from './types';

/**
 * 分页：把已测量的内容块分配到有序页面并给出坐标。
 * 纯函数，不依赖 DOM。所有坐标为 1080 设计宽度下的逻辑像素。
 */

export type BlockKind='title'|'paragraph'|'quote'|'code'|'list'|'image'|'rule'|'meta'|'tags'|'separator'|'signature';

export interface Block {
	/** 稳定 ID，用于跨页追踪与断言。 */
	id:number;
	kind:BlockKind;
	/** 所属记录序号；separate 模式下变化即翻页。 */
	entry:number;
	/** 块高度（含块后间距）。 */
	height:number;
	/** 已排好的行；拆分超长块时使用。 */
	lines:string[];
	text:string;
	indent:number;
	/** 与下一块同页（标题与首段）。 */
	keepWithNext?:boolean;
	/** 行高，拆分时按行数重算高度。 */
	lineHeight?:number;
	/** 图片原始宽高比（h/w），分页时只占位。 */
	src?:string;
	aspect?:number;
	/** 竖排块占用的横向宽度，以及每列的推进距离与实际高度。 */
	flowWidth?:number;
	columnWidth?:number;
	columnHeights?:number[];
}

export interface PageSpec {
	width:number;
	ratio:RatioId;
	/** 固定比例的页高；auto 时忽略。 */
	height:number;
	/** auto 模式的最小页高。 */
	minHeight:number;
	/** 设备允许的最大画布边长与面积。 */
	maxSide:number;
	maxArea:number;
	margin:number;
	header:number;
	footer:number;
	separate:boolean;
	/** 块之间的分隔高度。 */
	gap?:number;
	/** 记录之间的分隔高度。 */
	entryGap?:number;
	/** 单条短文在剩余空间中的光学位置：0 为顶端，0.5 为居中。 */
	shortPlacement?:number;
	/** 竖排按列自右向左分页，而不是按横排行高向下分页。 */
	vertical?:boolean;
}

export interface Placed<B extends Block=Block> {
	block:B;
	x:number;
	y:number;
}

export interface Page<B extends Block=Block> {
	index:number;
	total:number;
	width:number;
	height:number;
	items:Placed<B>[];
	/** 生成该页的比例；auto 时为 auto。 */
	ratio:RatioId;
	/** 页眉与页脚高度，供绘制时避让。 */
	header:number;
	footer:number;
	margin:number;
	/** 页首元信息只在这里绘制，避免同时出现在正文。 */
	headerBlock?:B;
	/** 单条短文已完成光学留白调整。 */
	short?:boolean;
}

const RATIO:Record<Exclude<RatioId,'auto'>,number>={'1:1':1080,'3:4':1440,'4:5':1350,'9:16':1920};

/** 给定比例与内容高度，得出页高。auto 取内容与最小高度的较大值。 */
export function ratioHeight(ratio:RatioId,content:number,minHeight:number){
	if(ratio!=='auto')return RATIO[ratio];
	return Math.max(minHeight,Math.round(content));
}

function bodyHeight(pageHeight:number,s:PageSpec){ return pageHeight-s.margin*2-s.header-s.footer; }

/** 保证块有可拆分的行：无行时按行高把高度切成占位行，保证每页至少消费一行。 */
function linesOf(block:Block){
	if(block.lines.length)return block.lines.slice();
	const lh=block.lineHeight??Math.max(1,Math.round(block.height/20));
	const n=Math.max(1,Math.ceil(block.height/lh));
	return Array.from({length:n},()=>'');
}
function lineHeightOf(block:Block,lines:string[]){
	if(block.lineHeight)return block.lineHeight;
	return Math.max(1,Math.round(block.height/Math.max(1,lines.length)));
}

/**
 * 把块分页。返回的页面按阅读顺序编号，index 从 0 开始。
 * 规则：
 * - 段落优先保持完整；单块高于可用区时按行拆分，每页至少消费一行
 * - keepWithNext 的块与下一块同页，避免孤立标题
 * - separate 模式下 entry 变化即翻页；合并模式顺序串联
 */
export function paginate<B extends Block>(blocks:B[],s:PageSpec):Page<B>[]{
	if(s.vertical)return paginateVertical(blocks,s);
	const gap=s.gap??16;
	const entryGap=s.entryGap??40;
	const fixed=s.ratio!=='auto';
	// auto 模式：单页上限由设备能力与规格限制的较小值决定
	const sideCap=Math.min(s.maxSide,8192);
	const areaCapSide=Math.floor(Math.sqrt(Math.min(s.maxArea,16000000)));
	const autoCap=Math.max(s.minHeight,Math.min(sideCap,areaCapSide));
	const pageH=fixed?RATIO[s.ratio as Exclude<RatioId,'auto'>]:autoCap;
	const avail=bodyHeight(pageH,s);

	const pages:Page<B>[]=[];
	let items:Placed<B>[]=[];
	let headerBlock:B|undefined;
	let cursor=0;
	let used=0;

	const flush=()=>{
		if(items.length)pages.push({index:pages.length,total:0,width:s.width,height:pageH,items,ratio:s.ratio,header:s.header,footer:s.footer,margin:s.margin,headerBlock});
		items=[];
		used=0;
		headerBlock=undefined;
	};

	while(cursor<blocks.length){
		const block=blocks[cursor];
		// 页首第一条时间由页眉独占绘制；后续记录的元信息仍留在正文流中。
		if(block.kind==='meta'&&!items.length&&s.header>0&&!headerBlock){
			headerBlock=block;
			cursor++;
			continue;
		}
		// separate 模式：记录变化时翻页
		if(s.separate&&items.length&&block.entry!==items[items.length-1].block.entry){
			flush();
		}
		const isEntryStart=items.length===0||items[items.length-1].block.entry!==block.entry;
		const spacing=items.length?(isEntryStart?entryGap:gap):0;
		const need=spacing+block.height;
		// keepWithNext：标题要与下一块同页
		const keepNeed=block.keepWithNext&&cursor+1<blocks.length?blocks[cursor+1].height+gap:0;
		// 块本身高于可用区：按行拆分，逐页填充。
		// keepWithNext 的块（标题）通常很小，永远不会走到这里；它们由下一条规则整体翻页。
		if(block.height>avail){
			const lines=linesOf(block);
			const perLine=lineHeightOf(block,lines);
			let rest=lines;
			// 上一块要求与本次同页（标题与首段）：把它一起带到新页，避免孤立标题
			const carried=items.length&&items[items.length-1].block.keepWithNext?items[items.length-1].block:null;
			if(carried)items.pop();
			if(items.length)flush();
			if(carried){
				items.push({block:carried,x:s.margin,y:s.margin+s.header});
				used=carried.height;
			}
			let first=true;
			while(rest.length){
				if(!first&&items.length)flush();
				const room=avail-(first?used:0);
				const take=Math.max(1,Math.floor(room/perLine));
				const chunk=rest.slice(0,take);
				const h=chunk.length*perLine;
				const y=s.margin+s.header+(items.length?used+gap:0);
				items.push({block:{...block,lines:chunk,text:chunk.join(''),height:h},x:s.margin,y});
				used=(y-s.margin-s.header)+h;
				rest=rest.slice(take);
				first=false;
			}
			cursor++;
			continue;
		}
		// 放不下（含标题连带的下一块）：翻页
		if(items.length&&used+need+keepNeed>avail){
			flush();
			continue;
		}
		const y=s.margin+s.header+used+(items.length?spacing:0);
		items.push({block,x:s.margin,y});
		used=(y-s.margin-s.header)+block.height;
		cursor++;
	}
	flush();

	// auto 模式：单页时收紧高度为内容 + 留白 + 页眉页脚，不低于最小高度
	if(!fixed&&pages.length===1){
		const p=pages[0];
		const content=p.items.reduce((m,it)=>Math.max(m,it.y+it.block.height),0)-s.margin-s.header;
		p.height=Math.max(s.minHeight,Math.round(content+s.margin*2+s.header+s.footer));
	}
	placeShort(pages,s);
	return pages.map((p,i)=>({...p,index:i,total:pages.length}));
}

/** 仅为单条、无图片的短文调整位置；长文与多条合并仍从顶端开始。 */
function placeShort<B extends Block>(pages:Page<B>[],s:PageSpec){
	const placement=s.shortPlacement??0;
	if(pages.length!==1||placement<=0)return;
	const page=pages[0],items=page.items;
	if(!items.length||new Set(items.map(i=>i.block.entry)).size!==1||items.some(i=>i.block.kind==='image'))return;
	const top=Math.min(...items.map(i=>i.y));
	const bottom=Math.max(...items.map(i=>i.y+i.block.height));
	const bodyTop=s.margin+s.header,bodyBottom=page.height-s.margin-s.footer;
	const bodyH=Math.max(0,bodyBottom-bodyTop),contentH=bottom-top;
	if(contentH>bodyH*.55)return;
	const delta=Math.max(0,Math.round(bodyTop+(bodyH-contentH)*placement-top));
	if(!delta)return;
	for(const item of items)item.y+=delta;
	page.short=true;
}

/** 竖排页面：每列高度已测量，分页只消耗横向列宽，不在绘制时静默截字。 */
function paginateVertical<B extends Block>(blocks:B[],s:PageSpec):Page<B>[]{
	const gap=s.gap??16,entryGap=s.entryGap??40,fixed=s.ratio!=='auto';
	const sideCap=Math.min(s.maxSide,8192);
	const areaCapSide=Math.floor(Math.sqrt(Math.min(s.maxArea,16000000)));
	const autoCap=Math.max(s.minHeight,Math.min(sideCap,areaCapSide));
	const pageH=fixed?RATIO[s.ratio as Exclude<RatioId,'auto'>]:autoCap;
	const bodyW=Math.max(1,s.width-s.margin*2);
	const pages:Page<B>[]=[];
	let items:Placed<B>[]=[],headerBlock:B|undefined,used=0,cursor=0;
	const flush=()=>{
		if(items.length)pages.push({index:pages.length,total:0,width:s.width,height:pageH,items,ratio:s.ratio,header:s.header,footer:s.footer,margin:s.margin,headerBlock});
		items=[];headerBlock=undefined;used=0;
	};
	while(cursor<blocks.length){
		const block=blocks[cursor];
		if(block.kind==='meta'&&!items.length&&s.header>0&&!headerBlock){headerBlock=block;cursor++;continue;}
		if(s.separate&&items.length&&block.entry!==items[items.length-1].block.entry)flush();
		const advance=Math.max(1,Math.round(block.columnWidth??block.flowWidth??block.height??1));
		const source=block.lines.length?block.lines:[''];
		const heights=block.columnHeights??source.map(()=>block.height);
		let rest=source.map((text,index)=>({text,height:heights[index]??block.height}));
		let continued=false;
		while(rest.length){
			const atEntry=items.length===0||items[items.length-1].block.entry!==block.entry;
			const spacing=items.length?(continued?gap:atEntry?entryGap:gap):0;
			const room=bodyW-used-spacing;
			if(items.length&&room<advance){flush();continued=true;continue;}
			const take=Math.max(1,Math.min(rest.length,Math.floor(Math.max(0,room)/advance)));
			const chunk=rest.slice(0,take);
			const width=take*advance;
			const right=s.width-s.margin-used-spacing;
			const chunkHeights=chunk.map(c=>c.height);
			items.push({block:{...block,lines:chunk.map(c=>c.text),columnHeights:chunkHeights,height:Math.max(0,...chunkHeights),flowWidth:width},x:right,y:s.margin+s.header});
			used+=spacing+width;
			rest=rest.slice(take);
			continued=true;
			if(rest.length)flush();
		}
		cursor++;
	}
	flush();
	if(!fixed&&pages.length===1){
		const p=pages[0];
		const bottom=p.items.reduce((m,it)=>Math.max(m,it.y+it.block.height),0);
		p.height=Math.max(s.minHeight,Math.round(bottom+s.margin+s.footer));
	}
	// 短竖排整体居中；长文仍从右上角起排。
	if(pages.length===1&&(s.shortPlacement??0)>0&&pages[0].items.length){
		const p=pages[0],entries=new Set(p.items.map(i=>i.block.entry));
		const top=Math.min(...p.items.map(i=>i.y)),bottom=Math.max(...p.items.map(i=>i.y+i.block.height));
		const left=Math.min(...p.items.map(i=>i.x-(i.block.flowWidth??0))),right=Math.max(...p.items.map(i=>i.x));
		const bodyTop=s.margin+s.header,bodyH=p.height-s.margin*2-s.header-s.footer;
		if(entries.size===1&&right-left<=bodyW*.6){
			const dx=Math.round(s.margin+(bodyW-(right-left))/2-left);
			const dy=Math.max(0,Math.round(bodyTop+(bodyH-(bottom-top))*(s.shortPlacement??0)-top));
			for(const item of p.items){item.x+=dx;item.y+=dy;}
			p.short=true;
		}
	}
	return pages.map((p,i)=>({...p,index:i,total:pages.length}));
}
