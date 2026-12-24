import { useState } from 'react';
import { Modal } from '../ui/components/Modal';
import { Button } from '../ui/components/Controls';
import { openReactModal } from '../ui/modals/modalHost';
import type { App } from 'obsidian';
import type { Entry, MemoSettings } from './model';
import { tr } from './model';
import { Studio } from './share/Studio';
import type { PageRenderer } from './share/export';

export interface StudioInput {
  entries:Entry[];
  config:MemoSettings;
  app:App;
  ownerDocument?:Document;
  /** 逐页渲染，默认接入 renderer.ts。测试可注入。 */
  renderPages?:PageRenderer;
}

/**
 * 打开分享工作室。单条菜单与多选栏共用同一入口，保证两处共用六套预览与同一份参数。
 * 工作室自行管理预览、输出、失败恢复与资源释放；关闭时焦点回到调用入口。
 */
export function openStudio(input:StudioInput){
  let close=()=>{};
  close=openReactModal(<Studio entries={input.entries} config={input.config} app={input.app}
    ownerDocument={input.ownerDocument} renderPages={input.renderPages} onClose={()=>close()}/>);
  return close;
}

/**
 * 旧版两图预览：在普通与简洁两张图之间切换并返回所选 URL。
 * 供仍持有两张 Blob 的调用方使用；新的分享流程改用工作室。
 */
export function previewImage(url:string,cleanUrl:string){
  return new Promise<string>(resolve=>{
    function Preview(){
      const [clean,toggle]=useState(false);
      const done=(result:string)=>{close();resolve(result);};
      const src=clean?cleanUrl:url;
      return <Modal ownerDocument={activeDocument} width={550} open title={tr('分享预览','Share preview')} onClose={()=>done('')}
        headerActions={<>
          <Button aria-pressed={clean} onClick={()=>toggle(!clean)}>{tr('简洁','Clean')}</Button>
          <Button intent="primary" onClick={()=>done(src)}>{tr('导出','Export')}</Button>
        </>}>
        <img data-memo-zoom src={src} alt={tr('随想分享图','Memo image')}/>
      </Modal>;
    }
    const close=openReactModal(<Preview/>);
  });
}
