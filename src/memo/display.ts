import type { App } from 'obsidian';
import { memoLink, tr, type Entry, type MemoSettings } from './model';

export function localImage(app:App,path:string){
 if(!path||!['png','jpg','jpeg','webp','gif','avif'].includes(path.split('.').pop()?.toLowerCase()??''))return '';
 const file=app.vault.getFileByPath(path);
 return file?app.vault.getResourcePath(file):'';
}
export function linkedNotes(row:Entry){
 const names=(row.body+'\n'+row.children).split('[[').slice(1).filter(s=>s.includes(']]'))
  .map(s=>s.split(']]')[0].split('|')[0].trim()).filter(Boolean);
 return Array.from(new Set(names));
}
export function dragText(row:Entry,c:MemoSettings){
 const link=memoLink(c.blockDrag?row:{...row,block:undefined});
 const text=row.body+(row.children?'\n'+row.children:'');
 if(c.drag==='quote')return link+'\n> '+text.split('\n').join('\n> ');
 if(c.drag==='text')return text;
 return c.drag==='embed'?'!'+link:link;
}
export function pastToday(row:Entry,day:string){
 return row.day<day&&row.day.slice(5)===day.slice(5);
}
export function tagCounts(rows:Entry[]){
 const tags=new Map<string,number>();
 for(const row of rows){
  const seen=new Set<string>();
  for(const tag of row.tags){
   let part=tag;
   while(part){
    seen.add(part);
    const i=part.lastIndexOf('/');
    if(i<0)break;
    part=part.slice(0,i);
   }
  }
  for(const tag of seen)tags.set(tag,(tags.get(tag)??0)+1);
 }
 return Array.from(tags).sort(([a,x],[b,y])=>y-x||a.localeCompare(b));
}
export function timelineGroups(rows:Entry[],by:string){
 if(!by)return rows.map(row=>({row,label:''}));
 const groups=new Map<string,Entry[]>();
 for(const row of rows){
  const label=by==='link'?linkedNotes(row)[0]||tr('无引用','No link'):by==='tag'?row.tags[0]||tr('无标签','No tag')
   :row.day.slice(0,by==='year'?4:by==='month'?7:10);
  const group=groups.get(label);
  if(group)group.push(row);else groups.set(label,[row]);
 }
 return Array.from(groups).flatMap(([label,group])=>group.map((row,index)=>({row,label:index?'':label})));
}
