/** @jest-environment jsdom */
import {act,createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {TFile} from 'obsidian';
import {installObsidianDom} from './harness/obsidianDom';
import {initializeI18n} from '../src/i18n/i18n';
import {PluginContext} from '../src/ui/pluginContext';
import type {IPluginContext} from '../src/types';
import * as dialogs from '../src/ui/modals/ConfirmDialog';
import {MemoView} from '../src/memo/View';
import {openMemos} from '../src/memo/routes';
import {storeFor} from '../src/memo/service';
const moment=jest.requireActual<typeof import('moment')>('moment');
jest.mock('obsidian',()=>({
 ...jest.requireActual<typeof import('obsidian')>('obsidian'),
 Component:class{load(){}unload(){}},
 MarkdownRenderer:{render:async(_app:unknown,text:string,el:HTMLElement)=>{el.textContent=text;}}
}));

test('main and sidebar share the daily index, live draft, filters and markdown edits',async()=>{
 installObsidianDom();
 Object.assign(window,{moment,IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
 await initializeI18n('en');
 const day=moment().format('YYYY-MM-DD');
 const file=Object.assign(new TFile(),{path:'Daily/'+day+'.md',extension:'md',basename:day,name:day+'.md'});
 let source='## memos\n- 06:30 Early reading #books\n## Tasks\n- [ ] Ordinary';
 const vault={getFiles:()=>[file],getMarkdownFiles:()=>[file],getFileByPath:()=>file,on:jest.fn(),offref:jest.fn(),
  cachedRead:async()=>source,process:async(_f:TFile,fn:(s:string)=>string)=>{source=fn(source);}};
 const app={vault,loadLocalStorage:jest.fn(),saveLocalStorage:jest.fn()};
 const plugin={app,settings:{dailyNotePath:'Daily',globalTaskFilter:'🎯 ',dailyNoteNameFormat:'yyyy-MM-dd'}} as unknown as IPluginContext;
 const host=document.body.createDiv(),root=createRoot(host);
 try{
  await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(MemoView,{sidebar:false}),h(MemoView,{sidebar:true}))));
  expect(host.querySelectorAll('[data-memo-feed] article')).toHaveLength(2);
  expect(host.textContent).toContain('Early reading');
  expect(host.textContent).not.toContain('Ordinary');
  const main=host.querySelector<HTMLElement>('[data-sidebar=false]')!;
  const rail=main.querySelector<HTMLElement>('[data-memo-rail]')!;
  expect(rail).toBeTruthy();
  expect(rail.querySelector('[data-memo-search]')).toBeTruthy();
  expect(rail.querySelectorAll('[data-memo-mode]')).toHaveLength(3);
  const click=async(selector:string)=>act(async()=>main.querySelector<HTMLButtonElement>(selector)!.click());
  expect(Array.from(rail.querySelectorAll('[data-memo-mode]')).map(b=>b.getAttribute('data-memo-mode'))).toEqual(['list','chat','timeline']);
  expect(main.querySelector('[data-memo-mode="gallery"],[data-memo-mode="calendar"],[data-memo-mode="table"]')).toBeNull();
  await click('[data-memo-mode="timeline"]');
  expect(main.dataset.memoLayout).toBe('timeline');
  await click('[data-memo-mode="list"]');
  await click('[data-memo-recent] [data-memo-date="'+day+'"]');
  expect(rail.querySelector('[aria-pressed=true][data-memo-date]')?.getAttribute('data-memo-date')).toBe(day);
  await click('[data-memo-reset]');
  await click('[data-memo-filter-toggle]');
  expect(rail.querySelector('[data-choice=memo-source]')).toBeTruthy();
  await click('[data-memo-rail-toggle]');
  expect(rail.hidden).toBe(true);
  await act(async()=>openMemos(Object.assign(plugin,{activateView:async()=>{}}) as Parameters<typeof openMemos>[0],{page:'search'}));
  expect(rail.hidden).toBe(false);
  expect(document.activeElement).toBe(rail.querySelector('[data-memo-search]'));
  await click('[data-memo-filter-toggle]');
  const dock=host.querySelector<HTMLElement>('[data-sidebar=true]')!;
  const toggle=dock.querySelector<HTMLButtonElement>('[data-memo-rail-toggle]')!;
  await act(async()=>toggle.click());
  const input=dock.querySelector<HTMLInputElement>('[data-memo-search]')!;
  const enter=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
  await act(async()=>{
   input.focus();
   input.dispatchEvent(enter);
  });
  expect(enter.defaultPrevented).toBe(true);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(toggle);
  for(const view of [main,dock]){
   const compose=view.querySelector('[data-memo-compose]')!;
   expect(compose.querySelector('[data-memo-task],[aria-label="Preview"],[aria-label="Time"]')).toBeNull();
   const submit=compose.querySelector<HTMLButtonElement>('[data-memo-input-box] [data-memo-submit]')!;
   expect(submit.textContent?.trim()).toBeTruthy();
   expect(submit.disabled).toBe(true);
   expect(submit.closest('[data-memo-input-box]')?.querySelector('textarea')).toBeTruthy();
  }
  const store=storeFor(plugin);
  await act(async()=>store.local({draft:'Shared text'}));
  expect(Array.from(host.querySelectorAll('textarea')).map(x=>x.value)).toEqual(['Shared text','Shared text']);
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-memo-compose] [data-intent=primary]')!.click());
  expect(source).toContain('Shared text\n## Tasks');
  await act(async()=>store.load());
  expect(host.querySelectorAll('[data-memo-feed] article')).toHaveLength(4);
  for(const sidebar of [false,true]){
   const panel=host.querySelector<HTMLElement>('[data-sidebar='+sidebar+']')!;
   const area=panel.querySelector('textarea')!;
   const content='今天的随想 '+sidebar+' #test';
   await act(async()=>{
    area.focus();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(area,content);
    area.dispatchEvent(new Event('input',{bubbles:true}));
    area.dispatchEvent(new Event('select',{bubbles:true}));
   });
   await act(async()=>panel.querySelector<HTMLButtonElement>('[data-memo-submit]')!.click());
   expect(source).toContain(content);
   expect(host.querySelectorAll('[data-memo-submit]')).toHaveLength(2);
   expect(area.value).toBe('');
  }
  await act(async()=>host.querySelector<HTMLElement>('[data-memo-markdown]')!.dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));
  expect(host.querySelector('article textarea')).toBeTruthy();
 }finally{
  await act(async()=>root.unmount());
  expect(vault.offref).toHaveBeenCalledTimes(4);
  host.remove();
 }
});

test('three layouts return the same records and keep query, selection, date and draft; retired layouts are gone',async()=>{
  installObsidianDom();
  Object.assign(window,{moment,IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
  await initializeI18n('en');
  const day=moment().format('YYYY-MM-DD');
  const earlier=moment().subtract(1,'days').format('YYYY-MM-DD');
  const files=[day,earlier].map(d=>Object.assign(new TFile(),{path:'Daily/'+d+'.md',extension:'md',basename:d,name:d+'.md'}));
  const sources:Record<string,string>={
    ['Daily/'+day+'.md']:'## memos\n- 09:00 Queue idle #lab\n- 10:00 A longer note about tiles #lab/gpu\n## Tasks\n- [ ] Ordinary',
    ['Daily/'+earlier+'.md']:'## memos\n- 08:00 Yesterday #lab\n- 23:50 Late #life'};
  const vault={getFiles:()=>files,getMarkdownFiles:()=>files,getFileByPath:(p:string)=>files.find(f=>f.path===p),on:jest.fn(),offref:jest.fn(),
   cachedRead:async(f:TFile)=>sources[f.path],process:async(_f:TFile,fn:(s:string)=>string)=>{sources[_f.path]=fn(sources[_f.path]);}};
  const app={vault,loadLocalStorage:jest.fn(),saveLocalStorage:jest.fn()};
  const plugin={app,settings:{dailyNotePath:'Daily',globalTaskFilter:'🎯 ',dailyNoteNameFormat:'yyyy-MM-DD',memo:{layout:'chat'}}} as unknown as IPluginContext;
  const host=document.body.createDiv(),root=createRoot(host);
  const keys=()=>Array.from(host.querySelectorAll('[data-memo-feed] article')).map(a=>a.textContent);
  const main=()=>host.querySelector<HTMLElement>('[data-memo]')!;
  const click=async(selector:string)=>act(async()=>host.querySelector<HTMLButtonElement>(selector)!.click());
  try{
    await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(MemoView))));
    // A valid stored layout loads as-is; only three modes are offered.
    expect(main().dataset.memoLayout).toBe('chat');
    expect(host.querySelectorAll('[data-memo-mode]')).toHaveLength(3);
    expect(host.querySelector('[data-memo-gallery],[data-memo-profile],[data-memo-layout=table],[data-memo-layout=calendar]')).toBeNull();
    const ids=keys();
    expect(ids).toHaveLength(4);
    // Filter by tag, then select two records.
    const search=host.querySelector<HTMLInputElement>('[data-memo-search]')!;
    await act(async()=>{
      search.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,'#lab');
      search.dispatchEvent(new Event('input',{bubbles:true}));
    });
    expect(keys()).toHaveLength(3);
    const select=host.querySelector<HTMLButtonElement>('article [aria-label="Select"]')!;
    await act(async()=>select.click());
    const draft=host.querySelector<HTMLTextAreaElement>('textarea')!;
    await act(async()=>{
      draft.focus();
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(draft,'Unsent draft');
      draft.dispatchEvent(new Event('input',{bubbles:true}));
    });
    const before=keys();
    for(const mode of ['timeline','list','chat']){
      await click('[data-memo-mode="'+mode+'"]');
      expect(main().dataset.memoLayout).toBe(mode);
      // MEM-202.5 constrains the identity set; each layout owns its reading order.
      expect(keys().slice().sort()).toEqual(before.slice().sort());
      expect(host.querySelector<HTMLInputElement>('[data-memo-search]')!.value).toBe('#lab');
      expect(host.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('Unsent draft');
      expect(host.querySelector('article[data-selected=true]')).toBeTruthy();
      expect(host.querySelector('[data-memo-mode="'+mode+'"]')?.getAttribute('aria-pressed')).toBe('true');
    }
    // Heatmap day filter narrows to that day only; reset restores the query-free view.
    await click('[data-memo-recent] [data-memo-date="'+earlier+'"]');
    expect(keys()).toHaveLength(1);
    expect(host.querySelector('[aria-pressed=true][data-memo-date]')?.getAttribute('data-memo-date')).toBe(earlier);
    await click('[data-memo-reset]');
    expect(keys()).toHaveLength(4);
    // The layout and the draft survive a reset.
    expect(main().dataset.memoLayout).toBe('chat');
    expect(host.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe('Unsent draft');
    // The Browse section still exposes the type filter (tasks, media and links
    // live in that menu) and the Today entry beside the three layouts.
    const browse=host.querySelector<HTMLElement>('[data-memo-library]')!;
    expect(browse.querySelector('[data-choice=memo-page]')).toBeTruthy();
    expect(browse.textContent).toContain('Today');
    // The search placeholder still advertises tag search.
    expect(host.querySelector('[data-memo-search]')?.getAttribute('placeholder')).toContain('#tags');
    // MEM-203: the focus styles key off the latest input modality on the root.
    const modality=()=>main().getAttribute('data-memo-input');
    expect(modality()).toBe('pointer');
    await act(async()=>main().dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true})));
    expect(modality()).toBe('keyboard');
    await act(async()=>{
      const event=new MouseEvent('pointerdown',{bubbles:true});
      Object.defineProperty(event,'pointerType',{value:'mouse'});
      main().dispatchEvent(event);
    });
    expect(modality()).toBe('pointer');
    await act(async()=>{
      const event=new MouseEvent('pointerdown',{bubbles:true});
      Object.defineProperty(event,'pointerType',{value:'touch'});
      main().dispatchEvent(event);
    });
    expect(modality()).toBe('touch');
    // A host that reports no pointer type leaves the modality untouched.
    await act(async()=>main().dispatchEvent(new MouseEvent('pointerdown',{bubbles:true})));
    expect(modality()).toBe('touch');
    // Clicking a text field does not flip the root to keyboard.
    await act(async()=>{
      const event=new MouseEvent('pointerdown',{bubbles:true});
      Object.defineProperty(event,'pointerType',{value:'mouse'});
      host.querySelector<HTMLInputElement>('[data-memo-search]')!.dispatchEvent(event);
    });
    expect(modality()).toBe('pointer');
  }finally{
    await act(async()=>root.unmount());
    expect(vault.offref).toHaveBeenCalledTimes(4);
    host.remove();
  }
});

// A small host for the layout behaviour tests. Returns helpers bound to one view.
async function memoHost(sources:Record<string,string>,memo:object={}){
  installObsidianDom();
  Object.assign(window,{moment,IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
  await initializeI18n('en');
  const files=Object.keys(sources).map(path=>{
    const d=path.match(/(\d{4}-\d\d-\d\d)\.md$/)![1];
    return Object.assign(new TFile(),{path,extension:'md',basename:d,name:d+'.md'});
  });
  const folders=new Set<string>();
  const vault={getFiles:()=>files,getMarkdownFiles:()=>files,getFileByPath:(p:string)=>files.find(f=>f.path===p),
   getAbstractFileByPath:(p:string)=>files.find(f=>f.path===p)??(folders.has(p)?{path:p}:null),
   createFolder:async(path:string)=>{folders.add(path);return {path};},
   create:async(path:string,text:string)=>{
    const base=path.split('/').pop()!.slice(0,-3);
    const file=Object.assign(new TFile(),{path,extension:'md',basename:base,name:base+'.md'});
    files.push(file);sources[path]=text;return file;
   },
   on:jest.fn(),offref:jest.fn(),cachedRead:async(f:TFile)=>sources[f.path],
   process:async(_f:TFile,fn:(s:string)=>string)=>{sources[_f.path]=fn(sources[_f.path]);}};
  const app={vault,loadLocalStorage:jest.fn(),saveLocalStorage:jest.fn()};
  const plugin={app,settings:{dailyNotePath:'Daily',globalTaskFilter:'🎯 ',dailyNoteNameFormat:'yyyy-MM-DD',memo}} as unknown as IPluginContext;
  const host=document.body.createDiv(),root=createRoot(host);
  await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(MemoView))));
  const main=()=>host.querySelector<HTMLElement>('[data-memo]')!;
  const click=async(selector:string)=>act(async()=>host.querySelector<HTMLButtonElement>(selector)!.click());
  const texts=()=>Array.from(host.querySelectorAll('[data-memo-feed] article')).map(a=>a.querySelector('time')!.textContent);
  const type=async(value:string)=>{
    const search=host.querySelector<HTMLInputElement>('[data-memo-search]')!;
    await act(async()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(search,value);
      search.dispatchEvent(new Event('input',{bubbles:true}));
    });
  };
  const close=async()=>{
    await act(async()=>root.unmount());
    expect(vault.offref).toHaveBeenCalledTimes(4);
    host.remove();
  };
  return {host,main,click,texts,type,close,plugin};
}

const twoDays={
  'Daily/2026-12-20.md':'## memos\n- 07:00 A early\n- 07:20 A same session\n- 08:20 A thirty minutes later\n- 23:00 A late',
  'Daily/2026-12-21.md':'## memos\n- 00:10 B after midnight\n- 09:00 B morning',
};

test('MEM-202.4: common categories are direct shortcuts, with tasks, media and links still reachable',async()=>{
  const h=await memoHost(twoDays);
  try{
    const library=h.main().querySelector<HTMLElement>('[data-memo-library]')!;
    // The everyday entries are one click each, in this order.
    const shortcuts=Array.from(library.querySelectorAll('[data-memo-page]')).map(b=>b.getAttribute('data-memo-page'));
    expect(shortcuts).toEqual(['all','today','pin','review','past','archive','trash']);
    expect(library.querySelector('[data-memo-page="all"]')?.getAttribute('aria-pressed')).toBe('true');
    // Tasks, media and links stay available through the type filter.
    expect(library.querySelector('[data-choice=memo-page]')).toBeTruthy();
    // Today narrows to the current day only and resets back.
    await h.click('[data-memo-page="today"]');
    expect(h.main().querySelector('[data-memo-page="today"]')?.getAttribute('aria-pressed')).toBe('true');
    await h.click('[data-memo-page="all"]');
    expect(h.texts()).toHaveLength(6);
    // Each shortcut switches the active page; the heading names it.
    await h.click('[data-memo-page="pin"]');
    expect(h.main().querySelector('[data-memo-heading] strong')?.textContent).toBe('Pinned');
    expect(h.texts()).toHaveLength(0);
  }finally{await h.close();}
});

test('A06: chat reads oldest first, keeps the composer at the bottom and marks session breaks',async()=>{
  const h=await memoHost(twoDays);
  try{
    await h.click('[data-memo-mode="chat"]');
    // Oldest first, so the newest record is last.
    expect(h.texts()).toEqual([
      '2026-12-20 · 07:00','2026-12-20 · 07:20','2026-12-20 · 08:20','2026-12-20 · 23:00','2026-12-21 · 00:10','2026-12-21 · 09:00']);
    // The composer sits after the feed; the list layout keeps it above.
    const body=h.main().querySelector('[data-memo-body]')!;
    expect(body.lastElementChild?.matches('[data-memo-compose]')).toBe(true);
    await h.click('[data-memo-mode="list"]');
    expect(h.main().querySelector('[data-memo-body]')!.lastElementChild?.matches('[data-memo-compose]')).toBe(false);
    await h.click('[data-memo-mode="chat"]');
    // A separator opens the first session and appears on a day change or after 30 minutes.
    const breaks=h.host.querySelectorAll('[data-memo-chat-break]');
    expect(breaks).toHaveLength(5);
    // 07:20 follows 07:00 by 20 minutes: same session, so no break before it.
    const times=Array.from(h.host.querySelectorAll('[data-memo-chat-break]')).map(b=>b.getAttribute('data-memo-chat-break'));
    expect(times).toEqual(['2026-12-20 07:00','2026-12-20 08:20','2026-12-20 23:00','2026-12-21 00:10','2026-12-21 09:00']);
    // Leaving chat restores the composer position chosen by the user's setting.
    await h.click('[data-memo-mode="timeline"]');
    expect(h.host.querySelector('[data-memo-chat-break]')).toBeNull();
  }finally{await h.close();}
});

test('A06: the feed follows the tail only while the reader is at the end and offers a way back',async()=>{
  let sources={...twoDays};
  const h=await memoHost(sources);
  try{
    await h.click('[data-memo-mode="chat"]');
    const feed=()=>h.host.querySelector<HTMLElement>('[data-memo-feed] > div')!;
    // jsdom has no layout, so drive the geometry the hook reads.
    const atEnd=()=>{
      Object.defineProperty(feed(),'scrollHeight',{value:1000,configurable:true});
      Object.defineProperty(feed(),'clientHeight',{value:500,configurable:true});
      feed().scrollTop=500;
      feed().dispatchEvent(new Event('scroll',{bubbles:true}));
    };
    const scrolledUp=()=>{
      feed().scrollTop=100;
      feed().dispatchEvent(new Event('scroll',{bubbles:true}));
    };
    await act(async()=>atEnd());
    expect(h.host.querySelector('[data-memo-up]')).toBeTruthy();
    // Sending from the end appends and keeps the view at the tail.
    const area=h.host.querySelector<HTMLTextAreaElement>('textarea')!;
    const send=async(text:string)=>{
      await act(async()=>{
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(area,text);
        area.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await h.click('[data-memo-submit]');
      // capture() schedules the incremental index commit; explicitly finish the
      // reload here so this test observes the view after the new record arrives.
      await act(async()=>storeFor(h.plugin).load());
    };
    await send('Fresh from the end');
    expect(h.host.textContent).toContain('Fresh from the end');
    expect(feed().scrollTop).toBe(feed().scrollHeight);
    expect(h.host.querySelector('[data-memo-back-latest]')).toBeNull();
    // Scrolling up pins the reading position: a new record shows a return control, not a jump.
    await act(async()=>scrolledUp());
    expect(h.host.querySelector('[data-memo-up]')).toBeNull();
    const before= h.host.querySelectorAll('[data-memo-feed] article').length;
    await send('Arrived while reading');
    expect(h.host.querySelectorAll('[data-memo-feed] article')).toHaveLength(before+1);
    expect(h.host.querySelector('[data-memo-back-latest]')).toBeTruthy();
    expect(h.host.textContent).toContain('Arrived while reading');
    // The return control goes back to the newest record and dismisses itself.
    await h.click('[data-memo-back-latest]');
    expect(h.host.querySelector('[data-memo-back-latest]')).toBeNull();
  }finally{await h.close();}
});

test('A07: timeline groups by local day with counts, folds days independently and keeps pinned records in their day',async()=>{
  const h=await memoHost(twoDays);
  try{
    const store=storeFor(h.plugin);
    await act(async()=>store.mark(store.snapshot().items.filter(row=>row.body==='A late'),{pin:true}));
    await h.click('[data-memo-mode="timeline"]');
    const days=Array.from(h.host.querySelectorAll('[data-memo-day]'));
    expect(days.map(d=>d.getAttribute('data-memo-day'))).toEqual(['2026-12-21','2026-12-20']);
    // Each heading shows how many records that day contributes.
    expect(days[0].querySelector('[data-memo-day-count]')?.textContent).toBe('2');
    expect(days[1].querySelector('[data-memo-day-count]')?.textContent).toBe('4');
    // The pinned record stays inside its own day instead of floating to the top.
    const pinned=h.host.querySelector('[data-memo-day="2026-12-20"] article[data-pinned="true"]');
    expect(pinned).toBeTruthy();
    expect(h.host.querySelector('[data-memo-day="2026-12-21"] article[data-pinned="true"]')).toBeNull();
    // Folding one day leaves the other expanded.
    await act(async()=>h.host.querySelector<HTMLButtonElement>('[data-memo-day="2026-12-20"] [data-memo-day-toggle]')!.click());
    expect(h.host.querySelector('[data-memo-day="2026-12-20"]')?.getAttribute('data-memo-day-open')).toBe('false');
    expect(h.host.querySelector('[data-memo-day="2026-12-21"]')?.getAttribute('data-memo-day-open')).toBe('true');
    expect(h.host.querySelectorAll('[data-memo-day="2026-12-20"] article')).toHaveLength(0);
    expect(h.host.querySelectorAll('[data-memo-day="2026-12-21"] article')).toHaveLength(2);
    // The count stays visible while folded, and the day can be opened again.
    expect(h.host.querySelector('[data-memo-day="2026-12-20"] [data-memo-day-count]')?.textContent).toBe('4');
    await act(async()=>h.host.querySelector<HTMLButtonElement>('[data-memo-day="2026-12-20"] [data-memo-day-toggle]')!.click());
    expect(h.host.querySelectorAll('[data-memo-day="2026-12-20"] article')).toHaveLength(4);
    // Switching the date filter to a single day shows only that day's group.
    await h.click('[data-memo-recent] [data-memo-date="2026-12-20"]');
    expect(Array.from(h.host.querySelectorAll('[data-memo-day]')).map(d=>d.getAttribute('data-memo-day'))).toEqual(['2026-12-20']);
  }finally{await h.close();}
});

test('A07: review keeps its scheduled order in the timeline and folds do not reorder records',async()=>{
  const sources={'Daily/2026-12-20.md':'## memos\n- 07:00 First card\n- 08:00 Second card\n- 09:00 Third card'};
  const h=await memoHost(sources);
  try{
    const store=storeFor(h.plugin);
    await act(async()=>store.mark(store.snapshot().items,{due:moment().format('YYYY-MM-DD')}));
    await h.click('[data-memo-page="review"]');
    // Reverse the time order: the timeline keeps the user's order inside a day.
    await h.click('[data-memo-mode="timeline"]');
    expect(Array.from(h.host.querySelectorAll('[data-memo-day] article time')).map(t=>t.textContent)).toEqual([
      '2026-12-20 · 09:00','2026-12-20 · 08:00','2026-12-20 · 07:00']);
    await h.click('[data-memo-filter-toggle]');
    await h.click('[aria-label="Reverse time order"]');
    const times=Array.from(h.host.querySelectorAll('[data-memo-day] article time')).map(t=>t.textContent);
    expect(times).toEqual(['2026-12-20 · 07:00','2026-12-20 · 08:00','2026-12-20 · 09:00']);
    // Folding and unfolding does not change that order.
    await act(async()=>h.host.querySelector<HTMLButtonElement>('[data-memo-day-toggle]')!.click());
    await act(async()=>h.host.querySelector<HTMLButtonElement>('[data-memo-day-toggle]')!.click());
    expect(Array.from(h.host.querySelectorAll('[data-memo-day] article time')).map(t=>t.textContent)).toEqual(times);
  }finally{await h.close();}
});

test.each([false,true])('only trash offers permanent deletion and cancellation preserves it (mobile %s)',async mobile=>{
  const {Platform}=await import('obsidian');
  const original={isMobile:Platform.isMobile,isPhone:Platform.isPhone};
  const path='Daily/2026-12-23.md';
  const sources={[path]:'## memos\n- 08:00 Keep\n<!--gc-memo-trash:%2D%2009%3A00%20Discard-->\n## Other\nBody'};
  const before=sources[path];
  const confirm=jest.spyOn(dialogs,'showConfirmDialog').mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  Object.assign(Platform,{isMobile:mobile,isPhone:mobile});
  const view=await memoHost(sources);
  try{
    const menu=async()=>{
      await view.click('article [aria-label="More actions"]');
      const menus=document.querySelectorAll('[role=menu]');
      return Array.from(menus[menus.length-1].querySelectorAll<HTMLButtonElement>('[role=menuitem]'));
    };
    const actions=await menu();
    expect(actions.map(b=>b.textContent)).toContain('Move to trash');
    expect(actions.map(b=>b.textContent)).not.toContain('Delete permanently');
    await view.click('article [aria-label="More actions"]');
    await view.click('[data-memo-page=trash]');
    for(const ok of [false,true]){
      const items=await menu();
      expect(items.map(b=>b.textContent)).toContain('Restore');
      const purge=items.find(b=>b.textContent==='Delete permanently');
      expect(purge).toBeDefined();
      await act(async()=>purge!.click());
      expect(confirm).toHaveBeenCalledWith(view.plugin.app,'Delete permanently',expect.stringContaining('Discard'),expect.objectContaining({isDestructive:true}));
      expect(sources[path]).toBe(ok?'## memos\n- 08:00 Keep\n## Other\nBody':before);
    }
    expect(view.texts()).toHaveLength(0);
  }finally{
    confirm.mockRestore();
    Object.assign(Platform,original);
    await view.close();
  }
});
