import { useCalendarStore } from '../ui/store/calendarStore';
import { Setting } from 'obsidian';
import type GanttCalendarPlugin from '../../main';
import { addSettingChoice, addSettingSwitch, releaseSettingChoices } from '../settings/settingChoice';
import { bindSettingControls } from '../settings/bindSettingControls';
import { notifyTask } from '../ui/mobile/feedback';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { message, quickMemo, sourceNames } from './Composer';
import { appendEntry, layouts, legacyQuery, migrate, sources, tr, type MemoSettings, type Layout, type Source } from './model';
import { RegularExpressions as R } from '../utils/RegularExpressions';
import { getResolvedDailyNoteSettings } from '../utils/dailyNoteSettingsBridge';
import { destination, now, settings, storeFor, today } from './service';

import { renderReviewSettings } from './reviewSettings';
import { renderLocalCapture } from './localCapture';

const ribbons=new WeakMap<GanttCalendarPlugin,HTMLElement>();
export function refreshMemoRibbon(plugin:GanttCalendarPlugin){
 const ribbon=ribbons.get(plugin);
 if(ribbon)ribbon.hidden=plugin.settings.disabledViews?.includes('memo')??false;
}

export function registerMemo(plugin:GanttCalendarPlugin){
 const enabled=()=>!plugin.settings.disabledViews?.includes('memo');
 plugin.addCommand({id:'quick-memo',name:tr('速记随想','Quick memo'),checkCallback:checking=>{
  if(!enabled())return false;
  if(!checking)quickMemo(plugin);
  return true;
 }});
 plugin.addCommand({id:'memo-selection',name:tr('将选区添加为随想','Capture selection as memo'),editorCheckCallback:(checking,editor)=>{
  if(!enabled()||!editor.somethingSelected())return false;
  if(!checking)quickMemo(plugin,undefined,editor.getSelection());
  return true;
 }});
 plugin.registerObsidianProtocolHandler('gantt-memo',params=>{
  if(enabled())quickMemo(plugin,params.date,params.text??'');
 });
 const ribbon=plugin.addRibbonIcon('notebook-pen',tr('速记随想','Quick memo'),()=>{if(enabled())quickMemo(plugin);});
 if(ribbon)ribbons.set(plugin,ribbon);
 refreshMemoRibbon(plugin);
}

export function layoutNames():Record<Layout,string>{
 return {list:tr('列表','List'),gallery:tr('图库','Gallery'),chat:tr('对话','Chat'),timeline:tr('时间流','Timeline'),
  calendar:tr('日历','Calendar'),table:tr('表格','Table')};
}

export function renderMemoSettings(el:HTMLElement,plugin:GanttCalendarPlugin){
 const draft=settings(plugin);
 const labels=sourceNames();
 const ownerDocument=el.ownerDocument;
 const field=(name:string)=>new Setting(el).setName(name);
 const refresh=()=>{
  releaseSettingChoices(el);
  el.empty();
  renderMemoSettings(el,plugin);
  bindSettingControls(el);
 };
 async function apply(next:MemoSettings){
  const previous=plugin.settings.memo;
  plugin.settings.memo=next;
  try{
   for(const source of next.enabled)destination(plugin,source,today(),now());
   appendEntry('',next.heading,'- 12:00 Memo');
   if(next.taskHeading)appendEntry('',next.taskHeading,'- [ ] 12:00 Task');
   appendEntry('',next.readHeading,'- 12:00 Memo');
   await plugin.saveSettings();
  }catch(error){
   plugin.settings.memo=previous;
   throw error;
  }
  await storeFor(plugin).load();
  useCalendarStore.getState().bumpSettings();
  plugin.refreshCalendarViews();
  refresh();
  notifyTask(tr('已保存随想设置','Memo settings saved'));
 }
 async function preview(){
  const dir=plugin.app.vault.configDir+'/plugins/obsidian-memos/';
  const adapter=plugin.app.vault.adapter;
  const manifest=JSON.parse(await adapter.read(dir+'manifest.json')) as {id:string;version:string};
  if(manifest.id!=='obsidian-memos')throw Error(tr('插件 ID 不匹配','Unexpected plugin ID'));
  const raw=await adapter.read(dir+'data.json');
  const proposed=migrate(JSON.parse(raw) as Record<string,unknown>);
  const next={...draft,...proposed.settings};
  if(!next.enabled.includes(next.destination))next.enabled=[...next.enabled,next.destination];
  const changes=Object.entries(proposed.settings).map(([name,value])=>name+' · '+String(draft[name as keyof MemoSettings])+' → '+String(value));
  const folder=getResolvedDailyNoteSettings(plugin.settings).folder;
  const name=next.legacyQuery;
  const path=name.endsWith('.md')?name:name+'.md';
  const queryFile=name&&(plugin.app.vault.getFileByPath(path)??plugin.app.vault.getFileByPath(folder+'/'+path));
  const queries:string[]=[];
  if(queryFile){
   const text=await plugin.app.vault.read(queryFile);
   let skipped=0;
   for(const line of text.split(R.memoBreaks).filter(row=>row.trim())){
    const parsed=legacyQuery(line);
    if(!parsed)skipped++;
    else if(parsed.pinned)queries.unshift(parsed.query);
    else queries.push(parsed.query);
   }
   changes.push(tr('兼容查询 / 跳过','Compatible queries / skipped')+' · '+queries.length+' / '+skipped);
  }
  if(!changes.length)throw Error(tr('未找到兼容选项','No compatible options'));
  if(proposed.conflict)changes.unshift(tr('旧版保存目标冲突，使用本页所选目标','Conflicting legacy destinations. Use the target selected here.'));
  changes.push(tr('保存到 ','Save to ')+labels[next.destination]);
  if(await showConfirmDialog(plugin.app,'Memos / Thino '+manifest.version,changes.join('\n'),{ownerDocument})){
   if(raw!==await adapter.read(dir+'data.json'))throw Error(tr('配置变化，请重试','Settings changed. Retry.'));
   await apply(next);
   if(queries.length){
    const store=storeFor(plugin);
    store.local({queries:Array.from(new Set([...queries,...store.snapshot().local.queries]))});
   }
  }
 }
 field(tr('兼容设置','Compatibility')).setDesc(tr('预览并导入本地 Thino 的兼容字段。原笔记和旧插件设置保留。','Preview compatible settings from local Thino. Original notes and settings are preserved.'))
  .addButton(b=>b.setButtonText(tr('预览导入','Preview import')).onClick(()=>void preview().catch(e=>notifyTask(message(e)))));
 field(tr('来源与写入','Sources and destinations')).setHeading();
 addSettingChoice(el,field(tr('默认保存位置','Default destination')),choice=>choice.addOptions(labels).setValue(draft.destination)
  .onChange(value=>{draft.destination=value as Source;}));
 for(const source of sources){
  addSettingSwitch(el,field(tr('读取 · ','Read · ')+labels[source]),draft.enabled.includes(source),active=>{
   draft.enabled=active?Array.from(new Set([...draft.enabled,source])):draft.enabled.filter(s=>s!==source);
  });
 }
 const textFields={
  heading:tr('写入标题（含 #）','Write heading including #'),
  readHeading:tr('读取标题（留空读取全文）','Read heading (blank for whole note)'),
  taskHeading:tr('任务专用标题（空白时沿用随想标题）','Task heading (blank uses the memo heading)'),
  fixedPrefix:tr('正文前缀','Text prefix'),
  fixedSuffix:tr('正文后缀','Text suffix'),
  saveLabel:tr('保存按钮文字','Save button text'),
  folder:tr('周期与独立笔记文件夹','Periodic and individual notes folder'),
  single:tr('单文件路径 (.md)','Single file path (.md)'),
  canvas:tr('白板路径 (.canvas)','Canvas path (.canvas)'),
  legacyTrash:tr('旧回收站文件（只读）','Legacy trash file (read only)'),
  tag:tr('自动追加标签','Append tag'),
  signature:tr('复制署名','Clipboard signature')
 };
 for(const key of Object.keys(textFields) as (keyof typeof textFields)[]){
  field(textFields[key]).addText(input=>input.setValue(draft[key]).onChange(value=>{draft[key]=key==='fixedPrefix'||key==='fixedSuffix'?value:value.trim();}));
 }
 field(tr('显示与分享','Display and sharing')).setHeading();
 addSettingChoice(el,field(tr('默认布局','Default layout')),choice=>{
  const names=layoutNames();
  for(const key of layouts)choice.addOption(key,names[key]);
  choice.setValue(draft.layout).onChange(value=>{draft.layout=value as Layout;});
 });
 field(tr('每日记录目标','Daily goal')).addText(input=>input.setValue(String(draft.goal)).onChange(value=>{
  if(Number.isSafeInteger(+value)&&+value>0)draft.goal=+value;
 }));
 const switches={
  showDate:tr('复制与分享日期','Include dates when sharing'),
  showTime:tr('复制与分享时间','Include times when sharing'),
  blankLine:tr('日期后留空行','Blank line after timestamp'),
  autoFocus:tr('打开时聚焦编辑器','Focus composer on open'),
  collapsedEditor:tr('默认折叠编辑器','Collapse composer by default'),
  bottom:tr('编辑器置底','Composer at bottom'),sourcePath:tr('显示来源路径','Show source path'),seconds:tr('精确到秒','Include seconds'),
  checkbox:tr('默认记录为任务','Capture tasks by default'),hideDone:tr('隐藏已完成任务','Hide completed tasks'),mask:tr('默认遮蔽正文','Mask entries by default')
 };
 for(const key of Object.keys(switches) as (keyof typeof switches)[]){
  addSettingSwitch(el,field(switches[key]),draft[key],value=>{draft[key]=value;});
 }
 field(tr('快捷入口与复习','Capture and review')).setHeading();
 renderReviewSettings(el,draft);
 renderLocalCapture(el,plugin);
 field(tr('保存随想设置','Save memo settings')).setDesc(tr('默认保存位置将自动启用。','The default destination is always enabled.'))
  .addButton(button=>button.setCta().setButtonText(tr('保存','Save')).onClick(()=>{
   if(!draft.enabled.includes(draft.destination))draft.enabled=[...draft.enabled,draft.destination];
   void apply(draft).catch(e=>notifyTask(message(e)));
  }));
}
