import { useLayoutEffect,useRef,useState } from 'react';
import { Markdown } from './Composer';
import { Modal } from '../ui/components/Modal';
import { Button } from '../ui/components/Controls';
import { tr,type Entry,type MemoSettings } from './model';

// Delegate from the stable wrapper because MarkdownRenderer adds links asynchronously.
function inlineTag(target:EventTarget,row:Entry){
 const anchor=(target as Element).closest('a.tag');
 if(!anchor||anchor.closest('pre,code'))return;
 const tag=anchor.textContent?.trim();
 return tag&&row.tags.includes(tag)?tag:undefined;
}

export function DisplayBody({row,config,action,chooseTag}:{row:Entry;chooseTag?:(tag:string)=>void;config:MemoSettings;action:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 const [long,measure]=useState(false);
 const [open,expand]=useState(false);
 const [zoom,view]=useState('');
 useLayoutEffect(()=>{
  const el=ref.current;
  if(!el)return;
  const read=()=>measure(config.maxHeight>0&&el.scrollHeight>config.maxHeight);
  read();
  if(typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(read);
  observer.observe(el);
  return ()=>observer.disconnect();
 },[row,config.maxHeight]);
 const folded=long&&!open;
 return <>
  <div data-memo-fold={folded} style={folded?{maxHeight:Math.min(config.maxHeight,config.collapsedHeight)}:undefined}>
   <div ref={ref} data-callouts={config.callouts} data-zoom={config.zoomImage}
    onDoubleClick={e=>{if(!(e.target as Element).closest('a,img,input,button,summary'))action();}}
    onKeyDownCapture={e=>{
     if(e.nativeEvent.isComposing||(e.key!=='Enter'&&e.key!==' '))return;
     const tag=inlineTag(e.target,row);
     if(!tag)return;
     e.preventDefault();e.stopPropagation();
     if(!e.repeat)chooseTag?.(tag);
    }}
    onClickCapture={e=>{
     const tag=inlineTag(e.target,row);
     if(tag){
      e.preventDefault();e.stopPropagation();
      if(e.detail<2)chooseTag?.(tag);
      return;
     }
     const img=(e.target as Element).closest('img');
     if(img&&config.zoomImage){
      e.preventDefault();e.stopPropagation();view(img.currentSrc||img.src);
     }
    }}>
    <Markdown text={row.body+(row.children?'\n'+row.children:'')} path={row.path}/>
   </div>
  </div>
  {long&&<Button aria-expanded={open} onClick={()=>expand(!open)}>{open?tr('收起','Less'):tr('展开全文','Read more')}</Button>}
  {zoom&&<Modal ownerDocument={ref.current?.ownerDocument} width={1024} open title={tr('图片预览','Image preview')} onClose={()=>view('')}>
   <img data-memo-zoom src={zoom} alt="" onClick={()=>view('')}/>
  </Modal>}
 </>;
}
