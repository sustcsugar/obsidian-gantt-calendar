import type {Card} from 'ts-fsrs';
import {validMemoDay} from './legacy';
import {keyOf,tr,type Entry} from './model';
import type {ReviewState} from './review';

const version='gantt-memo/fsrs-5/v1';
type RecordItem=ReviewState & {key:string;body:string};
export function historyBackup(items:Entry[],marks:Record<string,ReviewState>){
 const records:RecordItem[]=[];
 for(const row of items){
  if(row.deleted)continue;
  const key=keyOf(row);
  const mark=marks[key];
  if(!mark?.history?.length&&!mark?.due)continue;
  const {card,history,due,dueAt,interval}=mark;
  records.push({key,body:row.body,card,history,due,dueAt,interval});
 }
 return {version,records};
}

function schedule(record:RecordItem):ReviewState|undefined{
 const {card,history,due,dueAt,interval}=record;
 if(due!==undefined&&(typeof due!=='string'||!validMemoDay(due)))return;
 if(dueAt!==undefined&&(!Number.isSafeInteger(dueAt)||dueAt<0||dueAt>253402300799999))return;
 if(!card)return due&&!history&&!dueAt?{due}:undefined;
 if(!Array.isArray(history)||!history.length||history.length!==card.reps||
  history.some((event,i)=>!event||!validMemoDay(event.day)||!validMemoDay(event.due)||
   !['again','hard','good','easy'].includes(event.rating)||(i>0&&history[i-1].day>event.day)||
   (event.at!==undefined&&!Number.isSafeInteger(event.at))))return;
 const {state,reps,lapses,learning_steps,scheduled_days,difficulty,stability}=card;
 // `elapsed_days` is deprecated in ts-fsrs 5 and removed in 6. Read it through a Partial view so this
 // restore path neither triggers the deprecation nor rejects a card written without the field.
 const legacy:Partial<Card>=card;
 const elapsedDays=legacy.elapsed_days;
 if(![state,reps,lapses,learning_steps,scheduled_days].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000)||
  (elapsedDays!==undefined&&!Number.isSafeInteger(elapsedDays))||
  Number(state)>3||interval!==scheduled_days||!Number.isFinite(stability)||stability<=0||stability>100000||
  !Number.isFinite(difficulty)||difficulty<1||difficulty>10)return;
 if(typeof card.due!=='string'||typeof card.last_review!=='string')return;
 const next=new Date(card.due),last=new Date(card.last_review);
 if(!Number.isFinite(+last)||!Number.isFinite(+next)||+next<+last||(dueAt!==undefined&&dueAt!==+next))return;
 return {due,dueAt,interval,history:history.map(({day,rating,due,at})=>({day,rating,due,at})),
  card:{state,reps,lapses,learning_steps,elapsed_days:elapsedDays??0,scheduled_days,difficulty,stability,due:next,last_review:last}};
}

export function restoreHistory(input:unknown,items:Entry[],marks:Record<string,ReviewState>){
 const data=input as ReturnType<typeof historyBackup>;
 if(data?.version!==version||!Array.isArray(data.records))throw Error(tr('需要随想复习备份 v1','Expected a Memo review v1 backup'));
 const byKey=new Map<string,Entry|null>(),seen=new Set<string>(),duplicates=new Set<string>();
 for(const row of items){
  if(row.deleted)continue;
  const key=keyOf(row);
  byKey.set(key,byKey.has(key)?null:row);
 }
 for(const record of data.records){
  if(seen.has(record?.key))duplicates.add(record?.key);
  seen.add(record?.key);
 }
 const updates:Record<string,ReviewState>={},skipped:string[]=[];
 for(const record of data.records){
  const key=record?.key, row=byKey.get(key);
  const state=row&&record.body===row.body&&!duplicates.has(key)&&!marks[key]?.history?.length&&!marks[key]?.due&&schedule(record);
  if(state)updates[key]=state;
  else skipped.push(typeof key==='string'?key.slice(0,160):'?');
 }
 return {updates,skipped};
}
