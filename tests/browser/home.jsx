import React from 'react';
import { createRoot } from 'react-dom/client';
import { projectIndex } from '../../src/projects/model';
import { initModalHost } from '../../src/ui/modals/modalHost';
import { openCreateTaskModal } from '../../src/ui/modals/TaskFormModal';
import { Platform, TFile } from 'obsidian';
import { initializeI18n } from '../../src/i18n/i18n';
import { Pomodoro } from '../../src/tasks/pomodoro';
import { PluginContext } from '../../src/ui/pluginContext';
import { useCalendarStore } from '../../src/ui/store/calendarStore';
import { MobileWorkspace } from '../../src/ui/mobile/MobileWorkspace';
import { ToolbarBar } from '../../src/ui/components/Toolbar';
import { HomeView } from '../../src/ui/views/home/HomeView';
import { installObsidianDom } from '../harness/obsidianDom';

installObsidianDom();
const mobile=document.body.hasAttribute('data-mobile');
Object.assign(Platform,{isMobile:mobile,isPhone:mobile});
const titles=['整理本周实验数据','复核移动端任务列表','完成 CUDA 并行计算笔记','准备下次分享的演示文稿','修改实验报告的图表','核对回归测试结果','为任务库补充快捷键'];
const tags=['研究','设计','CUDA','分享','写作','测试','开发'];
const tasks=Array.from({length:246},(_,i)=>{
	const offset=i<15?[0,0,0,1,1,2,2,2,2,2,3,3,4,5,6][i]:21+Math.floor((i-15)/10)*14+[0,0,1,1,1,3,4,4,7,8][i%10]+Math.floor(i/10)%4;
	const date=new Date(2026,11,23-offset,17-i%9,10+i%40);
	return {description:titles[i%7],content:'- [x] '+titles[i%7],lineNumber:i+1,filePath:'Projects/Weekly review.md',fileName:'Weekly review',
		completed:true,priority:'normal',completionDate:date,tags:[tags[i%7]],datePrecision:{completionDate:'time'},
		dueDate:new Date(2026,11,23-offset-(i%4===0?1:0)),createdDate:new Date(2026,11,22-offset)};
});
// Dense adjacent counts and both edges of a leap month in the narrow chart.
for(let i=0;i<51;i++) {
	const date=new Date(2024,1,[1,2,29][i%3]);
	tasks.push({...tasks[0],lineNumber:300+i,createdDate:date,dueDate:date,completionDate:date});
}
tasks.push({...tasks[0],lineNumber:250,description:'Missing',completionDate:undefined});
const app={loadLocalStorage:()=>({mode:'focus',sessions:[1,2,3].map(i=>({
	label:'CUDA',minutes:25,end:Date.now()-i*3600000,day:'2026-12-23'})).concat(Array.from({length:52},(_,i)=>({
	label:'Reading '+i,minutes:25,end:Date.UTC(2026,10,30)-i*1800000,day:'2026-11-29'})))}),saveLocalStorage(){}};
const projects=[{id:'weekly',path:'Projects/Weekly review.md',status:'active'}];
const files=[...projects.map(p=>p.path),'Diary.md'].map(path=>Object.assign(new TFile(),{path,name:path,extension:'md'}));
const notes={'Diary.md':'# Diary'};
const get=path=>files.find(f=>f.path===path);
app.vault={
	getFileByPath:get,getAbstractFileByPath:get,getAllLoadedFiles:()=>files,getMarkdownFiles:()=>[...files],
	createFolder:async()=>{},create:async(path,content)=>{
		const file=Object.assign(new TFile(),{path,name:path,extension:'md'});
		files.push(file);notes[path]=content;return file;
	},
	read:async file=>notes[file.path],process:async(file,fn)=>{notes[file.path]=fn(notes[file.path]);}
};
let index=projectIndex(projects);
const listeners=new Set();
const registry={snapshot:()=>index,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);},
	accept:(path,p)=>{projects.push(p);index=projectIndex(projects);listeners.forEach(fn=>fn());}};
const plugin={app,projects:registry,pomodoro:new Pomodoro(app,()=>{}),settings:{enabledTaskFormats:["tasks"],startOnMonday:true,yearHeatmap3DEnabled:2,showLunar:document.documentElement.lang==='zh'}};
useCalendarStore.setState({tasksReady:true,tasks,viewType:mobile?'day':'home'});
initializeI18n(document.documentElement.lang).then(()=>{
	initModalHost();
	if(!crypto.randomUUID)crypto.randomUUID=()=>"mock-unique";
	window.projectDraft=()=>openCreateTaskModal({app,plugin,location:get('Diary.md'),onSuccess(){}});
	window.projectNotes=notes;
	createRoot(document.querySelector('main')).render(
		<PluginContext.Provider value={plugin}>
			{mobile?<MobileWorkspace/>:<><ToolbarBar/><div className="calendar-content"><HomeView/></div></>}
		</PluginContext.Provider>);
});
