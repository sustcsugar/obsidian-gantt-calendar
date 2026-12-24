import {useState} from 'react';
import type GanttCalendarPlugin from '../../main';
import {Button} from '../ui/components/Controls';
import {Modal} from '../ui/components/Modal';
import {DialogActions} from '../ui/components/DialogActions';
import {MobileChoice} from '../ui/mobile/MobileChoice';
import {isMobileWorkspace} from '../ui/utils/platform';
import {openReactModal} from '../ui/modals/modalHost';
import {message,sourceNames} from './Composer';
import {destination,MemoStore,now,today} from './service';
import {tr,sources,type MemoSettings,type Source} from './model';
import {mergeSelected,type importPlan,type hotkeyPlan,type Option} from './importPlan';

type Props={
 plugin:GanttCalendarPlugin; current:MemoSettings; plan:ReturnType<typeof importPlan>;
 shortcuts:ReturnType<typeof hotkeyPlan>; version:string; ownerDocument:Document; finish:(settings?:MemoSettings)=>void;
};
type Scan={path:string;count:number;trash:number;days:number;errors:string[]};
function Preview({plugin,current,plan,shortcuts,version,ownerDocument,finish}:Props){
 const keys=(Object.keys(plan.values) as Option[]).filter(key=>key!=='destination');
 const [selected,select]=useState(keys);
 const [target,setTarget]=useState<Source|undefined>(plan.conflict?undefined:plan.values.destination??current.destination);
 const [scan,setScan]=useState<Scan>();
 const [busy,wait]=useState(false);
 const [error,fail]=useState('');
 const labels=sourceNames();
 const mobile=isMobileWorkspace();
 const next=mergeSelected(current,plan.values,selected,target??current.destination);
 async function inspect(){
  wait(true);fail('');
  try{
   const context={app:plugin.app,settings:{...plugin.settings,memo:next}};
   const path=destination(context,next.destination,today(),now());
   const {items,errors}=await new MemoStore(context).preview();
   const live=items.filter(row=>!row.deleted);
   setScan({path,count:live.length,days:new Set(live.map(row=>row.day)).size,trash:items.length-live.length,errors});
  }catch(e){fail(message(e));}
  finally{wait(false);}
 }
 const close=()=>finish();
 return <Modal open title={'Thino · '+version} ownerDocument={ownerDocument} onClose={close} mobileSheet={mobile}>
  <div data-memo-import>
   <strong>{tr('来源字段','Source fields')} · {plan.total}</strong>
   {([['mapped',tr('参与转换','Used for conversion')],['remaining',tr('未生效或暂不支持','Inactive or unsupported')],['excluded',tr('隐私和服务设置，跳过','Private or service settings skipped')]] as const).map(([key,title])=>
    <details key={key}><summary>{title} · {plan[key].length}</summary><small>{plan[key].join(' · ')}</small></details>)}
   <details>
    <summary>{tr('快捷键对照','Shortcut mapping')} · {shortcuts.filter(item=>item.key).length}</summary>
    <small>{tr('仅检查自定义按键。请在 Obsidian 快捷键设置中解除旧绑定并分配新命令。','Custom shortcuts only. Reassign old bindings in Obsidian Hotkeys.')}</small>
    {shortcuts.map(item=><div key={item.source+item.key}>
     <strong>{item.key} {item.assigned?'✓':''}</strong> {item.source} → {item.target}
     {!!item.conflicts.length&&<small>{tr('其他占用','Also bound')} · {item.conflicts.join(', ')}</small>}
    </div>)}
   </details>
   {plan.conflict&&<p role="alert">{tr('旧版保存目标冲突，请指定一个写入位置。','Conflicting destinations. Choose a write target.')}</p>}
   {!busy&&<MobileChoice compact={!mobile} kind="memo-import" label={tr('写入位置','Destination')} value={target} options={sources.map(value=>({value,label:labels[value]}))}
    onSelect={value=>{setScan(undefined);setTarget(value as Source);}}/>}
   <details><summary>{tr('勾选要导入的设置','Choose settings to import')} · {selected.length}/{keys.length}</summary>
    <Button disabled={busy} onClick={()=>{select(selected.length?[]:keys);setScan(undefined);}}>{selected.length?tr('取消全选','Clear all'):tr('全选','Select all')}</Button>
    {keys.map(key=><Button key={key} disabled={busy} role="checkbox" aria-checked={selected.includes(key)}
     onClick={()=>{select(selected.includes(key)?selected.filter(k=>k!==key):[...selected,key]);setScan(undefined);}}>
     <strong>{selected.includes(key)?'✓ ':''}{key}</strong><small>{JSON.stringify(current[key])??'—'} → {JSON.stringify(plan.values[key])}</small>
    </Button>)}
   </details>
   {!next.readHeading&&<p>{tr('读取全文，其他小节的时间列表也会进入随想。','Whole-note scan includes timestamped lists in other sections.')}</p>}
   {!scan&&<Button intent="primary" disabled={busy||!target} onClick={()=>void inspect()}>{busy?tr('正在读取…','Reading…'):tr('只读预览','Scan without writing')}</Button>}
   {scan&&<>
    <strong>{scan.path} · {next.heading}</strong>
    <span>{scan.days} {tr('天','days')} · {scan.count} {tr('条随想','memos')} · {tr('回收站','Trash')} {scan.trash}</span>
    {!!scan.errors.length&&<details><summary>{tr('需要核对','Check sources')} · {scan.errors.length}</summary>{scan.errors.map(path=><div key={path}>{path}</div>)}</details>}
   </>}
   {error&&<p role="alert">{error}</p>}
  </div>
  <DialogActions onCancel={close} disabled={busy||!scan||!target} confirmText={tr('采用设置','Apply settings')} onConfirm={()=>finish(next)}/>
 </Modal>;
}
export function chooseImport(props:Omit<Props,'finish'>){
 return new Promise<MemoSettings|undefined>(resolve=>{
  const close=openReactModal(<Preview {...props} finish={values=>{close();resolve(values);}}/>);
 });
}
