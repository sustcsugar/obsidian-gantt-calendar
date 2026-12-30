import { getTodayInTimezone } from '../../dateUtils/timezone';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { isChineseLanguage } from '../../i18n/i18n';
import type { GCTask } from '../../types';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { usePlugin } from '../pluginContext';
import { taskKey } from '../utils/taskKey';
import { buildDayTimelineModel } from '../views/week/timelineModel';
import { home, label } from '../views/home/shared';
import { Button } from './Controls';
import { Icon } from './Icon';

/** Only navigation is available until the repository and its hierarchy are complete. */
export function IndexingTasks({ tasks, todayOnly = false }: { tasks: GCTask[]; todayOnly?: boolean }) {
	const { app, settings } = usePlugin();
	const zh = isChineseLanguage();
	const day = new Date(getTodayInTimezone());
	day.setHours(0, 0, 0, 0);
	const model = todayOnly && buildDayTimelineModel(tasks.filter(t => !t.cancelled), day,
		settings.ganttStartField || 'startDate', settings.ganttEndField || 'dueDate');
	const items = model ? [
		...model.blocks.map(({ block }) => ({ task: block.task, timeLabel: formatDate(block.start, 'HH:mm') })),
		...model.allday,
	] : tasks.slice(0, 8).map(task => ({ task, timeLabel: undefined }));
	return <div className={home()} data-indexing-tasks>
		<section className={home('card')}>
			<header><h3>{todayOnly ? formatDate(day) : zh ? '任务预览' : 'Task preview'}</h3></header>
			<small role="status">{zh ? '正在索引，仅显示部分任务。点击可打开原文。'
				: 'Indexing… Partial results. Select a task to open its source.'}</small>
			<div>
				{items.slice(0, 8).map(({ task, timeLabel }) =>
					<Button key={taskKey(task)} data-record aria-label={task.description || label('untitled')} tooltip={label('source') + ' · ' + task.filePath}
						onClick={() => void openFileInExistingLeaf(app, task.filePath, task.lineNumber)}>
						<Icon icon="file-text" />
						<span><strong>{task.description || label('untitled')}</strong><small>{task.filePath} · {task.lineNumber}</small></span>
						<small>{timeLabel}</small>
					</Button>)}
			</div>
		</section>
	</div>;
}
