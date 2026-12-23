import type { TFile } from 'obsidian';
import type GanttCalendarPlugin from '../../main';
import { declaration, projectIndex, type Project } from './model';

/** Only metadata events change project identity. Ordinary task edits don't rebuild commands. */
export class ProjectRegistry {
	ready=false;
	private index=projectIndex([]);
	private listeners=new Set<()=>void>();
	snapshot=()=>this.index;
	subscribe=(fn:()=>void)=>{
		this.listeners.add(fn);
		return ()=>{this.listeners.delete(fn);};
	};

	// Publish a verified write immediately, before the host's metadata event.
	private update!: (path:string,project?:Project)=>void;
	accept(path:string,project?:Project){this.update(path,project);}

	constructor(plugin:GanttCalendarPlugin){
		const {vault,metadataCache}=plugin.app;
		const entries=new Map<string,Project>();
		const publish=()=>{
			this.index=projectIndex(entries.values());
			this.listeners.forEach(fn=>fn());
		};
		this.update=(path,p)=>{
			if(p)entries.set(path,p);
			else entries.delete(path);
			publish();
		};
		const read=(file:TFile)=>declaration(file.path,metadataCache.getFileCache(file)?.frontmatter);
		const change=(file:TFile)=>{
			const p=read(file),old=entries.get(file.path);
			if(old?.id===p?.id&&old?.status===p?.status&&old?.goal===p?.goal&&old?.start===p?.start&&old?.due===p?.due)return;
			if(p)entries.set(p.path,p);
			else entries.delete(file.path);
			publish();
		};
		const scan=()=>{
			entries.clear();
			for(const file of vault.getMarkdownFiles()){
				const p=read(file);
				if(p)entries.set(p.path,p);
			}
			publish();
		};
		plugin.registerEvent(metadataCache.on('changed',change));
		plugin.registerEvent(vault.on('rename',scan));
		plugin.registerEvent(vault.on('delete',file=>{if(entries.delete(file.path))publish();}));
		scan();
		plugin.app.workspace.onLayoutReady(()=>{this.ready=true;scan();});
	}
}
