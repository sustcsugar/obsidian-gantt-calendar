/** @jest-environment jsdom */
import {act, createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {initializeI18n} from '../src/i18n/i18n';
import {ProjectScope, useViewProjects} from '../src/projects/Scope';
import {projectIndex} from '../src/projects/model';
import type {GCTask, IPluginContext} from '../src/types';
import {ToolbarTarget} from '../src/ui/components/ToolbarSlot';

test('project menu distinguishes paths, keeps the prefiltered pool and restores focus', async () => {
	Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
	await initializeI18n('en');
	const index=projectIndex(['a','b','empty'].map(id=>({id,path:id+'/Plan.md',status:'active'})));
	const plugin={projects:{snapshot:()=>index,subscribe:()=>()=>{}}} as unknown as IPluginContext;
	const tasks=['a/Plan.md','b/Plan.md','Other.md'].map(filePath=>({filePath} as GCTask));
	function View(){
		const {visible,control}=useViewProjects(plugin,tasks);
		return h('div',null,control,visible.map(t=>t.filePath).join(','));
	}
	const toolbar=document.body.appendChild(document.createElement('div'));
	const host=document.body.appendChild(document.createElement('div'));
	const root=createRoot(host);
	await act(async()=>root.render(h(ToolbarTarget.Provider,{value:toolbar},h(View))));
	const button=toolbar.querySelector('button')!;
	expect(button.getAttribute('aria-label')).toBe('Filter by project · All projects');
	expect(button.hasAttribute('title')).toBe(false);
	const open=()=>act(async()=>button.click());
	const select=async(id:string)=>{
		await open();
		await act(async()=>document.querySelector<HTMLButtonElement>('[data-value="'+id+'"]')!.click());
	};
	await open();
	expect(document.querySelector('[data-value=b]')?.textContent).toContain('b/Plan');
	await act(async()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));});
	expect(document.activeElement).toBe(button);
	await select('b');
	expect(button.getAttribute('aria-label')).toContain('b/Plan');
	expect(button.closest('[data-view-project=true]')).toBeTruthy();
	expect(host.textContent).toBe('b/Plan.md');
	await select('empty');
	expect(host.textContent).toBe('');
	await select('none');
	expect(host.textContent).toBe('Other.md');
	await select('');
	expect(button.closest('[data-view-project=false]')).toBeTruthy();
	expect(host.textContent).toBe('a/Plan.md,b/Plan.md,Other.md');
	await act(async()=>root.unmount());
	host.remove();
	toolbar.remove();
});

test('task list keeps only filter and grouping while home keeps management', async()=>{
	Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
	await initializeI18n('en');
	const host=document.createElement('div');
	const root=createRoot(host);
	const props={plugin:{projects:{}} as IPluginContext,index:projectIndex([]),scope:'',change:jest.fn()};
	const toggle=jest.fn();
	await act(async()=>root.render(h(ProjectScope,{...props,toggle,grouped:false})));
	expect(host.querySelectorAll('button')).toHaveLength(2);
	host.querySelector<HTMLButtonElement>('[data-group-project]')!.click();
	expect(toggle).toHaveBeenCalledTimes(1);
	const trigger=host.querySelector('[data-choice=project]')!.outerHTML;
	expect(trigger).toContain('Filter by project · All projects');
	expect(trigger).toContain('data-choice-icon="folders"');
	await act(async()=>root.render(h(ProjectScope,{...props,manage:true})));
	expect(host.querySelectorAll('button')).toHaveLength(2);
	expect(host.querySelector('[data-choice=project]')!.outerHTML).toBe(trigger);
	expect(host.querySelector('[data-group-project]')).toBeNull();
	await act(async()=>root.unmount());
});
