import { useEffect, useRef, useState, type JSX } from 'react';
import { Button } from '../../ui/components/Controls';
import { Icon } from '../../ui/components/Icon';
import { tr } from '../model';

export type PreviewState='loading'|'ready'|'stale'|'failed';

/**
 * 预览区：只绘制当前页，整页适配容器，支持放大与逐页切换。
 * 缩放只改变显示尺寸，不改变导出像素。对象 URL 由本组件拥有并在切换、关闭时释放。
 */
export function Preview({pages,page,turn,state,zoom,onZoom,empty,children}:{
  pages:string[]; page:number; turn:(page:number)=>void; state:PreviewState; zoom:number;
  onZoom:(zoom:number)=>void; empty?:boolean; children?:JSX.Element
}){
  const fit=useRef<HTMLDivElement>(null);
  const [box,setBox]=useState({w:0,h:0});
  const total=pages.length;
  const current=pages[Math.min(page,Math.max(0,total-1))];
  useEffect(()=>{
    const el=fit.current;
    if(!el)return;
    const read=()=>{
      const style=el.ownerDocument.defaultView?.getComputedStyle(el);
      const px=(v?:string)=>parseFloat(v||'0')||0;
      setBox({w:el.clientWidth-px(style?.paddingLeft)-px(style?.paddingRight),
        h:el.clientHeight-px(style?.paddingTop)-px(style?.paddingBottom)});
    };
    read();
    if(typeof ResizeObserver==='undefined')return;
    const observer=new ResizeObserver(read);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  // 图片加载后按其真实比例计算适配尺寸，再应用缩放。
  const [natural,setNatural]=useState({w:1080,h:1080});
  useEffect(()=>{setNatural({w:1080,h:1080});},[current]);
  const fitScale=Math.min(box.w/Math.max(1,natural.w),box.h/Math.max(1,natural.h));
  const shown=Math.max(0.05,Math.min(4,fitScale*zoom));
  const width=Math.round(natural.w*shown),height=Math.round(natural.h*shown);
  const prev=()=>turn(Math.max(0,page-1));
  const next=()=>turn(Math.min(total-1,page+1));
  return <section data-memo-preview data-state={state} data-zoomed={zoom>1||undefined} aria-busy={state==='loading'}>
    <div ref={fit} data-memo-preview-fit>
      {state==='loading'&&<p data-memo-preview-hint>{tr('正在排版…','Laying out…')}</p>}
      {state==='failed'&&<p data-memo-preview-hint>{tr('预览不可用，请查看下方提示并重试。','Preview unavailable. See the message below and retry.')}</p>}
      {empty&&state==='ready'&&<p data-memo-preview-hint>{tr('没有可预览的记录','Nothing to preview')}</p>}
      {current&&state!=='loading'&&<img data-memo-studio-preview src={current} alt={tr('随想分享图','Memo image')}
        style={{width:width||undefined,height:height||undefined,aspectRatio:natural.w+' / '+natural.h}}
        onLoad={e=>{const img=e.currentTarget;setNatural({w:img.naturalWidth||1080,h:img.naturalHeight||1080});}}/>}
    </div>
    <footer data-memo-preview-bar>
      <Button data-memo-preview-out aria-label={tr('缩小','Zoom out')} disabled={zoom<=0.5} onClick={()=>onZoom(Math.max(0.5,+(zoom-0.25).toFixed(2)))}><Icon icon="zoom-out"/></Button>
      <Button data-memo-preview-in aria-label={tr('放大','Zoom in')} disabled={zoom>=3} onClick={()=>onZoom(Math.min(3,+(zoom+0.25).toFixed(2)))}><Icon icon="zoom-in"/></Button>
      <Button data-memo-preview-fit aria-label={tr('适配窗口','Fit')} aria-pressed={zoom===1} onClick={()=>onZoom(1)}>{tr('适配','Fit')}</Button>
      {total>1&&<>
        <Button data-memo-preview-prev aria-label={tr('上一页','Previous page')} disabled={page<=0} onClick={prev}><Icon icon="chevron-left"/></Button>
        <span data-memo-preview-page aria-live="polite">{page+1} / {total}</span>
        <Button data-memo-preview-next aria-label={tr('下一页','Next page')} disabled={page>=total-1} onClick={next}><Icon icon="chevron-right"/></Button>
      </>}
      {children}
    </footer>
  </section>;
}
