import {openHistory} from "./HistoryDialog";
import { chooseImport } from './ImportDialog';
import { importPlan,rollback,hotkeyPlan } from './importPlan';
import { validComposition } from './legacy';
import { openMemos } from './routes';
import { captureText,validWeights } from './preferences';
import { renderDisplaySettings } from './displayOptions';
import { renderEditorSettings } from './editorOptions';
import { useCalendarStore } from '../ui/store/calendarStore';
import { Setting } from 'obsidian';
import type GanttCalendarPlugin from '../../main';
import { addSettingChoice, addSettingSwitch, groupSwitchRows, releaseSettingChoices } from '../settings/settingChoice';
import { bindSettingControls } from '../settings/bindSettingControls';
import { notifyTask } from '../ui/mobile/feedback';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { message, quickMemo, sourceNames } from './Composer';
import { appendEntry, layouts, legacyQuery, sources, tr, validLayout, type MemoSettings, type Layout, type Source } from './model';
import { RegularExpressions as R } from '../utils/RegularExpressions';
import { getResolvedDailyNoteSettings } from '../utils/dailyNoteSettingsBridge';
import { destination, now, settings, storeFor, today } from './service';

import { renderReviewSettings } from './reviewSettings';
import { renderLocalCapture } from './localCapture';

const ribbons=new WeakMap<GanttCalendarPlugin,HTMLElement>();
export function refreshMemoRibbon(plugin:GanttCalendarPlugin){
 const ribbon=ribbons.get(plugin);
 if(ribbon)ribbon.hidden=!!plugin.settings.disabledViews?.includes('memo')||plugin.settings.memo?.showRibbon===false;
}

export function registerMemo(plugin:GanttCalendarPlugin){
 const enabled=()=>!plugin.settings.disabledViews?.includes('memo');
 for(const [id,name,target] of [
  ['focus-memo-editor',tr('聚焦随想编辑器','Focus memo editor'),{page:'compose'}],
  ['random-memo',tr('随机回顾随想','Random memo'),{page:'random'}],
  ['search-memos',tr('搜索随想','Search memos'),{page:'search'}],
  ['open-daily-memos',tr('打开今日随想','Open today’s memos'),{date:'today'}],
  ['review-memos',tr('复习随想','Review memos'),{page:'review'}],
  ['open-memo-trash',tr('打开随想回收站','Open memo trash'),{page:'trash'}],
  ['open-archived-memos',tr('打开归档随想','Open archived memos'),{page:'archive'}],
 ] as const){
  plugin.addCommand({id,name,checkCallback:checking=>{
   if(!enabled())return false;
   if(!checking)void openMemos(plugin,target);
   return true;
  }});
 }
 if(plugin.settings.memo?.openAtStartup)plugin.app.workspace.onLayoutReady(()=>{if(enabled())void openMemos(plugin);});
 plugin.addCommand({id:'capture-current-file',name:tr('将当前笔记引用到随想','Reference current note in Memo'),checkCallback:checking=>{
  const file=plugin.app.workspace.getActiveFile();
  if(!enabled()||!file)return false;
  if(!checking)quickMemo(plugin,undefined,captureText(plugin.app.fileManager.generateMarkdownLink(file,''),settings(plugin)));
  return true;
 }});
 for(const [id,title,selector] of [
  ['save-memo',tr('保存当前随想','Save current memo'),'[data-memo-submit]'],
  ['toggle-memo-task-type',tr('切换随想任务模式','Toggle memo task mode'),'[data-memo-task]']
 ] as const)plugin.addCommand({id,name:title,checkCallback:checking=>{
  if(!enabled())return false;
  const doc=activeDocument;
  const host=doc.activeElement?.closest('[data-memo-compose]')??Array.from(doc.querySelectorAll<HTMLElement>('[data-memo-compose]')).filter(el=>el.getClientRects().length).pop();
  const button=host?.querySelector<HTMLButtonElement>(selector);
  if(!button||button.disabled)return false;
  if(!checking)button.click();
  return true;
 }});
 plugin.addCommand({id:'quick-memo',name:tr('速记随想','Quick memo'),checkCallback:checking=>{
  if(!enabled())return false;
  if(!checking)quickMemo(plugin);
  return true;
 }});
 plugin.addCommand({id:'memo-selection',name:tr('将选区添加为随想','Capture selection as memo'),editorCheckCallback:(checking,editor)=>{
  if(!enabled()||!editor.somethingSelected())return false;
  if(!checking)quickMemo(plugin,undefined,captureText(editor.getSelection(),settings(plugin)));
  return true;
 }});
 plugin.registerObsidianProtocolHandler('gantt-memo',params=>{
  if(enabled())quickMemo(plugin,params.date,captureText(params.text??'',settings(plugin)));
 });
 const ribbon=plugin.addRibbonIcon('notebook-pen',tr('速记随想','Quick memo'),()=>{if(enabled())quickMemo(plugin);});
 if(ribbon)ribbons.set(plugin,ribbon);
 refreshMemoRibbon(plugin);
}

export function layoutNames():Record<Layout,string>{
  return {list:tr('列表','List'),chat:tr('对话','Chat'),timeline:tr('时间流','Timeline')};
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
  if(!validComposition(next.composition))throw Error(tr('组合必须含 {TIME} 并以 {CONTENT} 结尾','Use {TIME} and end with {CONTENT}'));
  const previous=plugin.settings.memo;
  plugin.settings.memo=next;
  try{
   for(const source of next.enabled)destination(plugin,source,today(),now());
   appendEntry('',next.heading,'- 12:00 Memo');
   if(next.taskHeading)appendEntry('',next.taskHeading,'- [ ] 12:00 Task');
   appendEntry('',next.readHeading,'- 12:00 Memo');
   await plugin.saveMemoSettings();
  }catch(error){
   plugin.settings.memo=previous;
   throw error;
  }
  refreshMemoRibbon(plugin);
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
  const plan=importPlan(JSON.parse(raw));
  const before=JSON.stringify(plugin.settings.memo);
  let keys:unknown;
  try{
   const path=plugin.app.vault.configDir+'/hotkeys.json';
   if(await adapter.exists(path))keys=JSON.parse(await adapter.read(path));
  }catch{notifyTask(tr('无法读取自定义快捷键','Could not read custom shortcuts'));}
  const next=await chooseImport({plugin,plan,shortcuts:hotkeyPlan(keys),current:draft,version:manifest.version,ownerDocument});
  if(!next)return;
  const changes:string[]=[];
  const folder=getResolvedDailyNoteSettings(plugin.settings).folder;
  const name=next.legacyQuery;
  const path=name.endsWith('.md')?name:name+'.md';
  const queryFile=name&&(plugin.app.vault.getFileByPath(path)??plugin.app.vault.getFileByPath(folder+'/'+path));
  const queries:string[]=[];
  const text=queryFile?await plugin.app.vault.read(queryFile):'';
  if(queryFile){
   let skipped=0;
   for(const line of text.split(R.memoBreaks).filter(row=>row.trim())){
    const parsed=legacyQuery(line);
    if(!parsed)skipped++;
    else if(parsed.pinned)queries.unshift(parsed.query);
    else queries.push(parsed.query);
   }
   changes.push(tr('兼容查询 / 跳过','Compatible queries / skipped')+' · '+queries.length+' / '+skipped);
  }
  changes.push(tr('保存到 ','Save to ')+labels[next.destination]);
  if(await showConfirmDialog(plugin.app,'Memos / Thino '+manifest.version,changes.join('\n'),{ownerDocument})){
   if(before!==JSON.stringify(plugin.settings.memo)||raw!==await adapter.read(dir+'data.json')||(queryFile&&text!==await plugin.app.vault.read(queryFile)))throw Error(tr('配置变化，请重试','Settings changed. Retry.'));
   const store=storeFor(plugin);
   const existing=store.snapshot().local.queries;
   const key='gantt-calendar:memo:before-import';
   const previousBackup:unknown=plugin.app.loadLocalStorage(key);
   plugin.app.saveLocalStorage(key,{previous:settings(plugin),applied:next,added:queries.filter(q=>!existing.includes(q))});
   try{await apply(next);}
   catch(error){
    if(plugin.settings.memo!==next)plugin.app.saveLocalStorage(key,previousBackup??null);
    throw error;
   }
   if(queries.length){
    store.local({queries:Array.from(new Set([...queries,...store.snapshot().local.queries]))});
   }
  }
 }
 field(tr('兼容设置','Compatibility')).setDesc(tr('预览并导入本地 Thino 的兼容字段。原笔记和旧插件设置保留。','Preview compatible settings from local Thino. Original notes and settings are preserved.'))
  .addButton(b=>b.setButtonText(tr('预览导入','Preview import')).onClick(()=>void preview().catch(e=>notifyTask(message(e)))));
 const backup=plugin.app.loadLocalStorage('gantt-calendar:memo:before-import') as {previous:MemoSettings;applied:MemoSettings;added:string[]}|null;
 if(backup?.previous&&backup.applied)field(tr('恢复上次导入前的设置','Restore pre-import settings')).addButton(b=>b.setButtonText(tr('恢复','Restore')).onClick(async()=>{
  const {restored,conflicts}=rollback(settings(plugin),backup.previous,backup.applied);
  if(!await showConfirmDialog(plugin.app,tr('恢复随想设置','Restore Memo settings'),tr('仅恢复未再修改的设置，移除上次导入的查询。保留后续更改项','Restore unchanged fields and remove imported queries. Preserved edits')+' · '+(conflicts.join(', ')||'—'),{ownerDocument}))return;
  try{
   await apply(restored);
   const store=storeFor(plugin);
   store.local({queries:store.snapshot().local.queries.filter(q=>!backup.added.includes(q))});
   plugin.app.saveLocalStorage('gantt-calendar:memo:before-import',null);
   refresh();
  }catch(e){notifyTask(message(e));}
 }));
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
  composition:tr('记录组合 · {TIME} {CONTENT}','Format · {TIME} {CONTENT}'),
  customFolder:tr('其他笔记目录（只读）','Additional notes folder (read only)'),
  customTag:tr('其他笔记标记（只读）','Additional note tag (read only)'),
  taskHeading:tr('任务专用标题（空白时沿用随想标题）','Task heading (blank uses the memo heading)'),
  fixedPrefix:tr('正文前缀','Text prefix'),
  fixedSuffix:tr('正文后缀','Text suffix'),
  saveLabel:tr('保存按钮文字','Save button text'),
  folder:tr('周期与独立笔记文件夹','Periodic and individual notes folder'),
  single:tr('单文件路径 (.md)','Single file path (.md)'),
  canvas:tr('白板路径 (.canvas)','Canvas path (.canvas)'),
  legacyTrash:tr('旧回收站文件（只读）','Legacy trash file (read only)'),
  tag:tr('自动追加标签','Append tag'),
  sharePrefix:tr('选区及 URI 前缀','Selection and URI prefix'),
  shareSuffix:tr('选区及 URI 后缀','Selection and URI suffix'),
  serverPrefix:tr('本机接收前缀','Local capture prefix'),
  serverSuffix:tr('本机接收后缀','Local capture suffix'),
  signature:tr('复制署名','Clipboard signature')
 };
 for(const key of Object.keys(textFields) as (keyof typeof textFields)[]){
  field(textFields[key]).addText(input=>input.setValue(draft[key]).onChange(value=>{draft[key]=key==='fixedPrefix'||key==='fixedSuffix'?value:value.trim();}));
 }
 field(tr('独立周期笔记','Custom journals')).setHeading();
 for(const period of ['daily','week','month','year'] as const){
  const current={folder:'',format:'',template:'',...draft.journal?.[period]};
  const names={folder:tr('文件夹','Folder'),format:tr('日期格式','Date format'),template:tr('模板','Template')};
  for(const key of ['folder','format','template'] as const){
   field(labels[period]+' · '+names[key]).addText(input=>input.setValue(current[key]).onChange(value=>{
    current[key]=value.trim();
    draft.journal={...draft.journal};
    if(Object.values(current).some(Boolean))draft.journal[period]=current;
    else delete draft.journal[period];
   }));
  }
 }
 field(tr('显示与分享','Display and sharing')).setHeading();
  addSettingChoice(el,field(tr('默认布局','Default layout')),choice=>{
    const names=layoutNames();
    for(const key of layouts)choice.addOption(key,names[key]);
    // The next explicit save writes the canonical value, so a retired layout is
    // upgraded only when the user actually saves their settings.
    choice.setValue(validLayout(draft.layout)).onChange(value=>{draft.layout=validLayout(value);});
  });
 field(tr('每日记录目标','Daily goal')).addText(input=>input.setValue(String(draft.goal)).onChange(value=>{
  if(Number.isSafeInteger(+value)&&+value>0)draft.goal=+value;
 }));
 const switches={
  openAtStartup:tr('启动时打开随想','Open Memo at startup'),
  showRibbon:tr('显示功能区速记按钮','Show ribbon capture button'),
  shareNewLine:tr('选区前后缀独占一行','Separate selection affixes with newlines'),
  serverNewLine:tr('本机接收前后缀独占一行','Separate local affixes with newlines'),
  comments:tr('允许新增评论','Enable comments'),
  showReplies:tr('在原记录显示关联评论','Show linked comments on originals'),
  tagFirst:tr('自动标签放在开头','Prepend automatic tag'),
  tagNewLine:tr('自动标签单独一行','Automatic tag on separate line'),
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
 field(tr('编辑器','Editor')).setHeading();
 renderEditorSettings(el,draft);
 addSettingChoice(el,field(tr('保存图标','Save icon')),picker=>picker.addOptions({'':tr('无','None'),send:'Send',check:'Check',plus:'Plus',save:'Save','pen-line':'Pen'}).setValue(draft.saveIcon).onChange(v=>{draft.saveIcon=v;}));
 addSettingChoice(el,field(tr('热力图每周首日','First weekday')),picker=>picker.addOptions({inherit:tr('跟随日历','Calendar setting'),sunday:tr('周日','Sunday'),monday:tr('周一','Monday')}).setValue(draft.weekStart).onChange(v=>{draft.weekStart=v;}));
 addSettingChoice(el,field(tr('热力图颜色','Heatmap color')),picker=>picker.addOptions({default:tr('主题色','Accent'),green:tr('绿色','Green'),blue:tr('蓝色','Blue'),orange:tr('橙色','Orange'),purple:tr('紫色','Purple')}).setValue(draft.heatColor).onChange(v=>{draft.heatColor=v;}));
 renderDisplaySettings(el,draft);
 field(tr('快捷入口与复习','Capture and review')).setHeading();
 renderReviewSettings(el,draft);
 field(tr("复习备份","Review backup")).addButton(b=>b.setButtonText(tr("导出或恢复","Export or restore")).onClick(()=>openHistory(storeFor(plugin),ownerDocument)));
 let weights=draft.fsrsWeights.join(',');
 field(tr('FSRS 权重','FSRS weights')).setDesc(tr('逗号分隔，留空恢复默认','Comma-separated. Clear for defaults.')).addText(input=>input.setValue(weights).onChange(value=>{weights=value.trim();}));
 renderLocalCapture(el,plugin);
 field(tr('保存随想设置','Save memo settings')).setDesc(tr('默认保存位置将自动启用。','The default destination is always enabled.'))
  .addButton(button=>button.setCta().setButtonText(tr('保存','Save')).onClick(()=>{
   const values=weights.split(',').map(Number);
   if(weights&&(!validWeights(values)||weights.split(',').some(n=>!n.trim()))){notifyTask(tr('需要 17、19 或 21 个有效权重','Expected 17, 19 or 21 valid weights'));return;}
   draft.fsrsWeights=weights?values:[];
   if(!draft.enabled.includes(draft.destination))draft.enabled=[...draft.enabled,draft.destination];
   void apply(draft).catch(e=>notifyTask(message(e)));
  }));
 groupSwitchRows(el);
}
