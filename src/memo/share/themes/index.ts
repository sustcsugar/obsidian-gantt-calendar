import type { ThemeId } from '../types';

/**
 * 六套分享主题的声明。每个主题独立声明纸张、墨色、强调色、字体链、材质与装饰，
 * 以及正文安全区、页眉页脚与特殊排版规则。输出色板与 Obsidian 明暗无关。
 * 所有尺寸按 1080px 设计宽度计算。
 */

export type Decoration='none'|'tape'|'shadow'|'curl'|'seal'|'grid'|'margin'|'number'|'band'|'glow'|'hairline'|'rule';

export interface Palette {
	id:string;
	paper:string;
	accent:string;
	/** 强调色带（画报局部高亮）。 */
	band:string;
}

export interface Theme {
	id:ThemeId;
	name:string;
	paper:string;
	ink:string;
	accent:string;
	/** 半透明墨色，用于次级信息。 */
	muted:string;
	/** 画报的四色方案；其他主题为空数组。 */
	palettes:Palette[];
	/** 字体链，缺字按顺序降级后重新测量。首个为首选，后续为回退。 */
	fonts:string[];
	/** 等宽字体链，用于代码与日期。 */
	mono:string[];
	decorations:Decoration[];
	/** 材质种类候选，由 textureOf 归一。 */
	textures:string[];
	/** 主题声明的排版默认。 */
	style:{fontSize:number;lineHeight:number;margin:number;spacing:number;texture:number};
	/** 页眉高度（时间/日期区）。 */
	header:number;
	/** 页脚高度（署名/印章/页码区）。 */
	footer:number;
	/** 纸片倾斜角度（度），不超过 1。 */
	tilt:number;
	/** 默认竖排。 */
	verticalDefault:boolean;
	/** 短句光学居中，长文左对齐。 */
	centerShort:boolean;
	/** 单条短文的剩余空间分配位置；每套构图独立。 */
	shortPlacement:number;
	/** 自适应比例的构图最小高度，避免短句挤在狭窄纸条上。 */
	minHeight:number;
	/** 标题相对正文的字号比例；画报默认 42 × 76/42 = 76px。 */
	titleScale:number;
	/** 块间距与记录间距，避免六套主题共用同一种节奏。 */
	blockGap:number;
	entryGap:number;
	/** 暗底主题，页码与装饰用浅色。 */
	dark:boolean;
	/** 正文与纸面的最小对比度，由测试校验。 */
	contrast:number;
}

const SERIF_CN='"Noto Serif CJK SC","Source Han Serif SC","Songti SC","SimSun",serif';
const SANS_CN='"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",system-ui,sans-serif';
const HAND_CN='"Segoe Print","Bradley Hand","PingFang SC","Microsoft YaHei",cursive';
const MONO='"JetBrains Mono","SFMono-Regular",Consolas,"Courier New",monospace';
/** 瘦金体本地候选。正式字体须附授权证据（Q1），未安装时回退到宋体/衬线并在样张标记为临时。 */
const SHOUJIN='"ShouJinTi","瘦金体","SL ShouJin","FZShouJinShu-S10S"';

export const themes:Theme[]=[
	{
		id:'sticky',name:'晨光便签',paper:'#fff4d2',ink:'#473728',accent:'#c8893a',muted:'#8a7a66',
		palettes:[],
		fonts:[HAND_CN],mono:[MONO],
		decorations:['tape','shadow','curl','rule'],
		textures:['paper'],style:{fontSize:44,lineHeight:1.65,margin:96,spacing:0,texture:60},
		header:72,footer:96,tilt:0.6,verticalDefault:false,centerShort:false,dark:false,contrast:4.5,
		shortPlacement:0.42,minHeight:640,titleScale:1.15,blockGap:28,entryGap:80,
	},
	{
		id:'study',name:'松烟书斋',paper:'#f5efde',ink:'#28251f',accent:'#a3382b',muted:'#6f675a',
		palettes:[],
		fonts:[SHOUJIN,SERIF_CN],mono:[MONO],
		decorations:['seal','hairline'],
		textures:['xuan'],style:{fontSize:54,lineHeight:1.9,margin:120,spacing:2,texture:45},
		header:80,footer:140,tilt:0,verticalDefault:true,centerShort:true,dark:false,contrast:4.5,
		shortPlacement:0.5,minHeight:760,titleScale:1.2,blockGap:34,entryGap:110,
	},
	{
		id:'graphite',name:'铅灰手稿',paper:'#dfdfda',ink:'#303334',accent:'#3b6ea5',muted:'#5d6162',
		palettes:[],
		fonts:[SANS_CN],mono:[MONO],
		decorations:['grid','margin','number'],
		textures:['engineering'],style:{fontSize:40,lineHeight:1.65,margin:88,spacing:0,texture:35},
		header:64,footer:72,tilt:0,verticalDefault:false,centerShort:false,dark:false,contrast:4.5,
		shortPlacement:0.18,minHeight:600,titleScale:1.25,blockGap:20,entryGap:64,
	},
	{
		id:'editorial',name:'社交画报',paper:'#fff7ea',ink:'#2f2a26',accent:'#e0533f',muted:'#7a6f66',
		palettes:[
			{id:'cream',paper:'#fff7ea',accent:'#e0533f',band:'#ffd9a8'},
			{id:'mint',paper:'#e6f4ec',accent:'#1f8a6a',band:'#bfe8d6'},
			{id:'peach',paper:'#ffe9e1',accent:'#d9534f',band:'#ffc9b8'},
			{id:'sky',paper:'#e3eefc',accent:'#2d6cdf',band:'#c3d9fb'},
		],
		fonts:[SANS_CN],mono:[MONO],
		decorations:['band','shadow'],
		textures:['poster'],style:{fontSize:42,lineHeight:1.6,margin:80,spacing:0,texture:20},
		header:120,footer:88,tilt:0,verticalDefault:false,centerShort:false,dark:false,contrast:4.5,
		shortPlacement:0.28,minHeight:1080,titleScale:76/42,blockGap:24,entryGap:88,
	},
	{
		id:'midnight',name:'午夜独白',paper:'#1c2029',ink:'#f1e9d9',accent:'#d9a86c',muted:'#a89f90',
		palettes:[],
		fonts:[SERIF_CN],mono:[MONO],
		decorations:['glow'],
		textures:['midnight'],style:{fontSize:46,lineHeight:1.8,margin:112,spacing:1,texture:30},
		header:96,footer:112,tilt:0,verticalDefault:false,centerShort:false,dark:true,contrast:4.5,
		shortPlacement:0.44,minHeight:760,titleScale:1.3,blockGap:32,entryGap:96,
	},
	{
		id:'minimal',name:'留白',paper:'#fcfbf8',ink:'#242421',accent:'#242421',muted:'#7d7c77',
		palettes:[],
		fonts:[SERIF_CN],mono:[MONO],
		decorations:['none'],
		textures:['plain'],style:{fontSize:48,lineHeight:1.75,margin:132,spacing:0,texture:0},
		header:72,footer:88,tilt:0,verticalDefault:false,centerShort:true,dark:false,contrast:4.5,
		shortPlacement:0.54,minHeight:720,titleScale:1.25,blockGap:30,entryGap:100,
	},
];

export function themeOf(id:ThemeId):Theme{
	return themes.find(t=>t.id===id)??themes[0];
}
export function paletteOf(id:ThemeId,palette:string):Palette{
	const t=themeOf(id);
	return t.palettes.find(p=>p.id===palette)??t.palettes[0]??{id:'default',paper:t.paper,accent:t.accent,band:t.paper};
}
