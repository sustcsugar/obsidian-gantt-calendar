/** @jest-environment jsdom */
import {act,createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {TFile} from 'obsidian';
import {installObsidianDom} from './harness/obsidianDom';
import {initializeI18n} from '../src/i18n/i18n';
import {PluginContext} from '../src/ui/pluginContext';
import type {IPluginContext} from '../src/types';
import {MemoView} from '../src/memo/View';

// Masking a memo must be a pure state switch: the rendered body and the card
// layout keep their DOM identity, the dots share the body's type, and the hidden
// text cannot be selected, read or activated while masked.
const moment=jest.requireActual<typeof import('moment')>('moment');
jest.mock('obsidian',()=>({
 ...jest.requireActual<typeof import('obsidian')>('obsidian'),
 Component:class{load(){}unload(){}},
 MarkdownRenderer:{render:async(_app:unknown,text:string,el:HTMLElement)=>{el.textContent=text;}}
}));

async function memoHost(memo:object,sidebar=false){
 installObsidianDom();
 Object.assign(window,{moment,IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
 await initializeI18n('en');
 const day=moment().format('YYYY-MM-DD');
 const file=Object.assign(new TFile(),{path:'Daily/'+day+'.md',extension:'md',basename:day,name:day+'.md'});
 const source='## memos\n- 09:00 Mixed 中英文 body **bold** #tag #恋爱/日常 #恋爱/日常\n- 10:00 Second record with a link [[Note]]\n## Tasks\n- [ ] Ordinary';
 const vault={getFiles:()=>[file],getMarkdownFiles:()=>[file],getFileByPath:()=>file,on:jest.fn(),offref:jest.fn(),cachedRead:async()=>source};
 const app={vault,loadLocalStorage:jest.fn(),saveLocalStorage:jest.fn()};
 const plugin={app,settings:{dailyNotePath:'Daily',globalTaskFilter:'🎯 ',dailyNoteNameFormat:'yyyy-MM-DD',memo}} as unknown as IPluginContext;
 const host=document.body.createDiv(),root=createRoot(host);
 await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(MemoView,{sidebar}))));
 const click=async(selector:string)=>act(async()=>host.querySelector<HTMLButtonElement>(selector)!.click());
 const close=async()=>{await act(async()=>root.unmount());host.remove();};
 return {host,click,close,vault};
}

test.each([true,false])('late inline tags filter once and respect masking (sidebar=%s)',async sidebar=>{
 const {host,click,close}=await memoHost({},sidebar);
 try{
  const cards=()=>host.querySelectorAll('[data-memo-feed] article');
  const body=Array.from(host.querySelectorAll('[data-memo-markdown]')).find(el=>el.textContent?.includes('#恋爱'))!;
  expect(body.closest('article')!.querySelector('footer')).toBeNull();
  const globalSearch=jest.fn();
  // Simulate links inserted after MarkdownRenderer resolves.
  function link(className:string){
   const a=document.createElement('a');
   a.className=className;
   a.href='#恋爱/日常';
   const span=document.createElement('span');
   span.textContent='#恋爱/日常';
   a.append(span);
   a.addEventListener('click',globalSearch);
   body.append(a);
   return a;
  }
  const first=link('tag'),second=link('tag');
  const code=document.createElement('code');
  code.append(link('tag'));
  body.append(code);
  link('internal-link').click();
  code.querySelector('a')!.click();
  expect(globalSearch).toHaveBeenCalledTimes(2);
  globalSearch.mockClear();
  expect(cards()).toHaveLength(2);
  await act(async()=>second.querySelector('span')!.click());
  expect(cards()).toHaveLength(1);
  const search=host.querySelector<HTMLInputElement>('[data-memo-search]')!;
  expect(search.value).toBe('#恋爱/日常');
  await click('[aria-label="Mask text"]');
  expect(search.value).toBe('');
  await click('[data-memo-reset]');
  await act(async()=>first.click());
  expect(cards()).toHaveLength(2);
  await click('[aria-label="Mask text"]');
  for(const key of ['Enter',' ']){
   const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
   await act(async()=>{first.dispatchEvent(event);});
   expect(event.defaultPrevented).toBe(true);
   expect(cards()).toHaveLength(1);
   await click('[data-memo-reset]');
   expect(cards()).toHaveLength(2);
  }
  expect(globalSearch).not.toHaveBeenCalled();
 }finally{await close();}
});

const firstCard=(host:HTMLElement)=>host.querySelector<HTMLElement>('[data-memo-feed] article')!;

test('masking keeps the body and card nodes mounted and only flips state attributes',async()=>{
 const view=await memoHost({});
 try{
  const card=firstCard(view.host);
  const body=card.querySelector<HTMLElement>('[data-memo-markdown]')!;
  const content=body.closest('[data-memo-content]')!;
  const layout=card.querySelector<HTMLElement>('[data-memo-fold]')!;
  const subscriptions=view.vault.on.mock.calls.length;
  const text=body.textContent;
  expect(text).toMatch(/Mixed 中英文 body|Second record/);
  expect(card.querySelector('[data-memo-mask]')).toBeNull();
  await view.click('[aria-label="Mask text"]');
  expect(view.host.querySelector('[data-memo]')!.getAttribute('data-masked')).toBe('true');
  // Same nodes: nothing was remounted and nothing re-subscribed to the vault.
  expect(firstCard(view.host)).toBe(card);
  expect(view.vault.on.mock.calls.length).toBe(subscriptions);
  expect(card.querySelector('[data-memo-markdown]')).toBe(body);
  expect(card.contains(body)).toBe(true);
  expect(card.contains(layout)).toBe(true);
  expect(card.querySelector('[data-memo-content]')).toBe(content);
  // Hidden text is inert, unselected and excluded from assistive technology.
  expect(content.getAttribute('data-masked')).toBe('true');
  expect(content.hasAttribute('inert')).toBe(true);
  expect(content.getAttribute('aria-hidden')).toBe('true');
  // The dots are present, decorative and not part of the selectable text.
  const dots=card.querySelector<HTMLElement>('[data-memo-mask]')!;
  expect(dots.getAttribute('aria-hidden')).toBe('true');
  expect(dots.textContent).toMatch(/^•+$/);
  // Revealing the single card restores the same nodes with the state cleared.
  await act(async()=>card.querySelector<HTMLButtonElement>('[aria-label="Toggle mask"]')!.click());
  expect(card.querySelector('[data-memo-mask]')).toBeNull();
  expect(content.hasAttribute('inert')).toBe(false);
  expect(content.getAttribute('aria-hidden')).not.toBe('true');
  expect(content.getAttribute('data-masked')).toBe('false');
  expect(card.querySelector('[data-memo-markdown]')).toBe(body);
  expect(body.textContent).toBe(text);
  // The global unmask keeps identity as well.
  await view.click('[aria-label="Mask text"]');
  expect(view.host.querySelector('[data-memo]')!.getAttribute('data-masked')).toBe('false');
  expect(card.querySelector('[data-memo-markdown]')).toBe(body);
  expect(card.querySelector('[data-memo-mask]')).toBeNull();
 }finally{await view.close();}
});

test('masked cards expose no text to selection or the accessibility tree',async()=>{
 const view=await memoHost({mask:true});
 try{
  const card=firstCard(view.host);
  const content=card.querySelector<HTMLElement>('[data-memo-content]')!;
  expect(content.hasAttribute('inert')).toBe(true);
  // Only the decorative dots are visible text; the source path and tags follow
  // the body into the hidden region.
  expect(card.querySelector('[data-memo-mask]')!.getAttribute('aria-hidden')).toBe('true');
  expect(card.querySelector('[data-memo-markdown]')!.closest('[data-memo-content]')).toBe(content);
  for(const footer of card.querySelectorAll('footer'))expect(content.contains(footer)).toBe(true);
  // Hidden content is not reachable by Tab either.
  content.querySelectorAll<HTMLElement>('a,button,input,textarea,[tabindex]').forEach(el=>{
   expect(el.closest('[inert]')).toBe(content);
  });
  expect(view.host.querySelector('[data-memo]')!.getAttribute('data-masked')).toBe('true');
 }finally{await view.close();}
});

test('masking does not touch the memo source text',async()=>{
 const view=await memoHost({});
 try{
  const before=view.host.querySelector('[data-memo-markdown]')!.textContent;
  await view.click('[aria-label="Mask text"]');
  await view.click('[aria-label="Mask text"]');
  expect(view.host.querySelector('[data-memo-markdown]')!.textContent).toBe(before);
 }finally{await view.close();}
});
