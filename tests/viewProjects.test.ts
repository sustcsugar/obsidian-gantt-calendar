/** @jest-environment jsdom */
import {act, createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {initializeI18n} from '../src/i18n/i18n';
import {useViewQuery} from '../src/ui/views/viewQuery';
import {PluginContext} from '../src/ui/pluginContext';
import {useCalendarStore} from '../src/ui/store/calendarStore';
import {installObsidianDom} from './harness/obsidianDom';
import {projectIndex} from '../src/projects/model';
import type {GCTask, IPluginContext} from '../src/types';
import {ToolbarTarget} from '../src/ui/components/ToolbarSlot';

test('project conditions distinguish paths, preserve OR and restore focus across scoped views', async () => {
	installObsidianDom();
	Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
	await initializeI18n('en');
	const index=projectIndex(['a','b','empty'].map(id=>({id,path:id+'/Plan.md',status:'active'})));
	const plugin={settings:{},projects:{snapshot:()=>index,subscribe:()=>()=>{}}} as unknown as IPluginContext;
	const tasks=['a/Plan.md','b/Plan.md','Other.md'].map(filePath=>({filePath} as GCTask));
	const toolbar=document.body.appendChild(document.createElement('div'));
	const host=document.body.appendChild(document.createElement('div'));
	const root=createRoot(host);
	function View({scope}:{scope:'week'|'day'|'month'|'gantt'}) {
		const {rows,control}=useViewQuery(scope,tasks);
		return h('div',null,control,rows.map(t=>t.filePath).join(','));
	}
	const render=async(scope:'week'|'day'|'month'|'gantt')=>act(async()=>root.render(
		h(PluginContext.Provider,{value:plugin},h(ToolbarTarget.Provider,{value:toolbar},h(View,{scope,key:scope})))));
	const click=async(selector:string)=>act(async()=>document.querySelector<HTMLButtonElement>(selector)!.click());
	const choose=async(kind:string,value:string)=>{
		await click('[data-choice=query-'+kind+']');
		if(kind==='filter') await click('[data-menu-key=project]');
		await click('[data-choice-menu=query-'+kind+'] [data-value="'+value+'"]');
	};
	try {
		for (const scope of ['week','day','gantt','month'] as const) {
			await render(scope);
			expect(toolbar.querySelectorAll('[data-query-panel-toggle=filters]')).toHaveLength(1);
			expect(toolbar.querySelectorAll('[data-query-panel-toggle=sort]')).toHaveLength(scope==='week'||scope==='day'?0:1);
			expect(toolbar.querySelector('[data-choice=project],[title]')).toBeNull();
		}
		const trigger=toolbar.querySelector('button')!;
		await click('[data-query-panel-toggle=filters]');
		await click('[data-query-action=clearFilters]');
		await choose('filter','project');
		await click('[data-choice=query-value]');
		expect(document.querySelector('[data-value=b]')?.textContent).toContain('b/Plan');
		await click('[data-choice-menu=query-value] [data-value=b]');
		expect(host.textContent).toBe('b/Plan.md');
		await click('[data-query-join=or]');
		await choose('filter','project');
		await click('[data-query-node=rule]:nth-of-type(3) [data-choice=query-value]');
		await click('[data-choice-menu=query-value] [data-value=none]');
		expect(host.textContent).toBe('b/Plan.md,Other.md');
		await act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
		expect(document.activeElement).toBe(trigger);
		await render('week');
		expect(host.textContent).toBe('a/Plan.md,b/Plan.md,Other.md');
		const saved=JSON.stringify(useCalendarStore.getState().listPrefs);
		await act(async()=>useCalendarStore.setState({listPrefs:JSON.parse(saved) as ReturnType<typeof useCalendarStore.getState>['listPrefs']}));
		await render('month');
		expect(host.textContent).toBe('b/Plan.md,Other.md');
		await click('[data-query-panel-toggle=filters]');
		await click('[data-query-action=clearFilters]');
		expect(host.textContent).toBe('a/Plan.md,b/Plan.md,Other.md');
	} finally {
		await act(async()=>root.unmount());
		host.remove();
		toolbar.remove();
	}
});
