/** @jest-environment jsdom */

import { TaskUndoService } from '../src/tasks/taskUndo';

import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Platform } from 'obsidian';
import { MobileFeedbackHost } from '../src/ui/mobile/MobileFeedbackHost';
import { initializeI18n } from '../src/i18n/i18n';

afterEach(() => {
 Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
 Reflect.deleteProperty(globalThis, 'activeDocument');
});

describe('TaskUndoService default undo button', () => {
	afterEach(() => {
		delete (globalThis as { createEl?: unknown }).createEl;
	});

	it('uses Obsidian createEl for the default button', () => {
		const button = document.createElement('button');
		const createEl = jest.fn(() => button);
		Object.assign(globalThis, { createEl });
		const noticeEl = document.createElement('div');
		const service = new TaskUndoService(() => ({ noticeEl }));

		service.registerDeletedLine({
			app: {} as never,
			filePath: 'synthetic.md',
			lineIndex: 0,
			line: '- [ ] synthetic',
			onRefresh: jest.fn(),
		}, 'deleted');

		expect(createEl).toHaveBeenCalledWith('button');
		expect(noticeEl.firstElementChild).toBe(button);
	});
});

it('keeps one live, expiring mobile undo action for the latest operation',async()=>{
 await initializeI18n('en');
 const old=Platform.isMobile;
 Object.assign(Platform,{isMobile:true});
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true,activeDocument:document});
 jest.useFakeTimers();
 const service=new TaskUndoService();
 const undo=jest.spyOn(service,'undo').mockResolvedValue(true);
 const root=createRoot(document.createElement('div'));
 const operation=(message:string)=>service.registerDeletedLine({app:{} as never,filePath:'example.md',lineIndex:0,line:'- [ ] Test',onRefresh:jest.fn()},message);
 try{
  act(()=>root.render(createElement(MobileFeedbackHost)));
  act(()=>operation('First'));
  act(()=>{jest.advanceTimersByTime(6000);operation('Second');});
  act(()=>jest.advanceTimersByTime(2000));
  expect(document.querySelectorAll('[data-mobile-feedback] button')).toHaveLength(1);
  const bar=document.querySelector<HTMLElement>('[data-mobile-feedback]')!;
  expect(bar.textContent).toContain('Second');
  expect(bar.textContent).not.toContain('First');
  const action=bar.querySelector('button')!;
  expect(action.textContent).toBe('Undo');
  act(()=>action.click());
  expect(undo).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[data-mobile-feedback]')).toBeNull();
  act(()=>operation('Third'));
  act(()=>jest.advanceTimersByTime(8000));
  expect(document.querySelector('[data-mobile-feedback]')).toBeNull();
 }finally{act(()=>root.unmount());jest.useRealTimers();Object.assign(Platform,{isMobile:old});}
});

it('updates one cancellable sync progress row independently from undo',async()=>{
 const {showSyncProgress}=await import('../src/ui/mobile/syncProgress');
 await initializeI18n('en');
 const old=Platform.isMobile;
 Object.assign(Platform,{isMobile:true});
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true,activeDocument:document});
 const root=createRoot(document.createElement('div'));
 const controller=new AbortController();
 try{
  act(()=>root.render(createElement(MobileFeedbackHost)));
  let progress!:ReturnType<typeof showSyncProgress>;
  act(()=>{progress=showSyncProgress(controller);progress.update('Sync 2/3');});
  const row=document.querySelector<HTMLElement>('[data-feedback-slot=sync]')!;
  expect(row.textContent).toContain('2/3');
  act(()=>row.querySelector('button')!.click());
  expect(controller.signal.aborted).toBe(true);
  act(()=>progress.update('Sync 3/3'));
  expect(document.querySelector('[data-feedback-slot=sync] button')).toBeNull();
  act(()=>progress.hide());
  expect(document.querySelector('[data-feedback-slot=sync]')).toBeNull();
 }finally{act(()=>root.unmount());Object.assign(Platform,{isMobile:old});}
});
