/** @jest-environment jsdom */
import { act, createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { initializeI18n } from '../src/i18n/i18n';
import { installObsidianDom } from './harness/obsidianDom';
import { PluginContext } from '../src/ui/pluginContext';
import type { IPluginContext } from '../src/types';
import { defaults } from '../src/memo/model';
import { EditorField } from '../src/memo/editorField';

test('format selection, switch to visual mode, undo, select tag and avoid submitting IME',async()=>{
 installObsidianDom();
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
 await initializeI18n('en');
 const host=document.body.createDiv();
 const root=createRoot(host);
 const plugin={} as IPluginContext;
 const save=jest.fn();
 function Harness(){
  const [text,change]=useState('abc def');
  return h(EditorField,{config:defaults,text,change,tags:['#hi'],save,dialog:false,focus:false,busy:false,attach:jest.fn(),error:jest.fn()});
 }
 const click=async(label:string)=>act(async()=>host.querySelector<HTMLButtonElement>('[aria-label="'+label+'"]')!.click());
 const area=()=>host.querySelector('textarea')!;
 try{
  await act(async()=>root.render(h(PluginContext.Provider,{value:plugin},h(Harness))));
  await act(async()=>{
   area().focus();
   area().setSelectionRange(0,3);
   area().dispatchEvent(new Event('select',{bubbles:true}));
  });
  await click('Bold');
  expect(area().value).toBe('**abc** def');
  await click('Visual editor');
  expect(host.querySelector('strong')?.textContent).toBe('abc');
  await click('Visual editor');
  await act(async()=>{area().dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'z',ctrlKey:true}));});
  expect(area().value).toBe('abc def');
  await act(async()=>{area().setSelectionRange(7,7);area().dispatchEvent(new Event('select',{bubbles:true}));});
  await click('Insert tag');
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-editor-options] button')!.click());
  expect(area().value).toBe('abc def #hi ');
  await act(async()=>{area().dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter',ctrlKey:true,isComposing:true}));});
  expect(save).not.toHaveBeenCalled();
  await act(async()=>{area().dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Enter',ctrlKey:true}));});
  expect(save).toHaveBeenCalledTimes(1);
 }finally{
  await act(async()=>root.unmount());
  host.remove();
 }
});
