import { useState } from 'react';
import { Modal } from '../ui/components/Modal';
import { Button } from '../ui/components/Controls';
import { openReactModal } from '../ui/modals/modalHost';
import { tr } from './model';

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
