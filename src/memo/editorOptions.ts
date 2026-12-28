import { Setting } from 'obsidian';
import { addSettingSwitch } from '../settings/settingChoice';
import { tr, type MemoSettings } from './model';

export const editorDefaults = {
 editorSuggestions:true, enableWordCount:true,
 maxWordCount:0, vaultSuggestions:false,
};
export type EditorSettings=typeof editorDefaults;

export function renderEditorSettings(el:HTMLElement,draft:MemoSettings){
 for(const [key,name] of [
  ['editorSuggestions',tr('标签、链接和日期候选','Suggest tags, links and dates')],
  ['vaultSuggestions',tr('使用全库标签候选','Suggest tags from the vault')],
  ['enableWordCount',tr('显示字数','Show word count')],
 ] as const)addSettingSwitch(el,new Setting(el).setName(name),draft[key],value=>{draft[key]=value;});
 new Setting(el).setName(tr('字数上限（0 表示不限）','Word limit (0 for unlimited)')).addText(input=>
  input.setValue(String(draft.maxWordCount)).onChange(value=>{
   const n=Number(value);
   if(Number.isSafeInteger(n)&&n>=0)draft.maxWordCount=n;
  }));
}
