// Static call sites. Include shared and phone branches so conditional renderers stay auditable.
import ts from 'typescript';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
const production=f=>/^(main\.ts|src\/.*\.tsx?)$/.test(f)&&!/(?:__tests__|\.test\.|\.spec\.|\.d\.ts$)/.test(f);
const dirs=['ui/components','ui/modals','ui/sidebar','ui/views/home','ui/views','ui/mobile','settings','projects','gantt','contextMenu','commands','components','tasks','statusBar'];
const apis=new Set(('setIcon getIcon addIcon addRibbonIcon bindSettingControls promptForText addSetting addSettingTab addStatusBarItem addAction setTooltip setButtonText addDropdown addToggle addSlider addText addTextArea addSearch addButton addExtraButton addColorPicker addSettingChoice addSettingSwitch addSettingRange addSettingDay createStatusColor showConfirmDialog openReactModal openCreateTaskModal openEditTaskModal openPicker openGanttRowMenu notifyTask mobileFeedback presentFeedback showSyncProgress showUndoNotice createPortal showSchedule showSyncResultModal').split(' '));
const actions=[
 ['撤销',/undo|撤销/i],
 ['取消',/intent="cancel"|common\.cancel|confirm\.cancel|data-action="cancel"/],
 ['关闭与清除',/icon="x"|[cC]lear|[cC]lose|dismiss/],
 ['危险操作',/data-danger|mod-warning|[dD]elete|destructive|trash-2/],
 ['主操作与确认',/mod-cta|primary|confirm|data-action="save"|[sS]ave|okButton|submit/],
 ['开关与切换',/aria-pressed|role="switch"|aria-expanded|[tT]oggle/],
 ['菜单项',/role=.*menuitem|[mM]enu.*item/],
 ['图标与工具',/<Icon|aria-label|[tT]oolbar|setIcon/],
];
function scopeOf(file){
 if(/ui\/mobile\/(MobileWorkspace|MobileAgenda|MobileLibrary|MobileCompletion|SortRulePanel|TaskRows)\./.test(file))return '手机入口';
 if(/src\/gantt\/|ui\/views\/Gantt/.test(file))return '桌面甘特';
 return '共享或待判定';
}
const categories=[
 ['设置与宿主',/^(Setting|SettingGroup|addSetting|addSettingTab|bindSettingControls)$/],
 ['容器与浮层',/^(role=dialog|dialog|details|AttributeDialog|Recovery|Migration)$/],
 ['菜单与选择',/menu|option/],
 ['图标与标记',/img/],
 ['日期与时间',/^(Countdown|role=timer|timer|FocusMinutes|RepeatSection)$/],
 ['列表与数据视图',/^(Overview|HomeView|ProjectScope|MobileAgenda|MobileLibrary|Metric|Bars|DesktopSidebar)$/],
 ['交互与导航',/^(addStatusBarItem|ToolbarBar|ToolbarBtn|Pager|click|keydown|contextmenu|pointerdown|a|link|tab|tablist|navigation|toolbar|.* · 交互|Toolbar|.*Nav.*)$/],
 ['输入与开关',/^(label|form|fieldset|output|meter|TextPrompt|promptForText)$/],
 ['容器与浮层',/Modal|Dialog|Sheet|Popover|Panel|Tooltip|createPortal|showConfirm|openReact|openPicker|showSchedule/],
 ['菜单与选择',/Menu|Choice|Dropdown|Selector|Suggest|Combobox|select|option|listbox|Filter/],
 ['反馈与撤销',/Feedback|Notice|notifyTask|showSyncProgress|Toast|Undo|alert|status$|progress|Skeleton|Empty|Loading/],
 ['按钮',/button|Button|addAction|summary/],
 ['输入与开关',/input|textarea|Text|Search|Switch|Toggle|Slider|Range|checkbox|radio|Color|switch|spinbutton/],
 ['图标与标记',/Icon|Badge|Tag|Chip|Pill|Flag/],
 ['日期与时间',/Date|Picker|Wheel|Clock|Calendar|Timer|Day|Month|Week/],
 ['列表与数据视图',/List|Tree|Row|Task|Table|Board|Chart|Review|Annual|History|Timeline|Gantt|Canvas|grid|table|svg|canvas|Card/],
];
const html=/^(button|input|textarea|select|option|dialog|details|summary|progress|a|svg|canvas|table|label|form|fieldset|output|meter)$/;
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function scan(files){
 const rows=[];
 for(const [file,code] of files){
  const source=ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true);
  const area=dirs.find(x=>file.startsWith('src/'+x+'/'))??'其他入口';
  function push(n,kind,name,info=''){
   const pos=source.getLineAndCharacterOfPosition(n.getStart());
   const line=pos.line+1;
   const detail=n.getText().replace(/\s+/g,' ').slice(0,165);
   const body=(ts.isJsxOpeningElement(n)?n.parent:n).getText().slice(0,360);
   const action=/^(Button|button|role=button|addButton|addExtraButton|addAction|addRibbonIcon)$/.test(name)
    ?(actions.find(([,pattern])=>pattern.test(body))?.[0]??'普通或动态按钮'):'';
   const family=categories.find(([,match])=>match.test(name.replace(/^role=/,'')))?.[0]??'布局及其他';
   rows.push({area,file,line,family,kind,name,scope:scopeOf(file),action,info,detail});
  }
  function visit(n){
   if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
    const tag=n.tagName.getText();
    const attr=key=>n.attributes.properties.find(p=>p.name?.getText()===key)?.initializer?.getText().replace(/^["']|["']$/g,'');
    const role=attr('role'),key=attr('data-action')||attr('kind')||attr('icon')||attr('intent')||attr('type')||role;
    if(/^[A-Z]/.test(tag))push(n,'React',tag,key);
    else if(html.test(tag)||role||attr('onClick')||attr('onPointerDown'))push(n,'JSX',html.test(tag)?tag:role?'role='+role:tag+' · 交互',key);
   }else if(ts.isCallExpression(n)||ts.isNewExpression(n)){
    const fn=n.expression.getText().split('.').pop();
    const first=n.arguments?.[0];
    if(ts.isNewExpression(n)&&/^(Menu|Notice|Setting|SettingGroup|HostModal|.*Modal|.*Picker|.*Component)$/.test(fn))push(n,'构造',fn);
    else if(['createEl','createElement','createElementNS'].includes(fn)&&first){
     const arg=n.arguments[fn==='createElementNS'?1:0];
     if(arg&&ts.isStringLiteral(arg)&&html.test(arg.text))push(n,'DOM',arg.text);
     else if(arg&&ts.isIdentifier(arg)&&/^[A-Z]/.test(arg.text))push(n,'React',arg.text);
    }else if(fn==='addEventListener'&&first&&ts.isStringLiteral(first)&&['click','contextmenu','keydown','pointerdown'].includes(first.text))push(n,'监听',first.text);
    else if(apis.has(fn))push(n,'调用',fn);
   }else if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&/^[A-Z]/.test(n.name.text)&&n.initializer&&ts.isCallExpression(n.initializer)&&['forwardRef','memo'].includes(n.initializer.expression.getText()))push(n,'定义',n.name.text);
   else if(ts.isFunctionDeclaration(n)&&n.name&&/^[A-Z]/.test(n.name.text)&&file.endsWith('.tsx'))push(n,'定义',n.name.text);
   else if(ts.isHeritageClause(n)&&n.types.some(t=>t.getText()==='Modal'))push(n,'继承','HostModal');
   ts.forEachChild(n,visit);
  }
  visit(source);
 }
 return {files:files.length,rows};
}
const list=git('ls-files','-co','--exclude-standard','--','main.ts','src').trim().split('\n').filter(production).sort();
const now=scan(list.map(f=>[f,readFileSync(f,'utf8')]));
const ref=process.argv[2]||'HEAD';
const rev=git('rev-parse','--verify',ref+'^{commit}').trim();
const prior=git('ls-tree','-r','--name-only',rev).trim().split('\n').filter(production);
const data=execFileSync('git',['cat-file','--batch'],{input:prior.map(f=>rev+':'+f+'\n').join(''),maxBuffer:32*1024*1024});
let offset=0;
const old=scan(prior.map(file=>{
 const p=data.indexOf(10,offset);
 const end=p+1+Number(data.toString('utf8',offset,p).split(' ').pop());
 offset=end+1;
 return [file,data.toString('utf8',p+1,end)];
}));
const count=(rows,key)=>{const result={};for(const row of rows)result[row[key]]=(result[row[key]]||0)+1;return result;};
const groups=(key)=>[...new Set([...now.rows,...old.rows].map(r=>r[key]))].filter(Boolean).sort();
const options=key=>groups(key).map(n=>'<option>'+esc(n)+'</option>').join('');
const table=key=>{
 const title={family:'组件类别',area:'源码模块',kind:'实现方式',scope:'入口范围',action:'按钮用途（估算）'}[key];
 const a=count(old.rows,key),b=count(now.rows,key);
 return '<table><thead><tr><th>'+title+'</th><th>原有</th><th>当前</th><th>变化</th></tr></thead><tbody>'+groups(key).map(n=>'<tr><td>'+esc(n)+'</td><td>'+(a[n]||0)+'</td><td>'+(b[n]||0)+'</td><td>'+((b[n]||0)-(a[n]||0))+'</td></tr>').join('')+'</tbody></table>';
};
const report=`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Gantt Calendar · UI 组件清单</title>
<style>body{margin:4vw auto;padding:0 4vw;max-width:1350px;font:14px/1.55 system-ui;color:light-dark(#292637,#ece9ff);background:light-dark(#fbfbfe,#191922);color-scheme:light dark}h1{font-size:28px}b{color:light-dark(#6546c5,#b39cff)}section,nav{display:flex;gap:12px;flex-wrap:wrap}section table{flex:1;min-width:240px}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:5px 10px;text-align:left;border-bottom:1px solid #8883;overflow-wrap:anywhere}section td:not(:first-child){text-align:right}nav{position:sticky;top:0;background:Canvas;padding:14px 4px;align-items:center}input,select{font:inherit;padding:7px;border-radius:7px;border:1px solid #8e82bb80}select{max-width:210px}input{flex:1;min-width:180px}code{font-size:12px}main{overflow:auto}main table{min-width:780px;table-layout:fixed}main th:last-child{width:36%}main th:nth-child(3){width:27%}tr:hover{background:#8875dc12}</style>
<b>GANTT CALENDAR　/　UI AUDIT</b><h1>组件与交互入口清单</h1>
<p>对照 ${rev.slice(0,7)} 的 ${old.files} 个源文件与工作区的 ${now.files} 个源文件。扫描 main.ts 及 src 下生产 TypeScript，排除测试、声明文件、构建产物和依赖。</p>
<p>每行是一处静态定义、标签或调用。共享组件、嵌套图标、调用与实现分别列出。条件分支包含手机端，模块表示代码位置，不代表运行平台。循环只记一次，动态构造、宿主内部控件和纯 CSS 装饰不计。手机入口只标记六个手机专用文件，共享代码同时含桌面和手机条件分支。按钮用途按名称、属性和图标推断，一处只归一类，动态按钮请核对源码。监听和控件分列。</p>
<section>${table('family')}${table('area')}${table('kind')}${table('scope')}${table('action')}</section>
<nav><select id="version"><option>当前</option><option>原有</option></select>${['family','area','kind','scope','action','name'].map((key,i)=>'<select id="'+key+'"><option value="">'+['全部分类','全部模块','全部方式','全部入口','全部按钮用途','全部组件'][i]+'</option>'+options(key)+'</select>').join('')}<input type="search" aria-label="检索" placeholder="查找 undo、cancel、输入框所在文件…"><b id="total"></b></nav>
<main><table><thead><tr><th>模块与分类</th><th>方式与组件</th><th>源文件 · 行号</th><th>代码片段</th></tr></thead><tbody id="list"></tbody></table></main>
<script>const data=${JSON.stringify([now.rows,old.rows]).replaceAll('<','\\u003c')};
const render=()=>{const rows=data[document.querySelector('#version').selectedIndex].filter(r=>['area','kind','family','scope','action','name'].every(k=>!document.getElementById(k).value||r[k]===document.getElementById(k).value)&&Object.values(r).join(' ').toLowerCase().includes(document.querySelector('input').value.toLowerCase()));document.querySelector('#total').textContent=rows.length+' 处';const body=document.querySelector('#list');body.replaceChildren();for(const r of rows){const tr=body.insertRow();for(const v of [r.area+' · '+r.family,r.kind+' · '+r.name+' '+r.info+' '+r.action,r.file+' · '+r.line,r.detail])tr.insertCell().textContent=v;}};document.querySelector('nav').oninput=render;render();</script></html>`;
mkdirSync('artifacts',{recursive:true});
writeFileSync('artifacts/ui-inventory.html',report);
writeFileSync('artifacts/ui-inventory.json',JSON.stringify({rev,old,now}));
for(const v of [old,now])console.log(v.files,v.rows.length,count(v.rows,'family'),count(v.rows,'kind'));
