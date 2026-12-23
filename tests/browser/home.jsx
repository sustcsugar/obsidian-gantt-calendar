import React from 'react';
import { createRoot } from 'react-dom/client';
import { Platform } from 'obsidian';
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
	const offset=i<15?[0,0,0,1,1,2,2,2,2,2,3,3,4,5,6][i]:Math.floor(i*1.43);
	const date=new Date(2026,11,23-offset,17-i%9,10+i%40);
	return {description:titles[i%7],content:'- [x] '+titles[i%7],lineNumber:i+1,filePath:'Projects/Weekly review.md',fileName:'Weekly review',
		completed:true,priority:'normal',completionDate:date,tags:[tags[i%7]],datePrecision:{completionDate:'time'},
		dueDate:new Date(2026,11,23-offset-(i%4===0?1:0)),createdDate:new Date(2026,11,22-offset)};
});
tasks.push({...tasks[0],lineNumber:250,description:'Missing',completionDate:undefined});
const app={loadLocalStorage:()=>({mode:'focus',sessions:[1,2,3].map(i=>({
	label:'CUDA',minutes:25,end:Date.now()-i*3600000,day:'2026-12-23'}))}),saveLocalStorage(){}};
const plugin={app,pomodoro:new Pomodoro(app,()=>{}),settings:{startOnMonday:true}};
useCalendarStore.setState({tasksReady:true,tasks,viewType:mobile?'day':'home'});
initializeI18n(document.documentElement.lang).then(()=>{
	createRoot(document.querySelector('main')).render(
		<PluginContext.Provider value={plugin}>
			{mobile?<MobileWorkspace/>:<><ToolbarBar/><div className="calendar-content"><HomeView/></div></>}
		</PluginContext.Provider>);
});
