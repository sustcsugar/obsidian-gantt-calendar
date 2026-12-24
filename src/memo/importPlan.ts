import { migrate,tr,type MemoSettings,type Source } from './model';

const excluded=new Set(['password','needVerify','general','CaptureKey','tokenForVerify','startSync','SyncManually','superEnabled','wechat','EnabledHttpApi','HttpApiIpType','HttpApiPort','secretContentRegex']);
export type Option=keyof MemoSettings;
export function importPlan(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error(tr('配置格式错误','Invalid settings'));
 const fields=Object.keys(input);
 const raw=Object.fromEntries(Object.entries(input).filter(([name])=>!excluded.has(name)));
 const plan=migrate(raw);
 const signature=JSON.stringify(plan);
 const mapped:string[]=[],remaining:string[]=[];
 for(const name of Object.keys(raw)){
  const copy={...raw};
  delete copy[name];
  if(JSON.stringify(migrate(copy))!==signature)mapped.push(name);
  else remaining.push(name);
 }
 return {values:plan.settings,conflict:plan.conflict,total:fields.length,mapped,remaining,excluded:fields.filter(key=>excluded.has(key))};
}
export function mergeSelected(current:MemoSettings,values:Partial<MemoSettings>,selected:Option[],destination:Source){
 const next={...current,...Object.fromEntries(selected.map(key=>[key,values[key]])),destination};
 next.enabled=Array.from(new Set([...next.enabled,destination]));
 return next;
}

export function rollback(current:MemoSettings,previous:MemoSettings,applied:MemoSettings){
 const conflicts:Option[]=[];
 const restored={...current};
 for(const key of Object.keys(applied) as Option[]){
  const expected=JSON.stringify(applied[key]);
  if(JSON.stringify(previous[key])===expected)continue;
  if(JSON.stringify(current[key])!==expected){conflicts.push(key);continue;}
  Object.assign(restored,{[key]:previous[key]});
 }
 if(!restored.enabled.includes(restored.destination))restored.enabled=[...restored.enabled,restored.destination];
 return {restored,conflicts};
}
