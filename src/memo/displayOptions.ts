import { Setting } from 'obsidian';
import { addSettingChoice, addSettingSwitch } from '../settings/settingChoice';
import { tr, type MemoSettings } from './model';

export const displayDefaults={
 dayMark:false,groupBy:'day',hidePinned:false,archiveRandom:false,sideTags:false,
 showScrollbar:true,scrollTop:true,zoomImage:true,doubleClick:'edit',drag:'link',blockDrag:true,
 maxHeight:480,collapsedHeight:240,callouts:true,appearance:'standard',taskLabel:true,
 shareMin:320,shareBackground:false,
 lightBg:'',darkBg:'',cleanLightBg:'',cleanDarkBg:'',chatStyle:'alternate',
 momentBg:'',momentIcon:'',momentQuote:''
};
export type DisplaySettings=typeof displayDefaults;

type DisplayKey<T>={[K in keyof DisplaySettings]:DisplaySettings[K] extends T?K:never}[keyof DisplaySettings];
const sizes={maxHeight:[0,3000],collapsedHeight:[60,2000],shareMin:[200,6000]} as const;
const choices={
 doubleClick:['edit','source','copy','none'],
 drag:['link','embed','text','quote'],
 groupBy:['day','month','year','link','tag'],
 appearance:['standard','compact','focus'],
 chatStyle:['alternate','left','right']
} as const;

export function renderDisplaySettings(el:HTMLElement,draft:MemoSettings){
 const section=(label:string)=>new Setting(el).setName(label).setHeading();
 const field=(name:string)=>new Setting(el).setName(name);
 const toggle=(key:DisplayKey<boolean>,label:string)=>addSettingSwitch(el,field(label),draft[key],v=>{draft[key]=v;});
 const choice=(key:keyof typeof choices,label:string,labels:string[])=>addSettingChoice(el,field(label),c=>{
  choices[key].forEach((v,i)=>c.addOption(v,labels[i]));
  c.setValue(draft[key]).onChange(v=>{draft[key]=v;});
 });
 const text=(key:DisplayKey<string>,label:string)=>field(label).addText(t=>t.setValue(draft[key]).onChange(v=>{draft[key]=v;}));
 const size=(key:keyof typeof sizes,label:string)=>field(label).addSlider(s=>s.setLimits(sizes[key][0],sizes[key][1],10)
  .setValue(draft[key]).onChange(n=>{draft[key]=n;}));
 section(tr('信息流与卡片','Feed and cards'));
 choice('appearance',tr('外观','Appearance'),tr('标准 紧凑 专注','Standard Compact Focus').split(' '));
 toggle('sideTags',tr('展开标签导航','Show tag navigation'));
 toggle('dayMark',tr('启用分组','Group memos'));
 choice('groupBy',tr('分组方式','Group by'),tr('日 月 年 首个引用 首个标签','Day Month Year Reference Tag').split(' '));
 toggle('hidePinned',tr('置顶项保留在原位置','Keep pinned items in place'));
 toggle('taskLabel',tr('显示任务标记','Show task label'));
 toggle('archiveRandom',tr('随机回顾时包含归档','Include archives in shuffle'));
 toggle('showScrollbar',tr('显示滚动条','Show scrollbar'));
 toggle('scrollTop',tr('显示回到顶部按钮','Show back to top'));
 toggle('zoomImage',tr('点击图片放大','Zoom images on click'));
 toggle('callouts',tr('适配标注块','Compact callouts'));
 size('maxHeight',tr('触发折叠的高度 (px)','Fold above (px)'));
 size('collapsedHeight',tr('折叠高度 (px)','Folded height (px)'));
 choice('doubleClick',tr('双击正文','Double click'),tr('编辑 原文 复制 无','Edit Source Copy None').split(' '));
 choice('drag',tr('拖动格式','Drag format'),tr('链接 嵌入 文本 引用','Link Embed Text Quote').split(' '));
 toggle('blockDrag',tr('拖动时优先使用现有块链接','Prefer existing block links'));
 choice('chatStyle',tr('对话布局','Chat alignment'),tr('交替 左 右','Alternate Left Right').split(' '));
 text('momentBg',tr('动态封面 · 库内路径','Timeline cover · vault path'));
 text('momentIcon',tr('动态头像 · 库内路径','Timeline avatar · vault path'));
 text('momentQuote',tr('动态签名','Timeline tagline'));
 section(tr('图片分享','Image sharing'));
 size('shareMin',tr('最小高度 (px)','Minimum height (px)'));
 toggle('shareBackground',tr('使用库内背景图片','Use vault backgrounds'));
 text('lightBg',tr('浅色背景','Light background'));
 text('darkBg',tr('深色背景','Dark background'));
 text('cleanLightBg',tr('简洁浅色背景','Clean light background'));
 text('cleanDarkBg',tr('简洁深色背景','Clean dark background'));
}
