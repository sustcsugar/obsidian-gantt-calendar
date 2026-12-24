/** @jest-environment jsdom */
/** @jest-environment-options {"pretendToBeVisual": true} */
import {act,createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {initializeI18n} from '../src/i18n/i18n';
import {installObsidianDom} from './harness/obsidianDom';
import {defaults,entries} from '../src/memo/model';
import {Studio} from '../src/memo/share/Studio';
import {ThemePicker,themeLabels} from '../src/memo/share/ThemePicker';

// 工作室测试只验证界面与状态机，渲染器由 renderPages 注入。虚拟桩让测试在渲染器尚未落盘时也能运行，
// 且不会在仓库里创建占位文件；渲染器就位后工厂仍然优先生效。
jest.mock('../src/memo/share/renderer',()=>({renderPages:jest.fn(async()=>[])}),{virtual:true});

const rows=entries('- 08:30 Wind in the bamboo, afternoon light on paper. #research/gpu\n- 10:15 What changed after the second run?','Daily.md','2026-12-24','');
const moment=jest.requireActual<typeof import('moment')>('moment');
const renderPages=jest.fn(async(_entries:unknown[],_config:unknown,options:{theme:string},_app:unknown)=>[
  new Blob(['page-'+options.theme],{type:'image/png'})
]);

beforeEach(()=>{
  installObsidianDom();
  Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,moment,
    matchMedia:()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}})});
  // 工作室把参数变化合并到下一帧。测试里让 rAF 在微任务中执行，act() 便能等到预览完成。
  let handle=0;
  const cancelled=new Set<number>();
  Object.defineProperty(window,'requestAnimationFrame',{value:(cb:FrameRequestCallback)=>{
    const id=++handle;
    queueMicrotask(()=>{if(!cancelled.has(id))cb(performance.now());});
    return id;
  },configurable:true});
  Object.defineProperty(window,'cancelAnimationFrame',{value:(id:number)=>{cancelled.add(id);},configurable:true});
  Object.defineProperty(navigator,'clipboard',{value:{write:async()=>{}},configurable:true});
  Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});
  Object.defineProperty(navigator,'share',{value:async()=>{},configurable:true});
  createUrl=jest.fn(()=>'blob:preview');
  revokeUrl=jest.fn();
  Object.defineProperty(URL,'createObjectURL',{value:createUrl,configurable:true,writable:true});
  Object.defineProperty(URL,'revokeObjectURL',{value:revokeUrl,configurable:true,writable:true});
  // jsdom 未实现导航，保存走的 <a download>.click() 会报 not-implemented。只吞掉下载锚点，
  // 其它元素一律转发给原生 click，否则测试里的按钮点击无法触发 React 的 onClick。
  // 通过属性描述符取得原函数，避免直接引用方法触发 unbound-method。
  const nativeClickFn:unknown=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'click')?.value;
  nativeClick=jest.spyOn(HTMLElement.prototype,'click').mockImplementation(function(this:HTMLElement){
    if(this instanceof HTMLAnchorElement&&this.download)return;
    if(typeof nativeClickFn==='function')nativeClickFn.call(this);
  });
  document.body.innerHTML='';
  renderPages.mockClear();
});
let createUrl:jest.Mock;let revokeUrl:jest.Mock;let nativeClick:jest.SpyInstance;
afterEach(()=>{nativeClick?.mockRestore();});
/** Modal 通过 portal 渲染到 document.body，所以从 body 查询工作室。 */
const studio=()=>document.body.querySelector<HTMLElement>('[data-memo-studio]')!;
const state=()=>studio().dataset.memoStudioState;
const click=async(selector:string)=>act(async()=>{
  const el=document.body.querySelector<HTMLButtonElement>(selector);
  if(!el)throw Error('missing '+selector);
  el.click();
});

test('theme picker shows six themes with the same short sample and marks the current one',async()=>{
  await initializeI18n('en');
  const host=document.body.createDiv();
  const root=createRoot(host);
  try{
    await act(async()=>root.render(h(ThemePicker,{value:'study',onChange:jest.fn()})));
    const buttons=Array.from(host.querySelectorAll<HTMLButtonElement>('[data-memo-theme]'));
    expect(buttons.map(b=>b.dataset.memoTheme)).toEqual(['sticky','study','graphite','editorial','midnight','minimal']);
    expect(host.querySelectorAll('[data-memo-theme-sample]')).toHaveLength(6);
    expect(new Set(Array.from(host.querySelectorAll('[data-memo-theme-sample]')).map(s=>s.textContent)).size).toBe(1);
    expect(host.querySelector<HTMLElement>('[aria-pressed=true]')?.dataset.memoTheme).toBe('study');
    expect(host.querySelector('[role=radiogroup]')).toBeTruthy();
  }finally{await act(async()=>root.unmount());host.remove();}
});

test('studio renders a first-screen preview, switches theme and clean mode, and resets only the preview',async()=>{
  await initializeI18n('en');
  const memory:Record<string,unknown>={};
  const app={loadLocalStorage:jest.fn((k:string)=>memory[k]??null),saveLocalStorage:jest.fn((k:string,v:unknown)=>{memory[k]=v;})};
  const changed=jest.fn();
  const host=document.body.createDiv();
  const root=createRoot(host);
  const done=jest.fn();
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config:defaults,app:app as never,ownerDocument:document,renderPages,
      onChange:changed,onClose:done})));
    expect(studio()).toBeTruthy();
    expect(state()).toBe('ready');
    const img=studio().querySelector<HTMLImageElement>('img[data-memo-studio-preview]')!;
    expect(img.getAttribute('src')).toBe('blob:preview');
    expect(renderPages).toHaveBeenCalledTimes(1);
    expect(studio().querySelector('[role=radiogroup][aria-label="Theme"]')).toBeTruthy();
    await click('[data-memo-theme="midnight"]');
    expect(renderPages).toHaveBeenLastCalledWith(rows,defaults,expect.objectContaining({theme:'midnight'}),app);
    await click('[data-memo-studio-clean]');
    expect(renderPages).toHaveBeenLastCalledWith(rows,defaults,expect.objectContaining({clean:true,theme:'midnight'}),app);
    await click('[data-memo-studio-tags]');
    expect(renderPages).toHaveBeenLastCalledWith(rows,defaults,expect.objectContaining({tags:false,clean:true,theme:'midnight'}),app);
    await click('[data-memo-studio-reset]');
    expect(renderPages).toHaveBeenLastCalledWith(rows,defaults,expect.objectContaining({theme:'sticky',clean:false,tags:true}),app);
    expect(changed).toHaveBeenCalled();
    expect(app.saveLocalStorage).not.toHaveBeenCalled();
  }finally{await act(async()=>root.unmount());host.remove();}
});

test('studio applies theme defaults when switching themes but keeps ratio, width and output mode',async()=>{
  await initializeI18n('en');
  const app={loadLocalStorage:jest.fn(()=>null),saveLocalStorage:jest.fn()};
  const host=document.body.createDiv();
  const root=createRoot(host);
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config:{...defaults,showDate:false},app:app as never,ownerDocument:document,renderPages,onClose:jest.fn()})));
    // 桌面宽窗把四组参数依次排列，不需要切换标签即可操作。
    expect(studio().querySelector('[data-memo-studio-tabs]')).toBeNull();
    expect(studio().querySelectorAll('[data-memo-studio-panel]:not([hidden])')).toHaveLength(4);
    await click('[data-memo-studio-ratio="3:4"]');
    await click('[data-memo-studio-width="2160"]');
    await click('[data-memo-theme="study"]');
    const last=renderPages.mock.calls.at(-1)![2];
    expect(last).toMatchObject({theme:'study',ratio:'3:4',width:2160,fontSize:54,margin:120,date:false,separate:false});
  }finally{await act(async()=>root.unmount());host.remove();}
});

test('live preview and PNG export follow the legacy normal/clean light/dark background matrix',async()=>{
  await initializeI18n('en');
  const config={...defaults,shareBackground:true,
    lightBg:'n/light.png',darkBg:'n/dark.png',cleanLightBg:'c/light.png',cleanDarkBg:'c/dark.png'};
  const app={loadLocalStorage:jest.fn(()=>null),saveLocalStorage:jest.fn(),vault:{
    getFileByPath:jest.fn((path:string)=>({path})),
    getResourcePath:jest.fn((file:{path:string})=>'app://fake-vault/'+file.path),
  }};
  const host=document.body.createDiv(),root=createRoot(host);
  const hostTheme=async(dark:boolean)=>act(async()=>{
    document.body.classList.toggle('theme-dark',dark);
    await Promise.resolve();
  });
  const lastOptions=()=>renderPages.mock.calls.at(-1)![2];
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config,app:app as never,ownerDocument:document,renderPages,onClose:jest.fn()})));
    expect(lastOptions()).toMatchObject({clean:false,paper:'n/light.png',background:true});
    await click('[data-memo-studio-clean]');
    expect(lastOptions()).toMatchObject({clean:true,paper:'c/light.png'});
    await hostTheme(true);
    expect(lastOptions()).toMatchObject({clean:true,paper:'c/dark.png'});
    await click('[data-memo-studio-clean]');
    expect(lastOptions()).toMatchObject({clean:false,paper:'n/dark.png'});
    await hostTheme(false);
    expect(lastOptions()).toMatchObject({clean:false,paper:'n/light.png'});

    const beforeExport=renderPages.mock.calls.length;
    await click('[data-memo-studio-export]');
    expect(renderPages.mock.calls.length).toBeGreaterThan(beforeExport);
    expect(renderPages).toHaveBeenLastCalledWith(rows,config,expect.objectContaining({paper:'n/light.png',background:true}),app);
    expect(app.saveLocalStorage).toHaveBeenCalled();
  }finally{
    document.body.classList.remove('theme-dark');
    await act(async()=>root.unmount());host.remove();
  }
});

test('a missing initial legacy background falls back to theme paper and can recover on host theme change',async()=>{
  await initializeI18n('en');
  const config={...defaults,shareBackground:true,lightBg:'gone/light.png',darkBg:'assets/dark.png',cleanLightBg:'',cleanDarkBg:''};
  const app={loadLocalStorage:jest.fn(()=>null),saveLocalStorage:jest.fn(),vault:{
    getFileByPath:jest.fn((path:string)=>path==='assets/dark.png'?{path}:null),
    getResourcePath:jest.fn((file:{path:string})=>'app://fake-vault/'+file.path),
  }};
  const host=document.body.createDiv(),root=createRoot(host);
  const lastOptions=()=>renderPages.mock.calls.at(-1)![2];
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config,app:app as never,ownerDocument:document,renderPages,onClose:jest.fn()})));
    expect(lastOptions()).toMatchObject({paper:'',background:true});
    expect(studio().querySelector<HTMLInputElement>('[data-memo-studio-paper]')?.value).toBe('');
    expect(studio().querySelector('[data-memo-studio-paper-missing]')?.textContent).toContain('gone/light.png');

    await act(async()=>{
      document.body.classList.add('theme-dark');
      await Promise.resolve();
    });
    expect(lastOptions()).toMatchObject({paper:'assets/dark.png',background:true});
    expect(studio().querySelector('[data-memo-studio-paper-missing]')).toBeNull();
    await click('[data-memo-studio-clean]');
    expect(lastOptions()).toMatchObject({clean:true,paper:'assets/dark.png'});
  }finally{
    document.body.classList.remove('theme-dark');
    await act(async()=>root.unmount());host.remove();
  }
});

test('studio persists display preferences only after a successful export and releases preview URLs on close',async()=>{
  await initializeI18n('en');
  const memory:Record<string,unknown>={};
  const app={loadLocalStorage:jest.fn((k:string)=>memory[k]??null),saveLocalStorage:jest.fn((k:string,v:unknown)=>{memory[k]=v;})};
  const done=jest.fn();
  const host=document.body.createDiv();
  const root=createRoot(host);
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config:defaults,app:app as never,ownerDocument:document,renderPages,onClose:done})));
    await click('[data-memo-theme="graphite"]');
    expect(app.saveLocalStorage).not.toHaveBeenCalled();
    await click('[data-memo-studio-copy]');
    expect(state()).toBe('ready');
    expect(app.saveLocalStorage).toHaveBeenCalledWith(expect.any(String),expect.objectContaining({theme:'graphite'}));
    await click('[data-gc-dialog] [aria-label="Close"]');
    expect(done).toHaveBeenCalled();
    expect(revokeUrl).toHaveBeenCalledWith('blob:preview');
  }finally{await act(async()=>root.unmount());host.remove();}
});

test('studio shows a retryable failure with the failed page and disables export while the preview is stale',async()=>{
  await initializeI18n('en');
  let fail=true;
  const flaky=jest.fn(async(_e:unknown[],_c:unknown,o:{theme:string},_a:unknown)=>{
    if(fail&&o.theme==='study')throw Error('font unavailable');
    return [new Blob(['p'],{type:'image/png'})];
  });
  const app={loadLocalStorage:jest.fn(()=>null),saveLocalStorage:jest.fn()};
  const host=document.body.createDiv();
  const root=createRoot(host);
  try{
    await act(async()=>root.render(h(Studio,{entries:rows,config:defaults,app:app as never,ownerDocument:document,renderPages:flaky,onClose:jest.fn()})));
    expect(studio().querySelector('[role=alert]')).toBeNull();
    await click('[data-memo-theme="study"]');
    expect(state()).toBe('failed');
    expect(studio().querySelector('[role=alert]')?.textContent).toContain('font unavailable');
    expect(studio().querySelector<HTMLButtonElement>('[data-memo-studio-export]')?.disabled).toBe(true);
    fail=false;
    await click('[data-memo-studio-retry]');
    expect(state()).toBe('ready');
  }finally{await act(async()=>root.unmount());host.remove();}
});

test('studio labels are bilingual',async()=>{
  await initializeI18n('zh');
  const labels=themeLabels();
  expect(labels.sticky).toBe('晨光便签');
  expect(labels.minimal).toBe('留白');
  await initializeI18n('en');
  expect(themeLabels().sticky).toBe('Morning sticky');
});
