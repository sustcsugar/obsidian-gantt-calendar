import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type JSX } from 'react';
import type { App } from 'obsidian';
import { Modal } from '../../ui/components/Modal';
import { Button, TextInput } from '../../ui/components/Controls';
import { Icon } from '../../ui/components/Icon';
import { DropdownMenu, type MenuItemDef } from '../../ui/components/DropdownMenu';
import { isMobileWorkspace } from '../../ui/utils/platform';
import { notifyTask } from '../../ui/mobile/feedback';
import { ModalClasses } from '../../utils/bem';
import { tr, type Entry, type MemoSettings } from '../model';
import { localImage } from '../display';
import { themeDefaults, type RatioId, type ShareOptions, type ThemeId } from './types';
import { renderPages as renderPagesFromRenderer } from './renderer';
import { ThemePicker } from './ThemePicker';
import { Preview, type PreviewState } from './Preview';
import {
  copyImage, detectCapabilities, hostIsDark, pageFileName, recallOptions, rememberOptions, renderAll, resolveLegacyPaper, saveFiles, sanitizeOptions, shareFiles,
  type ExportOutcome, type PageFile, type PageRenderer, type Storage,
} from './export';

export type StudioState='loading'|'ready'|'exporting'|'failed';
type Tab='theme'|'layout'|'paper'|'content';
type Toggle='date'|'time'|'tags'|'signature';
type Range='fontSize'|'lineHeight'|'spacing'|'margin'|'texture';
interface Failure { message:string; page?:number; done:PageFile[] }

export interface StudioProps {
  entries:Entry[];
  config:MemoSettings;
  app:App;
  ownerDocument?:Document;
  /** 逐页渲染，默认接入 renderer.ts。测试可注入。 */
  renderPages?:PageRenderer;
  /** 选项变化时回调，供调用方观察；不持久化。 */
  onChange?:(options:ShareOptions)=>void;
  onClose:()=>void;
}

const RATIOS:[Exclude<RatioId,'auto'>,string][]=[['1:1','1:1'],['3:4','3:4'],['4:5','4:5'],['9:16','9:16']];
const WIDTHS:[string,string][]=[['1080','1080 px'],['2160','2160 px']];

/** 合并到下一帧执行；宿主或测试环境没有 rAF 时退回微任务，保证预览不会卡死。 */
const nextFrame=(win:Window,run:()=>void)=>{
  if(typeof win.requestAnimationFrame==='function')return win.requestAnimationFrame(run);
  return win.setTimeout(run,0);
};
const cancelFrame=(win:Window,handle:number|undefined)=>{
  if(handle===undefined)return;
  if(typeof win.cancelAnimationFrame==='function')win.cancelAnimationFrame(handle);
  else win.clearTimeout(handle);
};

/** 文件名沿用 Memo-日期-时间；多条加记录序号，多页加页码。 */
function fileNames(entries:Entry[],pages:number){
  return Array.from({length:pages},(_,index)=>{
    const entry=entries[Math.min(index,entries.length-1)]??entries[0];
    return pageFileName(entry,{count:entries.length,pages,index:Math.min(index,entries.length-1)+1,page:index+1});
  });
}

/**
 * 分享工作室：左侧预览、右侧参数、底部操作。
 * 宽窗左右分栏，窄窗上下堆叠并把主操作固定在底部安全区之上。
 */
export function Studio({entries,config,app,ownerDocument,renderPages:render=renderPagesFromRenderer,onChange,onClose}:StudioProps):JSX.Element{
  const PALETTES=[['cream',tr('奶油','Cream')],['mint',tr('薄荷','Mint')],['peach',tr('蜜桃','Peach')],['sky',tr('天空','Sky')]] as [string,string][];
  const TABS:[Tab,string][]=[['theme',tr('主题','Theme')],['layout',tr('版式','Layout')],['paper',tr('纸张','Paper')],['content',tr('内容','Content')]];
  const doc=ownerDocument??activeDocument;
  const mobile=isMobileWorkspace();
  // 本地存储适配：只暴露两个方法，避免把整个 app 对象带进闭包。
  const storage=useRef<Storage>({
    loadLocalStorage:key=>app.loadLocalStorage(key) as unknown,
    saveLocalStorage:(key,value)=>{app.saveLocalStorage(key,value);},
  });
  // 把库内路径解析为可加载的 URL；解析不到即视为缺图。复用 display.ts 的 localImage 规则。
  const resolveImage=useCallback((path:string)=>localImage(app,path),[app]);
  const [initial]=useState(()=>{
    const recalled=recallOptions(storage.current,config);
    const automatic=!!config.shareBackground;
    const next=automatic&&recalled.background
      ?resolveLegacyPaper(config,{clean:recalled.clean,dark:hostIsDark(doc)},resolveImage)
      :{paper:recalled.paper};
    return {options:sanitizeOptions({...recalled,paper:next.paper}),missing:next.missing,automatic};
  });
  const [options,setOptions]=useState<ShareOptions>(initial.options);
  const [tab,setTab]=useState<Tab>('theme');
  const [page,setPage]=useState(0);
  const [zoom,setZoom]=useState(1);
  const [state,setState]=useState<StudioState>('loading');
  const [failure,setFailure]=useState<Failure>();
  const [refresh,setRefresh]=useState(0);
  const [progress,setProgress]=useState('');
  const [caps]=useState(()=>detectCapabilities());
  const [urls,setUrls]=useState<string[]>([]);
  const [blobs,setBlobs]=useState<Blob[]>([]);
  // 预览序列号：滑动参数合并到下一帧，丢弃过期的异步结果。
  const sequence=useRef(0);
  const alive=useRef(true);
  const frame=useRef<number|undefined>(undefined);
  const onChangeRef=useRef(onChange);
  onChangeRef.current=onChange;
  const optionsRef=useRef(options);
  optionsRef.current=options;
  const renderRef=useRef(render);
  renderRef.current=render;

  const update=useCallback((patch:Partial<ShareOptions>)=>setOptions(prev=>sanitizeOptions({...prev,...patch})),[]);
  // 背景图缺失时提示原路径，让用户可以改回主题纸张或更换图片。
  const [missingBackground,setMissingBackground]=useState<string|undefined>(initial.missing);
  // 自动模式独立于 paper 的当前值：缺图回退成空串后，仍需能随明暗/简洁切换恢复。
  // 用户编辑路径（包括主动清空）后退出自动模式，不再被旧配置覆盖。
  const automaticBackground=useRef(initial.automatic);
  const resolveCurrentPaper=useCallback((current:ShareOptions,state:{clean:boolean;dark:boolean})=>{
    if(!automaticBackground.current||!current.background)return {paper:current.paper};
    return resolveLegacyPaper(config,state,resolveImage);
  },[config,resolveImage]);
  const chooseTheme=useCallback((theme:ThemeId)=>{
    // 切换主题重置主题专属样式，保留内容、比例、输出方式和清晰度。
    setOptions(prev=>sanitizeOptions({...prev,...themeDefaults(theme),theme,
      ratio:prev.ratio,width:prev.width,separate:prev.separate,clean:prev.clean,
      date:prev.date,time:prev.time,tags:prev.tags,signature:prev.signature,background:prev.background}));
  },[]);
  /** 切换简洁模式时，旧背景按 普通/简洁 重新选择；用户自己改过的背景不受影响。 */
  const toggleClean=useCallback(()=>{
    setOptions(prev=>{
      const clean=!prev.clean;
      const next=resolveCurrentPaper(prev,{clean,dark:hostIsDark(doc)});
      setMissingBackground(next.missing);
      return sanitizeOptions({...prev,clean,paper:next.paper});
    });
  },[doc,resolveCurrentPaper]);
  const toggleBackground=useCallback(()=>{
    setOptions(prev=>{
      const background=!prev.background;
      const next=resolveCurrentPaper({...prev,background},{clean:prev.clean,dark:hostIsDark(doc)});
      setMissingBackground(next.missing);
      return sanitizeOptions({...prev,background,paper:next.paper});
    });
  },[doc,resolveCurrentPaper]);
  /** 宿主明暗变化时重新选择旧背景的浅色或深色槽位。 */
  useEffect(()=>{
    if(!config.shareBackground)return;
    const body=doc.body;
    const sync=()=>setOptions(prev=>{
      const next=resolveCurrentPaper(prev,{clean:prev.clean,dark:hostIsDark(doc)});
      setMissingBackground(next.missing);
      return next.paper===prev.paper?prev:sanitizeOptions({...prev,paper:next.paper});
    });
    if(typeof MutationObserver==='undefined')return;
    const observer=new MutationObserver(sync);
    observer.observe(body,{attributes:true,attributeFilter:['class']});
    return ()=>observer.disconnect();
  },[config,doc,resolveCurrentPaper]);
  const reset=useCallback(()=>{
    const fresh=recallOptions({loadLocalStorage:()=>null,saveLocalStorage:()=>{}},config);
    automaticBackground.current=!!config.shareBackground;
    const next=resolveCurrentPaper(fresh,{clean:fresh.clean,dark:hostIsDark(doc)});
    setMissingBackground(next.missing);
    setOptions(sanitizeOptions({...fresh,paper:next.paper}));
    setZoom(1);setPage(0);
  },[config,doc,resolveCurrentPaper]);

  const swap=useCallback((fresh:Blob[])=>{
    const next=fresh.map(blob=>URL.createObjectURL(blob));
    setUrls(prev=>{prev.forEach(url=>URL.revokeObjectURL(url));return next;});
    setBlobs(fresh);
    setPage(p=>Math.min(p,Math.max(0,fresh.length-1)));
  },[]);

  // 实时预览：参数变化合并到下一帧，只绘制当前页所需内容；宽度参数控制预览分辩率。
  useEffect(()=>{
    alive.current=true;
    setState('loading');
    const run=++sequence.current;
    const win=doc.defaultView??window;
    cancelFrame(win,frame.current);
    frame.current=nextFrame(win,()=>{
      void (async()=>{
        try{
          const pages=await renderRef.current(entries,config,optionsRef.current,app);
          if(!alive.current||run!==sequence.current)return;
          swap(pages);setFailure(undefined);setState('ready');
        }catch(error){
          if(!alive.current||run!==sequence.current)return;
          setFailure({message:error instanceof Error?error.message:String(error),done:[]});setState('failed');
        }
      })();
    });
    onChangeRef.current?.(optionsRef.current);
    return ()=>{alive.current=false;cancelFrame(win,frame.current);};
    // 选项按对象身份参与依赖；滑动时合并到下一帧。refresh 让预览失败后可以原样重试。
  },[options,entries,config,app,swap,doc,refresh]);

  // 关闭或切换时释放对象 URL、画布及资源引用。
  useEffect(()=>{
    const list=urls;
    return ()=>{list.forEach(url=>URL.revokeObjectURL(url));};
  },[urls]);

  const busy=state==='exporting';
  const canExport=state==='ready'&&!!blobs.length;
  const names=useMemo(()=>fileNames(entries,blobs.length),[entries,blobs.length]);
  const current=Math.min(page,Math.max(0,blobs.length-1));
  const previewState:PreviewState=state==='loading'?'loading':state==='failed'?'failed':'ready';

  /** 向用户解释输出结果。saved 表示回退保存已经成功，文案据此说明实际去向。 */
  function report(outcome:ExportOutcome,saved=false){
    if(outcome.ok)return;
    if(outcome.reason==='clipboard')notifyTask(saved
      ?tr('剪贴板不可用，已改为保存图片','Clipboard unavailable. Saved as image instead.')
      :tr('剪贴板不可用，请保存图片','Clipboard unavailable. Save the image instead.'));
    else if(outcome.reason==='cancelled')notifyTask(tr('已取消分享，回到预览','Sharing cancelled. Back to preview.'));
    else if(outcome.reason==='unsupported')notifyTask(saved
      ?tr('此设备不支持系统分享，已改为保存图片','System sharing is unsupported here. Saved as image instead.')
      :tr('此设备不支持系统分享','System sharing is unsupported here'));
    else notifyTask(outcome.detail??tr('导出失败','Export failed'));
  }
  /** 一次点击对应一次输出。成功后只在本地记住主题和显示偏好。 */
  async function run(action:()=>Promise<ExportOutcome>,fallback?:()=>Promise<ExportOutcome>){
    if(busy)return;
    setState('exporting');setProgress('');
    let ok=false;
    try{
      const outcome=await action();
      if(outcome.ok)ok=true;
      // 取消分享视为返回预览，不触发回退下载，也不产生第二次输出。
      else if(fallback&&outcome.reason!=='cancelled'){
        const second=await fallback();
        ok=second.ok;
        report(ok?outcome:second,ok);
      }
      else report(outcome);
    }catch{
      // 页面级失败由 exportAll 抛出并附带失败页；这里统一落到 failed 状态供用户从失败页重试。
      if(alive.current)setState('failed');
      return;
    }finally{
      setProgress('');
    }
    // 只有本次输出真正成功才回到 ready 并记住偏好；失败时保留 failed 状态与错误信息。
    if(ok){if(alive.current)setState('ready');rememberOptions(storage.current,optionsRef.current);}
  }
  /** 逐页生成并显示进度。第 N 页失败抛出带 detail 的错误，保留已生成页，可从失败页重试，已成功页不重复。 */
  async function exportAll(from=0,done:PageFile[]=[]):Promise<ExportOutcome>{
    setProgress(tr('生成第 {page} 页…','Rendering page {page}…').split('{page}').join(String(from+1)));
    const result=await renderAll(blobs.length,async index=>{
      setProgress(tr('生成第 {page} 页…','Rendering page {page}…').split('{page}').join(String(index+1)));
      return (await renderRef.current(entries,config,optionsRef.current,app))[index];
    },{from,done}).catch(error=>{
      const detail=(error as {detail:{failedPage?:number;pages:PageFile[]}}).detail;
      if(detail&&alive.current)setFailure({message:error instanceof Error?error.message:String(error),page:detail.failedPage,done:detail.pages});
      throw error;
    });
    return saveFiles(result.pages.map((p,index)=>({name:names[index]??p.name,blob:p.blob})),doc);
  }
  const retryFromPage=()=>void run(()=>exportAll(failure?.page??0,failure?.done??[]));
  /** 预览失败时重新渲染预览；页面级失败时从失败页重试并保留已生成页。 */
  const retry=()=>{
    if(failure?.page!==undefined){retryFromPage();return;}
    setFailure(undefined);
    setRefresh(n=>n+1);
  };
  const exportNow=()=>void run(()=>exportAll());
  const copyNow=()=>void run(async()=>copyImage(blobs[current],caps),
    async()=>saveFiles([{name:names[current]??'Memo.png',blob:blobs[current]}],doc));
  // 回退直接交给保存动作，不要再次进入 run()：嵌套会被 busy 守卫拦下，导致不支持分享时什么都没发生。
  const shareNow=()=>void run(async()=>shareFiles(names.map((name,index)=>({name,blob:blobs[index]})),caps),()=>exportAll());

  const more:MenuItemDef[]=[
    {key:'copy',title:tr('复制当前页','Copy page'),icon:'copy',disabled:!canExport,onClick:copyNow},
    {key:'save',title:tr('保存 PNG','Save PNG'),icon:'download',disabled:!canExport,onClick:exportNow},
    ...(caps.share?[{key:'share',title:tr('系统分享','Share'),icon:'share-2',disabled:!canExport,onClick:shareNow}]:[]),
    {key:'reset',title:tr('恢复默认','Reset'),icon:'rotate-ccw',onClick:reset},
  ];
  const toggleLabels:Record<Toggle,string>={date:tr('日期','Date'),time:tr('时间','Time'),tags:tr('标签','Tags'),signature:tr('签名','Signature')};
  /** 分段单选。data 属性形如 data-memo-studio-ratio="3:4"，供测试与样式定位。 */
  const segment=<T extends string|boolean>(label:string,seg:string,value:T,items:[T,string][],pick:(value:T)=>void,ids?:(v:T)=>string)=>
    <div data-memo-field><span>{label}</span><div data-memo-seg role="group" aria-label={label}>
      {items.map(([id,text])=><Button key={String(id)} {...{['data-memo-studio-'+seg]:ids?ids(id):String(id)}} aria-pressed={value===id} disabled={busy}
        onClick={()=>pick(id)}>{text}</Button>)}
    </div></div>;
  const slider=(label:string,key:Range,min:number,max:number,step:number,format:(value:number)=>string=v=>String(v))=>
    <label data-memo-field data-memo-range><span>{label}<output>{format(options[key])}</output></span>
      <input data-gc-control="range" type="range" aria-label={label} min={min} max={max} step={step} value={options[key]}
        onChange={e=>update({[key]:+e.target.value})}/></label>;
  const switchButton=(name:string,on:boolean,description:string,flip:()=>void,key?:string)=>
    <div key={key} data-memo-field><span>{description}</span>
      <Button {...{['data-memo-studio-'+name]:true}} aria-pressed={on} disabled={busy} onClick={flip}>{on?tr('开','On'):tr('关','Off')}</Button></div>;
  const swatch={style:{'--studio-theme':options.theme} as CSSProperties};
  // 宽窗把四组参数依次排列在右侧；窄窗与手机收成分组标签，控件独立滚动。
  const panel=(id:Tab)=>mobile?{hidden:tab!==id}:{};

  return <Modal ownerDocument={ownerDocument} open mobileSheet={mobile} width={mobile?undefined:1120}
    className={ModalClasses.studio}
    title={tr('分享工作室','Share studio')} onClose={onClose}
    headerActions={<>
      {progress&&<small data-memo-studio-progress role="status">{progress}</small>}
      <Button intent="icon" className={ModalClasses.closeBtn} aria-label={tr('关闭','Close')} onClick={onClose}><Icon icon="x"/></Button>
    </>}>
    <div data-memo-studio data-memo-studio-state={state} data-mobile={mobile||undefined} data-tab={tab} {...swatch}>
      <Preview pages={urls} page={page} turn={setPage} state={previewState} zoom={zoom} onZoom={setZoom} empty={!entries.length}/>
      <div data-memo-studio-side>
        {mobile&&<nav data-memo-studio-tabs role="tablist" aria-label={tr('参数分组','Options')}>
          {TABS.map(([id,name])=><Button key={id} role="tab" aria-selected={tab===id} {...{['data-memo-studio-tab']:id}} onClick={()=>setTab(id)}>{name}</Button>)}
        </nav>}
        <div data-memo-studio-panels>
          <fieldset data-memo-studio-panel="theme" {...panel('theme')}><legend>{tr('主题','Theme')}</legend>
            <ThemePicker value={options.theme} onChange={chooseTheme} disabled={busy}/>
          </fieldset>
          <fieldset data-memo-studio-panel="layout" {...panel('layout')}><legend>{tr('版式','Layout')}</legend>
            {segment<RatioId>(tr('比例','Ratio'),'ratio',options.ratio,[['auto',tr('自适应','Auto')],...RATIOS],v=>update({ratio:v}))}
            {segment(tr('分辩率','Resolution'),'width',String(options.width),WIDTHS,v=>update({width:+v}))}
            {slider(tr('字号','Font size'),'fontSize',28,72,1)}
            {slider(tr('行高','Line height'),'lineHeight',1.25,2.2,0.05,v=>v.toFixed(2))}
            {slider(tr('字距','Letter spacing'),'spacing',0,8,0.5,v=>v.toFixed(1))}
            {slider(tr('边距','Margin'),'margin',48,160,4)}
            <label data-memo-field><span>{tr('字体','Font')}</span>
              <TextInput data-memo-studio-font type="text" value={options.font} placeholder={tr('跟随主题','Theme default')} disabled={busy}
                onChange={e=>update({font:e.target.value})}/></label>
            {options.theme==='study'&&switchButton('vertical',options.vertical,tr('从右向左竖列','Right to left columns'),()=>update({vertical:!options.vertical}))}
            {entries.length>1&&segment<boolean>(tr('多条输出','Multiple memos'),'separate',options.separate,[[false,tr('合并','Merge')],[true,tr('逐条','Separate')]] as [boolean,string][],v=>update({separate:v}))}
          </fieldset>
          <fieldset data-memo-studio-panel="paper" {...panel('paper')}><legend>{tr('纸张','Paper')}</legend>
            {slider(tr('纸纹强度','Texture'),'texture',0,100,5,v=>v+'%')}
            {switchButton('background',options.background,tr('绘制纸张与背景','Draw paper and background'),toggleBackground)}
            <label data-memo-field><span>{tr('库内背景图','Vault background')}</span>
              <TextInput data-memo-studio-paper type="text" value={options.paper} placeholder={tr('留空使用主题纸张','Blank uses theme paper')} disabled={busy}
                onChange={e=>{automaticBackground.current=false;setMissingBackground(undefined);update({paper:e.target.value.trim()});}}/></label>
            {options.theme==='editorial'&&segment(tr('配色','Palette'),'palette',options.palette||'cream',PALETTES,v=>update({palette:v}))}
            {missingBackground&&<p data-memo-studio-paper-missing role="status">
              {tr('未找到背景图片 ','Background image not found: ')+missingBackground+tr('，已改用主题纸张。可更换图片或留空。',' Theme paper is used instead. Choose another image or leave blank.')}</p>}
          </fieldset>
          <fieldset data-memo-studio-panel="content" {...panel('content')}><legend>{tr('内容','Content')}</legend>
            <label data-memo-field><span>{tr('标题','Title')}</span>
              <TextInput data-memo-studio-title type="text" value={options.title} placeholder={tr('留空取首句','Blank uses first line')} disabled={busy}
                onChange={e=>update({title:e.target.value})}/></label>
            {(['date','time','tags','signature'] as Toggle[]).map(key=>switchButton(key,options[key],toggleLabels[key],()=>update({[key]:!options[key]}),key))}
            {options.theme==='study'&&<label data-memo-field><span>{tr('印章','Seal')}</span>
              <TextInput data-memo-studio-seal type="text" maxLength={4} value={options.seal} placeholder={tr('1～4 字，留空关闭','1–4 characters, blank to hide')} disabled={busy}
                onChange={e=>update({seal:Array.from(e.target.value).slice(0,4).join('')})}/></label>}
            {switchButton('clean',options.clean,tr('简洁模式 · 隐藏装饰、页眉、签名、印章与页脚','Clean · hide decorations, header, signature, seal and footer'),toggleClean)}
          </fieldset>
        </div>
        {failure&&<div data-memo-studio-error role="alert">
          <p>{failure.message}{failure.page!==undefined&&tr('　第 {page} 页失败，已生成 {done} 页','　Page {page} failed, {done} pages done')
            .split('{page}').join(String(failure.page+1)).split('{done}').join(String(failure.done.length))}</p>
          <Button data-memo-studio-retry disabled={busy} onClick={retry}>
            {failure.page!==undefined?tr('从失败页重试','Retry from failed page'):tr('重试','Retry')}</Button>
        </div>}
        {!caps.clipboard&&<p data-memo-studio-hint>{tr('此设备不支持复制图片到剪贴板，将改为保存文件。','Copying images is unsupported here; files will be saved instead.')}</p>}
      </div>
      <footer data-memo-studio-actions>
        <Button data-memo-studio-reset onClick={reset} disabled={busy}>{tr('恢复默认','Reset')}</Button>
        {mobile
          ?<DropdownMenu sections={[{items:more}]}>{trigger=><Button {...trigger} aria-label={tr('更多操作','More actions')}><Icon icon="ellipsis"/></Button>}</DropdownMenu>
          :<>
            <Button data-memo-studio-copy onClick={copyNow} disabled={!canExport||busy}><Icon icon="copy"/>{tr('复制当前页','Copy page')}</Button>
            {caps.share&&<Button data-memo-studio-share onClick={shareNow} disabled={!canExport||busy}><Icon icon="share-2"/>{tr('系统分享','Share')}</Button>}
          </>}
        <Button data-memo-studio-export intent="primary" onClick={exportNow} disabled={!canExport||busy}>
          <Icon icon="download"/>{tr('导出 PNG','Export PNG')}</Button>
      </footer>
    </div>
  </Modal>;
}
