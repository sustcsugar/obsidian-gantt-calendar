/** @jest-environment jsdom */
import {webcrypto} from 'node:crypto';
import {TextEncoder} from 'node:util';
import {TFile} from 'obsidian';
import {initializeI18n} from '../src/i18n/i18n';
import type {IPluginContext} from '../src/types';
import {declaration, projectIndex, membership, projectInsertion} from '../src/projects/model';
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
beforeAll(()=>{
 Object.defineProperty(crypto,'subtle',{value:webcrypto.subtle});
 Object.assign(globalThis,{TextEncoder});
 return initializeI18n('zh');
});
function fixture(){
 const notes:Record<string,string>={[journal]:raw,[a.path]:'---\ngc-project-id: alpha\n---\n## 任务\n\n## Notes',[b.path]:'---\ngc-project-id: beta\n---'};
 const files=Object.keys(notes).map(path=>Object.assign(new TFile(),{path,name:path,extension:'md'}));
 const get=(path:string)=>files.find(f=>f.path===path);
 const vault={getFileByPath:get,getAbstractFileByPath:get,getMarkdownFiles:()=>files,getAllLoadedFiles:()=>files,
  read:async(f:TFile)=>notes[f.path],process:jest.fn(async(f:TFile,fn:(s:string)=>string)=>notes[f.path]=fn(notes[f.path])),
  create:jest.fn(),createFolder:jest.fn()};
 let receipt:unknown=null;
 const plugin={app:{vault,loadLocalStorage:()=>receipt,saveLocalStorage:(_:string,r:unknown)=>{receipt=r;}},settings:{enabledTaskFormats:['tasks'],globalTaskFilter:''},projects:{snapshot:()=>index}} as unknown as IPluginContext;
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
 expect(front['gc-project-status']).toBe('active');
 await modifyProject(plugin,p,{status:'archived',goal:'Ship'});
 expect(front).toMatchObject({'gc-goal':'Ship','gc-project-status':'archived','gc-project-id':p.id});
 await expect(modifyProject(plugin,p,{status:'active'})).rejects.toThrow();
 const archived=state.byId.get(p.id)!;
 expect(()=>route(state,archived,undefined)).toThrow();
 await modifyProject(plugin,archived,{status:'active'});
 await modifyProject(plugin,state.byId.get(p.id)!,null);
 expect(front).toEqual({category:'test','gc-project-status':'active','gc-goal':'Ship'});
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
test('interrupted insert recovery only rolls back the verified target and keeps no task text in storage',async()=>{
 const {plugin,notes}=fixture();
 const {stageMove,recoverMove,pendingMove}=await import('../src/projects/journal');
 let state:unknown=null;
 Object.assign(plugin.app,{loadLocalStorage:()=>state,saveLocalStorage:(_:string,value:unknown)=>{state=value;}});
 const before=notes[a.path],after=before+'\n'+raw;
 const stage=async()=>stageMove(plugin.app,{path:a.path,before,after},{path:journal,before:raw,after:''});
 await stage();
 expect(JSON.stringify(state)).not.toContain('Ship');
 notes[a.path]=after;
 await recoverMove(plugin,async()=>true);
 expect(notes[a.path]).toBe(before);
 expect(notes[journal]).toBe(raw);
 expect(pendingMove(plugin.app)).toBeFalsy();
 await stage();
 notes[a.path]=after+' external';
 await expect(recoverMove(plugin,async()=>true)).rejects.toThrow();
 expect(notes[a.path]).toBe(after+' external');
 expect(pendingMove(plugin.app)).toBeTruthy();
});
test('migration targets only exact tags on unassigned tasks, retaining the original tag',async()=>{
 const {plugin,notes}=fixture();
 const {migrationCandidates,applyMigration}=await import('../src/projects/migration');
 const tasks=[parse(raw),parse(raw,b.path),parse(raw+' %%[gc-project:: none]%%'),parse(raw.replace('#team','#teams'))];
 const chosen=migrationCandidates(tasks,index,'team');
 expect(chosen).toEqual([tasks[0]]);
 expect(await applyMigration(plugin,a,chosen)).toBe(1);
 expect(notes[journal]).toContain('#team');
 expect(membership(parse(notes[journal]),index)).toBe(a.id);
 await expect(applyMigration(plugin,a,chosen)).rejects.toThrow();
});
test('project date edits round trip without replacing goal or unrelated YAML',async()=>{
 const {plugin}=fixture();
 const front:Record<string,unknown>={'gc-project-id':a.id,category:'lab'};
 Object.assign(plugin.app,{fileManager:{processFrontMatter:async(_:TFile,fn:(fm:typeof front)=>void)=>fn(front)}});
 Object.assign(plugin.projects!,{accept:jest.fn()});
 await modifyProject(plugin,a,{status:'active',dates:{start:'2028-01-01',due:'2028-05-31'}});
 expect(front).toMatchObject({'gc-project-start':'2028-01-01','gc-project-due':'2028-05-31',category:'lab'});
 await expect(modifyProject(plugin,a,{status:'active',dates:{}})).rejects.toThrow();
});

test('an unready project index, a stale day or replaced file prevents an unreviewed write',async()=>{
 const {plugin,file,vault}=fixture();
 const input={description:'Test',createdDate:new Date(),dueDate:null};
 await expect(saveRoutedTask(plugin,a,'daily',input,'yesterday.md')).rejects.toThrow();
 Object.assign(plugin.projects!,{ready:false});
 await expect(saveRoutedTask(plugin,a,file,input)).rejects.toThrow();
 Object.assign(plugin.projects!,{ready:true});
 const replacement=Object.assign(new TFile(),file);
 await expect(saveRoutedTask(plugin,a,replacement,input)).rejects.toThrow();
 expect(vault.process).not.toHaveBeenCalled();
});
test('template that makes a daily note a project requires a fresh choice and keeps global tasks unassigned',async()=>{
 const {approveNewDaily}=await import('../src/projects/routing');
 const {plugin,file}=fixture();
 const daily={...b,path:file.path,id:'day'};
 let current=index;
 Object.assign(plugin.projects!,{snapshot:()=>current,accept:(_:string,p:typeof daily)=>{current=projectIndex([a,b,p]);}});
 await expect(approveNewDaily(plugin,{...daily,id:a.id},undefined,async()=>true)).rejects.toThrow();
 expect(await approveNewDaily(plugin,daily,undefined,async()=>false)).toBe(false);
 expect(await approveNewDaily(plugin,daily,undefined,async()=>true)).toBe('none');
 expect(await approveNewDaily(plugin,daily,a,async()=>true)).toBe(a.id);
});

test('project status is explicit in new notes and normalized in templates without touching the body',()=>{
 const body='# {{title}}\ngc-status: example';
 for(const header of ['', 'gc-status: active\n', 'gc-project-status: active\n']){
  const text=projectText('A',a.id,'---\ncategory: science\n'+header+'---\n'+body);
  const yaml=text.split('---')[1];
  expect(yaml.split('gc-project-status: active')).toHaveLength(2);
  expect(yaml).not.toContain('gc-status:');
  expect(text).toContain('# A\ngc-status: example');
 }
 expect(projectText('A',a.id,'')).toContain('gc-project-status: active');
 expect(()=>projectText('A',a.id,'---\ngc-project-status: archived\n---')).toThrow();
});
test('old status survives indexing and migrates on save, with the new property taking precedence',async()=>{
 const {plugin}=fixture();
 const front:Record<string,unknown>={'gc-project-id':a.id,'gc-status':'paused',category:'lab'};
 const project=declaration(a.path,front)!;
 expect(project.status).toBe('paused');
 expect(declaration(a.path,{...front,'gc-project-status':'archived'})?.status).toBe('archived');
 expect(front).not.toHaveProperty('gc-project-status');
 Object.assign(plugin.projects!,{accept:jest.fn()});
 Object.assign(plugin.app,{fileManager:{processFrontMatter:async(_:TFile,fn:(fm:typeof front)=>void)=>fn(front)}});
 await modifyProject(plugin,project,{status:'completed'});
 expect(front).toEqual({'gc-project-id':a.id,'gc-project-status':'completed',category:'lab'});
});
