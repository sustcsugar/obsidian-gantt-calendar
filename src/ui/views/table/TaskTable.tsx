import { useCallback, useMemo, type CSSProperties, type MouseEvent } from 'react';
import { DEFAULT_SORT_STATE, type SortState, type TaskTableField } from '../../../types';
import { TaskCardClasses } from '../../../utils/bem';
import { updateSortState } from '../../../tasks/taskSorter';
import { projectSummary } from '../../../projects/model';
import { useCalendarStore } from '../../store/calendarStore';
import { Button } from '../../components/Controls';
import { DropdownMenu, type DropdownMenuSection } from '../../components/DropdownMenu';
import { Icon } from '../../components/Icon';
import type { TreeWindow } from '../../components/TreeList';
import { WindowList } from '../../components/WindowList';
import { priorityIcons } from '../../mobile/choiceIcons';
import type { ListRow } from '../../utils/listProjection';
import { copy, minWidth, moveColumn, patchColumn, visibleColumns, type Field, type Layout } from './layout';
import { cellText, type CellContext } from './values';
import { useColumns } from './useColumns';

interface Props extends TreeWindow {
	layout: Layout;
	change: (layout: Layout) => void;
	fields: Field[];
	context: CellContext;
	sort: SortState;
}

const rowKey = (row: ListRow) => row.key;
const headingHeight = 32;

function openRowMenu(event: MouseEvent<HTMLDivElement>) {
	// A real task has a single command owner, including the keyboard and long-press menu.
	const card = event.currentTarget.querySelector<HTMLElement>('.'+TaskCardClasses.block);
	if (!card || card.contains(event.target as Node)) return;
	event.preventDefault();
	event.stopPropagation();
	card.dispatchEvent(new MouseEvent('contextmenu',{
		bubbles:true, cancelable:true, clientX:event.clientX, clientY:event.clientY,
	}));
}

function estimateWidth(field: Field, rows: ListRow[], context: CellContext, root: HTMLElement | null) {
	const canvas = typeof OffscreenCanvas !== 'undefined' && new OffscreenCanvas(1,1).getContext('2d');
	if (canvas && root) canvas.font = root.ownerDocument.defaultView!.getComputedStyle(root).font;
	const measure = (text: string) => canvas ? canvas.measureText(text).width : text.length * 12;
	let max = measure(field.label) + 54;
	for (const row of rows) {
		const extra = field.id === 'description' ? 86 + row.depth*20 + (row.stats ? 70 : 0)
			: field.id === 'priority' ? 42 : 24;
		max = Math.max(max,measure(cellText(row.task,field.id,context))+extra);
		if (max >= 720) break;
	}
	return Math.ceil(max);
}

function Cell({row, id, width, context}: {row: ListRow; id: TaskTableField; width: number; context: CellContext}) {
	const task = row.task;
	const project = id === 'project' ? projectSummary(task,context.projects) : undefined;
	const text = project?.name ?? cellText(task,id,context);
	return <div role="cell" data-field={id} data-empty={!text || undefined}
		data-priority={id === 'priority' ? task.priority : undefined}
		data-warning={project?.warning || (id === 'warning' && !!text) || undefined}
		style={{width}} title={project?.path ?? (text || undefined)}>
		{id === 'priority' && <Icon icon={priorityIcons[task.priority] ?? 'minus'}/>}
		<span>{text || '—'}</span>
	</div>;
}

export function TaskTable({rows, headings, render, scrollRef, className, empty, fields, context, layout, change, sort}: Props) {
	const setSort = useCalendarStore(s=>s.setSort);
	const {preview, handlers, suppress} = useColumns(scrollRef,layout,change);
	const map = useMemo(()=>new Map(fields.map(f=>[f.id,f])),[fields]);
	const columns = visibleColumns(layout).map(c=>preview?.id === c.id && 'width' in preview ? {...c,width:preview.width} : c);
	const fixedHeight = useCallback((row: ListRow)=>layout.density + (headings.has(row) ? headingHeight : 0),[headings,layout.density]);
	const resize = (id: TaskTableField, width: number)=>change(patchColumn(layout,id,{width}));
	const fit = (field: Field)=>resize(field.id,estimateWidth(field,rows,context,scrollRef.current));

	function menu(field: Field, index: number): DropdownMenuSection[] {
		const id = field.id;
		const sections: DropdownMenuSection[] = [
			{items:[
				{key:'asc',icon:'arrow-up',title:copy('升序','Ascending'),onClick:()=>setSort('task',{field:id,order:'asc'})},
				{key:'desc',icon:'arrow-down',title:copy('降序','Descending'),onClick:()=>setSort('task',{field:id,order:'desc'})},
				{key:'reset',title:copy('恢复默认排序','Reset sort'),onClick:()=>setSort('task',DEFAULT_SORT_STATE)},
			]},
			{items:[
				{key:'fit',title:copy('适应内容','Fit contents'),onClick:()=>fit(field)},
				{key:'width',title:copy('重置列宽','Reset width'),onClick:()=>resize(id,field.width)},
			]},
		];
		if (index > 0) sections.push({items:[
			{key:'left',title:copy('左移','Move left'),disabled:index === 1,onClick:()=>change(moveColumn(layout,id,columns[index-1].id))},
			{key:'right',title:copy('右移','Move right'),disabled:index === columns.length-1,onClick:()=>change(moveColumn(layout,id,columns[index+2]?.id))},
			{key:'hide',title:copy('隐藏此列','Hide column'),onClick:()=>change(patchColumn(layout,id,{visible:false}))},
		]});
		return sections;
	}

	const header = <div role="row" aria-rowindex={1} data-table-head>
		<div role="columnheader" data-field="number" aria-label={copy('序号','Number')}>#</div>
		{columns.map((column,index)=>{
			const {id,width} = column;
			const field = map.get(id)!;
			const sorted = sort.field === id;
			return <div role="columnheader" key={id} data-field={id} data-dragging={preview?.id === id || undefined}
				aria-sort={sorted ? sort.order === 'asc' ? 'ascending' : 'descending' : undefined}
				style={{width:index === 0 ? 'var(--table-title)' : width}}>
				<Button data-sort title={field.label} {...handlers(column,'move')}
					onClick={e=>{if (!suppress.current || e.detail === 0) setSort('task',updateSortState(sort,id));}}>
					<span>{field.label}</span>
					{sorted && <Icon icon={sort.order === 'asc' ? 'arrow-up' : 'arrow-down'}/>}
				</Button>
				<DropdownMenu sections={menu(field,index)}>
					{props=><Button {...props} aria-haspopup="menu" aria-label={field.label+' '+copy('列菜单','column menu')}>
						<Icon icon="chevron-down"/>
					</Button>}
				</DropdownMenu>
				<span role="separator" tabIndex={0} aria-label={field.label+' '+copy('列宽','width')}
					aria-valuemin={minWidth(id)} aria-valuemax={720} aria-valuenow={width} aria-orientation="vertical"
					title={copy('拖动调整，双击适应内容','Drag to resize, double-click to fit')}
					{...handlers(column,'resize')} onDoubleClick={()=>fit(field)}
					onKeyDown={event=>{
						if (event.key === 'Enter') fit(field);
						else if (event.key === 'Home') resize(id,field.width);
						else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') resize(id,width+(event.key === 'ArrowLeft' ? -8 : 8));
						else return;
						event.preventDefault();
					}}/>
				{preview?.id === id && 'width' in preview && <output>{width}px</output>}
			</div>;
		})}
		{preview && 'line' in preview && <span data-insertion-line style={{left:preview.line,height:preview.height}}/>}
	</div>;

	return <div data-table-frame style={{
		'--table-title-width':columns[0].width+'px',
		'--table-content-width':columns.slice(1).reduce((sum,c)=>sum+c.width,0)+'px',
		'--table-density':layout.density+'px', '--table-group-height':headingHeight+'px',
	} as CSSProperties}>
		<WindowList items={rows} itemKey={rowKey} className={className} scrollRef={scrollRef}
			tableLabel={copy('任务列表','Tasks')} fixedHeight={fixedHeight} header={<>{header}{!rows.length && empty}</>}
			renderItem={row=><>
				{headings.has(row) && <strong data-project-heading>{headings.get(row)}</strong>}
				<div data-table-row={row.key} data-context={row.context || undefined} data-preview={row.preview || undefined}
					role="row" aria-rowindex={row.index+2} onContextMenu={row.preview || row.context ? undefined : openRowMenu}>
					{render(row)}
					{columns.slice(1).map(c=><Cell key={c.id} id={c.id} width={c.width} row={row} context={context}/>)}
				</div>
			</>}/>
	</div>;
}
