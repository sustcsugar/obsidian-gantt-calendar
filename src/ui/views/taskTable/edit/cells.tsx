import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { formatDate } from '../../../../dateUtils/dateUtilsIndex';
import { i18n } from '../../../../i18n/i18n';
import { ALL_BUILTIN_STATUSES } from '../../../../tasks/taskStatus';
import { getVirtualMetadata } from '../../../../tasks/virtualTaskGenerator';
import { Button, TextInput } from '../../../components/Controls';
import { ContextMenuTrigger, type ContextMenuSection } from '../../../components/ContextMenu';
import { Icon } from '../../../components/Icon';
import { getPriorityOptions, statusIcon } from '../../../mobile/choiceIcons';
import { ChoiceMenu } from '../../../mobile/MobileChoice';
import { openEditTaskModal } from '../../../modals/TaskFormModal';
import { usePlugin } from '../../../pluginContext';
import { canEditRow, type TableEditRow } from './selection';
import { useTableEdit } from './provider';
import { panelLabel, type PanelField } from './panel';
import { tr } from './labels';

export type TableEditField = 'index' | 'checkbox' | 'description' | 'status' | 'priority' | 'source'
	| Exclude<PanelField,'addTags' | 'removeTags'>;

interface CellProps {
	row: TableEditRow;
	field: string;
	number?: number;
	children?: ReactNode;
}

function NameCell({row,children}: CellProps) {
	const edit = useTableEdit();
	const draft = edit.draft?.row.key === row.key ? edit.draft : undefined;
	const ref = useRef<HTMLButtonElement>(null);
	const input = useRef<HTMLInputElement>(null);
	const wasEditing = useRef(false);
	useLayoutEffect(() => {
		if (draft) input.current?.select();
		else if (wasEditing.current) ref.current?.focus({preventScroll:true});
		wasEditing.current = !!draft;
	}, [draft]);
	const label = tr('编辑任务名称','Edit task name');
	if (!draft) return <Button ref={ref} data-gc-table-edit="description" title={label} disabled={edit.busy}
		onClick={e => e.stopPropagation()} onDoubleClick={e => { e.stopPropagation(); edit.startTitle(row); }}
		onKeyDown={e => {
			if ((e.key === 'Enter' || e.key === 'F2') && !e.nativeEvent.isComposing) {
				e.stopPropagation(); e.preventDefault(); edit.startTitle(row);
			}
		}}>{children ?? row.task.description}</Button>;
	const save = () => { void edit.submit([draft.row],{kind:'description',value:draft.text}); };
	return <span data-gc-table-edit="description" data-editing
		onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} onContextMenu={e => e.stopPropagation()}>
		<TextInput ref={input} aria-label={label} defaultValue={draft.text} readOnly={edit.busy}
			onChange={e => { draft.text = e.currentTarget.value; }}
			onKeyDown={e => {
				e.stopPropagation();
				if (e.nativeEvent.isComposing || edit.busy) return;
				if (e.key === 'Escape') { e.preventDefault(); edit.cancelTitle(); }
				if (e.key === 'Enter') { e.preventDefault(); save(); }
			}}/>
		<Button intent="icon" aria-label={i18n.t('common.save')} disabled={edit.busy} onClick={save}><Icon icon="check"/></Button>
		<Button intent="icon" aria-label={i18n.t('common.cancel')} disabled={edit.busy} onClick={edit.cancelTitle}><Icon icon="x"/></Button>
	</span>;
}

function statusOptions(plugin: ReturnType<typeof usePlugin>) {
	const statuses = plugin.settings.taskStatuses ?? ALL_BUILTIN_STATUSES;
	return statuses.map(s => ({value:s.key,label:s.name,icon:statusIcon(s.key),hint:'['+s.symbol+']'}));
}

function ChoiceCell({row,field,children}: CellProps) {
	const {busy,submit} = useTableEdit();
	const plugin = usePlugin();
	const [anchor,setAnchor] = useState<{trigger:HTMLButtonElement; row:TableEditRow}>();
	const priority = field === 'priority';
	const options = priority ? getPriorityOptions() : statusOptions(plugin);
	const value = priority ? row.task.priority : row.task.status;
	const current = options.find(o => o.value === value);
	const label = priority ? i18n.t('taskCard.priority') : tr('状态','Status');
	return <>
		<Button data-gc-table-edit={field} disabled={busy} aria-label={label + ' · ' + (current?.label ?? value)}
			aria-haspopup="menu" aria-expanded={!!anchor} onClick={e => {
				e.stopPropagation(); setAnchor(anchor ? undefined : { trigger:e.currentTarget,row });
			}}>
			{children ?? <>{current?.icon && <Icon icon={current.icon}/>}<span>{current?.label ?? value}</span></>}
		</Button>
		{anchor && <ChoiceMenu kind={'table-' + field} compact trigger={anchor.trigger} label={label} value={value}
			options={options} onClose={() => setAnchor(undefined)} onSelect={choice => {
				const p = getPriorityOptions().find(o => o.value === choice);
				if (priority && p) void submit([anchor.row],{kind:'priority',value:p.value});
				else if (!priority) void submit([anchor.row],{kind:'status',value:choice});
			}}/>}
	</>;
}

function isPanelField(field: string): field is Exclude<PanelField,'addTags'|'removeTags'> {
	return ['tags','repeat','dueDate','startDate','scheduledDate','createdDate','completionDate','cancelledDate'].includes(field);
}

function panelText({task:t}: TableEditRow, field: Exclude<PanelField,'addTags'|'removeTags'>) {
	if (field === 'tags') return t.tags?.map(tag => '#' + tag).join(' ') || '—';
	if (field === 'repeat') return t.repeat ?? '—';
	const date = t[field];
	return date ? formatDate(date,t.datePrecision?.[field] === 'time' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd') : '—';
}

/** Unknown / derived columns are display-only. Pass children to keep the table's formatted display. */
export function TableEditCell(props: CellProps) {
	const {row,field,children} = props;
	const edit = useTableEdit();
	const {task} = row;
	const writable = canEditRow(row);
	if (field === 'source') {
		const source = getVirtualMetadata(task)?.sourceTask ?? task;
		return <Button data-gc-table-edit={field} disabled={edit.busy} title={source.filePath + ':' + source.lineNumber}
			onClick={e => {e.stopPropagation(); void edit.submit([row],{kind:'open'});}}>
			{children ?? source.fileName + ':' + source.lineNumber}
		</Button>;
	}
	if (field === 'index') {
		const number = children ?? props.number ?? (row.index === undefined ? '' : row.index + 1);
		return writable ? <Button data-gc-table-edit={field} disabled={edit.busy} aria-pressed={edit.selectedKeys.has(row.key)}
			aria-label={tr('选择任务','Select task') + ' · ' + task.description}
			onKeyDown={e => {
				if (e.key === 'Escape') { e.stopPropagation(); edit.clearSelection(); }
			}}
			onClick={e => {e.stopPropagation();edit.select(row.key,e);}}>{number}</Button> : <span>{number}</span>;
	}
	if (writable) {
		if (field === 'description') return <NameCell {...props}/>;
		if (field === 'checkbox') return <TextInput type="checkbox" data-gc-table-edit={field} checked={task.completed}
			disabled={edit.busy} aria-label={tr('切换完成状态','Toggle completion') + ' · ' + task.description}
			onClick={e => e.stopPropagation()} onChange={e => {void edit.submit([row],{kind:'completed',value:e.currentTarget.checked});}}
			onKeyDown={e => {
				if (e.key === 'Enter' && !e.repeat) {
					e.stopPropagation();e.preventDefault();void edit.submit([row],{kind:'completed',value:!task.completed});
				}
			}}/>;
		if (field === 'status' || field === 'priority') return <ChoiceCell {...props}/>;
		if (isPanelField(field)) {
			const text = panelText(row,field);
			return <Button data-gc-table-edit={field} aria-haspopup="dialog" aria-label={panelLabel(field) + ' · ' + text}
				disabled={edit.busy} onClick={e => { e.stopPropagation();edit.showPanel(field,e.currentTarget,row); }}>
				{children ?? text}
			</Button>;
		}
	}
	const fallback = isPanelField(field) ? panelText(row,field) :
		field === 'description' || field === 'priority' || field === 'status' ? task[field] : null;
	return <span data-gc-table-edit={field} data-readonly>{children ?? fallback}</span>;
}

/** Wrap a grid row, not each cell. The shared trigger handles right click, long press, scrolling and key dismissal. */
export function TableRowMenu({row,children}: { row: TableEditRow; children?: ReactNode }) {
	const plugin = usePlugin();
	const edit = useTableEdit();
	const [snapshot,setSnapshot] = useState<TableEditRow>();
	if (!canEditRow(row)) return <>{children}</>;
	const target = snapshot ?? row;
	const fullEdit = (quick?: 'dueDate') => {
		if (!edit.busy) openEditTaskModal(plugin.app,target.task,plugin.settings.enabledTaskFormats,
			edit.onRefresh ?? (() => {}),true,plugin,false,quick);
	};
	const sections: ContextMenuSection[] = snapshot ? [{items:[
		{key:'edit',title:i18n.t('contextMenu.editTask'),icon:'pencil',onClick:()=>fullEdit()},
		{key:'source',title:tr('打开来源','Open source'),icon:'file-text',onClick:()=>void edit.submit([target],{kind:'open'})},
		{key:'schedule',title:i18n.t('contextMenu.schedule'),icon:'calendar-plus',onClick:()=>fullEdit('dueDate')},
		{key:'priority',title:i18n.t('taskCard.priority'),icon:'flag',children:getPriorityOptions().map(p=>({
			key:p.value,title:p.label,icon:p.icon,onClick:()=>void edit.submit([target],{kind:'priority',value:p.value}),
		}))},
		{key:'status',title:tr('状态','Status'),icon:'list-checks',children:statusOptions(plugin).map(s=>({
			key:s.value,title:s.label,icon:s.icon,onClick:()=>void edit.submit([target],{kind:'status',value:s.value}),
		}))},
	]}, {items:[
		{key:'delete',title:i18n.t('contextMenu.deleteTask'),icon:'trash-2',
			onClick:()=>void edit.submit([target],{kind:'delete'})},
	]}] : [];
	return <ContextMenuTrigger onOpen={()=>setSnapshot(row)} sections={sections}>{children}</ContextMenuTrigger>;
}
