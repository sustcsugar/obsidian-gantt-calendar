import { Button } from '../components/Controls';
import { Icon } from '../components/Icon';
import { useRef, useState } from 'react';
import { MonthPanelClasses } from '../../utils/bem';
import { useMonthPanelHost } from '../utils/useMonthPanelHost';
import { createPortal } from 'react-dom';
import { i18n } from '../../i18n/i18n';
import { getTaskDateField, type GCTask } from '../../types';
import { toISOStringLocal } from '../../dateUtils/timezone';
import { TaskCard, type ReactTaskCardProps } from '../components/TaskCard';
import { WindowList } from '../components/WindowList';
import { openCreateTaskModal } from '../modals/TaskFormModal';
import { usePlugin } from '../pluginContext';
import { useCalendarStore } from '../store/calendarStore';
import { taskKey } from '../utils/taskKey';
import type { MonthDayLayout } from './week/timelineModel';

interface Props {
	anchor: HTMLElement;
	day: MonthDayLayout;
	date: Date;
	config: ReactTaskCardProps['config'];
	refresh: () => void;
	close: () => void;
}

type Row = string | GCTask;

export function MonthPanel({ anchor, day, date, config, refresh, close }: Props) {
	const plugin = usePlugin();
	const ref = useRef<HTMLDivElement>(null);
	const [dragging, setDragging] = useState(false);
	const doc = anchor.ownerDocument;
	useMonthPanelHost(ref, anchor, close);
	const all = [...day.spans, ...day.ordinary];
	const rows: Row[] = [];
	if (day.spans.length) rows.push(i18n.t('views.monthView.spans') + ' · ' + day.spans.length, ...day.spans);
	if (day.ordinary.length)
		rows.push(i18n.t('views.monthView.ordinary') + ' · ' + day.ordinary.length, ...day.ordinary);
	const title = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

	const open = () => {
		const store = useCalendarStore.getState();
		close();
		store.setCurrentDate(date);
		store.setViewType('day');
	};
	const renderItem = (row: Row) => {
		if (typeof row === 'string') return <strong>{row}</strong>;
		const start = getTaskDateField(row, plugin.settings.ganttStartField || 'startDate');
		const end = getTaskDateField(row, plugin.settings.ganttEndField || 'dueDate');
		return (
			<div>
				<TaskCard task={row} config={config} targetDate={date} onRefresh={refresh} />
				{start && end && (
					<small>
						{toISOStringLocal(start)} → {toISOStringLocal(end)}
					</small>
				)}
			</div>
		);
	};
	return createPortal(
		<div
			ref={ref}
			className={MonthPanelClasses.block}
			tabIndex={-1}
			role="dialog"
			aria-label={title}
			data-dragging={dragging}
			onDragStart={(e) => {
				if (e.dataTransfer.types.includes('taskid')) setDragging(true);
			}}
			onDragEnd={() => setDragging(false)}
		>
			<div className={MonthPanelClasses.bar}>
				<div>
					<strong>{title}</strong>
					<br />
					{i18n.t('views.monthView.stats', {
						total: all.length,
						done: all.filter((t) => t.completed).length,
					})}
				</div>
				<Button aria-label={i18n.t('views.monthView.dismiss')} onClick={close}>
					<Icon icon="x"/>
				</Button>
			</div>
			<WindowList
				className={MonthPanelClasses.scroll}
				items={rows}
				itemKey={(row: Row) => (typeof row === 'string' ? row : taskKey(row))}
				renderItem={renderItem}
			/>
			<div className={MonthPanelClasses.bar}>
				<Button
					onClick={() =>
						openCreateTaskModal({ app: plugin.app, plugin, targetDate: date, onSuccess: refresh })
					}
				>
					＋ {i18n.t('views.monthView.create')}
				</Button>
				<Button onClick={open}>{i18n.t('views.monthView.open')} ↗</Button>
			</div>
		</div>,
		doc.body,
	);
}
