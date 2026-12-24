/** @jest-environment jsdom */
import {act,createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {initializeI18n} from '../src/i18n/i18n';
import {installObsidianDom} from './harness/obsidianDom';
import {defaults,entries} from '../src/memo/model';
import {Studio} from '../src/memo/share/Studio';
import {renderPages} from '../src/memo/share/renderer';
import {defaultShareOptions} from '../src/memo/share/types';

// 集成测试：不替换渲染器，验证工作室能真正驱动 B 的 renderPages(rows, config, options, app)。
const TEXT=['## memos','- 08:32 风过竹林，纸上还留着午后的光。','- 10:15 第 3 次测量，GPU queue 空闲 12%。'].join('\n');
const moment=jest.requireActual<typeof import('moment')>('moment');
let drawImage:jest.Mock;

/** jsdom 没有 canvas 2d 上下文，这里给 HTMLCanvasElement 装一个最小桩，让默认 Surface 可用。 */
function installCanvas(){
  const ctx={
    font:'',fillStyle:'',textAlign:'',textBaseline:'',globalAlpha:1,
    measureText:(s:string)=>({width:Array.from(s).length*20,actualBoundingBoxAscent:16,actualBoundingBoxDescent:4}),
    save(){},restore(){},translate(){},rotate(){},fillRect(){},strokeRect(){},fillText(){},strokeText(){},
    beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},quadraticCurveTo(){},fill(){},stroke(){},
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    createPattern:()=>null,drawImage,setTransform(){},scale(){},clip(){},rect(){},
    // 渲染器用程序化分块绘制纸纹，需要 ImageData。
    createImageData:(w:number,h:number)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4),colorSpace:'srgb'}),
    putImageData(){},
  };
  Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{configurable:true,value:()=>ctx});
  Object.defineProperty(HTMLCanvasElement.prototype,'toBlob',{configurable:true,value:(cb:(b:Blob|null)=>void)=>{
    cb(new Blob(['png'],{type:'image/png'}));
  }});
}

beforeEach(()=>{
  installObsidianDom();drawImage=jest.fn();installCanvas();
  Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,moment,
    matchMedia:()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}})});
  let handle=0;const cancelled=new Set<number>();
  Object.defineProperty(window,'requestAnimationFrame',{value:(cb:FrameRequestCallback)=>{
    const id=++handle;queueMicrotask(()=>{if(!cancelled.has(id))cb(performance.now());});return id;
  },configurable:true});
  Object.defineProperty(window,'cancelAnimationFrame',{value:(id:number)=>{cancelled.add(id);},configurable:true});
  Object.defineProperty(URL,'createObjectURL',{value:()=>'blob:integration',configurable:true,writable:true});
  Object.defineProperty(URL,'revokeObjectURL',{value:()=>{},configurable:true,writable:true});
  document.body.innerHTML='';
});

test('the real renderer honours the (rows, config, options, app) argument order and returns ordered PNGs',async()=>{
  const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
  // 故意用一个带标记的 options 与一个明显不同的 app，确认渲染器读的是第 3 个参数而不是第 4 个。
  const options={...defaultShareOptions,theme:'midnight' as const,ratio:'1:1' as const};
  const blobs=await renderPages(rows,defaults,options,null as never);
  expect(blobs.length).toBeGreaterThanOrEqual(1);
  for(const blob of blobs)expect(blob.type).toBe('image/png');
});

test('studio drives the real renderer and shows a ready preview',async()=>{
  await initializeI18n('en');
  const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
  const app={loadLocalStorage:()=>null,saveLocalStorage(){}};
  const host=document.body.createDiv(),root=createRoot(host);
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config:defaults,app:app as never,ownerDocument:document,onClose:()=>{}})));
    const studio=document.body.querySelector<HTMLElement>('[data-memo-studio]')!;
    expect(studio.dataset.memoStudioState).toBe('ready');
    expect(studio.querySelector<HTMLImageElement>('img[data-memo-studio-preview]')?.getAttribute('src')).toBe('blob:integration');
    // 切换主题后预览仍能就绪，说明工作室按真实签名把新选项传给了渲染器。
    const midnight=studio.querySelector<HTMLButtonElement>('[data-memo-theme="midnight"]')!;
    await act(async()=>{midnight.click();});
    expect(studio.dataset.memoStudioState).toBe('ready');
    expect(midnight.getAttribute('aria-pressed')).toBe('true');
  }finally{await act(async()=>root.unmount());host.remove();}
});

test('live preview and export both decode the configured vault background through the real renderer',async()=>{
  await initializeI18n('en');
  const rows=entries(TEXT,'Daily.md','2026-12-24','## memos');
  const config={...defaults,shareBackground:true,lightBg:'assets/bg.png'};
  const file={path:'assets/bg.png'};
  const app={loadLocalStorage:()=>null,saveLocalStorage(){},vault:{
    getFileByPath:jest.fn((path:string)=>path===file.path?file:null),
    getResourcePath:jest.fn(()=> 'app://fake-vault/assets/bg.png'),
  }};
  Object.defineProperties(HTMLImageElement.prototype,{
    decode:{configurable:true,value:async()=>{}},
    naturalWidth:{configurable:true,get:()=>640},
    naturalHeight:{configurable:true,get:()=>480},
  });
  const click=jest.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
  const host=document.body.createDiv(),root=createRoot(host);
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config,app:app as never,ownerDocument:document,onClose:()=>{}})));
    const studio=document.body.querySelector<HTMLElement>('[data-memo-studio]')!;
    expect(studio.dataset.memoStudioState).toBe('ready');
    expect(app.vault.getResourcePath).toHaveBeenCalledWith(file);
    expect(drawImage).toHaveBeenCalled();
    const previewDraws=drawImage.mock.calls.length;
    await act(async()=>studio.querySelector<HTMLButtonElement>('[data-memo-studio-export]')!.click());
    expect(studio.dataset.memoStudioState).toBe('ready');
    expect(drawImage.mock.calls.length).toBeGreaterThan(previewDraws);
    expect(click).toHaveBeenCalled();
  }finally{
    click.mockRestore();
    await act(async()=>root.unmount());host.remove();
  }
});
