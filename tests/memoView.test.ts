/** @jest-environment jsdom */
import {act,createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {TFile} from 'obsidian';
import {installObsidianDom} from './harness/obsidianDom';
import {initializeI18n} from '../src/i18n/i18n';
import {PluginContext} from '../src/ui/pluginContext';
import type {IPluginContext} from '../src/types';
import {MemoView} from '../src/memo/View';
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
