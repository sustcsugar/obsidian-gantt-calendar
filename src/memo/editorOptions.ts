import { Setting } from 'obsidian';
import { addSettingSwitch } from '../settings/settingChoice';
import { tr, type MemoSettings } from './model';

export const editorDefaults = {
 visualEditor:false, editorToolbar:true, editorSuggestions:true, enableWordCount:true,
 maxWordCount:0, pasteShortcut:false, vaultSuggestions:false,
};
export type EditorSettings=typeof editorDefaults;

export function migrateEditor(raw:Record<string,unknown>):Partial<EditorSettings>{
 const result:Partial<EditorSettings>={};
 if(typeof raw.EditorType==='string'){
  const type=raw.EditorType.toLowerCase();
  if(type==='wysiwyg'||type==='markdown')result.visualEditor=type==='wysiwyg';
 }
 for(const [key,old] of [['enableWordCount','enableWordCount'],['pasteShortcut','ShowClipboardOnFocus'],['vaultSuggestions','UseVaultTags']] as const){
  if(typeof raw[old]==='boolean')result[key]=raw[old];
 }
 const limit=raw.maxWordCount;
 if(typeof limit==='number'&&Number.isSafeInteger(limit)&&limit>=0)result.maxWordCount=limit;
 return result;
}

export function renderEditorSettings(el:HTMLElement,draft:MemoSettings){
 for(const [key,name] of [
  ['visualEditor',tr('默认可视化编辑','Start in visual editing mode')],
  ['editorToolbar',tr('显示格式工具栏','Formatting toolbar')],
  ['editorSuggestions',tr('标签、链接和日期候选','Suggest tags, links and dates')],
  ['vaultSuggestions',tr('使用全库标签候选','Suggest tags from the vault')],
  ['pasteShortcut',tr('显示粘贴按钮（仅点击时读取）','Paste button (reads only on click)')],
  ['enableWordCount',tr('显示字数','Show word count')],
 ] as const)addSettingSwitch(el,new Setting(el).setName(name),draft[key],value=>{draft[key]=value;});
 new Setting(el).setName(tr('字数上限（0 表示不限）','Word limit (0 for unlimited)')).addText(input=>
  input.setValue(String(draft.maxWordCount)).onChange(value=>{
   const n=Number(value);
   if(Number.isSafeInteger(n)&&n>=0)draft.maxWordCount=n;
  }));
}
