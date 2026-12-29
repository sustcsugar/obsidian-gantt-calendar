import { createRoot } from 'react-dom/client';
import { PluginContext } from '../../src/ui/pluginContext';
import { TooltipProvider } from '../../src/ui/components/TooltipProvider';
import { ModalProvider } from '../../src/ui/components/ModalProvider';
import { TaskView } from '../../src/ui/views/TaskView';
import { ToolbarBar } from '../../src/ui/components/Toolbar';
import { ToolbarTarget } from '../../src/ui/components/ToolbarSlot';
import { useCalendarStore } from '../../src/ui/store/calendarStore';
import { projectIndex } from '../../src/projects/model';
import { initializeI18n } from '../../src/i18n/i18n';
import { DEFAULT_SETTINGS } from '../../src/settings/constants';
import { useState } from 'react';

window.activeDocument = document;
HTMLElement.prototype.hasClass = function(c) { return this.classList.contains(c); };
window.mount = (n, lang = 'zh', prefs = {}, sort) => {
	initializeI18n(lang);
	const index = projectIndex([{id:'alpha',path:'Launch.md',status:'active'},{id:'beta',path:'Design.md',status:'active'}]);
	const names = ['版本发布计划', '检查产品文档', '补齐迁移指南', '复核截图与图注', '整理反馈', '设计评审', '确认验收范围', '更新组件清单', '归档发布记录', '发布后回顾'];
	const tasks = Array.from({length:n}, (_,i) => ({
		tid:'task'+i, stableId:'item'+i, parentTid: i%5 ? 'task'+(i-i%5) : undefined,
		filePath:i%10<5?'Launch.md':'Design.md',fileName:i%10<5?'Launch':'Design',
		content:'- [ ] fixture',lineNumber:i+1,description:names[i%10] + (i>=10 ? ' '+i : ''),
		dueDate:new Date(2027,0,(i%20)+1,9,30),datePrecision:{dueDate:i%4?'day':'time'},
		priority:['high','normal','low','medium','highest'][i%5],tags:[i%10<5?'release':'design', i%3?'docs':'ui'],
		completed:i%5===1,status:i%5===1?'done':'todo',metadataFields:[{key:'owner', value:'A'+i}],
	}));
	const plugin = {settings:{...DEFAULT_SETTINGS,taskViewDateRangeMode:'all',showViewNavButtonText:false},
		projects:{subscribe:()=>()=>{},snapshot:()=>index},taskCache:{getAllTasks:()=>tasks},app:{workspace:{}}};
	const store = useCalendarStore.getState();
	store.setViewType('task');
	store.setTasks(tasks);
	store.setStatusFilter('task',{selectedStatuses:[]});
	if (sort) store.setSort('task',sort);
	useCalendarStore.setState({listPrefs:prefs});
	window.state = useCalendarStore.getState;
	function Fixture(){
		const [target,setTarget] = useState(null);
		return <PluginContext.Provider value={plugin}><ModalProvider><TooltipProvider>
			<ToolbarBar targetRef={setTarget}/>
			<ToolbarTarget.Provider value={target}><TaskView/></ToolbarTarget.Provider>
		</TooltipProvider></ModalProvider></PluginContext.Provider>;
	}
	createRoot(document.getElementById('root')).render(<Fixture/>);
};
