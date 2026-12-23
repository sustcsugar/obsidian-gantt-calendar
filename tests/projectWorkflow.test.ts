/** @jest-environment jsdom */
import {TFile} from 'obsidian';
import {initializeI18n} from '../src/i18n/i18n';
import type {IPluginContext} from '../src/types';
import {projectIndex, membership, projectInsertion} from '../src/projects/model';
import {projectText, projectPath, newProject, modifyProject, markProject} from '../src/projects/lifecycle';
import {route, saveRoutedTask} from '../src/projects/routing';
import {moveTask} from '../src/projects/move';
import {updateTaskProperties} from '../src/tasks/taskUpdater';
import {parseSingleTaskLine} from '../src/tasks/taskParser/main';
import {formatDate} from '../src/dateUtils/format';
import {Pomodoro} from '../src/tasks/pomodoro';

const a={id:'alpha',path:'Projects/A.md',status:'active'};
const b={id:'beta',path:'B.md',status:'active'};
const index=projectIndex([a,b]);
const journal='Note.md';
const raw='- [ ] Ship [cost:: 8] %%[tid:: abcdefgh]%% %%[parent:: 12345678]%% #team 📅 2026-12-24';
const parse=(line:string,path=journal)=>parseSingleTaskLine(line,path,'Note',1)!;
beforeAll(()=>initializeI18n('zh'));
function fixture(){
 const notes:Record<string,string>={[journal]:raw,[a.path]:'---\ngc-project-id: alpha\n---\n## 任务\n\n## Notes',[b.path]:'---\ngc-project-id: beta\n---'};
 const files=Object.keys(notes).map(path=>Object.assign(new TFile(),{path,name:path,extension:'md'}));
 const get=(path:string)=>files.find(f=>f.path===path);
 const vault={getFileByPath:get,getAbstractFileByPath:get,getMarkdownFiles:()=>files,getAllLoadedFiles:()=>files,
  read:async(f:TFile)=>notes[f.path],process:jest.fn(async(f:TFile,fn:(s:string)=>string)=>notes[f.path]=fn(notes[f.path])),
  create:jest.fn(),createFolder:jest.fn()};
 const plugin={app:{vault},settings:{enabledTaskFormats:['tasks'],globalTaskFilter:''},projects:{snapshot:()=>index}} as unknown as IPluginContext;
 return {plugin,notes,vault,file:get(journal)!};
}
test('automatic, pinned, explicit none and inherited ownership stay independent',()=>{
 const {file,vault}=fixture();
 expect(route(index,a,undefined)).toMatchObject({path:a.path,link:null});
 expect(route(index,a,'daily')).toMatchObject({link:a.id});
 expect(route(index,a,file)).toMatchObject({path:journal,link:a.id});
 const target=vault.getFileByPath(b.path)!;
 expect(route(index,undefined,target).owner).toEqual(b);
 expect(route(index,'none',target).link).toBe('none');
 expect(route(index,a,target)).toMatchObject({owner:a,destination:b,link:a.id});
 expect(()=>route(projectIndex([b]),a,file)).toThrow();
 expect(()=>route(projectIndex([a,{...b,status:'archived'}]),a,target)).toThrow();
 expect(()=>route(projectIndex([a,{...a,path:'duplicate.md'}]),a,file)).toThrow();
});
test('create in ordinary note, rebind, detect stale edits and preserve other metadata',async()=>{
 const {plugin,file,notes}=fixture();
 const t=await saveRoutedTask(plugin,a,file,{description:'New',createdDate:new Date(),dueDate:null});
 expect(membership(t!,index)).toBe(a.id);
 expect(notes[journal]).toContain('%%[gc-project:: alpha]%%');
 const edits={projectLink:b.id};
 const updated=await updateTaskProperties(plugin.app,t!,edits,['tasks']);
 expect(membership(updated,index)).toBe('beta');
 await expect(updateTaskProperties(plugin.app,t!,{projectLink:null},['tasks'])).rejects.toThrow();
 const first=await updateTaskProperties(plugin.app,parse(raw),{projectLink:a.id},['tasks']);
 expect(notes[journal]).toContain(raw);
 expect(first.tid).toBe('abcdefgh');
 expect(first.parentTid).toBe('12345678');
 expect(membership(parse(raw+' %%[gc-project:: none]%%',a.path),index)).toBe('none');
 expect(membership(parse(raw+' %%[gc-project:: deleted]%%',a.path),index)).toBe(':missing');
});
test('templates generate unique identity, preserve frontmatter, validate paths and never overwrite',async()=>{
 expect(projectPath('Projects','A')).toBe(a.path);
 for(const name of ['../bad','a/b','.', 'a:b'])expect(()=>projectPath('Projects',name)).toThrow();
 expect(projectText('A',a.id,'','任务')).toContain('```gantt-calendar');
 const text=projectText('A',a.id,'---\ncategory: science\n---\n# {{title}}','清单');
 expect(text).toContain('category: science');
 expect(text).toContain('gc-project-id: alpha');
 expect(text).toContain('# A');
 expect(text).toContain('## 清单');
 expect(projectInsertion(text.split('\n'),a,'清单')).toBeGreaterThan(3);
 expect(()=>projectText('A',a.id,'---\ngc-project-id: reused\n---','任务')).toThrow();
 const {plugin,vault}=fixture();
 await expect(newProject(plugin,'a','Projects','')).rejects.toThrow();
 expect(vault.create).not.toHaveBeenCalled();
});
test('move and undo conserve original bytes, refuse undo after edits',async()=>{
 const {plugin,notes}=fixture();
 const original={...notes};
 const undo=await moveTask(plugin,parse(raw),a);
 expect(notes[journal]).toBe('');
 expect(notes[a.path]).toContain(raw);
 await undo();
 expect(notes).toEqual(original);
 const stale=await moveTask(plugin,parse(raw),a);
 notes[a.path]+='\nOther edit';
 await expect(stale()).rejects.toThrow();
 expect(notes[journal]).toBe('');
});
test('intervening edit leaves the source intact and compensates the target',async()=>{
 const {plugin,notes,vault}=fixture();
 const before=notes[a.path];
 vault.process.mockImplementationOnce(async(f,fn)=>{
  notes[journal]+=' external';
  return notes[f.path]=fn(notes[f.path]);
 });
 await expect(moveTask(plugin,parse(raw),a)).rejects.toThrow();
 expect(notes[a.path]).toBe(before);
 expect(notes[journal]).toBe(raw+' external');
 notes[journal]=raw+'\n  - [ ] Subtask';
 await expect(moveTask(plugin,parse(raw),a)).rejects.toThrow();
});
test('focus history retains the project chosen at start',()=>{
 jest.useFakeTimers();
 const timer=new Pomodoro({loadLocalStorage:()=>null,saveLocalStorage:jest.fn()},jest.fn());
 try{
  timer.start('Ship',a.id);
  jest.advanceTimersByTime(25*60000);
  expect(timer.snapshot().sessions[0].projectId).toBe(a.id);
 }finally{timer.dispose();jest.useRealTimers();}
});
test('convert a note, change the goal, archive and unmark without replacing other properties',async()=>{
 const {plugin,file}=fixture();
 const front:Record<string,unknown>={category:'test'};
 Object.assign(plugin.app,{fileManager:{processFrontMatter:async(_:TFile,fn:(fm:typeof front)=>void)=>fn(front)}});
 let state=projectIndex([]);
 Object.assign(plugin.projects!,{snapshot:()=>state,accept:(_:string,p?:typeof a)=>{state=projectIndex(p?[p]:[]);}});
 const p=await markProject(plugin,file);
 expect(p.id).toBeTruthy();
 await modifyProject(plugin,p,{status:'archived',goal:'Ship'});
 expect(front).toMatchObject({'gc-goal':'Ship','gc-status':'archived','gc-project-id':p.id});
 await expect(modifyProject(plugin,p,{status:'active'})).rejects.toThrow();
 const archived=state.byId.get(p.id)!;
 expect(()=>route(state,archived,undefined)).toThrow();
 await modifyProject(plugin,archived,{status:'active'});
 await modifyProject(plugin,state.byId.get(p.id)!,null);
 expect(front).toEqual({category:'test','gc-status':'active','gc-goal':'Ship'});
 expect(state.byId.size).toBe(0);
});
test('a moved opt-out task acquires its new owner while undo restores the explicit opt-out',async()=>{
 const {notes,plugin}=fixture();
 const line=raw+' %%[gc-project:: none]%%';
 notes[journal]=line;
 const undo=await moveTask(plugin,parse(line),a);
 expect(notes[a.path]).toContain('%%[gc-project:: alpha]%%');
 await undo();
 expect(notes[journal]).toEqual(line);
});
test('same ID copies require an explicit selection, while a stale conflict cannot be repaired',async()=>{
 const {plugin,file}=fixture();
 const duplicate={...a,path:journal};
 const front:Record<string,unknown>={'gc-project-id':a.id,category:'lab'};
 Object.assign(plugin.app,{fileManager:{processFrontMatter:async(_:TFile,fn:(fm:typeof front)=>void)=>fn(front)}});
 let state=projectIndex([a,duplicate]);
 Object.assign(plugin.projects!,{snapshot:()=>state,accept:(_:string,p:typeof a)=>{state=projectIndex([a,p]);}});
 await expect(markProject(plugin,file)).rejects.toThrow();
 const copy=await markProject(plugin,file,duplicate);
 expect(copy.id).not.toBe(a.id);
 expect(state.byId.size).toBe(2);
 expect(front.category).toBe('lab');
 await expect(markProject(plugin,file,duplicate)).rejects.toThrow();
});
test('a missing project blocks new occurrences, while ordinary edits and explicit repair are allowed',async()=>{
 const {plugin,notes}=fixture();
 Object.assign(plugin.app,{plugins:{getPlugin:()=>plugin}});
 notes[journal]=raw+' %%[gc-project:: gone]%%';
 const before=parse(notes[journal]);
 const updated=await updateTaskProperties(plugin.app,before,{priority:'high'},['tasks']);
 expect(membership(updated,index)).toBe(':missing');
 const advance=()=>updateTaskProperties(plugin.app,updated,{},['tasks'],()=>({updates:{completed:true},nextOccurrence:{completed:false}}));
 await expect(advance()).rejects.toThrow();
 expect(notes[journal].split('\n')).toHaveLength(1);
 await updateTaskProperties(plugin.app,updated,{projectLink:a.id,priority:'low'},['tasks']);
 expect(notes[journal]).toContain('%%[gc-project:: alpha]%%');
});
test('a manual nested daily note receives only an explicit association, duplicate candidates stop the write',async()=>{
 const {plugin,notes,vault}=fixture();
 Object.assign(plugin.settings,{dailyNotePath:'Journal',dailyNoteNameFormat:'yyyy-MM-dd'});
 const name=formatDate(new Date())+'.md';
 const path='Journal/Archive/'+name;
 const day=Object.assign(new TFile(),{path,name,extension:'md'});
 notes[path]='# Journal';
 vault.getMarkdownFiles().push(day);
 const save=()=>saveRoutedTask(plugin,a,'daily',{description:'Review',createdDate:new Date(),dueDate:null});
 const task=await save();
 expect(task?.filePath).toBe(path);
 expect(membership(task!,index)).toBe(a.id);
 vault.getMarkdownFiles().push(Object.assign(new TFile(),{...day,path:'Journal/'+name}));
 await expect(save()).rejects.toThrow();
 expect(notes[path].split('Review')).toHaveLength(2);
});
