/** @jest-environment jsdom */
import { installObsidianDom } from './harness/obsidianDom';
import { browserSurface } from '../src/memo/share/renderer';
import { formatSelection, tokenAt, drawRich, readRich, countWords } from '../src/memo/editorText';

beforeEach(installObsidianDom);

test('markdown actions preserve selection and toggle off without losing adjacent text',()=>{
 const bold=formatSelection('a中文b',1,3,'**');
 expect(bold).toEqual({text:'a**中文**b',start:3,end:5});
 expect(formatSelection(bold.text,bold.start,bold.end,'**')).toEqual({text:'a中文b',start:1,end:3});
});
test('candidates follow the caret rather than the final word',()=>{
 expect(tokenAt('prefix #wo more',10)).toEqual({kind:'#',from:7,query:'wo'});
 expect(tokenAt('[[new note',10)).toEqual({kind:'[[',from:0,query:'new note'});
 expect(tokenAt('first\n@',7)).toEqual({kind:'@',from:6,query:''});
 expect(tokenAt('user@example',12)).toBeNull();
});
test('visual editing never interprets HTML, preserves source and reads styled text changes',()=>{
 const el=document.createElement('div');
 drawRich(el,'**bold** and ==highlight==\n<img>');
 expect(el.querySelector('img')).toBeNull();
 expect(el.querySelector('strong')!.textContent).toBe('bold');
 el.querySelector('strong')!.textContent='bold!';
 expect(readRich(el)).toBe('**bold!** and ==highlight==\n<img>');
});
test('counts words in mixed scripts',()=>{
 expect(countWords('中文 two words')).toBe(4);
});
test('a saved or shortened draft cannot supply a stale caret to completion',()=>{
 expect(tokenAt('',12)).toBeNull();
 expect(tokenAt('[[a',8)).toBeNull();
 expect(tokenAt('@明天',-1)).toBeNull();
});

test('rich text and export canvas use the popout document even when the main window is active',()=>{
 const frame=document.body.appendChild(document.createElement('iframe'));
 try{
  const doc=frame.contentDocument!;
  const make=jest.fn((tag:string)=>doc.createElement(tag));
  Object.defineProperty(frame.contentWindow!, 'createEl', { value:make });
  Object.defineProperty(frame.contentWindow!, 'createFragment', { value:()=>doc.createDocumentFragment() });
  const el=doc.createElement('div');
  drawRich(el,'**test**');
  expect(el.firstChild?.ownerDocument).toBe(doc);
  expect((browserSurface(doc).create(10,20) as HTMLCanvasElement).ownerDocument).toBe(doc);
  expect(make.mock.calls).toEqual([['strong'],['canvas']]);
 }finally{frame.remove();}
});
