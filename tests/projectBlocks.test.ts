/** @jest-environment jsdom */
import { TFile } from 'obsidian';
import { parseBlock, filterTasks, projectIndex, projectInsertion, type Project } from '../src/projects/model';
import { reconcileCommands } from '../src/projects/commands';
import { parseTasksFromListItems } from '../src/tasks/taskParser/main';
import { initializeI18n } from '../src/i18n/i18n';
import { createTaskInProject } from '../src/utils/dailyNoteHelper';
import type { IPluginContext } from '../src/types';


beforeAll(()=>initializeI18n('zh'));
const a:Project={id:'gc-170',path:'Plans/A.md',status:'active'};
const b:Project={id:'gc-180',path:'Other/A.md',status:'active'};
const note=['---','gc-project-id: gc-170','---','# A','```gantt-calendar','view: list','```','## 任务','- [ ] 🎯 One 📅 2027-02-03','- [ ] 🎯 Two %%[gc-project:: none]%%','## Other'];
const parse=(path:string,lines:string[])=>parseTasksFromListItems({path,basename:'A'},lines,undefined,['tasks'],'🎯 ');
test('scope by source or explicit ID, exclude unrelated and ambiguous links, sort independently',()=>{
 const tasks=[...parse(a.path,note),...parse('Journal.md',[
 '- [ ] 🎯 Three %%[gc-project:: gc-170]%% 📅 2027-01-01',
 '- [x] 🎯 Four %%[gc-project:: gc-170]%%',
 '- [ ] 🎯 Five %%[gc-project:: missing]%%',
 ])];
 const index=projectIndex([a,b]);
 const config=parseBlock('view: list\nstatus: open\nsort: due');
 expect(filterTasks(tasks,config,index,a.id).map(t=>t.description)).toEqual(['Three','One']);
 expect(filterTasks(tasks,parseBlock('project: gc-170'),index,a.id)).toHaveLength(3);
 expect(tasks[0].description).toBe('One');
 expect(parseBlock('').view).toBe('project');
 for(const bad of ['view: bad','project: []','status: foo','veiw: list','sort: none','project: none'])expect(()=>parseBlock(bad)).toThrow();
});
test('dynamic command IDs survive rename, disappear for duplicates, archive and deletion',()=>{
 const addCommand=jest.fn<void,[{id:string;name:string}]>(), removeCommand=jest.fn();
 const plugin={addCommand,removeCommand} as never;
 const previous=new Map<string,string>();
 const sync=(p:Project[])=>reconcileCommands(plugin,previous,projectIndex(p));
 sync([a,b]);sync([a,b]);expect(addCommand).toHaveBeenCalledTimes(2);
 const {id,name}=addCommand.mock.calls[0][0];
 sync([{...a,path:'New.md'},b]);
 expect(addCommand.mock.calls[2][0]).toMatchObject({id});
 expect(addCommand.mock.calls[2][0].name).not.toBe(name);
 expect(removeCommand).toHaveBeenCalledWith(id);
 sync([a,{...a,path:'copy.md'},{...b,status:'archived'}]);
 expect(previous.size).toBe(0);
 sync([a]);sync([]);expect(previous.size).toBe(0);
});
test('insert at real task heading and reject stale identity or ambiguous sections',()=>{
 const lines=[...note.slice(0,6),'## 任务',...note.slice(6)];
 const pos=projectInsertion(lines,a);
 expect(lines[pos-1]).toContain('Two');
 expect(lines[pos]).toBe('## Other');
 expect(()=>projectInsertion([...note,'```text','open fence'],a)).not.toThrow();
 expect(()=>projectInsertion([...note.slice(0,-1),'```text','open fence'],a)).toThrow();
 expect(()=>projectInsertion([...note,'## 任务'],a)).toThrow();
 expect(()=>projectInsertion(note,b)).toThrow();
 expect(()=>projectInsertion([...note.slice(0,2),'gc-project-status: archived',...note.slice(2)],a)).toThrow();
});
test('write once to the selected Markdown file and reject deletion or replaced frontmatter',async()=>{
 let raw=note.join('\n');
 const file=Object.assign(new TFile(),{path:a.path,name:'A.md'});
 const vault={getFileByPath:jest.fn(()=>file),process:jest.fn(async (_:TFile,fn:(s:string)=>string)=>raw=fn(raw)),read:async()=>raw};
 const plugin={app:{vault,plugins:{getPlugin:()=>({settings:{globalTaskFilter:'🎯 '}})}},settings:{enabledTaskFormats:['tasks'],globalTaskFilter:'🎯 '},projects:{snapshot:()=>projectIndex([a])}} as unknown as IPluginContext;
 const save=()=>createTaskInProject(plugin,a,{description:'Launch',createdDate:new Date(),dueDate:null});
 await save();
 expect(parse(a.path,raw.split('\n')).map(t=>t.description)).toEqual(['One','Two','Launch']);
 raw=raw.replace('gc-170','obsolete');
 await expect(save()).rejects.toThrow();
 vault.getFileByPath.mockReturnValue(null as never);
 await expect(save()).rejects.toThrow();
 expect(raw.split('Launch')).toHaveLength(2);
});
