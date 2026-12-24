import { useSyncExternalStore } from 'react';
import type { BlockConfig } from '../projects/model';
import { Button } from '../ui/components/Controls';
import { usePlugin } from '../ui/pluginContext';
import { openFileInExistingLeaf } from '../utils/fileOpener';
import { keyOf, matches, tr } from './model';
import { settings,storeFor,today } from './service';

export function MemoEmbed({config}:{config:BlockConfig}){
 const plugin=usePlugin(),store=storeFor(plugin);
 const {items,local,loading}=useSyncExternalStore(store.subscribe,store.snapshot);
 const date=config.date==='today'?today():config.date;
 const tag=config.tag?.toLowerCase();
 const mask=settings(plugin).mask;
 const results=items.filter(row=>!row.deleted&&!local.marks[keyOf(row)]?.archive&&
  (!date||row.day===date)&&(!config.from||row.day>=config.from)&&(!config.to||row.day<=config.to)&&
  (!config.source||row.source===config.source)&&(!config.query||matches(row,config.query))&&
  (!tag||row.tags.some(t=>t.toLowerCase()===(tag.startsWith('#')?tag:'#'+tag))));
 return <section data-memo-embed>
  <strong>{tr('随想','Memos')} · {loading?'…':results.length}</strong>
  {results.slice(0,config.limit??20).map(row=><Button key={keyOf(row)}
   onClick={()=>void openFileInExistingLeaf(plugin.app,row.path,row.line+1)}>
    <time>{row.day} · {row.time}</time><span>{mask?'••••':row.body}</span>
   </Button>)}
 </section>;
}
