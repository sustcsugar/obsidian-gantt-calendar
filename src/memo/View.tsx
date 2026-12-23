import { promptForText } from '../ui/modals/TextPrompt';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { useMemo,useState,useSyncExternalStore } from 'react';
import { usePlugin } from '../ui/pluginContext';
import { Button,TextInput } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { DayPicker } from '../ui/components/DateTimePicker';
import { WindowList } from '../ui/components/WindowList';
import { MobileChoice } from '../ui/mobile/MobileChoice';
import { isMobileWorkspace } from '../ui/utils/platform';
import { openFileInExistingLeaf } from '../utils/fileOpener';
import { RegularExpressions as R } from '../utils/RegularExpressions';
import { keyOf,matches,tr,layouts,type Layout } from './model';
import { storeFor,settings,today } from './service';
import { shareMemo } from './share';
import { copyMemos } from './model';
import { MemoCard,report } from './Card';
import { MemoActivity } from './Activity';
import { Composer,sourceNames } from './Composer';
import { layoutNames } from './settings';

export function MemoView({sidebar=false}:{sidebar?:boolean}){
 const plugin=usePlugin(),store=storeFor(plugin);
 const {items,local,loading,errors}=useSyncExternalStore(store.subscribe,store.snapshot);
 const config=settings(plugin);
 const [page,setPage]=useState('all');
 const [query,setQuery]=useState('');
 const [since,start]=useState('');
 const [until,end]=useState('');
 const [source,setSource]=useState('');
 const [layout,setLayout]=useState<Layout>(sidebar?'list':config.layout);
 const [filter,showFilter]=useState(false);
 const [stats,showStats]=useState(false);
 const [masked,mask]=useState(config.mask);
 const [ascending,sort]=useState(false);
 const [compact,condense]=useState(sidebar);
 const [focus,setFocus]=useState(false);
 const [random,pick]=useState('');
 const [selection,select]=useState(new Set<string>());
 const day=today();
 const names=layoutNames(),labels=sourceNames();
 const pages=[
  ['all',tr('全部','All')],['task',tr('任务','Tasks')],['image',tr('图片','Media')],['link',tr('链接','Links')],
  ['pin',tr('置顶','Pinned')],['review',tr('复习','Review')],['archive',tr('归档','Archive')],['trash',tr('回收站','Trash')]
 ].map(([value,label])=>({value,label}));
 const scoped=useMemo(()=>items.filter(row=>{
  const mark=local.marks[keyOf(row)];
  if((page==='trash')!==row.deleted)return false;
  if(!row.deleted&&!!mark?.archive!==(page==='archive'))return false;
  if(source&&source!==row.source)return false;
  if(config.hideDone&&row.checkbox?.toLowerCase()==='x')return false;
  if(page==='pin'&&!mark?.pin)return false;
  if(page==='review'&&(!mark?.due||mark.due>day))return false;
  if(page==='task'&&row.checkbox===undefined)return false;
  if(page==='image'&&!R.memoMedia.test(row.body))return false;
  if(page==='link'&&!row.body.includes('[[')&&!row.body.includes('://'))return false;
  return matches(row,query);
 }),[items,query,page,local.marks,day,source,config.hideDone]);
 const filtered=useMemo(()=>{
  const rows=scoped.filter(row=>(!since||row.day>=since)&&(!until||row.day<=until));
  if(ascending)rows.reverse();
  const pinned=rows.filter(row=>local.marks[keyOf(row)]?.pin);
  const ordered=pinned.concat(rows.filter(row=>!local.marks[keyOf(row)]?.pin));
  return page==='review'?ordered.slice(0,config.fsrsDailyLimit??100):ordered;
 },[scoped,since,until,ascending,page,local.marks,config.fsrsDailyLimit]);
 const results=random?filtered.filter(row=>keyOf(row)===random):filtered;
 const tags=useMemo(()=>Array.from(new Set(items.filter(row=>!row.deleted).flatMap(row=>row.tags))).sort(),[items]);
 const selected=results.filter(r=>selection.has(keyOf(r)));
 const count=items.filter(row=>row.day===day&&!row.deleted).length;
 const compactMenu=!isMobileWorkspace();
 function selectDay(value:string){start(value);end(value);pick('');}
 function button(icon:string,label:string,click:()=>void,pressed?:boolean){
  return <Button aria-label={label} title={label} aria-pressed={pressed} onClick={click}><Icon icon={icon}/></Button>;
 }
 function saveQuery(){
  store.local({queries:local.queries.includes(query)?local.queries.filter(q=>q!==query):[query,...local.queries]});
 }
 const pins=local.pinnedTags??[];
 async function rename(){
  const from=await promptForText(tr('要替换的完整标签','Exact tag to rename'),'#tag');
  if(!from)return;
  const to=await promptForText(tr('新标签','New tag'),'#new');
  if(!to)return;
  const affected=selected.filter(row=>row.tags.includes(from));
  if(!affected.length)throw Error(tr('未找到标签','Tag not found'));
  const paths=Array.from(new Set(affected.map(row=>row.path)));
  if(!await showConfirmDialog(plugin.app,from+' → '+to,
   affected.length+tr(' 条随想。按文件写入，遇到冲突时保留已完成的文件。',' memos. A conflict stops subsequent writes. Earlier files stay changed.')+'\n'+paths.join('\n'),{isDestructive:true}))return;
  await store.renameTags(affected,from,to);
  select(new Set());
 }
 async function exportNote(){
  const path=await promptForText(tr('导出到新笔记','Export to new note'),'Memos.md');
  if(!path)return;
  const file=await store.exportNote(selected,path.endsWith('.md')?path:path+'.md');
  select(new Set());
  await openFileInExistingLeaf(plugin.app,file.path);
 }
 const composer=<Composer tags={tags}/>;
 const reviewing=page==='review';
 const card=(row:typeof items[number])=><MemoCard row={row} reviewing={reviewing} masked={masked} selected={selection.has(keyOf(row))}
  toggle={()=>{
   const next=new Set(selection),id=keyOf(row);
   if(next.has(id))next.delete(id);else next.add(id);
   select(next);
  }} chooseTag={tag=>{setQuery(tag);pick('');}}/>;
 return <section data-memo data-memo-layout={layout} data-compact={compact} data-sidebar={sidebar} data-focus={focus}>
  <div data-memo-top>
   <div data-memo-tools>
    <strong>{tr('随想','Memo')}</strong>
    <Button aria-pressed={since===day&&until===day} onClick={()=>selectDay(since===day&&until===day?'':day)}>
     {tr('今天','Today')} {count}/{config.goal}
    </Button>
    <span data-space/>
    {button('chart-no-axes-column',tr('统计','Statistics'),()=>showStats(!stats),stats)}
    {button('shuffle',tr('随机回顾','Random review'),()=>pick(filtered.length?keyOf(filtered[Math.floor(Math.random()*filtered.length)]):''))}
    {button(masked?'eye-off':'eye',tr('遮蔽正文','Mask text'),()=>mask(!masked),masked)}
    {button(focus?'minimize':'maximize',tr('专注','Focus'),()=>setFocus(!focus),focus)}
   </div>
   {!config.bottom&&composer}
   {!focus&&<div data-memo-tools>
    <TextInput type="search" aria-label={tr('搜索随想','Search memos')} placeholder={tr('搜索 · #标签 · -排除 · A | B','Search · #tag · -exclude · A | B')}
     value={query} onChange={e=>{setQuery(e.target.value);pick('');}}/>
    {!!query&&button('bookmark',tr('保存搜索','Save search'),saveQuery,local.queries.includes(query))}
    <MobileChoice kind="memo-page" compact={compactMenu} label={tr('类型','Type')} options={pages} value={page} onSelect={v=>{setPage(v);pick('');select(new Set());}}/>
    <MobileChoice kind="memo-layout" compact={compactMenu} label={tr('布局','Layout')} options={layouts.map(value=>({value,label:names[value]}))}
     value={layout} onSelect={v=>setLayout(v as Layout)}/>
    {button('sliders-horizontal',tr('筛选','Filters'),()=>showFilter(!filter),filter)}
   </div>}
   {filter&&!focus&&<>
    <div data-memo-tools>
     <MobileChoice kind="memo-source" compact={compactMenu} label={tr('来源','Source')} value={source}
      options={[{value:'',label:tr('全部来源','All sources')},...config.enabled.map(value=>({value,label:labels[value]}))]}
      onSelect={v=>{setSource(v);pick('');}}/>
     <DayPicker label={tr('开始','From')} value={since?new Date(since+'T00:00:00'):null} onPick={d=>start(window.moment(d).format('YYYY-MM-DD'))}/>
     <DayPicker label={tr('结束','To')} value={until?new Date(until+'T00:00:00'):null} onPick={d=>end(window.moment(d).format('YYYY-MM-DD'))}/>
     {button(ascending?'arrow-up':'arrow-down',tr('按时间排序','Reverse time order'),()=>sort(!ascending))}
     {button('rows-3',tr('紧凑','Compact'),()=>condense(!compact),compact)}
     {button('refresh-cw',tr('刷新','Refresh'),()=>void store.load())}
    </div>
    <small>from:2026-01-01 · to:2026-12-31 · type:task · source:daily · prop:topic=books</small>
    <div data-memo-tags>
     {tags.includes(query)&&button('pin',tr('置顶标签','Pin tag'),()=>store.local({pinnedTags:pins.includes(query)?pins.filter(t=>t!==query):[query,...pins]}),pins.includes(query))}
     {local.queries.map(q=><Button key={'query'+q} onClick={()=>setQuery(q)}><Icon icon="bookmark"/>{q}</Button>)}
     {[...pins.filter(t=>tags.includes(t)),...tags.filter(t=>!pins.includes(t))].map(tag=><Button key={tag} onClick={()=>{setQuery(tag);pick('');}}>{pins.includes(tag)&&<Icon icon="pin"/>}{tag}</Button>)}
    </div>
   </>}
   {(stats||layout==='calendar')&&!focus&&<MemoActivity items={scoped} day={since===until?since:''} goal={config.goal} onSelect={selectDay}/>}
   {!!errors.length&&<details><summary>{tr('需核对原文','Check source notes')} · {errors.length}</summary>
    {errors.map(path=><Button key={path} onClick={()=>void openFileInExistingLeaf(plugin.app,path)}>{path}</Button>)}</details>}
   <div data-memo-tools>
    <small>{loading?tr('读取中…','Loading…'):results.length+' '+tr('条随想','memos')}</small>
    {(!!since||!!until||!!source||!!random||!!query||page!=='all')&&<Button onClick={()=>{setQuery('');setPage('all');setSource('');selectDay('');}}>
     {random?tr('结束回顾','End review'):[since,until!==since?until:''].filter(Boolean).join(' – ')} <Icon icon="x"/>{tr('重置','Reset')}
    </Button>}
    {!!selected.length&&<>
     <Button onClick={()=>select(new Set())}>{selected.length} ×</Button>
     <Button onClick={()=>select(new Set(results.map(keyOf)))}>{tr('全选','All')}</Button>
     <Button onClick={()=>void navigator.clipboard.writeText(copyMemos(selected,config)).catch(report)}>{tr('复制','Copy')}</Button>
     {button('image',tr('导出图片','Export image'),()=>void shareMemo(selected,config).catch(report))}
     {button('file-output',tr('导出到新笔记','Export to new note'),()=>void exportNote().catch(report))}
     {page!=='trash'&&button('tags',tr('批量修改标签','Rename tag'),()=>void rename().catch(report))}
     {page!=='trash'&&<Button onClick={()=>{store.mark(selected,{archive:page!=='archive'});select(new Set());}}>
      {page==='archive'?tr('恢复','Restore'):tr('归档','Archive')}</Button>}
    </>}
   </div>
  </div>
  <div data-memo-feed>
   {layout==='gallery'?<div data-memo-gallery>{results.map(row=><div key={keyOf(row)}>{card(row)}</div>)}</div>
    :<WindowList items={results} itemKey={keyOf} renderItem={card}/>}
   {!loading&&!results.length&&<p>{reviewing?tr('今天没有待复习的随想','Nothing due today'):tr('当前范围还没有随想','No memos in this selection')}</p>}
  </div>
  {config.bottom&&composer}
 </section>;
}
