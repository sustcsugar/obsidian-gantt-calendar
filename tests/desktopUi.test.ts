/** @jest-environment jsdom */
import { act,createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { installObsidianDom } from './harness/obsidianDom';
import { initializeI18n } from '../src/i18n/i18n';
import { Modal } from '../src/ui/components/Modal';
import { PriorityMenu } from '../src/ui/modals/PriorityMenu';
import { createStatusColor } from '../src/settings/components/statusColor';
import { TaskStatusCard } from '../src/settings/components/TaskStatusCard';
import { DEFAULT_TASK_STATUSES, MACARON_COLORS } from '../src/tasks/taskStatus';
import { SettingsStatusCardClasses } from '../src/utils/bem';
import { Platform } from 'obsidian';

beforeEach(async()=>{
 installObsidianDom();
 Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addListener(){},removeListener(){}})});
 await initializeI18n('zh');
});
test('desktop modal is named and keeps tab focus inside the active surface',async()=>{
 const host=document.body.createDiv(),root=createRoot(host);
 try{
  await act(async()=>root.render(createElement(Modal,{open:true,title:'Panel',onClose:jest.fn(),children:createElement('button',{},'OK')})));
  const panel=document.querySelector<HTMLElement>('[data-gc-dialog]')!;
  expect(panel.getAttribute('role')).toBe('dialog');
  expect(document.getElementById(panel.getAttribute('aria-labelledby')!)?.textContent).toBe('Panel');
  const controls=panel.querySelectorAll('button');
  controls[1].focus();
  act(()=>{controls[1].dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));});
  expect(document.activeElement).toBe(controls[0]);
  act(()=>{controls[0].dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true}));});
  expect(document.activeElement).toBe(controls[1]);
 }finally{act(()=>root.unmount());host.remove();}
});
test('desktop priority uses the shared accessible choice menu',async()=>{
 const host=document.body.createDiv(),root=createRoot(host),trigger=host.createEl('button');
 const options=[{value:'normal',icon:'minus',label:'Normal'},{value:'high',icon:'chevron-up',label:'High'}];
 try{
  await act(async()=>root.render(createElement(PriorityMenu,{anchor:trigger.getBoundingClientRect(),label:'Priority',value:'normal',mobile:false,trigger:{current:trigger},options,onSelect:jest.fn(),onClose:jest.fn()})));
  expect(document.querySelector('[data-choice-menu=priority] [data-value=high] [data-choice-icon=chevron-up]')).toBeTruthy();
 }finally{act(()=>root.unmount());host.remove();}
});
test('desktop status cards show the checkbox and four inline eight-color palettes',async()=>{
 const host=document.body.createDiv(),cls=SettingsStatusCardClasses.elements;
 const base=DEFAULT_TASK_STATUSES[0];
 const status={...base,lightColors:{...base.lightColors},darkColors:{...base.darkColors},name:'Waiting',symbol:'?',isDefault:false};
 const plugin={settings:{taskStatuses:[status]}} as never;
 const save=jest.fn(),edit=jest.fn(),remove=jest.fn();
 try{
  new TaskStatusCard({container:host,plugin,status,onColorChange:save,onEdit:edit,onDelete:remove}).render();
  expect(host.querySelector('.'+cls.dot)?.textContent).toBe('[?]  Waiting');
  expect(host.querySelector('details, code, input[type=text]')).toBeNull();
  const palettes=host.querySelectorAll('.'+cls.macaron);
  expect(palettes).toHaveLength(4);
  for(const palette of palettes)expect(palette.querySelectorAll('button')).toHaveLength(8);
  const inputs=host.querySelectorAll<HTMLInputElement>('input[type=color]');
  expect(inputs).toHaveLength(4);
  palettes[0].querySelector('button')!.click();
  await Promise.resolve();
  expect(status.lightColors?.backgroundColor).toBe(MACARON_COLORS[0]);
  expect(inputs[0].value).toBe(MACARON_COLORS[0].toLowerCase());
  expect(palettes[0].querySelector('button')!.getAttribute('aria-pressed')).toBe('true');
  inputs[3].value='#abcdef';
  inputs[3].dispatchEvent(new Event('input'));
  expect(status.darkColors?.textColor).toBe('#abcdef');
  expect(save).toHaveBeenCalledTimes(2);
  inputs[0].value='#334455';
  inputs[0].dispatchEvent(new Event('input'));
  expect(palettes[0].querySelector('[aria-pressed=true]')).toBeNull();
  host.querySelector<HTMLButtonElement>('.'+cls.editBtn)!.click();
  host.querySelector<HTMLButtonElement>('.'+cls.deleteBtn)!.click();
  expect(edit).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(1);
 }finally{host.remove();}
});

test('mobile status cards retain the separate symbol and expandable touch palettes',()=>{
 const host=document.body.createDiv(),mobile=jest.replaceProperty(Platform,'isMobile',true);
 try{
  const status={...DEFAULT_TASK_STATUSES[0],name:'Waiting',symbol:'?'};
  new TaskStatusCard({container:host,plugin:{} as never,status}).render();
  expect(host.querySelector('code')?.textContent).toBe('[?]');
  expect(host.querySelectorAll('details')).toHaveLength(4);
  expect(host.querySelectorAll('[data-status-color] input[type=text]')).toHaveLength(4);
  expect(host.querySelector('input[type=color]')).toBeNull();
 }finally{mobile.restore();host.remove();}
});

test('desktop status dialog uses the same palette and hex validation as mobile',()=>{
 const host=document.body.createDiv();
 try{
  const {input}=createStatusColor(host,'Foreground','#112233');
  expect(input.type).toBe('hidden');
  expect(host.querySelector('details button')).toBeTruthy();
  expect(host.querySelector('input[aria-label=Foreground]')).toBeTruthy();
 }finally{host.remove();}
});

test('alias prompt resolves on Escape, X, cancel and trimmed submit',async()=>{
 const {initModalHost,destroyModalHost}=await import('../src/ui/modals/modalHost');
 const {promptForText}=await import('../src/ui/modals/TextPrompt');
 await act(async()=>initModalHost());
 try{
  for(const mode of ['Escape','X','cancel','submit']){
   let result!:Promise<string|null>;
   await act(async()=>{result=promptForText('Name','hint');});
   const dialog=document.querySelector<HTMLElement>('[data-gc-dialog]')!;
   const input=dialog.querySelector('input')!;
   expect(document.activeElement).toBe(input);
   input.value='  Example  ';
   await act(async()=>{
    if(mode==='Escape') input.dispatchEvent(new KeyboardEvent('keydown',{key:mode,bubbles:true}));
    else if(mode==='X') dialog.querySelector('button')!.click();
    else dialog.querySelector<HTMLButtonElement>(mode==='cancel'?'form button[type=button]':'button[type=submit]')!.click();
   });
   await expect(result).resolves.toBe(mode==='submit'?'Example':null);
  }
 }finally{act(()=>destroyModalHost());}
});

test('keyboard navigates enabled dropdown commands and restores the trigger',async()=>{
 const {DropdownMenu}=await import('../src/ui/components/DropdownMenu');
 const host=document.body.createDiv(),root=createRoot(host);
 try{
  await act(async()=>root.render(createElement(DropdownMenu,{
   children:props=>createElement('button',props,'Open'),
   sections:[{items:['one','two','three'].map(key=>({key,title:key,disabled:key==='two'}))}],
  })));
  const trigger=host.querySelector('button')!;
  await act(async()=>trigger.click());
  const key=(key:string)=>act(()=>{document.activeElement!.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));});
  expect(document.activeElement?.textContent).toBe('one');
  key('ArrowDown');
  expect(document.activeElement?.textContent).toBe('three');
  key('Home');
  expect(document.activeElement?.textContent).toBe('one');
  key('Escape');
  expect(document.activeElement).toBe(trigger);
 }finally{act(()=>root.unmount());host.remove();}
});

test('setting adapter preserves explicit names, supplies missing labels and avoids accidental submits',async()=>{
 const {bindSettingControls}=await import('../src/settings/bindSettingControls');
 const root=document.createElement('div');
 const field=document.createElement('label');
 field.textContent='Name';
 root.append(field);
 const name=document.createElement('input'),button=document.createElement('button'),query=document.createElement('input');
 button.className='mod-cta';
 query.setAttribute('aria-label','Search');
 root.append(name,button,query);
 bindSettingControls(root);
 expect(name.getAttribute('aria-label')).toBe('Name');
 expect(query.getAttribute('aria-label')).toBe('Search');
 expect(button.dataset.intent).toBe('primary');
 expect(button.type).toBe('button');
});

test('dropdown measures its width and flips above the trigger at the lower right',async()=>{
 const {DropdownMenu}=await import('../src/ui/components/DropdownMenu');
 const host=document.body.createDiv(),root=createRoot(host);
 const width=jest.spyOn(HTMLElement.prototype,'offsetWidth','get').mockReturnValue(280);
 const height=jest.spyOn(HTMLElement.prototype,'scrollHeight','get').mockReturnValue(220);
 try{
  await act(async()=>root.render(createElement(DropdownMenu,{
   children:props=>createElement('button',props,'Open'),
   sections:[{items:[{key:'end',title:'Last command'}]}],
  })));
  const trigger=host.querySelector('button')!;
  let x=window.innerWidth-44;
  const y=window.innerHeight-45;
  trigger.getBoundingClientRect=()=>new DOMRect(x,y,40,30);
  await act(async()=>trigger.click());
  const menu=document.querySelector<HTMLElement>('.gc-dropdown-menu[role=menu]')!;
  expect(parseFloat(menu.style.left)).toBe(window.innerWidth-8-280);
  expect(parseFloat(menu.style.top)).toBe(y-5-222);
  x=10;
  act(()=>{document.dispatchEvent(new Event('scroll'));});
  expect(parseFloat(menu.style.left)).toBe(8);
 }finally{act(()=>root.unmount());host.remove();width.mockRestore();height.mockRestore();}
});

test('desktop setting choices keep priority and date icons on the trigger and in the menu',async()=>{
 const {addSettingChoice,releaseSettingChoices}=await import('../src/settings/settingChoice');
 const {getPriorityOptions,mobileDateFields}=await import('../src/ui/mobile/choiceIcons');
 const page=document.body.createDiv();
 const setting={nameEl:{textContent:'Field'},controlEl:page.createDiv()} as unknown as import('obsidian').Setting;
 try{
  const date=mobileDateFields.dueDate;
  act(()=>addSettingChoice(page,setting,c=>c.addChoices(getPriorityOptions()).addChoices([
   {value:'dueDate',label:date.label(),icon:date.icon},
  ]).setValue('highest')));
  const trigger=page.querySelector<HTMLButtonElement>('button')!;
  expect(trigger.querySelector('[data-choice-icon=chevrons-up]')).toBeTruthy();
  act(()=>trigger.click());
  const menu=document.querySelector('[data-choice-menu=setting]')!;
  expect(menu.querySelectorAll('[data-choice-icon]')).toHaveLength(7);
  act(()=>menu.querySelector<HTMLButtonElement>('[data-value=dueDate]')!.click());
  expect(trigger.querySelector('[data-choice-icon=calendar-check]')).toBeTruthy();
 }finally{act(()=>releaseSettingChoices(page));page.remove();}
});

test('a settings popup stays in the document of its trigger and releases focus there',async()=>{
 const {showConfirmDialog}=await import('../src/ui/modals/ConfirmDialog');
 const {initModalHost,destroyModalHost}=await import('../src/ui/modals/modalHost');
 const frame=document.body.appendChild(document.createElement('iframe'));
 const doc=frame.contentDocument!;
 const trigger=doc.body.appendChild(doc.createElement('button'));
 trigger.focus();
 await act(async()=>initModalHost());
 try{
  let outcome!:Promise<boolean>;
  await act(async()=>{outcome=showConfirmDialog({} as never,'Confirm','Test',{ownerDocument:doc});});
  expect(document.querySelector('[data-gc-dialog]')).toBeNull();
  const dialog=doc.querySelector<HTMLElement>('[data-gc-dialog]')!;
  expect(dialog).toBeTruthy();
  expect(doc.activeElement).toBe(dialog);
  await act(async()=>{dialog.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));});
  await expect(outcome).resolves.toBe(false);
  expect(doc.activeElement).toBe(trigger);
 }finally{act(()=>destroyModalHost());frame.remove();}
});

test('setting key scope follows a page adopted by another window and is released on Escape',async()=>{
 const {bindSettingKeys}=await import('../src/ui/components/useSettingEscape');
 const {initModalHost,destroyModalHost}=await import('../src/ui/modals/modalHost');
 const {showConfirmDialog}=await import('../src/ui/modals/ConfirmDialog');
 const frame=document.body.appendChild(document.createElement('iframe'));
 const doc=frame.contentDocument!;
 const page=document.createElement('div');
 page.dataset.gcSettings='';
 const register=jest.fn<void,[string[],string,(event:KeyboardEvent)=>void]>();
 const scope={register} as unknown as import('obsidian').Scope;
 const pushScope=jest.fn(),popScope=jest.fn();
 const release=bindSettingKeys(page,{
  keymap:{pushScope,popScope},
  createScope:()=>scope,
 });
 doc.body.appendChild(page);
 await act(async()=>initModalHost());
 try{
  let answer!:Promise<boolean>;
  await act(async()=>{answer=showConfirmDialog({} as never,'Save','Confirm',{ownerDocument:doc});});
  expect(pushScope).toHaveBeenCalledWith(scope);
  expect(register).toHaveBeenCalledWith([],'Escape',expect.any(Function));
  const escape=new KeyboardEvent('keydown',{key:'Escape',cancelable:true});
  act(()=>{register.mock.calls[0][2](escape);});
  expect(escape.defaultPrevented).toBe(true);
  await expect(answer).resolves.toBe(false);
  expect(popScope).toHaveBeenCalledWith(scope);
 }finally{release();act(()=>destroyModalHost());frame.remove();}
});
