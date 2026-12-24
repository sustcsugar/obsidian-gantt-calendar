/** @jest-environment jsdom */
import {act} from 'react';
import {installObsidianDom} from './harness/obsidianDom';
import {initializeI18n} from '../src/i18n/i18n';
import {HomeSettingsBuilder} from '../src/settings/builders/HomeSettingsBuilder';
import {ProjectSettingsBuilder} from '../src/settings/builders/ProjectSettingsBuilder';
import {releaseSettingChoices} from '../src/settings/settingChoice';
import {DEFAULT_SETTINGS} from '../src/settings/constants';
import type {BuilderConfig} from '../src/settings/types';

jest.mock('obsidian',()=>({
 ...jest.requireActual<typeof import('obsidian')>('obsidian'),AbstractInputSuggest:class {},setIcon:jest.fn(),
 SettingGroup:class {
  listEl:HTMLElement;
  constructor(el:HTMLElement){this.listEl=el.createDiv();}
  setHeading(){return this;}
  addSetting(build:(setting:unknown)=>void){
   const settingEl=this.listEl.createDiv('setting-item'),nameEl=settingEl.createDiv(),controlEl=settingEl.createDiv();
   build({settingEl,nameEl,controlEl,setName(n:string){nameEl.textContent=n;return this;},setDesc(){return this;},
    addButton(cb:(button:unknown)=>void){cb({setButtonText(){return this;},onClick(){return this;}});},
    addText(cb:(input:unknown)=>void){
     const inputEl=controlEl.createEl('input');
     cb({inputEl,setValue(v:string){inputEl.value=v;return this;},setPlaceholder(){return this;},
      onChange(fn:(v:string)=>void){inputEl.oninput=()=>fn(inputEl.value);return this;}});return this;
    }});
   return this;
  }
 }
}));
beforeAll(async()=>{installObsidianDom();Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});await initializeI18n('en');});
function fixture(){
 const settings={...DEFAULT_SETTINGS,yearHeatmapEnabled:false};
 const containerEl=document.body.createDiv();
 const cfg={containerEl,plugin:{settings,saveSettings:jest.fn(),refreshCalendarViews:jest.fn()},onRefreshSettings:jest.fn()} as unknown as BuilderConfig;
 return {settings,containerEl,cfg};
}
test('Home module tiles retain switch semantics and heatmap changes rebuild dependent controls',async()=>{
 const {settings,containerEl,cfg}=fixture();
 await act(async()=>new HomeSettingsBuilder(cfg).render());
 try{
  const tiles=containerEl.querySelectorAll<HTMLButtonElement>('[data-gc-tile] [role=switch]');
  expect(tiles).toHaveLength(3);
  await act(async()=>tiles[0].click());
  expect(settings.homeHideFocus).toBe(true);
  expect(tiles[0].getAttribute('aria-checked')).toBe('false');
  await act(async()=>containerEl.querySelector<HTMLButtonElement>('[data-gc-grid=annual] [aria-checked=false]')!.click());
  expect(settings.yearHeatmapEnabled).toBe(true);
  expect(cfg.onRefreshSettings).toHaveBeenCalledTimes(1);
 }finally{await act(async()=>releaseSettingChoices(containerEl));containerEl.remove();}
});
test('Project defaults preview respects folder, heading and the root directory',()=>{
 const {settings,containerEl,cfg}=fixture();
 new ProjectSettingsBuilder(cfg).render();
 for(const [key,value] of [['projectFolder','Work'],['projectHeading','Queue'],['projectFolder','']]){
  const input=containerEl.querySelector<HTMLInputElement>('[data-gc-field='+key+'] input')!;
  input.value=value;input.dispatchEvent(new Event('input'));
  expect(containerEl.querySelector('[data-gc-project-preview]')?.textContent).toContain(value);
 }
 expect(settings.projectHeading).toBe('Queue');
 expect(containerEl.querySelector('[data-gc-project-preview]')?.textContent).toMatch(/^Example.md.*## Queue/);
 containerEl.remove();
});

import { groupSwitchRows } from '../src/settings/settingChoice';
test('flat switch groups respect intervening fields and preserve original nodes',()=>{
 const page=document.body.createDiv();
 const items=Array.from({length:5},()=>page.createDiv());
 for(const i of [0,1,3,4])items[i].dataset.gcSwitchRow='';
 groupSwitchRows(page);
 expect(page.children).toHaveLength(3);
 expect(page.children[1]).toBe(items[2]);
 expect(page.children[2].firstChild).toBe(items[3]);
 page.remove();
});
