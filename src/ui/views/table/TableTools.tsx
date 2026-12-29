import { useState } from 'react';
import type { TaskTableField } from '../../../types';
import { i18n } from '../../../i18n/i18n';
import type { TaskQueryController } from '../taskTable/query';
import { Button, TextInput } from '../../components/Controls';
import { DropdownMenu } from '../../components/DropdownMenu';
import { Icon } from '../../components/Icon';
import {
	copy, minWidth, moveColumn, patchColumn, preset, saveLayout,
	type Field, type Layout, type Preset, type TablePreferences,
} from './layout';

interface Props {
	fields: Field[];
	table: TablePreferences;
	save: (value: TablePreferences) => void;
	query?: TaskQueryController;
}

function Layouts({fields, table, save}: Props) {
	const [name,setName] = useState(table.active ?? '');
	const presets: [Preset,string,string][] = [
		['daily','list-checks',copy('日常待办','Daily tasks')],
		['projects','folders',copy('项目管理','Projects')],
		['time','calendar-range',copy('时间规划','Scheduling')],
		['review','circle-check',copy('完成复盘','Completion review')],
		['vault','files',copy('知识库整理','Vault cleanup')],
	];
	const existing = table.saved.some(item=>item.name === name.trim());
	return <div data-table-layouts>
		<strong>{copy('预设','Presets')}</strong>
		{presets.map(([id,icon,label])=><Button key={id} data-preset={id}
			onClick={()=>{save({...table,active:undefined,layout:preset(id,fields)}); setName('');}}>
			<Icon icon={icon}/>{label}
		</Button>)}
		<strong>{copy('我的布局','My layouts')}</strong>
		{table.saved.map(item=><div key={item.name} data-saved-layout>
			<Button title={item.name} aria-pressed={table.active === item.name}
				onClick={()=>{save({...table,active:item.name,layout:item.layout}); setName(item.name);}}>
				<Icon icon="table"/><span>{item.name}</span>
			</Button>
			<Button aria-label={copy('删除布局','Delete layout')+' '+item.name} onClick={()=>{
				save({...table,active:table.active === item.name ? undefined : table.active,saved:table.saved.filter(s=>s !== item)});
				if (name === item.name) setName('');
			}}><Icon icon="trash-2"/></Button>
		</div>)}
		<form onSubmit={e=>{e.preventDefault(); save(saveLayout(table,name));}}>
			<TextInput value={name} maxLength={80} placeholder={copy('布局名称','Layout name')} aria-label={copy('布局名称','Layout name')}
				onChange={e=>setName(e.currentTarget.value)}/>
			<Button type="submit" intent="primary" disabled={!name.trim()}>
				{existing ? copy('更新布局','Update layout') : copy('保存当前布局','Save layout')}
			</Button>
		</form>
		<small>{copy('仅保存列、列宽和行高。排序、筛选和折叠保持不变。','Saves columns, widths and row height. Sorting, filters and folds stay unchanged.')}</small>
	</div>;
}

function Columns({fields,table,save}: Props) {
	const {layout} = table;
	const {columns} = layout;
	const change = (value: Layout)=>save({...table,layout:value});
	const [query,search] = useState('');
	const [drag,start] = useState<TaskTableField>();
	const [over,target] = useState<TaskTableField>();
	const byId = new Map(fields.map((field,i)=>[field.id,{...field,i}]));
	const filter = query.trim().toLowerCase();
	const match = columns.filter(c=>byId.get(c.id)!.label.toLowerCase().includes(filter) || c.id.toLowerCase().includes(filter));
	const hidden = fields.filter(field=>field.hiddenBySetting).map(field=>field.label);
	return <>
		<div data-table-density>
			<span>{copy('行高','Row height')}</span>
			{([32,40,48] as const).map(d=><Button data-density={d} key={d}
				aria-pressed={layout.density === d} onClick={()=>change({...layout,density:d})}>{d}px</Button>)}
		</div>
		<TextInput type="search" placeholder={copy('搜索列','Search columns')} aria-label={copy('搜索列','Search columns')}
			value={query} onChange={e=>search(e.currentTarget.value)}/>
		{hidden.length > 0 && <small>{copy('任务视图卡片设置已隐藏','Hidden in task card settings')} · {hidden.join(' / ')}</small>}
		{!filter && <div data-panel-field="number"><Icon icon="lock"/>{copy('序号','Number')}<small>44px</small></div>}
		{match.map((c,i)=>{
			const field = byId.get(c.id)!;
			const pinned = c.id === 'description';
			const previous = match[i-1];
			const next = match[i+1];
			const after = (ref: typeof c) => columns[columns.indexOf(ref)+1]?.id;
			const label = (zh:string,en:string)=>copy(zh,en)+' '+field.label;
			return <div data-panel-field={c.id} key={c.id} data-over={over === c.id || undefined}
				onDragOver={e=>{
					if (pinned || !drag) return;
					e.preventDefault();
					target(c.id);
				}}
				onDrop={e=>{
					if (pinned || !drag) return;
					e.preventDefault();
					change(moveColumn(layout,drag,columns.findIndex(x=>x.id === drag) < columns.indexOf(c) ? after(c) : c.id));
					start(undefined); target(undefined);
				}}>
				<span draggable={!pinned} onDragStart={e=>{e.dataTransfer.effectAllowed='move'; start(c.id);}}
					onDragEnd={()=>{start(undefined);target(undefined);}}>
					<Icon icon={pinned?'lock':'grip-vertical'}/>
				</span>
				<label title={field.label}>
					<TextInput type="checkbox" disabled={pinned || field.hiddenBySetting} checked={c.visible && !field.hiddenBySetting}
						onChange={e=>change(patchColumn(layout,c.id,{visible:e.currentTarget.checked}))}/>
					<span>{field.label}</span>
				</label>
				<TextInput type="number" key={c.width} min={minWidth(c.id)} max={720} defaultValue={c.width}
					aria-label={label('列宽','Width')}
					onKeyDown={e=>{
						if (e.key === 'Escape') e.currentTarget.value = String(c.width);
						if (e.key === 'Enter') e.currentTarget.blur();
					}}
					onBlur={e=>{
						const width = e.currentTarget.valueAsNumber;
						e.currentTarget.value = String(c.width);
						if (Number.isFinite(width) && width !== c.width) change(patchColumn(layout,c.id,{width}));
					}}/>
				<Button disabled={pinned || !previous || previous.id === 'description'} title={label('上移','Move up')} aria-label={label('上移','Move up')}
					onClick={()=>change(moveColumn(layout,c.id,previous.id))}><Icon icon="arrow-up"/></Button>
				<Button disabled={pinned || !next} title={label('下移','Move down')} aria-label={label('下移','Move down')}
					onClick={()=>change(moveColumn(layout,c.id,after(next)))}><Icon icon="arrow-down"/></Button>
				<Button title={label('恢复原位和列宽','Restore position and width')} aria-label={label('恢复原位和列宽','Restore position and width')}
					onClick={()=>{
						const before = columns.filter(x=>x !== c)[field.i]?.id;
						change(patchColumn(moveColumn(layout,c.id,before),c.id,{width:field.width}));
					}}><Icon icon="rotate-ccw"/></Button>
			</div>;
		})}
		{match.length === 0 && <small>{copy('没有匹配的列','No matching columns')}</small>}
		<div data-table-reset>
			<Button onClick={()=>change({...layout,columns:columns.map(c=>({...c,width:byId.get(c.id)!.width}))})}>
				{copy('重置全部列宽','Reset widths')}
			</Button>
			<Button onClick={()=>save({...table,active:undefined,layout:preset('daily',fields)})}>{copy('重置布局','Reset layout')}</Button>
		</div>
	</>;
}

function Panel({close,...props}: Props & {close:()=>void}) {
	const [layouts,open] = useState(false);
	return <div data-table-panel role="dialog" aria-label={copy('列与布局','Columns and layouts')}>
		<div data-table-tabs>
			<Button autoFocus aria-pressed={!layouts} onClick={()=>open(false)}>{copy('列','Columns')}</Button>
			<Button aria-pressed={layouts} onClick={()=>open(true)}>{copy('布局','Layouts')}</Button>
			<Button aria-label={copy('关闭','Close')} onClick={close}><Icon icon="x"/></Button>
		</div>
		{layouts ? <Layouts {...props}/> : <Columns {...props}/>}
	</div>;
}

export function TableTools(props: Props) {
	const {table,save,query,fields} = props;
	const tabular = table.mode === 'table';
	const label = tabular ? copy('切换到卡片','Switch to cards') : copy('切换到表格','Switch to table');
	const columns = copy('列与布局','Columns and layouts');
	const primary = query?.rules[0];
	return <div data-table-tools>
		<Button data-mode-button title={label} aria-label={label} onClick={()=>save({...table,mode:tabular?'cards':'table'})}>
			<Icon icon={tabular?'panels-top-left':'table'}/>
		</Button>
		{tabular && <DropdownMenu panelStyle={{width:390}} content={close=><Panel {...props} close={close}/>}>
			{trigger=><Button data-columns-button {...trigger} title={columns} aria-label={columns} aria-haspopup="dialog">
				<Icon icon="columns-3"/>
			</Button>}
		</DropdownMenu>}
		{query && <DropdownMenu sections={[{items:fields.map(({id,label})=>({
			key:id, title:label, checked:primary?.field === id,
			icon:primary?.field === id ? (primary.order === 'asc' ? 'arrow-up':'arrow-down') : undefined,
			onClick:()=>query.setPrimary({field:id,order:primary?.field === id && primary.order === 'asc' ? 'desc':'asc'}),
		}))}]}>
			{trigger=><Button {...trigger} aria-label={i18n.t('toolbar.sort.ariaLabel')} aria-haspopup="menu">
				<Icon icon="arrow-down-up"/>
			</Button>}
		</DropdownMenu>}
	</div>;
}
