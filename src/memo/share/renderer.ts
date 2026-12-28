import type { App } from 'obsidian';
import { RegularExpressions } from '../../utils/RegularExpressions';
import { tr, type Entry, type MemoSettings } from '../model';
import { contentSnapshot, type ContentBlock } from './content';
import { paginate, type Block, type Page } from './pagination';
import { graphemes, layoutLines, layoutVertical, splitWords, type Measure } from './typography';
import { hashSeed, noise2, overHex, textureOf, type Texture } from './texture';
import { paletteOf, themeOf, type Theme } from './themes';
import { CANVAS_LIMIT, DESIGN_WIDTH, clamp, type RatioId, type ShareOptions } from './types';

/**
 * 渲染器：把记录排版成页计划并绘制为 PNG。
 * 预览与最终输出复用同一页计划（buildPlan），保证页数、换行和纸纹一致。
 * 所有 Canvas 操作收敛在 Surface，便于在无 canvas 的环境中测试。
 */

export interface CanvasLike {
	width:number;
	height:number;
	getContext(kind:'2d'):CanvasRenderingContext2D|null;
	toBlob(callback:(blob:Blob|null)=>void,type?:string,quality?:unknown):void;
}

export interface Surface {
	create:(width:number,height:number)=>CanvasLike;
	fontsReady:()=>Promise<void>;
	/** 解码已由 vault 解析的资源 URL；失败或不存在时返回 null。 */
	loadImage:(src:string)=>Promise<HTMLImageElement|null>;
	/** 设备允许的最大画布边长与面积；缺省视为仅受规格限制。 */
	limit?:{side:number;area:number};
}

export interface PlanBlock extends Block {
	item:number;
	block?:ContentBlock;
	font:string;
	fill:string;
	/** 图片已解码，可绘制；false 时显示替代文字并提示。 */
	decoded?:boolean;
	/** 已解码的图片对象，仅 decoded 为 true 时存在。 */
	image?:CanvasImageSource;
}

export interface Plan {
	pages:Page<PlanBlock>[];
	theme:Theme;
	options:ShareOptions;
	seed:number;
	texture:Texture;
	decorations:string[];
	header:boolean;
	footer:boolean;
	seal:string;
	signature:string;
	vertical:boolean;
	scale:number;
	/** 夹紧后的输出宽度。 */
	width:number;
	/** 生效的画布限制。 */
	limit:{side:number;area:number};
	/** 每页共用的库内背景，已经由 vault 解析并解码。 */
	backgroundImage?:{image:CanvasImageSource;width:number;height:number};
}

const RATIO_H:Record<Exclude<RatioId,'auto'>,number>={'1:1':1080,'3:4':1440,'4:5':1350,'9:16':1920};
const UNAVAILABLE=()=>new Error(tr('无法生成图片','Image rendering unavailable'));
const EMPTY:Surface={create:()=>{throw UNAVAILABLE();},fontsReady:async()=>{},loadImage:async()=>null};

/** 页面的输出像素尺寸：设计尺寸乘以 width/1080。 */
export function pageSize(ratio:Exclude<RatioId,'auto'>,width:number){
	const s=width/DESIGN_WIDTH;
	return {width:Math.round(DESIGN_WIDTH*s),height:Math.round(RATIO_H[ratio]*s)};
}

/** 设备能力与规格限制的较小值。 */
export function surfaceLimit(surface:Surface|null|undefined){
	const device=surface?.limit;
	return {
		side:device?Math.min(CANVAS_LIMIT.side,device.side):CANVAS_LIMIT.side,
		area:device?Math.min(CANVAS_LIMIT.area,device.area):CANVAS_LIMIT.area,
	};
}

/** 画布是否同时满足边长与面积限制。 */
export function canvasFits(width:number,height:number,limit?:{side:number;area:number}){
	const l=limit??CANVAS_LIMIT;
	return Math.max(width,height)<=l.side&&width*height<=l.area;
}

/**
 * 在给定比例下，把请求的宽度夹到仍能满足边长与面积限制的最大值。
 * 不低于 540，保证仍可输出；超过限制时优先分页而非继续缩小。
 */
export function fitWidth(width:number,ratio:Exclude<RatioId,'auto'>,limit?:{side:number;area:number}){
	const l=limit??CANVAS_LIMIT;
	const h=RATIO_H[ratio];
	let w=Math.min(width,DESIGN_WIDTH*2);
	while(w>540&&(!canvasFits(Math.round(w),Math.round(h*w/DESIGN_WIDTH),l)))w=Math.round(w/1.25);
	return Math.max(540,w);
}

function fontSpec(size:number,weight:number,chain:string[]){
	return `${weight} ${Math.round(size)}px ${chain.join(',')}`;
}

/** 在浏览器环境构造默认 Surface。 */
export function browserSurface(doc:Document):Surface{
	return {
		create:(width,height)=>{
			const canvas=(doc.defaultView ?? window).createEl('canvas');
			canvas.width=width;
			canvas.height=height;
			return canvas;
		},
		fontsReady:async()=>{ await doc.fonts?.ready; },
		loadImage:async(src)=>{
			const img=(doc.defaultView ?? window).createEl('img');
			img.src=src;
			try{ await img.decode(); }catch{ return null; }
			return img;
		},
	};
}

function makeMeasure(ctx:CanvasRenderingContext2D,chain:string[],size:number,spacing:number):Measure{
	ctx.font=fontSpec(size,400,chain);
	return (text)=>{
		let w=ctx.measureText(text).width;
		// 首选字体缺字时量出 NaN/0：退回链尾的通用字体重新测量
		if(!Number.isFinite(w)||w<=0){
			ctx.font=fontSpec(size,400,[chain[chain.length-1]]);
			w=ctx.measureText(text).width;
			ctx.font=fontSpec(size,400,chain);
		}
		return w+spacing*Math.max(0,graphemes(text).length-1);
	};
}

/** 仅把 vault 内的相对路径转换成资源 URL；http、协议相对与其他 scheme 一律不加载。 */
function vaultResource(app:App|null,path:string){
	const source=path.trim();
	if(!app||!source||source.includes('\0')||RegularExpressions.memoExternalSource.test(source))return '';
	try{
		const file=app.vault.getFileByPath(source);
		if(!file)return '';
		const url=app.vault.getResourcePath(file);
		// 即使宿主适配层异常返回远端 URL，也坚持不发起远端请求。
		return RegularExpressions.memoWebResource.test(url)?'':url;
	}catch{return '';}
}

async function decode(surface:Surface,src:string){
	if(!src)return null;
	try{return await surface.loadImage(src);}catch{return null;}
}

/**
 * 构建页计划。只测量与分页，不绘制；预览与输出共用。
 * 相同输入、字体与种子产生一致的断行、分页与纸纹。
 */
export async function buildPlan(rows:Entry[],config:MemoSettings,options:ShareOptions,app:App|null,surface:Surface=EMPTY):Promise<Plan>{
	const theme=themeOf(options.theme);
	const seed=hashSeed([options.theme,options.texture,options.fontSize,rows.map(r=>r.day+r.time).join('|')].join('/'));
	const texture=textureOf(options.theme,options.texture);
	await surface.fontsReady();
	const probe=surface.create(1,1);
	const ctx=probe.getContext('2d');
	const chain=options.font?[options.font,...theme.fonts]:theme.fonts;
	const measureAt=(size:number,fonts:string[],spacing=options.spacing):Measure=>ctx
		?makeMeasure(ctx,fonts,size,spacing)
		:(s:string)=>graphemes(s).length*size*0.5+spacing*Math.max(0,graphemes(s).length-1);
	const measure=measureAt(options.fontSize,chain);
	const lineH=Math.round(options.fontSize*options.lineHeight);
	const vertical=options.vertical;
	const contentWidth=DESIGN_WIDTH-options.margin*2;
	const loaded=new Map<string,Promise<HTMLImageElement|null>>();
	const load=(src:string)=>{
		let pending=loaded.get(src);
		if(!pending){pending=decode(surface,src);loaded.set(src,pending);}
		return pending;
	};
	// options 始终位于 app 之前；背景只消费 options.paper 中的库内路径，保留 ruled 等纸面模式。
	const paperPath=['ruled','dot','blank'].includes(options.paper.trim())?'':options.paper.trim();
	const backgroundUrl=options.background?vaultResource(app,paperPath):'';
	const background=backgroundUrl?await load(backgroundUrl):null;
	const backgroundImage=background&&background.naturalWidth>0&&background.naturalHeight>0
		?{image:background as CanvasImageSource,width:background.naturalWidth,height:background.naturalHeight}
		:undefined;

	// 1. 内容快照 → 已测量的块
	// 标题只在该主题会显示标题区时才从正文抽取并去重，否则短句会被"吃掉"
	// 只有画报自动提升首句为大标题；其他主题保留短句正文，避免所有短笺都像海报。
	// 用户显式输入的标题仍在横排主题显示。
	const showTitleFor=(themeId:string)=>themeId==='editorial'||!!options.title.trim();
	const snapshot=contentSnapshot(rows,config,showTitleFor(theme.id)?options:{...options,title:' '});
	snapshot.items.forEach(it=>{ if(!showTitleFor(theme.id))it.title=''; });
	const blocks:PlanBlock[]=[];
	let id=0;
	const push=(b:Omit<PlanBlock,'id'|'item'|'font'|'fill'>,item:number,font:string,fill:string,kindOverride?:Block['kind'])=>{
		blocks.push({...b,kind:kindOverride??b.kind,id:id++,item,font,fill});
	};
	snapshot.items.forEach((item,itemIndex)=>{
		const entry=itemIndex+1;
		const showTitle=!!item.title&&showTitleFor(theme.id);
		if(showTitle){
			const titleSize=Math.round(options.fontSize*theme.titleScale);
			const titleLH=Math.round(titleSize*1.25);
			const titleMeasure=measureAt(titleSize,chain);
			const titleLines=layoutLines(item.title,contentWidth,titleMeasure).slice(0,3);
			push({kind:'title',entry,height:0,lines:titleLines,text:item.title,indent:0,keepWithNext:true,lineHeight:titleLH},itemIndex,fontSpec(titleSize,700,chain),theme.ink);
		}
		if(item.date||item.time){
			const meta=[item.date,item.time].filter(Boolean).join(' ');
			push({kind:'meta',entry,height:0,lines:[meta],text:meta,indent:0,lineHeight:Math.round(options.fontSize*0.55*1.4)},itemIndex,fontSpec(options.fontSize*0.55,400,theme.mono),theme.muted);
		}
		for(const b of item.blocks){
			if(b.kind==='rule'){
				push({kind:'rule',entry,height:Math.round(lineH*0.5),lines:[''],text:'',indent:0},itemIndex,'',theme.muted);
				continue;
			}
			if(b.kind==='image'){
				// parseBlocks 把图片说明放在 text 中，作为图注与解码失败时的替代文字
				push({kind:'image',entry,height:0,lines:[],text:b.text||b.alt||'',indent:0,src:b.src},itemIndex,'',theme.ink);
				continue;
			}
			const isCode=b.kind==='code';
			const font=isCode?fontSpec(options.fontSize*0.8,400,theme.mono):fontSpec(options.fontSize,400,chain);
			const width=contentWidth-b.indent*24;
			const lines=isCode?b.text.split('\n'):layoutLines(b.text,width,measure);
			push({kind:b.kind,entry,height:0,lines,text:b.text,indent:b.indent,lineHeight:isCode?Math.round(options.fontSize*0.8*1.5):lineH},itemIndex,font,b.kind==='quote'?theme.accent:theme.ink);
		}
		if(item.tags.length){
			push({kind:'tags',entry,height:0,lines:layoutLines(item.tags.join('   '),contentWidth,measureAt(options.fontSize*0.7,chain)),text:item.tags.join('   '),indent:0,lineHeight:Math.round(lineH*0.8)},itemIndex,fontSpec(options.fontSize*0.7,400,chain),theme.accent);
		}
		if(!options.separate&&itemIndex<snapshot.items.length-1){
			push({kind:'separator',entry,height:Math.round(lineH*0.5),lines:[''],text:'',indent:0},itemIndex,'',theme.muted);
		}
	});
	// 2. 高度：文本按行数；图片等比缩放到可用宽度
	for(const b of blocks){
		if(b.kind==='image'){
			// 外链与协议相对路径不会进入 vault 或解码器；库内文件统一经 getResourcePath。
			const resource=vaultResource(app,b.src??'');
			const img=resource?await load(resource):null;
			const aspect=img&&img.naturalWidth>0?img.naturalHeight/img.naturalWidth:0;
			b.decoded=!!img;
			b.image=img??undefined;
			b.aspect=aspect;
			b.src=b.src??'';
			const width=contentWidth-b.indent*24;
			// 未解码时按一行替代文字占位；解码后等比缩进可用区
			const caption=b.text?Math.round(lineH*0.9):0;
			b.height=img?Math.round(width*aspect)+caption:lineH;
			continue;
		}
		if(b.height===0)b.height=b.lines.length*(b.lineHeight||lineH);
	}
	// 3. 竖排：按真实行推进分列，并记录每列宽高供横向分页使用。
	if(vertical){
		const baseHeight=options.ratio==='auto'?RATIO_H['3:4']:RATIO_H[options.ratio];
		const header=options.clean?0:theme.header,footer=options.clean?0:theme.footer;
		const columnHeight=Math.max(lineH,baseHeight-options.margin*2-header-footer);
		for(const b of blocks){
			if(b.kind==='paragraph'||b.kind==='quote'||b.kind==='title'||b.kind==='list'||b.kind==='tags'||b.kind==='meta'||b.kind==='code'){
				const lh=b.lineHeight||lineH;
				b.lines=layoutVertical(b.text,columnHeight,measure,()=>lh);
				b.lineHeight=lh;
				b.columnWidth=Math.max(1,Math.round(options.fontSize*1.15));
				b.columnHeights=b.lines.map(col=>Math.max(lh,splitWords(col).filter(unit=>unit.trim()).length*lh));
				b.height=Math.max(0,...b.columnHeights);
				b.flowWidth=b.lines.length*b.columnWidth;
			}else{
				b.columnWidth=Math.max(1,Math.round(b.flowWidth??lineH*0.5));
				b.flowWidth=b.columnWidth;
				b.columnHeights=[b.height];
				b.lines=[''];
			}
		}
	}
	// 4. 分页：超出画布上限时优先分页，auto 模式的单页上限取设备能力与规格的较小值
	const limit=surfaceLimit(surface);
	const widthLimit=fitWidth(options.width,options.ratio==='auto'?'9:16':options.ratio,limit);
	const pages=paginate(blocks,{
		width:DESIGN_WIDTH,ratio:options.ratio,height:0,
		minHeight:Math.max(theme.minHeight,clamp(config.shareMin??320,200,6000)),
		maxSide:Math.floor(limit.side*DESIGN_WIDTH/widthLimit),
		maxArea:Math.floor(limit.area*(DESIGN_WIDTH/widthLimit)**2),
		margin:options.margin,header:options.clean?0:theme.header,footer:options.clean?0:theme.footer,
		separate:options.separate,gap:theme.blockGap,entryGap:theme.entryGap,
		shortPlacement:theme.shortPlacement,vertical,
	});
	const decorations=options.clean?[]:theme.decorations.filter(d=>d!=='none');
	return {
		pages,theme,options,seed,texture,decorations,
		header:!options.clean&&pages.some(p=>!!p.headerBlock),
		footer:!options.clean&&(!!snapshot.signature||!!options.seal||pages.length>1),
		seal:options.clean?'':options.seal,
		signature:options.clean?'':snapshot.signature,
		vertical,scale:widthLimit/DESIGN_WIDTH,width:widthLimit,limit,backgroundImage,
	};
}

/** 绘制一页。ctx 已按 scale 设置变换，坐标仍为设计像素。 */
export function drawPage(ctx:CanvasRenderingContext2D,plan:Plan,page:Page<PlanBlock>,surface:Surface,scale:number){
	const {theme,options,texture}=plan;
	const paper=paletteOf(options.theme,options.palette).paper||theme.paper;
	const ink=theme.ink;
	const lineHLocal=Math.round(options.fontSize*options.lineHeight);
	ctx.save();
	// 背景开关同时控制纸张、纸纹和库内背景；关闭时保留透明画布。
	if(options.background){
		// 先铺满整页底色：纸片倾斜后四角仍然完整，不会露出透明。
		ctx.fillStyle=paper;
		ctx.fillRect(0,0,page.width,page.height);
	}
	// 纸片整体倾斜不超过 1°，围绕页中心旋转，之后的绘制都在倾斜坐标系内
	if(theme.tilt>0&&!plan.vertical){
		ctx.translate(page.width/2,page.height/2);
		ctx.rotate(theme.tilt*Math.PI/180);
		ctx.translate(-page.width/2,-page.height/2);
	}
	if(options.background&&texture.kind!=='none')drawTexture(ctx,page.width,page.height,texture,plan.seed,paper,ink,surface);
	if(options.background&&plan.backgroundImage){
		const {image,width,height}=plan.backgroundImage;
		const cover=Math.max(page.width/width,page.height/height);
		const w=width*cover,h=height*cover;
		ctx.save();
		ctx.globalAlpha=0.25;
		ctx.drawImage(image,(page.width-w)/2,(page.height-h)/2,w,h);
		ctx.restore();
	}
	for(const d of plan.decorations)drawDecoration(ctx,d,page,plan,paper,ink,'under');
	for(const it of page.items){
		const b=it.block;
		if(b.kind==='rule'||b.kind==='separator'){
			ctx.fillStyle=overHex(paper,ink,0.14);
			ctx.fillRect(it.x,it.y,page.width-options.margin*2,1);
			continue;
		}
		if(b.kind==='image'){
			const width=page.width-options.margin*2-b.indent*24;
			if(b.decoded&&b.image){
				// 等比缩进可用区，圆角由主题决定
				const h=Math.round(width*(b.aspect??0));
				ctx.drawImage(b.image,it.x,it.y,width,h);
				if(b.text){
					ctx.fillStyle=theme.muted;
					ctx.font=fontSpec(options.fontSize*0.6,400,theme.fonts);
					ctx.textBaseline='top';
					ctx.fillText(b.text,it.x,it.y+h+Math.round(lineHLocal*0.15));
				}
			}else{
				// 解码失败：显示可读替代文字并提示，不留空白框
				ctx.fillStyle=overHex(paper,ink,0.06);
				ctx.fillRect(it.x,it.y,width,lineHLocal);
				ctx.fillStyle=theme.muted;
				ctx.font=fontSpec(options.fontSize*0.7,400,theme.fonts);
				ctx.textBaseline='top';
				const alt=b.text||tr('图片不可用','Image unavailable');
				ctx.fillText(alt,it.x+12,it.y+Math.round(lineHLocal*0.2));
			}
			continue;
		}
		ctx.fillStyle=b.fill||ink;
		ctx.font=b.font;
		ctx.textBaseline='top';
		const lh=b.lineHeight||Math.round(options.fontSize*options.lineHeight);
		if(plan.vertical){
			// 竖排：lines 是自右向左的列，每列自上而下。
			// CJK 逐字正立；拉丁与数字按组作为一个单元直立，不拆成单字母。
			const colW=Math.round(options.fontSize*1.15);
			const gsize=Math.round(options.fontSize*0.82);
			b.lines.forEach((col,ci)=>{
				const x=it.x-colW*(ci+1);
				let y=it.y;
				for(const unit of splitWords(col)){
					if(!unit.trim())continue;
					if(isVerticalGroup(unit)){
						// 组整体直立，水平居中于列
						ctx.font=fontSpec(gsize,400,theme.mono);
						const gw=ctx.measureText(unit).width||graphemes(unit).length*gsize*0.6;
						ctx.fillText(unit,x+Math.round((colW-gw)/2),y+Math.round((lh-gsize)*0.5));
						ctx.font=b.font;
					}else ctx.fillText(unit,x,y);
					y+=lh;
				}
			});
			continue;
		}
		// 引用、代码与列表保留结构，同时让六套主题不只是换一套底色。
		if(b.kind==='quote'){
			ctx.fillStyle=overHex(paper,theme.accent,0.72);
			ctx.fillRect(it.x-22,it.y,4,b.height);
			ctx.fillStyle=b.fill||ink;
		}
		if(b.kind==='code'){
			ctx.fillStyle=overHex(paper,ink,theme.dark?0.16:0.055);
			ctx.fillRect(it.x-18,it.y-12,page.width-options.margin*2+36,b.height+24);
			ctx.fillStyle=b.fill||ink;
		}
		b.lines.forEach((line,i)=>{
			const y=it.y+i*lh;
			let x=it.x+b.indent*24;
			if(b.kind==='list'){
				ctx.fillStyle=theme.accent;
				ctx.fillRect(x-22,y+Math.round(options.fontSize*0.42),7,7);
				ctx.fillStyle=b.fill||ink;
			}
			if(page.short&&theme.centerShort&&(b.kind==='paragraph'||b.kind==='quote'||b.kind==='title')){
				const measured=ctx.measureText(line).width+options.spacing*Math.max(0,graphemes(line).length-1);
				x=it.x+Math.round((page.width-options.margin*2-b.indent*24-measured)/2);
			}
			ctx.fillText(line,x,y);
			// 便签横线纸：每条正文行的基线下方画一条横线，随文字移动
			if(options.background&&options.paper==='ruled'&&(b.kind==='paragraph'||b.kind==='list'||b.kind==='title')){
				ctx.save();
				ctx.strokeStyle=overHex(paper,ink,0.16);
				ctx.lineWidth=1;
				ctx.beginPath();
				ctx.moveTo(it.x,Math.round(y+lh*0.92)+.5);
				ctx.lineTo(page.width-options.margin,Math.round(y+lh*0.92)+.5);
				ctx.stroke();
				ctx.restore();
			}
		});
	}
	for(const d of plan.decorations)drawDecoration(ctx,d,page,plan,paper,ink,'over');
	if(plan.header)drawHeader(ctx,plan,page);
	if(plan.footer)drawFooter(ctx,plan,page);
	ctx.restore();
}

/** 竖排中作为整体直立的单元：拉丁词、数字、日期与时间（含 - : . / 连接符）。 */
function isVerticalGroup(unit:string){
	if(!unit||unit.trim().length===0)return false;
	return graphemes(unit).every(ch=>VERTICAL_GROUP_CHARS.includes(ch));
}
const VERTICAL_GROUP_CHARS='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:./';

/** 材质平铺单元的边长（设计像素）。取 96 可被 24/28/32 整除，避免接缝。 */
const TILE=96;

/** 在离屏 tile 上逐像素写入噪点，再用 createPattern 平铺；一次绘制代替数十万次 fillRect。 */
function grainTile(surface:Surface,t:Texture,seed:number,paper:string,ink:string):CanvasImageSource|null{
	const tile=surface.create(TILE,TILE);
	const ctx=tile.getContext('2d');
	if(!ctx)return null;
	const image=ctx.createImageData(TILE,TILE);
	const [pr,pg,pb]=hexRgb(paper);
	const [ir,ig,ib]=hexRgb(ink);
	const s=t.strength;
	for(let y=0;y<TILE;y++){
		for(let x=0;x<TILE;x++){
			const n=noise2(x,y,seed);
			// 以纸色为底，向墨色或白色轻微偏移，偏移量随强度变化
			const [r,g,b]=n>0.5?[ir,ig,ib]:[255,255,255];
			const a=n>0.5?(n-.5)*0.22*s:(0.5-n)*0.18*s;
			const i=(y*TILE+x)*4;
			image.data[i]=Math.round(pr+(r-pr)*a);
			image.data[i+1]=Math.round(pg+(g-pg)*a);
			image.data[i+2]=Math.round(pb+(b-pb)*a);
			image.data[i+3]=255;
		}
	}
	ctx.putImageData(image,0,0);
	return tile as unknown as CanvasImageSource;
}

function hexRgb(hex:string):[number,number,number]{
	const h=hex.startsWith('#')?hex.slice(1):hex;
	const n=parseInt(h.length===3?h[0]+h[0]+h[1]+h[1]+h[2]+h[2]:h,16);
	return [(n>>16)&255,(n>>8)&255,n&255];
}

function drawTexture(ctx:CanvasRenderingContext2D,w:number,h:number,t:Texture,seed:number,paper:string,ink:string,surface:Surface){
	const s=t.strength;
	if(t.kind==='grid'){
		ctx.strokeStyle=overHex(paper,ink,0.09*s);
		ctx.lineWidth=1;
		const step=24;
		ctx.beginPath();
		for(let x=0;x<=w;x+=step){ctx.moveTo(x+.5,0);ctx.lineTo(x+.5,h);}
		for(let y=0;y<=h;y+=step){ctx.moveTo(0,y+.5);ctx.lineTo(w,y+.5);}
		ctx.stroke();
		return;
	}
	if(t.kind==='fibre'){
		ctx.strokeStyle=overHex(paper,ink,0.07*s);
		ctx.lineWidth=0.8;
		for(let i=0;i<Math.round(140*s);i++){
			const x=noise2(i,1,seed)*w,y=noise2(i,2,seed)*h,len=40+noise2(i,3,seed)*160;
			ctx.beginPath();ctx.moveTo(x,y);
			ctx.quadraticCurveTo(x+len/2,y+(noise2(i,4,seed)-.5)*30,x+len,y+(noise2(i,5,seed)-.5)*20);
			ctx.stroke();
		}
		return;
	}
	if(t.kind==='glow'){
		const g=ctx.createRadialGradient(w*.75,h*.2,0,w*.75,h*.2,Math.max(w,h)*.8);
		g.addColorStop(0,overHex(paper,'#f1e9d9',0.10*s));
		g.addColorStop(1,overHex(paper,'#f1e9d9',0));
		ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
		return;
	}
	if(t.kind==='dot'){
		// 点阵也用 tile 平铺，保持与基线对齐的规则间距
		const tile=surface.create(TILE,TILE);
		const tctx=tile.getContext('2d');
		if(tctx){
			tctx.fillStyle=overHex(paper,ink,0.08*s);
			for(let y=0;y<TILE;y+=24)for(let x=0;x<TILE;x+=24)tctx.fillRect(x,y,2,2);
			const pattern=ctx.createPattern(tile as unknown as CanvasImageSource,'repeat');
			if(pattern){
				ctx.fillStyle=pattern;
				ctx.fillRect(0,0,w,h);
			}
		}
		return;
	}
	// grain：离屏 tile 逐像素生成后平铺
	const tile=grainTile(surface,t,seed,paper,ink);
	if(!tile)return;
	const pattern=ctx.createPattern(tile,'repeat');
	if(!pattern)return;
	ctx.fillStyle=pattern;
	ctx.fillRect(0,0,w,h);
}

type Layer='under'|'over';

function drawDecoration(ctx:CanvasRenderingContext2D,d:string,page:Page<PlanBlock>,plan:Plan,paper:string,ink:string,layer:Layer){
	const {options,theme}=plan;
	const m=options.margin;
	const under=layer==='under';
	switch(d){
		case 'tape':{
			if(!under)return;
			ctx.save();
			ctx.globalAlpha=0.55;
			ctx.fillStyle=overHex(paper,'#ffffff',0.35);
			ctx.translate(page.width/2,Math.round(m*0.3));
			ctx.rotate(-0.012);
			ctx.fillRect(-110,-16,220,32);
			ctx.restore();
			return;
		}
		case 'shadow':{
			if(under)return;
			const g=ctx.createLinearGradient(0,page.height-m*0.6,0,page.height);
			g.addColorStop(0,overHex(paper,ink,0));
			g.addColorStop(1,theme.dark?overHex(paper,'#000000',0.35):overHex(paper,ink,0.12));
			ctx.fillStyle=g;ctx.fillRect(m*0.5,page.height-m*0.6,page.width-m,m*0.6);
			return;
		}
		case 'curl':{
			if(under)return;
			ctx.fillStyle=overHex(paper,ink,0.10);
			ctx.beginPath();ctx.moveTo(page.width-m*0.6,page.height);ctx.lineTo(page.width-m*0.25,page.height-m*0.35);ctx.lineTo(page.width-m*0.25,page.height);ctx.closePath();ctx.fill();
			return;
		}
		case 'seal':{
			if(under||!plan.seal)return;
			drawSeal(ctx,plan.seal,page.width-m-72,page.height-m-72,theme,paper);
			return;
		}
		case 'margin':{
			if(!under)return;
			ctx.strokeStyle=overHex(paper,theme.accent,0.35);
			ctx.lineWidth=1.5;
			ctx.beginPath();ctx.moveTo(m*0.55,m*0.6);ctx.lineTo(m*0.55,page.height-m*0.6);ctx.stroke();
			return;
		}
		case 'hairline':{
			if(!under)return;
			ctx.strokeStyle=overHex(paper,theme.accent,0.32);
			ctx.lineWidth=1;
			ctx.beginPath();
			ctx.moveTo(m,m+theme.header-18);ctx.lineTo(page.width-m,m+theme.header-18);
			ctx.moveTo(m,page.height-m-theme.footer+22);ctx.lineTo(page.width-m,page.height-m-theme.footer+22);
			ctx.stroke();
			return;
		}
		case 'band':{
			if(!under)return;
			const target=page.items.find(i=>i.block.kind==='title');
			if(!target)return;
			const b=target.block,lh=b.lineHeight??options.fontSize;
			ctx.font=b.font;
			ctx.fillStyle=paletteOf(options.theme,options.palette).band;
			b.lines.forEach((line,index)=>{
				const width=Math.min(page.width-m*2,ctx.measureText(line).width+options.spacing*Math.max(0,graphemes(line).length-1));
				ctx.fillRect(target.x-10,target.y+index*lh+lh*0.56,width+20,Math.max(18,options.fontSize*0.48));
			});
			return;
		}
		case 'rule':{
			if(!under)return;
			ctx.fillStyle=overHex(paper,theme.accent,0.68);
			ctx.fillRect(m,m+theme.header-16,64,3);
			return;
		}
		case 'glow':{
			if(!under)return;
			const g=ctx.createRadialGradient(page.width*.18,page.height*.82,0,page.width*.18,page.height*.82,page.width*.6);
			g.addColorStop(0,overHex(paper,theme.accent,0.055));
			g.addColorStop(1,overHex(paper,theme.accent,0));
			ctx.fillStyle=g;ctx.fillRect(0,0,page.width,page.height);
			return;
		}
		case 'number':{
			if(under)return;
			ctx.fillStyle=theme.muted;
			ctx.font=fontSpec(20,400,theme.mono);
			ctx.textBaseline='top';
			let n=0;
			if(page.headerBlock)ctx.fillText(String(++n).padStart(2,'0'),m*0.18,Math.round(m*0.45));
			for(const it of page.items){
				if(it.block.kind==='meta'){
					n++;
					ctx.fillText(String(n).padStart(2,'0'),m*0.18,it.y);
				}
			}
			return;
		}
		default:return;
	}
}

function drawSeal(ctx:CanvasRenderingContext2D,seal:string,x:number,y:number,theme:Theme,paper:string){
	const chars=graphemes(seal);
	const size=72;
	ctx.fillStyle=theme.accent;
	ctx.fillRect(x,y,size,size);
	ctx.fillStyle=paper;
	ctx.textAlign='center';
	ctx.textBaseline='middle';
	if(chars.length<=2){
		ctx.font=fontSpec(chars.length===1?40:26,700,theme.fonts);
		chars.forEach((c,i)=>ctx.fillText(c,x+size/2,y+size*(i+1)/(chars.length+1)));
	}else{
		ctx.font=fontSpec(22,700,theme.fonts);
		ctx.fillText(chars.slice(0,2).join(''),x+size/2,y+size*0.32);
		ctx.fillText(chars.slice(2).join(''),x+size/2,y+size*0.72);
	}
	ctx.textAlign='left';
	ctx.textBaseline='top';
}

function drawHeader(ctx:CanvasRenderingContext2D,plan:Plan,page:Page<PlanBlock>){
	const b=page.headerBlock;
	if(!b||!page.header)return;
	ctx.fillStyle=plan.theme.muted;
	ctx.font=b.font;
	ctx.textBaseline='top';
	// 午夜独白：时间置于页首居中；其他主题左对齐
	const center=plan.theme.id==='midnight';
	ctx.textAlign=center?'center':'left';
	ctx.fillText(b.text,center?page.width/2:page.margin,Math.round(page.margin*0.45));
	ctx.textAlign='left';
}

function drawFooter(ctx:CanvasRenderingContext2D,plan:Plan,page:Page<PlanBlock>){
	if(!page.footer)return;
	const {options,theme}=plan;
	const y=page.height-Math.round(options.margin*0.6);
	ctx.font=fontSpec(options.fontSize*0.6,400,theme.fonts);
	ctx.fillStyle=theme.muted;
	ctx.textBaseline='top';
	if(plan.signature)ctx.fillText('— '+plan.signature,options.margin,y);
	if(page.total>1){
		ctx.textAlign='right';
		ctx.fillText(`${page.index+1} / ${page.total}`,page.width-options.margin,y);
		ctx.textAlign='left';
	}
}

/**
 * 渲染所有页为 PNG Blob，按阅读顺序返回。
 * @param rows 屏幕结果顺序的记录
 * @param config 插件设置（签名、最小高度等）
 * @param options 分享选项；width 控制预览分辨率，坐标与字号等比放大
 * @param app 用于解析库内图片；可为 null
 */
export async function renderPages(rows:Entry[],config:MemoSettings,options:ShareOptions,app:App,surface?:Surface):Promise<Blob[]>{
	if(!rows.length)return [];
	const s=surface??(typeof activeDocument!=='undefined'?browserSurface(activeDocument):EMPTY);
	const plan=await buildPlan(rows,config,options,app,s);
	const scale=plan.scale;
	const blobs:Blob[]=[];
	for(const page of plan.pages){
		const height=Math.round(page.height*scale);
		const width=Math.round(page.width*scale);
		// 最后一道防线：分页已按上限估算，若仍超限则明确提示，不生成损坏的图
		if(!canvasFits(width,height,plan.limit))throw new Error(tr('图片超出设备画布上限，请减小字号、切换比例或改用 1080px 重试','Image exceeds the device canvas limit. Reduce the font size, change the ratio or retry at 1080px.'));
		const canvas=s.create(width,height);
		const ctx=canvas.getContext('2d');
		if(!ctx)throw UNAVAILABLE();
		ctx.setTransform(scale,0,0,scale,0,0);
		drawPage(ctx,plan,page,s,scale);
		const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
		if(!blob)throw new Error(tr('导出失败','Export failed'));
		blobs.push(blob);
	}
	return blobs;
}
