/** @jest-environment jsdom */
import { formatSelection, tokenAt, drawRich, readRich, countWords } from '../src/memo/editorText';
import { migrateEditor } from '../src/memo/editorOptions';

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
test('legacy options preserve false and reject invalid limits',()=>{
 expect(migrateEditor({EditorType:'WYSIWYG',enableWordCount:false,maxWordCount:20})).toEqual({visualEditor:true,enableWordCount:false,maxWordCount:20});
 expect(migrateEditor({maxWordCount:-2})).toEqual({});
 expect(countWords('中文 two words')).toBe(4);
});
test('a saved or shortened draft cannot supply a stale caret to completion',()=>{
 expect(tokenAt('',12)).toBeNull();
 expect(tokenAt('[[a',8)).toBeNull();
 expect(tokenAt('@明天',-1)).toBeNull();
});
