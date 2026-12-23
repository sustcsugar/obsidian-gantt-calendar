import type { GCTask } from '../types';
import { buildTaskHierarchy, getTaskKey } from '../tasks/hierarchy/taskHierarchy';
import { isVirtualTask } from '../tasks/virtualTaskGenerator';
import type { Session } from '../tasks/pomodoro';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import { membership, type ProjectIndex, isDay } from './model';

export function projectStats(tasks:readonly GCTask[],index:ProjectIndex,today:string,tree:boolean){
	const hierarchy=tree?buildTaskHierarchy(tasks):null;
	const rows=new Map(Array.from(index.byId.values(),p=>[p.id,{p,total:0,done:0,overdue:0,beyond:0}]));
	for(const task of tasks){
		if(task.cancelled||isVirtualTask(task)||hierarchy?.byKey.get(getTaskKey(task))?.hasChildren)continue;
		const row=rows.get(membership(task,index));
		if(!row)continue;
		row.total++;
		if(task.completed)row.done++;
		else if(task.dueDate){
			const due=formatDate(task.dueDate);
			if(due<today)row.overdue++;
			if(row.p.due&&isDay(row.p.due)&&due>row.p.due)row.beyond++;
		}
	}
	return rows;
}
export function sessionDays(sessions:Session[],dates:string[],scope:string){
	const days=new Map(dates.map(day=>[day,{day,minutes:0,items:[] as Session[]}]));
	for(const entry of sessions){
		const row=days.get(entry.day);
		if(!row||scope&&(entry.projectId??'none')!==scope)continue;
		row.minutes+=entry.minutes;
		row.items.push(entry);
	}
	for(const row of days.values())row.items.sort((a,b)=>b.end-a.end);
	return Array.from(days.values());
}
export function tagActivity(tasks:readonly GCTask[],year:number){
	const tags=new Map<string,{tag:string;months:number[];count:number}>();
	for(const task of tasks){
		if(!task.completed||task.cancelled||task.completionDate?.getFullYear()!==year||isVirtualTask(task))continue;
		for(const tag of new Set(task.tags)){
			const row=tags.get(tag)??{tag,months:Array<number>(12).fill(0),count:0};
			row.months[task.completionDate.getMonth()]++;
			row.count++;
			tags.set(tag,row);
		}
	}
	return Array.from(tags.values()).sort((a,b)=>b.count-a.count||a.tag.localeCompare(b.tag));
}

export function projectTrends(tasks:readonly GCTask[],index:ProjectIndex,sessions:Session[],start:string,end:string,prior:string,until:string){
	const rows=new Map(Array.from(index.byId.keys(),id=>[id,{count:0,minutes:0,priorCount:0,priorMinutes:0}]));
	for(const task of tasks){
		if(!task.completed||task.cancelled||!task.completionDate||isVirtualTask(task))continue;
		const row=rows.get(membership(task,index));
		if(!row)continue;
		const day=formatDate(task.completionDate);
		if(day>=start&&day<end)row.count++;
		if(day>=prior&&day<until)row.priorCount++;
	}
	for(const s of sessions){
		const row=s.projectId&&rows.get(s.projectId);
		if(!row)continue;
		if(s.day>=start&&s.day<end)row.minutes+=s.minutes;
		if(s.day>=prior&&s.day<until)row.priorMinutes+=s.minutes;
	}
	return rows;
}
