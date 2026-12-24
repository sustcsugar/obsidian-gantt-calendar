import type { MemoSettings } from '../model';

/** 分享主题标识。顺序即选择器中的展示顺序。 */
export const themeIds=['sticky','study','graphite','editorial','midnight','minimal'] as const;
export type ThemeId=typeof themeIds[number];

/** 固定比例，auto 表示高度随内容伸展。 */
export const ratioIds=['auto','1:1','3:4','4:5','9:16'] as const;
export type RatioId=typeof ratioIds[number];

export interface ShareOptions {
  theme:ThemeId;
  ratio:RatioId;
  /** 预览分辨率：输出画布的逻辑宽度，坐标与字号等比放大。 */
  width:number;
  font:string;
  fontSize:number;
  lineHeight:number;
  /** 字距，逻辑像素。 */
  spacing:number;
  margin:number;
  /** 纸纹强度 0～100，0 时完全关闭。 */
  texture:number;
  date:boolean;
  time:boolean;
  tags:boolean;
  signature:boolean;
  /** 印章印文，1～4 字，空串关闭。 */
  seal:string;
  clean:boolean;
  /** true 时每条记录另起一页，false 时顺序串联。 */
  separate:boolean;
  vertical:boolean;
  title:string;
  palette:string;
  /** 库内背景图片路径，空串使用主题纸张。 */
  paper:string;
  background:boolean;
}

export const shareRatioHeights:Record<Exclude<RatioId,'auto'>,number>={'1:1':1080,'3:4':1440,'4:5':1350,'9:16':1920};

export const defaultShareOptions:ShareOptions={
  theme:'sticky',ratio:'auto',width:1080,font:'',fontSize:44,lineHeight:1.65,spacing:0,margin:96,texture:60,
  date:true,time:true,tags:true,signature:true,seal:'',clean:false,separate:false,vertical:false,
  title:'',palette:'',paper:'',background:true,
};

/** 首次打开工作室的默认值：晨光便签、自适应、1080px，沿用已配置的时间显示、签名与背景偏好。 */
export function defaultOptions(config:MemoSettings):ShareOptions{
  return {
    ...defaultShareOptions,
    date:config.showDate,
    time:config.showTime,
    signature:!!config.signature,
    background:!config.shareBackground,
    paper:'',
  };
}

/** 主题专属样式。切换主题时用这组值重置排版，保留内容、比例、输出方式和清晰度。 */
export function themeDefaults(theme:ThemeId):Partial<ShareOptions>{
  switch(theme){
    case 'sticky':return {fontSize:44,lineHeight:1.65,spacing:0,margin:96,texture:60,font:'',vertical:false,palette:'',seal:''};
    case 'study':return {fontSize:54,lineHeight:1.9,spacing:2,margin:120,texture:45,font:'',vertical:false,palette:'',seal:''};
    case 'graphite':return {fontSize:40,lineHeight:1.65,spacing:0,margin:88,texture:35,font:'',vertical:false,palette:'',seal:''};
    case 'editorial':return {fontSize:42,lineHeight:1.6,spacing:0,margin:80,texture:20,font:'',vertical:false,palette:'cream',seal:''};
    case 'midnight':return {fontSize:46,lineHeight:1.8,spacing:1,margin:112,texture:30,font:'',vertical:false,palette:'',seal:''};
    case 'minimal':return {fontSize:48,lineHeight:1.75,spacing:0,margin:132,texture:0,font:'',vertical:false,palette:'',seal:''};
  }
}

/** 把任意来源的旧值夹紧到合法范围，非法枚举回退默认。用于重新打开时校验旧偏好。 */
export function normalizeOptions(raw:Partial<ShareOptions>|null|undefined,base?:ShareOptions):ShareOptions{
  const out:ShareOptions={...(base??defaultShareOptions)};
  if(!raw)return out;
  if(raw.theme!==undefined&&themeIds.includes(raw.theme))out.theme=raw.theme;
  if(raw.ratio!==undefined&&ratioIds.includes(raw.ratio))out.ratio=raw.ratio;
  if(Number.isFinite(raw.width))out.width=clamp(Math.round(raw.width as number),540,2160);
  if(typeof raw.font==='string')out.font=raw.font;
  if(Number.isFinite(raw.fontSize))out.fontSize=clamp(raw.fontSize as number,28,72);
  if(Number.isFinite(raw.lineHeight))out.lineHeight=clamp(raw.lineHeight as number,1.25,2.2);
  if(Number.isFinite(raw.spacing))out.spacing=clamp(raw.spacing as number,0,8);
  if(Number.isFinite(raw.margin))out.margin=clamp(raw.margin as number,48,160);
  if(Number.isFinite(raw.texture))out.texture=clamp(raw.texture as number,0,100);
  for(const key of ['date','time','tags','signature','clean','separate','vertical','background'] as const){
    if(typeof raw[key]==='boolean')out[key]=raw[key];
  }
  if(typeof raw.title==='string')out.title=raw.title;
  if(typeof raw.palette==='string')out.palette=raw.palette;
  if(typeof raw.paper==='string')out.paper=raw.paper;
  if(typeof raw.seal==='string')out.seal=Array.from(raw.seal).slice(0,4).join('');
  return out;
}

export function clamp(value:number,min:number,max:number){
  return Math.min(max,Math.max(min,value));
}

/** 设计宽度。所有排版坐标以此为基准，输出时按 width 等比放大。 */
export const DESIGN_WIDTH=1080;
/** 单张画布边长与面积上限，实际取设备能力与此限制的较小值。 */
export const CANVAS_LIMIT={side:8192,area:16000000};
