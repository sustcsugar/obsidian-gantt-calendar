/** @jest-environment jsdom */
import {installObsidianDom} from './harness/obsidianDom';
import {defaults,entries} from '../src/memo/model';
import {defaultOptions,type ShareOptions} from '../src/memo/share/types';
import {
  pageFileName,detectCapabilities,renderAll,copyImage,saveFiles,shareFiles,
  legacyOptions,legacyBackground,resolvePaper,rememberOptions,recallOptions,STUDIO_PREFERENCE_KEY
} from '../src/memo/share/export';

const rows=entries('- 08:30 Wind in the bamboo #research/gpu\n- 08:30 Second measurement #lab\n- 09:10 Third','Daily.md','2026-12-24','');
const blob=(tag:string)=>new Blob(['png-'+tag],{type:'image/png'});
/** 四个背景槽位各不相同，用来证明选中的是正确的那一个。 */
const FOUR={lightBg:'n/light.png',darkBg:'n/dark.png',cleanLightBg:'c/light.png',cleanDarkBg:'c/dark.png'};

beforeEach(()=>{
  installObsidianDom();
  Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
});

test('page names keep Memo-date-time, add record index and page number only for batches',()=>{
  expect(pageFileName(rows[0],{count:1,pages:1,index:1,page:1})).toBe('Memo-2026-12-24-0830.png');
  expect(pageFileName(rows[0],{count:3,pages:2,index:1,page:2})).toBe('Memo-2026-12-24-0830-01-p02.png');
  expect(pageFileName(rows[1],{count:3,pages:1,index:2,page:1})).toBe('Memo-2026-12-24-0830-02.png');
  expect(pageFileName(rows[0],{count:1,pages:3,index:1,page:3})).toBe('Memo-2026-12-24-0830-p03.png');
});

test('legacy share settings seed the studio and keep vault backgrounds switchable',()=>{
  const config={...defaults,showDate:true,showTime:false,signature:'Ana',shareBackground:true,
    lightBg:'assets/light.png',darkBg:'assets/dark.png'};
  const options=legacyOptions(config);
  expect(options).toMatchObject({theme:'sticky',ratio:'auto',width:1080,date:true,time:false,signature:true,
    background:true,paper:'assets/light.png',clean:false});
  document.body.classList.add('theme-dark');
  try{
    expect(legacyOptions(config).paper).toBe('assets/dark.png');
  }finally{document.body.classList.remove('theme-dark');}
  // 未启用库内背景：沿用主题纸张，且不把设置里的背景路径偷偷带入。
  const plain=legacyOptions({...config,shareBackground:false});
  expect(plain).toMatchObject({paper:'',background:true});
  // 启用了库内背景但缺图：仍可切回主题纸张，不让工作室崩溃。
  expect(legacyOptions({...config,lightBg:'',darkBg:''})).toMatchObject({paper:'',background:true});
});

test('legacy background honours the full normal/clean x light/dark matrix',()=>{
  const config={...defaults,shareBackground:true,...FOUR};
  // 旧版 share.ts 的选择：dark ? (clean ? cleanDarkBg : darkBg) : (clean ? cleanLightBg : lightBg)
  expect(legacyBackground(config,{clean:false,dark:false})).toBe('n/light.png');
  expect(legacyBackground(config,{clean:true,dark:false})).toBe('c/light.png');
  expect(legacyBackground(config,{clean:false,dark:true})).toBe('n/dark.png');
  expect(legacyBackground(config,{clean:true,dark:true})).toBe('c/dark.png');
  // 未启用库内背景时，任何组合都不带出设置里的路径。
  expect(legacyBackground({...config,shareBackground:false},{clean:false,dark:false})).toBe('');
});

test('legacy background falls back within a slot family when the exact image is missing',()=>{
  const config={...defaults,shareBackground:true,lightBg:'n/light.png',darkBg:'n/dark.png'};
  // 简洁槽位为空时退回同明暗的普通背景，而不是完全丢掉背景。
  expect(legacyBackground(config,{clean:true,dark:false})).toBe('n/light.png');
  expect(legacyBackground(config,{clean:true,dark:true})).toBe('n/dark.png');
  // 整个明暗族都缺图：返回空串，由调用方回退到主题纸张。
  expect(legacyBackground({...config,darkBg:''},{clean:false,dark:true})).toBe('');
});

test('resolvePaper re-evaluates the legacy background when clean or host theme changes',()=>{
  const config={...defaults,shareBackground:true,...FOUR};
  const start=legacyOptions(config);
  expect(start.paper).toBe('n/light.png');
  // 图片在库中存在时，切换简洁或明暗会换成对应槽位。
  const exists=(path:string)=>'app://local/'+path;
  expect(resolvePaper(start,config,{clean:true,dark:false},exists).paper).toBe('c/light.png');
  expect(resolvePaper(start,config,{clean:false,dark:true},exists).paper).toBe('n/dark.png');
  expect(resolvePaper(start,config,{clean:true,dark:true},exists).paper).toBe('c/dark.png');
  // 未提供解析器时视为图片不可用：回退主题纸张，但报告本应使用的路径。
  const missing=resolvePaper(start,config,{clean:true,dark:false});
  expect(missing).toEqual({paper:'',missing:'c/light.png'});
});

test('resolvePaper keeps a user override instead of re-deriving from legacy settings',()=>{
  const config={...defaults,shareBackground:true,...FOUR};
  const start=legacyOptions(config);
  // 用户在工作室里把背景改成自己的图：之后的简洁/明暗切换都不得覆盖它。
  const overridden={...start,paper:'user/own.png'};
  expect(resolvePaper(overridden,config,{clean:true,dark:true}).paper).toBe('user/own.png');
  // 用户清空背景以使用主题纸张：同样视为显式选择，不再被旧设置填回去。
  const cleared={...start,paper:''};
  expect(resolvePaper(cleared,config,{clean:true,dark:false}).paper).toBe('');
  // 空白简洁槽位不能把用户主动清空误判为“仍由旧设置派生”。
  const sparse={...config,cleanLightBg:'',cleanDarkBg:''};
  const sparseStart=legacyOptions(sparse);
  expect(resolvePaper({...sparseStart,paper:''},sparse,{clean:true,dark:false},path=>'app://local/'+path).paper).toBe('');
});

test('resolvePaper reports a missing background so the studio can recover to theme paper',()=>{
  const config={...defaults,shareBackground:true,lightBg:'gone/missing.png'};
  const start=legacyOptions(config);
  const result=resolvePaper(start,config,{clean:false,dark:false},()=>'');
  expect(result).toMatchObject({paper:'',missing:'gone/missing.png'});
  // 图片存在时不应报缺失。
  expect(resolvePaper(start,config,{clean:false,dark:false},()=>'app://local/gone/missing.png').missing).toBeUndefined();
});

test.each([
  [{clean:false,dark:false},'n/light.png'],
  [{clean:true,dark:false},'c/light.png'],
  [{clean:false,dark:true},'n/dark.png'],
  [{clean:true,dark:true},'c/dark.png'],
])('every missing legacy background slot falls back to theme paper with a readable path: %p',(state,path)=>{
  const config={...defaults,shareBackground:true,...FOUR};
  const start=legacyOptions(config);
  expect(resolvePaper(start,config,state,()=>'')).toEqual({paper:'',missing:path});
});

test('device capabilities fall back from clipboard and sharing to saving',()=>{
  const original={clipboard:navigator.clipboard,share:(navigator as unknown as {share?:unknown}).share,canShare:(navigator as unknown as {canShare?:unknown}).canShare};
  const originalItem=(globalThis as unknown as {ClipboardItem?:unknown}).ClipboardItem;
  (globalThis as unknown as {ClipboardItem:unknown}).ClipboardItem=class {constructor(public data:unknown){} };
  try{
    Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});
    Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true});
    Object.defineProperty(navigator,'share',{value:undefined,configurable:true});
    expect(detectCapabilities()).toEqual({clipboard:false,share:false,multiple:false});
    Object.defineProperty(navigator,'clipboard',{value:{write:jest.fn()},configurable:true});
    Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
    Object.defineProperty(navigator,'share',{value:jest.fn(),configurable:true});
    const caps=detectCapabilities();
    expect(caps).toMatchObject({clipboard:true,share:true});
    Object.defineProperty(navigator,'canShare',{value:(data:ShareData)=>!data.files||data.files.length<=1,configurable:true});
    expect(detectCapabilities().multiple).toBe(false);
  }finally{
    Object.defineProperty(navigator,'clipboard',{value:original.clipboard,configurable:true});
    Object.defineProperty(navigator,'canShare',{value:original.canShare,configurable:true});
    Object.defineProperty(navigator,'share',{value:original.share,configurable:true});
    (globalThis as unknown as {ClipboardItem:unknown}).ClipboardItem=originalItem;
  }
});

test('renderAll reports the failed page, keeps finished pages and retries only from that page',async()=>{
  const plan=['a','b','c'];
  let fail=true;
  const rendered:number[]=[];
  const render=async(page:number)=>{
    rendered.push(page);
    if(page===1&&fail)throw Error('decode failed');
    return blob(plan[page]);
  };
  let result!:Awaited<ReturnType<typeof renderAll>>;
  try{await renderAll(3,render);}catch(error){result=(error as {detail:Awaited<ReturnType<typeof renderAll>>}).detail;}
  expect(result).toMatchObject({failedPage:1,reason:'decode failed'});
  expect(result.pages.map(p=>p.blob.size)).toEqual([blob('a').size]);
  fail=false;rendered.length=0;
  const retried=await renderAll(3,render,{from:1,done:result.pages});
  expect(rendered).toEqual([1,2]);
  expect(retried.pages).toHaveLength(3);
  expect(retried.pages[1].blob.size).toBe(blob('b').size);
  expect(retried.failedPage).toBeUndefined();
});

test('copyImage uses PNG clipboard and reports rejection without throwing into the UI',async()=>{
  const original=(globalThis as unknown as {ClipboardItem?:unknown}).ClipboardItem;
  (globalThis as unknown as {ClipboardItem:unknown}).ClipboardItem=class {types=['image/png'];constructor(public data:unknown){} };
  try{
    const write=jest.fn(async(_items:unknown[]):Promise<void>=>{throw new DOMException('denied','NotAllowedError');});
    Object.defineProperty(navigator,'clipboard',{value:{write},configurable:true});
    const outcome=await copyImage(blob('x'));
    expect(outcome).toEqual({ok:false,reason:'clipboard'});
    expect(write).toHaveBeenCalledTimes(1);
    write.mockImplementation(async()=>{});
    expect(await copyImage(blob('y'))).toEqual({ok:true});
    expect(await copyImage(blob('z'),{clipboard:false,share:false,multiple:false})).toEqual({ok:false,reason:'clipboard'});
  }finally{(globalThis as unknown as {ClipboardItem:unknown}).ClipboardItem=original;}
});

test('saveFiles anchors each file, keeps object URLs alive for the download and releases them later',async()=>{
  const create=jest.fn(()=>'blob:studio-1');
  const revoke=jest.fn();
  Object.defineProperty(URL,'createObjectURL',{value:create,configurable:true,writable:true});
  Object.defineProperty(URL,'revokeObjectURL',{value:revoke,configurable:true,writable:true});
  // 只截获带 download 的下载点击，记录它最终拿到的 URL 与文件名。
  const clicks:{href:string;download:string}[]=[];
  const click=jest.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){
    if(this.download)clicks.push({href:this.href,download:this.download});
  });
  try{
    const result=await saveFiles([{name:'Memo-a.png',blob:blob('a')}]);
    expect(result).toEqual({ok:true});
    expect(clicks).toEqual([{href:'blob:studio-1',download:'Memo-a.png'}]);
    expect(revoke).not.toHaveBeenCalled();
    expect(await saveFiles([])).toMatchObject({ok:false});
  }finally{click.mockRestore();}
});

test('shareFiles checks file support first, treats cancel as preview return and never triggers a second output',async()=>{
  const calls:string[]=[];
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async(data:ShareData)=>{calls.push('share:'+(data.files?.length??0));
    if(data.files?.length===2)throw new DOMException('aborted','AbortError');},configurable:true});
  const one=await shareFiles([{name:'a.png',blob:blob('a')}]);
  expect(one).toEqual({ok:true});
  const two=await shareFiles([{name:'a.png',blob:blob('a')},{name:'b.png',blob:blob('b')}]);
  expect(two).toEqual({ok:false,reason:'cancelled'});
  expect(calls).toEqual(['share:1','share:2']);
  Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});
  expect(await shareFiles([{name:'a.png',blob:blob('a')}])).toEqual({ok:false,reason:'unsupported'});
});

test('studio preferences persist only display fields after success and recall through normalizeOptions',()=>{
  const memory:Record<string,unknown>={};
  const app={loadLocalStorage:jest.fn((key:string)=>memory[key]??null),saveLocalStorage:jest.fn((key:string,value:unknown)=>{memory[key]=value;})};
  const options:ShareOptions={...defaultOptions(defaults),title:'secret title',paper:'vault/bg.png',theme:'midnight',ratio:'3:4'};
  rememberOptions(app,options);
  expect(app.saveLocalStorage).toHaveBeenCalledWith(STUDIO_PREFERENCE_KEY,expect.objectContaining({theme:'midnight',ratio:'3:4'}));
  const stored=memory[STUDIO_PREFERENCE_KEY] as Record<string,unknown>;
  expect(stored).not.toHaveProperty('title');
  expect(stored).not.toHaveProperty('paper');
  expect(JSON.stringify(stored)).not.toContain('secret title');
  expect(JSON.stringify(stored)).not.toContain('vault/bg.png');
  expect(recallOptions(app,defaults)).toMatchObject({theme:'midnight',ratio:'3:4',title:''});
  memory[STUDIO_PREFERENCE_KEY]={theme:'bogus',ratio:'9:16',width:99999,fontSize:999,lineHeight:9};
  const clamped=recallOptions(app,defaults);
  expect(clamped).toMatchObject({theme:'sticky',ratio:'9:16',width:2160,fontSize:72,lineHeight:2.2});
  // 设置未就绪时也能回退，不崩溃；无旧偏好时退回旧配置映射。
  expect(recallOptions(app).theme).toBe('sticky');
  expect(recallOptions({loadLocalStorage:()=>null,saveLocalStorage:jest.fn()},defaults).ratio).toBe('auto');
});

test('renderAll surfaces the first failure with finished pages and a zero-page run yields an empty result',async()=>{
  await expect(renderAll(0,async()=>blob('x'))).resolves.toMatchObject({pages:[]});
  let caught:unknown;
  try{await renderAll(2,async page=>{if(page===0)throw Error('oom');return blob('later');});}
  catch(error){caught=(error as {detail:unknown}).detail;}
  expect(caught).toMatchObject({failedPage:0,reason:'oom',pages:[]});
});
