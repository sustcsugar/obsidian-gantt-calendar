import { Setting } from 'obsidian';
import { addSettingSwitch } from '../settings/settingChoice';
import { tr, type MemoSettings } from './model';

export function renderReviewSettings(el: HTMLElement, draft: MemoSettings) {
	for (const [key, label] of [
		['showHomeMemos',tr('主页显示随想活动','Memo activity on Home')],
		["floatingMemo",tr("显示悬浮速记按钮","Floating capture button")],
		['showDayMemos',tr('日视图显示当天随想','Memos in Day view')],
		['reviewArchived',tr('复习包含归档随想','Include archived memos in review')],
  ["fsrsEnableShortTerm",tr("启用分钟级复习","Enable short-term reviews")],
		['fsrsEnableFuzz',tr('复习间隔随机微调','Vary review intervals')]
	] as const) {
		addSettingSwitch(el,new Setting(el).setName(label),!!draft[key],value=>{draft[key]=value;});
	}
	for (const [key,label,min,max,initial,scale] of [
		['fsrsRequestRetention',tr('目标记忆率 (%)','Target retention (%)'),70,97,90,100],
		['fsrsDailyLimit',tr('每日复习卡片上限','Daily review card limit'),1,500,100,1],
		['fsrsMaximumInterval',tr('最长复习间隔（天）','Maximum interval (days)'),1,36500,36500,1]
	] as const) {
		new Setting(el).setName(label).addSlider(s=>s.setLimits(min,max,1)
			.setValue(Math.round((draft[key]??initial/scale)*scale))
			.onChange(value=>{draft[key]=value/scale;}));
	}
}
