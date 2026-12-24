/** @jest-environment jsdom */
import { act } from 'react';
import type { Command, Editor, MarkdownFileInfo } from 'obsidian';
import { installObsidianDom } from './harness/obsidianDom';
import type GanttCalendarPlugin from '../main';
import { initializeI18n } from '../src/i18n/i18n';
import { registerAllCommands } from '../src/commands/commandsIndex';
import { parseTasksFromListItems } from '../src/tasks/taskParser/main';
import { openCreateTaskModal } from '../src/ui/modals/TaskFormModal';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { Pomodoro } from '../src/tasks/pomodoro';

jest.mock('../src/ui/modals/TaskFormModal',()=>({openCreateTaskModal:jest.fn()}));

type Processor=(source:string,el:HTMLElement,ctx:{sourcePath:string;addChild:(x:{cleanup:()=>void})=>void})=>void;
test('register one processor, keep commands current, bind the block to its source and release its subscriptions',async()=>{
	installObsidianDom();
	await initializeI18n('zh');
	Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true,matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})});
	const events=new Map<string,()=>void>();
	const cmds=new Map<string,Command>();
	const file={path:'A.md',extension:'md',basename:'A'};
	let fm:Record<string,string>={};
	const commands:Processor[]=[];
	const tasks=parseTasksFromListItems(file,['- [ ] 🎯 Launch','- [ ] 🎯 Personal %%[gc-project:: none]%%'],undefined,['tasks'],'🎯 ');
	const on=(event:string,cb:()=>void)=>events.set(event,()=>(cb as (f:typeof file)=>void)(file));
	const app={vault:{getFileByPath:()=>file,getMarkdownFiles:()=>[file],on},metadataCache:{getFileCache:()=>({frontmatter:fm}),on},
		workspace:{getActiveFile:()=>file,onLayoutReady:(cb:()=>void)=>cb()},loadLocalStorage:()=>null,saveLocalStorage:jest.fn()};
	const offUpdate=jest.fn();
	const plugin={app,registerObsidianProtocolHandler:jest.fn(),addRibbonIcon:jest.fn(),registerEvent:jest.fn(),register:jest.fn(),addCommand:(cmd:Command)=>cmds.set(cmd.id,cmd),
		removeCommand:(id:string)=>cmds.delete(id),settings:{globalTaskFilter:'🎯 ',enabledTaskFormats:['tasks'],startOnMonday:true,ganttStartField:'startDate',ganttEndField:'dueDate'},
		taskCache:{getAllTasks:()=>tasks,whenReady:async()=>{},onUpdate:jest.fn(),offUpdate},
		registerMarkdownCodeBlockProcessor:(lang:string,fn:Processor)=>{expect(lang).toBe('gantt-calendar');commands.push(fn);}
	} as unknown as GanttCalendarPlugin;
	plugin.pomodoro=new Pomodoro(plugin.app,jest.fn());
	registerAllCommands(plugin);
	expect(commands).toHaveLength(1);
	const additions=['focus-memo-editor','capture-current-file','toggle-memo-task-type','save-memo','search-memos','random-memo','open-daily-memos','review-memos','open-memo-trash','open-archived-memos','quick-memo','memo-selection','open-memo-view','create-project','open-project','manage-projects','edit-project','archive-project','restore-project','unmark-project',
		'edit-current-task','create-task-in-current-note','bind-task-project','unbind-task-project','move-task-to-project','open-task-project',
		'open-task-review','open-completion-history','start-pomodoro','toggle-pomodoro','stop-pomodoro','focus-current-task'];
	for(const id of additions)expect(cmds.has(id)).toBe(true);
	expect(cmds.size).toBe(14+additions.length);
	plugin.settings.disabledViews=['day','home','memo'];
	for(const id of ['open-day-view','open-year-view','open-home-view','open-task-review','open-completion-history','open-memo-view','quick-memo','focus-memo-editor','search-memos','review-memos']){
		expect(cmds.get(id)!.checkCallback?.(true)).toBe(false);
	}
	plugin.settings.disabledViews=[];
	const current=cmds.get('create-current-project-task')!;
	expect(current.checkCallback?.(true)).toBe(false);
	fm={'gc-project-id':'project-a'};
	events.get('changed')!();
	expect(cmds.size).toBe(15+additions.length);
	expect(current.checkCallback?.(true)).toBe(true);
	current.checkCallback?.(false);
	expect(jest.mocked(openCreateTaskModal).mock.lastCall?.[0].project?.path).toBe(file.path);
	cmds.get('create-task')!.callback?.();
	expect(openCreateTaskModal).toHaveBeenLastCalledWith(expect.objectContaining({project:undefined}));
	const cursor={getCursor:()=>({line:0}),getLine:()=>'- [ ] 🎯 Launch'} as unknown as Editor;
	const ctx={file} as unknown as MarkdownFileInfo;
	expect(cmds.get('create-task-in-current-note')!.editorCheckCallback?.(false,cursor,ctx)).toBe(true);
	expect(jest.mocked(openCreateTaskModal).mock.lastCall?.[0].location).toBe(file);
	expect(cmds.get('open-task-project')!.editorCheckCallback?.(true,cursor,ctx)).toBe(true);
	expect(cmds.get('focus-current-task')!.editorCheckCallback?.(false,cursor,ctx)).toBe(true);
	expect(plugin.pomodoro.snapshot().active).toMatchObject({label:'Launch',projectId:'project-a'});
	expect(cmds.get('start-pomodoro')!.checkCallback?.(true)).toBe(false);
	cmds.get('toggle-pomodoro')!.checkCallback?.(false);
	expect(plugin.pomodoro.snapshot().active?.until).toBeNull();
	plugin.pomodoro.reset();
	expect(cmds.get('archive-project')!.checkCallback?.(true)).toBe(true);
	expect(cmds.get('restore-project')!.checkCallback?.(true)).toBe(false);
	const el=document.body.createDiv();
	let destroy=()=>{};
	const mount=async(source:string)=>act(async()=>commands[0](source,el,{sourcePath:file.path,addChild:c=>{destroy=()=>c.cleanup();}}));
	const global=useCalendarStore.getState();
	await mount('');
	expect(el.textContent).toContain('Launch');
	expect(el.textContent).not.toContain('Personal');
	await act(async()=>el.querySelector<HTMLButtonElement>('[data-add]')!.click());
	expect(jest.mocked(openCreateTaskModal).mock.lastCall?.[0].project?.id).toBe('project-a');
	for(const tab of ['calendar','review','list']){
		await act(async()=>el.querySelector<HTMLButtonElement>('[data-embed-tab='+tab+']')!.click());
		expect(el.querySelector('[data-embed-view='+tab+']')).toBeTruthy();
	}
	expect(useCalendarStore.getState()).toBe(global);
	file.path='B.md';
	await act(async()=>{events.get('rename')!();});
	expect(cmds.get('create-task-in-project-a')?.name).toContain('B');
	await act(async()=>{events.get('delete')!();});
	expect(cmds.has('create-task-in-project-a')).toBe(false);
	expect(el.querySelector('[data-add]')).toBeNull();
	act(()=>destroy());
	expect(offUpdate).toHaveBeenCalledTimes(1);
	await mount('view: pomodoro');
	expect(el.textContent).toContain('25:00');
	act(()=>destroy());
	el.remove();
});
