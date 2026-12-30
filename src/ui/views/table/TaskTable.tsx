import { useCallback, useId, useMemo, type CSSProperties } from 'react';
import type { TaskTableField } from '../../../types';
import { canEditRow, plainClick, TableEditCell, TableRowMenu, useTableEdit } from '../taskTable/edit';
import { TaskSortHeader, taskColumnActions, TaskGroupHeading, type TaskQueryController, type TaskQueryItem } from '../taskTable/query';
import { projectSummary } from '../../../projects/model';
import { Button } from '../../components/Controls';
import { DropdownMenu, type DropdownMenuSection } from '../../components/DropdownMenu';
import { Icon } from '../../components/Icon';
import { taskPriorityBadge } from '../../components/TaskCard';
import { TagPillSpan } from '../../components/TagPillSpan';
import type { TreeWindow } from '../../components/TreeList';
import { WindowList } from '../../components/WindowList';
import { statusIcon } from '../../mobile/choiceIcons';
import { statusOf } from '../taskTable/query/fields';
import { taskPaletteStyle } from '../../taskPalette';
import { TaskCardClasses } from '../../../utils/bem';
import type { ListRow } from '../../utils/listProjection';
import { copy, minWidth, moveColumn, patchColumn, visibleColumns, type Field, type Layout } from './layout';
import { cellText, type CellContext } from './values';
import { useColumns } from './useColumns';

interface Props extends TreeWindow {
	layout: Layout;
	change: (layout: Layout) => void;
	fields: Field[];
	context: CellContext;
	query: TaskQueryController;
}

const rowKey = (item: TaskQueryItem) => item.key;
const headingHeight = 32;
// Reserve space for one short pill and its gap. The tag cell has 10px + 4px inline padding.
const tagSpace = 52;
const tagCellPadding = 14;

function estimateWidth(field: Field, rows: ListRow[], context: CellContext, root: HTMLElement | null) {
	const canvas = typeof OffscreenCanvas !== 'undefined' && new OffscreenCanvas(1,1).getContext('2d');
	if (canvas && root) canvas.font = root.ownerDocument.defaultView!.getComputedStyle(root).font;
	const measure = (text: string) => canvas ? canvas.measureText(text).width : text.length * 12;
	let max = measure(field.label) + 54;
	if (field.id === 'priority') return Math.ceil(max);
	for (const row of rows) {
		if (field.id === 'tags') {
			const width = row.task.tags?.reduce((sum,tag)=>sum + Math.max(tagSpace,measure('#'+tag)+22),tagCellPadding);
			max = Math.max(max,width ?? 0);
		} else {
			const extra = field.id === 'description' ? 86 + row.depth*20 + (row.stats ? 70 : 0) : field.id === 'status' ? 52 : 24;
			max = Math.max(max,measure(cellText(row.task,field.id,context))+extra);
		}
		if (max >= 720) break;
	}
	return Math.ceil(max);
}

function TagPills({tags,width}: {tags: string[]; width: number}) {
	// Keep a single line in virtual rows. The accessible name and editor retain every tag.
	const available = width - tagCellPadding;
	const limit = Math.max(1,Math.floor((available - (tags.length*tagSpace > available ? 20 : 0)) / tagSpace));
	return <span className={TaskCardClasses.elements.tags}>
		{tags.slice(0,limit).map((tag,i)=><TagPillSpan key={i} label={tag} showHash/>)}
		{tags.length > limit && <span data-table-more-tags aria-hidden="true">+{tags.length-limit}</span>}
	</span>;
}

function Cell({row, id, width, context}: {row: ListRow; id: TaskTableField; width: number; context: CellContext}) {
	const task = row.task;
	const project = id === 'project' ? projectSummary(task,context.projects) : undefined;
	const status = id === 'status' || id === 'priority' ? statusOf(task) : undefined;
	const text = project?.name ?? cellText(task,id,context);
	return <div role="cell" data-field={id} data-empty={!text || undefined}
		data-warning={project?.warning || (id === 'warning' && !!text) || undefined}
		style={{width,...taskPaletteStyle(status)}} aria-description={project?.path}>
		<TableEditCell row={row} field={id === 'fileName' || id === 'filePath' || id === 'lineNumber' ? 'source' : id}>
			{id === 'priority' ? <span className={TaskCardClasses.elements.priority}>{taskPriorityBadge(task.priority)}</span>
				: id === 'status' && status ? <span data-table-status>
					<Icon icon={statusIcon(status)}/><span>{text}</span>
				</span>
				: id === 'tags' && task.tags?.length ? <TagPills tags={task.tags} width={width}/>
				: <span>{text || '—'}</span>}
		</TableEditCell>
	</div>;
}

export function TaskTable({rows, render, scrollRef, className, empty, fields, context, layout, change, query}: Props) {
	const edit = useTableEdit();
	const labelId = useId();
	const {preview, handlers, suppress} = useColumns(scrollRef,layout,change);
	const map = useMemo(()=>new Map(fields.map(f=>[f.id,f])),[fields]);
	const columns = visibleColumns(layout,fields).map(c=>preview?.id === c.id && 'width' in preview ? {...c,width:preview.width} : c);
	const fixedHeight = useCallback((item: TaskQueryItem)=>item.kind === 'group' ? headingHeight : layout.density,[layout.density]);
	const resize = (id: TaskTableField, width: number)=>change(patchColumn(layout,id,{width}));
	const fit = (field: Field)=>resize(field.id,estimateWidth(field,rows,context,scrollRef.current));

	function menu(field: Field, index: number): DropdownMenuSection[] {
		const id = field.id;
		const sections: DropdownMenuSection[] = [
			...taskColumnActions(query,id),
			{items:[{key:'default-sort',title:copy('恢复默认排序','Reset sort'),onClick:query.resetSort}]},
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
		<div role="columnheader" data-field="number" aria-labelledby={labelId}>
			<span hidden id={labelId}>{copy('序号','Number')}</span>#
		</div>
		{columns.map((column,index)=>{
			const {id,width} = column;
			const field = map.get(id)!;
			const sorted = query.rules.find(r=>r.field === id);
			return <div role="columnheader" key={id} data-field={id} data-dragging={preview?.id === id || undefined}
				aria-sort={sorted ? sorted.order === 'asc' ? 'ascending' : 'descending' : undefined}
				style={{width:index === 0 ? 'var(--table-title)' : width}}>
				<TaskSortHeader query={query} field={id} gestures={handlers(column,'move')} suppressClick={()=>suppress.current}>
					{field.label}
				</TaskSortHeader>
				<DropdownMenu sections={menu(field,index)}>
					{props=><Button {...props} aria-haspopup="menu" aria-label={field.label+' '+copy('列菜单','column menu')}>
						<Icon icon="chevron-down"/>
					</Button>}
				</DropdownMenu>
				<span role="separator" tabIndex={0} aria-labelledby={labelId+'-'+index}
					aria-valuemin={minWidth(id)} aria-valuemax={720} aria-valuenow={width} aria-orientation="vertical"
					aria-description={copy('拖动调整，双击适应内容','Drag to resize, double-click to fit')}
					{...handlers(column,'resize')} onDoubleClick={()=>fit(field)}
					onKeyDown={event=>{
						if (event.key === 'Enter') fit(field);
						else if (event.key === 'Home') resize(id,field.width);
						else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') resize(id,width+(event.key === 'ArrowLeft' ? -8 : 8));
						else return;
						event.preventDefault();
					}}>
					<span hidden id={labelId+'-'+index}>{field.label+' '+copy('列宽','width')}</span>
				</span>
				{preview?.id === id && 'width' in preview && <output>{width}px</output>}
			</div>;
		})}
		{preview && 'line' in preview && <span data-insertion-line style={{left:preview.line,height:preview.height}}/>}
	</div>;

	return <div data-table-frame onClick={edit.onBlankClick} style={{
		'--table-title-width':columns[0].width+'px',
		'--table-content-width':columns.slice(1).reduce((sum,c)=>sum+c.width,0)+'px',
		'--table-density':layout.density+'px', '--table-group-height':headingHeight+'px',
	} as CSSProperties}>
		<WindowList items={query.items} itemKey={rowKey} className={className} scrollRef={scrollRef}
			tableLabel={copy('任务列表','Tasks')} fixedHeight={fixedHeight} header={<>{header}{!query.items.length && empty}</>}
			renderItem={(item,index)=>{
				if (item.kind === 'group') return <div role="row" aria-rowindex={index+2} data-table-group>
					<div role="cell" aria-colspan={columns.length+1}><TaskGroupHeading query={query} group={item}/></div>
				</div>;
				const {row} = item;
				const editable = canEditRow(row) && !edit.busy;
				const description = edit.draftFor(row) ? 'editing' : editable ? 'editable' : undefined;
				return <TableRowMenu row={row}>
					<div data-table-row={row.key} data-context={row.context || undefined} data-preview={row.preview || undefined}
						data-completed={row.task.completed || undefined} data-description={description}
						role="row" aria-rowindex={index+2} aria-selected={edit.selectedKeys.has(row.key)}
						onClick={event=>{
							const target = event.target as Element;
							if (description !== 'editable' || !event.currentTarget.contains(target) ||
								!target.closest('[data-field=description]') || !plainClick(event) ||
								target.closest('button,input,a,[data-gc-table-edit],[data-task-indicator],[data-gc-icon],mark')) return;
							edit.startTitle(row);
						}}>
						{render(row)}
						{columns.slice(1).map(c=><Cell key={c.id} id={c.id} width={c.width} row={row} context={context}/>)}
					</div>
				</TableRowMenu>;
			}}/>
	</div>;
}
