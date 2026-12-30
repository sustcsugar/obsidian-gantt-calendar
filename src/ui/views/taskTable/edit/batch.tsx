import { useId } from 'react';
import { i18n } from '../../../../i18n/i18n';
import { Button } from '../../../components/Controls';
import { Icon } from '../../../components/Icon';
import { MobileChoice } from '../../../mobile/MobileChoice';
import { getPriorityOptions } from '../../../mobile/choiceIcons';
import { useTableEdit } from './provider';
import { failureLabel, tr } from './labels';
import { panelLabel } from './panel';

export function TableBatchBar() {
	const edit = useTableEdit();
	const labelId = useId();
	const {selectedRows:rows, busy, outcome} = edit;
	const result = outcome?.result;
	const priorities = getPriorityOptions();
	if (!rows.length && !outcome) return null;
	return <div data-gc-table-batch aria-busy={busy} onClick={e => e.stopPropagation()}>
		{!!rows.length && <div role="group" aria-labelledby={labelId}>
			<span hidden id={labelId}>{tr('批量操作','Bulk actions')}</span>
			<strong>{tr('已选 ','Selected ') + rows.length}</strong>
			<Button data-gc-batch-action="done" disabled={busy} onClick={()=>void edit.submit(rows,{kind:'completed',value:true},true)}>
				<Icon icon="check-circle"/>{tr('完成','Complete')}
			</Button>
			<Button data-gc-batch-action="reopen" disabled={busy} onClick={()=>void edit.submit(rows,{kind:'completed',value:false},true)}>
				{tr('取消完成','Reopen')}
			</Button>
			<MobileChoice compact kind="table-batch-priority" label={i18n.t('taskCard.priority')} options={priorities} onSelect={choice=>{
				const p = priorities.find(o=>o.value === choice);
				if (p) void edit.submit(rows,{kind:'priority',value:p.value},true);
			}}/>
			{(['startDate','scheduledDate','dueDate','addTags','removeTags'] as const).map(field =>
				<Button key={field} data-gc-batch-action={field} disabled={busy} aria-haspopup="dialog"
					onClick={e=>edit.showPanel(field,e.currentTarget)}>{panelLabel(field)}</Button>)}
			<Button data-gc-batch-action="open" disabled={busy} onClick={()=>void edit.submit(rows,{kind:'open'},true)}>
				<Icon icon="file-text"/>{tr('打开来源','Open sources')}
			</Button>
			<Button data-gc-batch-action="delete" intent="danger" disabled={busy}
				onClick={e=>void edit.submit(rows,{kind:'delete'},true,e.currentTarget.ownerDocument)}>
				<Icon icon="trash-2"/>{tr('删除','Delete')}
			</Button>
			<Button intent="icon" disabled={busy} aria-label={tr('清除选择','Clear selection')} onClick={edit.clearSelection}><Icon icon="x"/></Button>
		</div>}
		{result && <div role="alert">
			<div>
				{!!result.failed.length && <strong>{tr('失败 ','Failed ') + result.failed.length + ' / ' +
					(result.failed.length + result.succeeded.length)}</strong>}
				{!!result.staleFiles.length && <span>{failureLabel('refresh')} · {result.staleFiles.join(', ')}</span>}
				{result.undoUnavailable && <span>{tr('已保存，但撤销不可用','Saved. Undo unavailable.')}</span>}
				{!!result.failed.length && <Button data-gc-batch-action="retry" disabled={busy || !edit.retryable}
					onClick={edit.retry}>{tr('重试失败项','Retry failed')}</Button>}
				<Button intent="icon" aria-label={tr('关闭提示','Dismiss')} onClick={edit.dismiss}><Icon icon="x"/></Button>
			</div>
			{result.failed.map(({row,reason})=><small key={row.key}>
				{row.task.description} · {row.task.filePath}:{row.task.lineNumber} · {failureLabel(reason)}
			</small>)}
		</div>}
	</div>;
}
