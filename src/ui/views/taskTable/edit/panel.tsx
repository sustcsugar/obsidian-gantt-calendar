import { useState } from 'react';
import type { GCTask } from '../../../../types';
import type { DateFieldType } from '../../../../settings/types';
import { formatDate } from '../../../../dateUtils/dateUtilsIndex';
import { i18n } from '../../../../i18n/i18n';
import { Button, TextInput } from '../../../components/Controls';
import { DayPicker } from '../../../components/DateTimePicker';
import { parseClock } from '../../../components/taskDateRange';
import { mobileDateFields } from '../../../mobile/choiceIcons';
import { AttributeDialog } from '../../../modals/AttributeDialog';
import { TagSelector } from '../../../modals/TagSelector';
import { RepeatSection } from '../../../modals/RepeatSection';
import { dateShortcut, type TableAction } from './actions';
import { failureLabel, tr, type FailureReason } from './labels';
import type { TableEditRow } from './selection';

export type PanelField = DateFieldType | 'tags' | 'addTags' | 'removeTags' | 'repeat';
export function panelLabel(field: PanelField) {
	switch (field) {
		case 'tags': return tr('标签','Tags');
		case 'addTags': return tr('添加标签','Add tags');
		case 'removeTags': return tr('移除标签','Remove tags');
		case 'repeat': return tr('重复','Repeat');
		default: return mobileDateFields[field].label();
	}
}

export function AttributePanel({field, rows, allTasks, anchor, busy, batch, error, onClose, onSave}: {
	field: PanelField; rows: TableEditRow[]; allTasks: GCTask[]; anchor: DOMRect; busy: boolean;
	batch: boolean; error?: FailureReason; onClose: () => void; onSave: (action: TableAction) => Promise<void>;
}) {
	const task = rows[0].task;
	const dateField = field === 'tags' || field === 'addTags' || field === 'removeTags' || field === 'repeat' ? null : field;
	const [date,setDate] = useState(dateField && !batch ? task[dateField] ?? null : null);
	const [clock,setClock] = useState(dateField && date && task.datePrecision?.[dateField] === 'time' ? formatDate(date,'HH:mm') : '');
	const [cleared,setCleared] = useState(false);
	const [tags,setTags] = useState(field === 'tags' ? task.tags ?? [] : []);
	const [repeat,setRepeat] = useState(task.repeat ?? null);
	const [invalid,setInvalid] = useState(false);
	const title = panelLabel(field);
	const minutes = clock ? parseClock(clock) : null;
	const disabled = busy || invalid || (clock !== '' && minutes === null) || (!!dateField && !date && !cleared)
		|| ((field === 'addTags' || field === 'removeTags') && !tags.length);
	const save = () => {
		if (disabled) return;
		if (field === 'tags' || field === 'addTags' || field === 'removeTags') void onSave({kind:field,value:tags});
		else if (field === 'repeat') void onSave({kind:'repeat',value:repeat});
		else {
			const value = date && new Date(date);
			if (value && minutes !== null) value.setHours(Math.floor(minutes/60),minutes%60,0,0);
			void onSave({kind:'date',field,value,precision:minutes === null ? 'day' : 'time'});
		}
	};
	const pick = (next: Date) => { setDate(next); setCleared(false); };
	const shortcuts = {
		today:tr('今天','Today'),tomorrow:tr('明天','Tomorrow'),weekend:tr('本周末','This weekend'),monday:tr('下周一','Next Monday'),
	};
	return <AttributeDialog anchor={anchor} title={title + (batch ? ' · ' + rows.length : '')} onClose={onClose}
		actions={<>
			<Button intent="cancel" disabled={busy} onClick={onClose}>{i18n.t('common.cancel')}</Button>
			<Button data-gc-table-apply intent="primary" disabled={disabled} onClick={save}>{i18n.t('common.save')}</Button>
		</>}>
		<div data-gc-table-panel={field} aria-busy={busy}>
			{error && <div role="alert">{failureLabel(error)}</div>}
			{dateField ? <>
				<div data-gc-date-shortcuts>
					{(['today','tomorrow','weekend','monday'] as const).map(key =>
						<Button key={key} data-gc-shortcut={key} onClick={() => pick(dateShortcut(key))}>{shortcuts[key]}</Button>)}
				</div>
				<div data-gc-date-fields>
					<DayPicker label={title} value={date} onPick={pick}/>
					<TextInput data-gc-clock aria-label={tr('时间','Time')} placeholder="HH:mm" value={clock}
						disabled={!date} aria-invalid={!!clock && minutes === null} inputMode="numeric"
						onChange={e => setClock(e.currentTarget.value)} onKeyDown={e => {
							if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save(); }
						}}/>
					<Button disabled={!clock} onClick={() => setClock('')}>{tr('全天','All day')}</Button>
					<Button aria-pressed={cleared} onClick={() => { setClock(''); setDate(null); setCleared(true); }}>
						{i18n.t('common.clear')}
					</Button>
				</div>
				{cleared && <small>{tr('保存后清除此日期','Save to clear this date')}</small>}
				{clock && minutes === null && <small role="alert">{tr('请输入有效时间','Enter a valid time')} (HH:mm)</small>}
			</> : field === 'repeat' ? <RepeatSection prefix="editTask" value={task.repeat ?? null}
				base={task.dueDate ?? task.scheduledDate ?? task.startDate}
				onChange={(value,bad) => {setRepeat(value);setInvalid(bad);}}/> :
				<TagSelector allTasks={field === 'removeTags' ? rows.map(row => row.task) : allTasks}
					initialTags={tags} onChange={setTags}/>}
		</div>
	</AttributeDialog>;
}
