import { useMemoRoute } from './routes';
import { isDue,reviewQueue } from './review';
import { localImage,pastToday,timelineGroups,tagCounts } from './display';
import { promptForText } from '../ui/modals/TextPrompt';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';
import { useMemo,useEffect,useRef,useState,useSyncExternalStore } from 'react';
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
 const [compact,condense]=useState(sidebar||config.appearance==='compact');
 const [focus,setFocus]=useState(config.appearance==='focus');
 const [group,setGroup]=useState(config.dayMark?config.groupBy:'');
 const [navigation,showNavigation]=useState(config.sideTags&&!sidebar);
 const [columns,setColumns]=useState(1);
 const [back,setBack]=useState(false);
 const [tick,refresh]=useState(0);
 const feed=useRef<HTMLDivElement>(null);
 const [random,pick]=useState('');
 const [shufflePending,deferShuffle]=useState(false);
 const [format,setFormat]=useState<'quote'|'text'|'callout'|'list'>('quote');
 const seen=useRef(new Set<string>());
 const [selection,select]=useState(new Set<string>());
 const [focusRequest,requestFocus]=useState(0);
 const search=useRef<HTMLInputElement>(null);
 useMemoRoute(sidebar,route=>{
  selectDay(route.date);setQuery(route.query);setSource('');select(new Set());
  setPage(['random','search','compose'].includes(route.page)?'all':route.page);
  if(route.page==='random')deferShuffle(true);
  if(route.page==='compose')requestFocus(n=>n+1);
  if(route.page==='search')search.current?.focus();
 });
 useEffect(()=>{
  if(page!=='review')return;
  const timer=window.setInterval(()=>refresh(n=>n+1),30000);
  return ()=>window.clearInterval(timer);
 },[page]);
 const day=today();
 const names=layoutNames(),labels=sourceNames();
 const pages=[
  ['all',tr('全部','All')],['task',tr('任务','Tasks')],['image',tr('图片','Media')],['link',tr('链接','Links')],
  ['past',tr('历史上的今天','On this day')],['pin',tr('置顶','Pinned')],['review',tr('复习','Review')],['archive',tr('归档','Archive')],['trash',tr('回收站','Trash')]
 ].map(([value,label])=>({value,label}));
 const scope=useMemo(()=>items.filter(row=>{
  const mark=local.marks[keyOf(row)];
  if((page==='trash')!==row.deleted)return false;
  if(page==='past'&&!pastToday(row,day))return false;
  if(source&&source!==row.source)return false;
  if(config.hideDone&&row.checkbox?.toLowerCase()==='x')return false;
  if(page==='pin'&&!mark?.pin)return false;
  if(page==='review'&&!isDue(mark,day))return false;
  if(page==='task'&&row.checkbox===undefined)return false;
  if(page==='image'&&!R.memoMedia.test(row.body))return false;
  if(page==='link'&&!row.body.includes('[[')&&!row.body.includes('://'))return false;
  return matches(row,query);
 }),[items,query,page,local.marks,day,source,config.hideDone,tick]);
 const scoped=useMemo(()=>scope.filter(row=>row.deleted||(page==='review'&&config.reviewArchived)||!!local.marks[keyOf(row)]?.archive===(page==='archive')),[scope,page,local.marks,config.reviewArchived]);
 const filtered=useMemo(()=>{
  const rows=scoped.filter(row=>(!since||row.day>=since)&&(!until||row.day<=until));
  if(ascending)rows.reverse();
  const pinned=rows.filter(row=>local.marks[keyOf(row)]?.pin);
  const ordered=config.hidePinned?rows:pinned.concat(rows.filter(row=>!local.marks[keyOf(row)]?.pin));
  return page==='review'?reviewQueue(ordered,items,day,config.fsrsDailyLimit??100,row=>local.marks[keyOf(row)]):ordered;
 },[items,day,scoped,since,until,ascending,page,local.marks,config.hidePinned,config.fsrsDailyLimit]);
 const shuffle=()=>{
  if(loading){deferShuffle(true);return;}
  const pool=config.archiveRandom&&page==='all'?scope.filter(row=>(!since||row.day>=since)&&(!until||row.day<=until)):filtered;
  let candidates=pool.filter(item=>!seen.current.has(keyOf(item)));
  if(!candidates.length){
   seen.current.clear();
   candidates=pool.length>1?pool.filter(item=>keyOf(item)!==random):pool;
  }
  const id=candidates.length?keyOf(candidates[Math.floor(Math.random()*candidates.length)]):'';
  if(id)seen.current.add(id);
  pick(id);
 };
 useEffect(()=>{
  if(!loading&&shufflePending){deferShuffle(false);shuffle();}
 },[loading,shufflePending]);
 const results=useMemo(()=>random?scope.filter(row=>keyOf(row)===random):filtered,[scope,filtered,random]);
 const grouped=useMemo(()=>timelineGroups(results,masked&&(group==='tag'||group==='link')?'':group),[results,group,masked]);
 useEffect(()=>{
  const node=feed.current;
  if(!node||layout!=='gallery'||typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(()=>setColumns(Math.max(1,Math.floor(node.clientWidth/270))));
  observer.observe(node);
  return ()=>observer.disconnect();
 },[layout]);
 const gallery=useMemo(()=>{
  const bands:(typeof grouped)[]=[];
  if(layout==='gallery')for(const item of grouped){
   const last=bands.at(-1);
   if(!last||last.length>=columns||item.label)bands.push([item]);
   else last.push(item);
  }
  return bands;
 },[grouped,columns,layout]);
 const counts=useMemo(()=>navigation&&!masked?tagCounts(items.filter(row=>!row.deleted)):[],[navigation,items,masked]);
 const cover=layout==='timeline'&&!masked?localImage(plugin.app,config.momentBg):'';
 const avatar=layout==='timeline'&&!masked?localImage(plugin.app,config.momentIcon):'';
 const tags=useMemo(()=>Array.from(new Set(items.filter(row=>!row.deleted).flatMap(row=>row.tags))).sort(),[items]);
 const selected=masked?[]:results.filter(r=>selection.has(keyOf(r)));
 const count=items.filter(row=>row.day===day&&!row.deleted&&!row.commentTo).length;
 const compactMenu=!isMobileWorkspace();
 function selectDay(value:string){start(value);end(value);pick('');}
 function button(icon:string,label:string,click:()=>void,pressed?:boolean){
  return <Button data-memo-shuffle={icon==='shuffle'?true:undefined} aria-label={label} title={label} aria-pressed={pressed} onClick={click}><Icon icon={icon}/></Button>;
 }
 const filters=local.filters??[];
 async function saveFilter(){
  const name=(await promptForText(tr('筛选名称','Filter name'),query||since||day))?.trim();
  if(!name)return;
  store.local({filters:[...store.snapshot().local.filters??[],{version:1,id:crypto.randomUUID(),name,pinned:false,query,page,since,until,source,ascending}]});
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
 async function exportNote(move=false){
  const action=move?tr('移动到笔记','Move to note'):tr('发送到笔记','Send to note');
  const path=await promptForText(action,'Memos.md');
  if(!path)return;
  const target=path.endsWith('.md')?path:path+'.md';
  const plan=move?await store.prepareMove(selected,target,format):await store.prepareExport(selected,target,format);
  if(!await showConfirmDialog(plugin.app,(plan.append?tr('追加到 ','Append to '):tr('新建 ','Create '))+target,
   (move?tr('确认后原随想进入回收站。','Originals will go to Memo trash.')+'\n':'')+selected.length+' · '+format+'\n'+plan.content.slice(0,500)+(plan.content.length>500?'…':'')))return;
  const file=await plan.write();
  select(new Set());
  await openFileInExistingLeaf(plugin.app,file.path);
 }
 const composer=<Composer tags={tags} focusRequest={focusRequest}/>;
 const reviewing=page==='review';
 const card=({row,label}:typeof grouped[number])=><>
  {label&&<h4 data-memo-group>{label}</h4>}
  <MemoCard key={keyOf(row)+String(masked)} row={row} reviewing={reviewing} masked={masked} selected={selection.has(keyOf(row))}
  toggle={()=>{
   const next=new Set(selection),id=keyOf(row);
   if(next.has(id))next.delete(id);else next.add(id);
   select(next);
  }} chooseTag={tag=>{setQuery(tag);pick('');}}/></>;
 return <section data-memo data-chat={config.chatStyle} data-scroll={config.showScrollbar} data-memo-layout={layout} data-compact={compact} data-sidebar={sidebar} data-focus={focus}>
  <div data-memo-top>
   <div data-memo-tools>
    <strong>{tr('随想','Memo')}</strong>
    <Button aria-pressed={since===day&&until===day} onClick={()=>selectDay(since===day&&until===day?'':day)}>
     {tr('今天','Today')} {count}/{config.goal}
    </Button>
    <span data-space/>
    {button('chart-no-axes-column',tr('统计','Statistics'),()=>showStats(!stats),stats)}
    {button('shuffle',tr('随机回顾','Random review'),shuffle)}
    {button(masked?'eye-off':'eye',tr('遮蔽正文','Mask text'),()=>{mask(!masked);select(new Set());},masked)}
    {button(focus?'minimize':'maximize',tr('专注','Focus'),()=>setFocus(!focus),focus)}
   </div>
   {!config.bottom&&composer}
   <div data-memo-tools>
    <TextInput ref={search} data-memo-search type="search" aria-label={tr('搜索随想','Search memos')} placeholder={tr('搜索 · #标签 · -排除 · A | B','Search · #tag · -exclude · A | B')}
     value={query} onChange={e=>{setQuery(e.target.value);pick('');}}/>
    {!focus&&<>
    {!!query&&button('bookmark',tr('保存搜索','Save search'),saveQuery,local.queries.includes(query))}
    <MobileChoice kind="memo-page" compact={compactMenu} label={tr('类型','Type')} options={pages} value={page} onSelect={v=>{setPage(v);pick('');select(new Set());}}/>
    <MobileChoice kind="memo-layout" compact={compactMenu} label={tr('布局','Layout')} options={layouts.map(value=>({value,label:names[value]}))}
     value={layout} onSelect={v=>setLayout(v as Layout)}/>
    {!masked&&button('tags',tr('标签导航','Tag navigation'),()=>showNavigation(!navigation),navigation)}
    {button('sliders-horizontal',tr('筛选','Filters'),()=>showFilter(!filter),filter)}
    </>}
   </div>
   {filter&&!focus&&<>
    <div data-memo-tools>
     <MobileChoice kind="memo-source" compact={compactMenu} label={tr('来源','Source')} value={source}
      options={[{value:'',label:tr('全部来源','All sources')},...config.enabled.map(value=>({value,label:labels[value]}))]}
      onSelect={v=>{setSource(v);pick('');}}/>
     <MobileChoice kind="memo-group" compact={compactMenu} label={tr('分组','Group')} value={group}
      options={[['',tr('不分组','None')],['day',tr('按日','Day')],['month',tr('按月','Month')],['year',tr('按年','Year')],['tag',tr('首个标签','First tag')],['link',tr('首个引用','First link')]].map(([value,label])=>({value,label}))}
      onSelect={setGroup}/>
     {[7,30].map(n=><Button key={n} onClick={()=>{start(window.moment().subtract(n-1,'days').format('YYYY-MM-DD'));end(day);pick('');}}>
      {tr('近 '+n+' 天','Last '+n+' days')}</Button>)}
     <DayPicker label={tr('开始','From')} value={since?new Date(since+'T00:00:00'):null} onPick={d=>{pick('');start(d?window.moment(d).format('YYYY-MM-DD'):'');}}/>
     <DayPicker label={tr('结束','To')} value={until?new Date(until+'T00:00:00'):null} onPick={d=>{pick('');end(d?window.moment(d).format('YYYY-MM-DD'):'');}}/>
     {button(ascending?'arrow-up':'arrow-down',tr('按时间排序','Reverse time order'),()=>sort(!ascending))}
     {button('rows-3',tr('紧凑','Compact'),()=>condense(!compact),compact)}
     {!masked&&button('bookmark-plus',tr('保存当前筛选','Save current filters'),()=>void saveFilter().catch(report))}
     {button('refresh-cw',tr('刷新','Refresh'),()=>void store.load())}
    </div>
    <small>from:2026-01-01 · to:2026-12-31 · type:task · source:daily · prop:topic=books</small>
    {!masked&&<div data-memo-tags>
     {tags.includes(query)&&button('pin',tr('置顶标签','Pin tag'),()=>store.local({pinnedTags:pins.includes(query)?pins.filter(t=>t!==query):[query,...pins]}),pins.includes(query))}
     {filters.slice().sort((a,b)=>Number(b.pinned)-Number(a.pinned)).map(item=><span key={item.id} data-memo-saved-filter>
      <Button onClick={()=>{setQuery(item.query);setPage(item.page);setSource(item.source);start(item.since);end(item.until);sort(item.ascending);pick('');}}>
       {item.name}
      </Button>
      {button('pin',tr('置顶筛选','Pin filter')+' · '+item.name,()=>store.local({filters:filters.map(f=>f===item?{...item,pinned:!item.pinned}:f)}),item.pinned)}
      {button('x',tr('删除筛选','Delete filter')+' · '+item.name,()=>store.local({filters:filters.filter(f=>f!==item)}))}
     </span>)}
     {local.queries.map(q=><Button key={'query'+q} onClick={()=>{setQuery(q);pick('');}}><Icon icon="bookmark"/>{q.startsWith('v1:')?q.slice(3).split(' · ')[0]:q}</Button>)}
     {[...pins.filter(t=>tags.includes(t)),...tags.filter(t=>!pins.includes(t))].map(tag=><Button key={tag} onClick={()=>{setQuery(tag);pick('');}}>{pins.includes(tag)&&<Icon icon="pin"/>}{tag}</Button>)}
    </div>}
   </>}
   {(stats||layout==='calendar')&&!focus&&<MemoActivity items={scoped} day={since===until?since:''} goal={config.goal} onSelect={selectDay}/>}
   {!!errors.length&&<details><summary>{tr('需核对原文','Check source notes')} · {errors.length}</summary>
    {errors.map(path=><Button key={path} onClick={()=>void openFileInExistingLeaf(plugin.app,path)}>{path}</Button>)}</details>}
   <div data-memo-tools>
    <small>{loading?tr('读取中…','Loading…'):results.length+' '+tr('条随想','memos')}</small>
    {(!!since||!!until||!!source||!!random||!!query||page!=='all')&&<Button onClick={()=>{setQuery('');setPage('all');setSource('');selectDay('');}}>
     {random?tr('结束回顾','End review'):[since,until!==since?until:''].filter(Boolean).join(' – ')} <Icon icon="x"/>{tr('重置','Reset')}
    </Button>}
    {!masked&&selection.size>selected.length&&<Button onClick={()=>select(new Set(selected.map(keyOf)))}>{tr('取消隐藏项选择','Deselect hidden')} · {selection.size-selected.length}</Button>}
    {!!selected.length&&<>
     <Button onClick={()=>select(new Set())}>{selected.length} ×</Button>
     <Button onClick={()=>select(new Set(results.map(keyOf)))}>{tr('全选','All')}</Button>
     <Button onClick={()=>void navigator.clipboard.writeText(copyMemos(selected,config)).catch(report)}>{tr('复制','Copy')}</Button>
     {button('image',tr('导出图片','Export image'),()=>void shareMemo(selected,config,plugin.app).catch(report))}
     <MobileChoice kind="memo-export" compact={compactMenu} label={tr('发送格式','Send as')} value={format}
      options={[['quote',tr('引用','Quote')],['list',tr('列表','List')],['text',tr('文本','Text')],['callout','Callout']].map(([value,label])=>({value,label}))}
      onSelect={v=>setFormat(v as typeof format)}/>
     {button('file-output',tr('发送到笔记','Send to note'),()=>void exportNote().catch(report))}
     {page!=='trash'&&selected.every(row=>!row.node&&!row.block&&!row.legacy&&!row.readOnly&&!row.commentTo&&row.checkbox===undefined)&&
      button('file-symlink',tr('移动到笔记','Move to note'),()=>void exportNote(true).catch(report))}
     {page!=='trash'&&!selected.some(row=>row.readOnly)&&button('tags',tr('批量修改标签','Rename tag'),()=>void rename().catch(report))}
     {page!=='trash'&&<Button onClick={()=>{store.mark(selected,{archive:page!=='archive'});select(new Set());}}>
      {page==='archive'?tr('恢复','Restore'):tr('归档','Archive')}</Button>}
    </>}
   </div>
  </div>
  <div data-memo-body>
  {!!counts.length&&!focus&&<aside data-memo-nav>
   {counts.map(([tag,n])=><Button key={tag} aria-pressed={query===tag} onClick={()=>{setQuery(query===tag?'':tag);pick('');}}>
    <span>{tag}</span><small>{n}</small>
   </Button>)}
  </aside>}
  <div data-memo-feed onScrollCapture={e=>{if(e.target===feed.current)setBack(feed.current.scrollTop>220);}}>
   {layout==='timeline'&&!masked&&(cover||avatar||config.momentQuote)&&<div data-memo-profile>
    {cover&&<img alt="" src={cover}/>}
    {avatar&&<img data-avatar alt="" src={avatar}/>}
    <strong>{config.momentQuote}</strong>
   </div>}
   {layout==='gallery'?<WindowList scrollRef={feed} items={gallery} itemKey={band=>keyOf(band[0].row)} renderItem={band=>
    <div data-memo-gallery style={{gridTemplateColumns:'repeat('+columns+',minmax(0,1fr))'}}>
     {band.map(item=><div key={keyOf(item.row)}>{card(item)}</div>)}
    </div>}/>:<WindowList scrollRef={feed} items={grouped} itemKey={item=>keyOf(item.row)} renderItem={card}/>}
   {config.scrollTop&&back&&<Button data-memo-up aria-label={tr('回到顶部','Back to top')} onClick={()=>{if(feed.current)feed.current.scrollTop=0;}}><Icon icon="arrow-up"/></Button>}
   {!loading&&!results.length&&<p>{reviewing?tr('今天没有待复习的随想','Nothing due today'):tr('当前范围还没有随想','No memos in this selection')}</p>}
  </div>
  </div>
  {config.bottom&&composer}
 </section>;
}
