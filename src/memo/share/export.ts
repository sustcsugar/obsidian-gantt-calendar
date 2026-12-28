import type { App } from 'obsidian';
import type { Entry, MemoSettings } from '../model';
import { tr } from '../model';
import { CANVAS_LIMIT, DESIGN_WIDTH, clamp, defaultOptions, normalizeOptions, type ShareOptions } from './types';

/**
 * 逐页渲染签名，对齐 renderer.ts 的 renderPages(rows, config, options, app)。
 * 与渲染器解耦，便于测试注入。
 */
export type PageRenderer=(entries:Entry[],config:MemoSettings,options:ShareOptions,app:App)=>Promise<Blob[]>;
export interface PageFile { name:string; blob:Blob }
export interface RenderAllResult { pages:PageFile[]; failedPage?:number; reason?:string }
export interface Capabilities { clipboard:boolean; share:boolean; multiple:boolean }
export type ExportOutcome={ok:true}|{ok:false;reason:'clipboard'|'cancelled'|'unsupported'|'failed';detail?:string};

/** 工作室偏好只存显示相关字段，不存正文、图片、临时标题与系统路径。 */
export const STUDIO_PREFERENCE_KEY='gantt-calendar:memo:share-studio:v1';
const PREFERENCE_FIELDS=['theme','ratio','width','font','fontSize','lineHeight','spacing','margin','texture','date','time','tags','signature','seal','clean','separate','vertical','palette','background'] as const;
export type Storage=Pick<App,'loadLocalStorage'|'saveLocalStorage'>;

/** 文件名沿用 Memo-日期-时间；多页加页码，多条加记录序号。同分钟记录按快照顺序区分。 */
export function pageFileName(entry:Entry,shape:{count:number;pages:number;index:number;page:number}){
  const base='Memo-'+entry.day+'-'+entry.time.split(':').join('');
  const parts=[base];
  if(shape.count>1)parts.push(String(shape.index).padStart(2,'0'));
  if(shape.pages>1)parts.push('p'+String(shape.page).padStart(2,'0'));
  return parts.join('-')+'.png';
}

/** 旧版背景选择的两个维度。 */
export interface BackgroundState { clean:boolean; dark:boolean }
export interface ResolvedPaper { paper:string; missing?:string }

/**
 * 旧版 share.ts 的背景选择：dark ? (clean ? cleanDarkBg : darkBg) : (clean ? cleanLightBg : lightBg)。
 * 精确复刻 2×2 矩阵；未启用库内背景时不带出任何路径。
 */
export function legacyBackground(config:MemoSettings,{clean,dark}:BackgroundState):string{
  if(!config.shareBackground)return '';
  const family=dark?config.darkBg:config.lightBg;
  const cleanSlot=dark?config.cleanDarkBg:config.cleanLightBg;
  // 简洁槽位缺图时退回同明暗的普通背景，而不是整张丢掉背景。
  return (clean?cleanSlot:'')||family||'';
}

/** 当前宿主是否为深色主题。 */
export function hostIsDark(doc:Document|undefined=activeDocument):boolean{
  return !!doc&&doc.body.classList.contains('theme-dark');
}

/**
 * 旧配置进入工作室：沿用时间显示、签名与背景偏好。启用库内背景时显示原背景，可切回主题纸张。
 */
export function legacyOptions(config:MemoSettings,doc?:Document):ShareOptions{
  const paper=legacyBackground(config,{clean:false,dark:hostIsDark(doc)});
  return {
    ...defaultOptions(config),
    // background 控制是否绘制纸张或背景图，默认开启；paper 有值时用库内原图，否则用主题纸张。
    // 只有用户在工作室主动关闭背景才为 false，避免输出透明图。
    paper,
    background:true,
  };
}

/** 自动旧背景按当前普通/简洁与明暗状态解析；缺图时回退主题纸张并报告原路径。 */
export function resolveLegacyPaper(config:MemoSettings,state:BackgroundState,
  resolve:(path:string)=>string=()=>''):ResolvedPaper{
  const next=legacyBackground(config,state);
  if(!next)return {paper:''};
  return resolve(next)?{paper:next}:{paper:'',missing:next};
}

/**
 * 在简洁开关或宿主明暗变化时重新解析旧背景。
 * 只有当前 paper 仍等于旧设置派生出的值时才重新计算；用户改过的背景（包括主动清空）一律保留。
 */
export function resolvePaper(options:ShareOptions,config:MemoSettings,state:BackgroundState,
  resolve:(path:string)=>string=()=>''):ResolvedPaper{
  const clean=state.clean??options.clean;
  // 当前值是四个槽位之一，说明它仍由旧设置派生，可以随状态更新；否则是用户覆盖。
  // 空槽位不是派生图片路径：paper='' 也可能是用户主动选择主题纸张。
  const derived=[config.lightBg,config.darkBg,config.cleanLightBg,config.cleanDarkBg].filter(Boolean);
  const userSet=options.background===false||!derived.includes(options.paper);
  if(userSet)return {paper:options.paper};
  return resolveLegacyPaper(config,{clean,dark:state.dark},resolve);
}

/** 成功输出后只记住主题和显示偏好。 */
export function rememberOptions(storage:Storage,options:ShareOptions){
  const data:Partial<ShareOptions>={};
  for(const key of PREFERENCE_FIELDS){
    const value=options[key];
    if(typeof value==='string'||typeof value==='number'||typeof value==='boolean'){
      (data as Record<string,unknown>)[key]=value;
    }
  }
  try{storage.saveLocalStorage(STUDIO_PREFERENCE_KEY,data);}catch{ /* 本地存储不可用不影响输出 */ }
}

/** 再次打开时按有效范围校验旧值。设置尚未就绪时退回内置默认，不让工作室崩溃。 */
export function recallOptions(storage:Storage,config?:MemoSettings):ShareOptions{
  const base=config?legacyOptions(config):normalizeOptions(null);
  let raw:unknown=null;
  try{raw=storage.loadLocalStorage(STUDIO_PREFERENCE_KEY);}catch{ /* 忽略 */ }
  // 旧值只接受纯对象；normalizeOptions 逐字段校验类型与范围，非法枚举回退默认。
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return base;
  return normalizeOptions(raw,base);
}

/** 设备能力：PNG 剪贴板、文件分享、多文件分享。 */
export function detectCapabilities(nav:Pick<Navigator,'clipboard'|'canShare'|'share'>=navigator):Capabilities{
  const clipboard=!!nav.clipboard&&typeof nav.clipboard.write==='function'&&typeof ClipboardItem!=='undefined';
  const share=typeof nav.canShare==='function'&&typeof nav.share==='function';
  let multiple=false;
  if(share&&typeof nav.canShare==='function'){
    try{
      const probe=new File([new Blob([''],{type:'image/png'})],'a.png',{type:'image/png'});
      multiple=!!nav.canShare({files:[probe,probe]});
    }catch{multiple=false;}
  }
  return {clipboard,share,multiple};
}

/** 预览分辩率与设备上限：超过画布限制时优先分页，而不是拒绝。 */
export function previewWidth(options:ShareOptions){
  return Math.min(options.width,DESIGN_WIDTH,Math.floor(Math.sqrt(CANVAS_LIMIT.area*DESIGN_WIDTH/(DESIGN_WIDTH+720))));
}

/** 逐页生成。失败时抛出带 detail 的错误，指明第 N 页并保留已生成页，可从失败页重试。 */
export async function renderAll(count:number,render:(page:number)=>Promise<Blob>,resume?:{from:number;done:PageFile[]}):Promise<RenderAllResult>{
  const pages:PageFile[]=[...(resume?.done??[])];
  for(let page=resume?.from??0;page<count;page++){
    let blob:Blob;
    try{blob=await render(page);}
    catch(error){
      const detail:RenderAllResult={pages,failedPage:page,reason:error instanceof Error?error.message:String(error)};
      throw Object.assign(error instanceof Error?error:new Error(String(error)),{detail});
    }
    pages.push({name:'',blob});
  }
  return {pages};
}

/** 复制当前页。剪贴板被拒绝或不可用时返回 clipboard，由界面保留下载。 */
export async function copyImage(blob:Blob,caps:Capabilities=detectCapabilities()):Promise<ExportOutcome>{
  if(!caps.clipboard)return {ok:false,reason:'clipboard'};
  try{
    await navigator.clipboard.write([new ClipboardItem({['image/png']:blob})]);
    return {ok:true};
  }catch{return {ok:false,reason:'clipboard'};}
}

/** 保存：逐文件触发下载。对象 URL 在下载接管前保持有效，之后延迟释放。 */
export async function saveFiles(files:PageFile[],doc:Document=activeDocument):Promise<ExportOutcome>{
  if(!files.length)return {ok:false,reason:'failed',detail:tr('没有可保存的页面','No pages to save')};
  const urls:string[]=[];
  try{
    for(const file of files){
      const url=URL.createObjectURL(file.blob);urls.push(url);
      const link=(doc.defaultView ?? window).createEl('a');
      link.href=url;link.download=file.name;
      doc.body.appendChild(link);
      link.click();
      link.remove();
    }
    return {ok:true};
  }catch(error){return {ok:false,reason:'failed',detail:error instanceof Error?error.message:String(error)};}
  finally{
    const win=doc.defaultView??window;
    win.setTimeout(()=>urls.forEach(url=>URL.revokeObjectURL(url)),30000);
  }
}

/** 系统分享。先检验文件能力；取消视为返回预览，不自动下载。 */
export async function shareFiles(files:PageFile[],caps:Capabilities=detectCapabilities()):Promise<ExportOutcome>{
  if(!files.length)return {ok:false,reason:'failed',detail:tr('没有可分享的页面','No pages to share')};
  if(!caps.share)return {ok:false,reason:'unsupported'};
  const payload=files.map(f=>new File([f.blob],f.name,{type:'image/png'}));
  if(!navigator.canShare?.({files:payload}))return {ok:false,reason:'unsupported'};
  if(payload.length>1&&!caps.multiple)return {ok:false,reason:'unsupported'};
  try{
    await navigator.share({files:payload});
    return {ok:true};
  }catch(error){
    // 取消分享视为返回预览，是正常路径，不附带错误细节，也不触发第二次输出。
    if(error instanceof DOMException&&error.name==='AbortError')return {ok:false,reason:'cancelled'};
    return {ok:false,reason:'failed',detail:error instanceof Error?error.message:String(error)};
  }
}

/** 把工作室选项夹紧到合法范围，避免滑杆拖动过程中的中间值进入渲染。 */
export function sanitizeOptions(options:ShareOptions):ShareOptions{
  return normalizeOptions(options);
}

export { clamp, defaultOptions };
