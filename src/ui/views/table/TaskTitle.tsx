import { useMemo } from 'react';
import { TaskCardClasses } from '../../../utils/bem';
import { TextInput } from '../../components/Controls';
import { DescriptionSegments, parseDescriptionSegments } from '../../components/DescriptionWithLinks';
import { Icon } from '../../components/Icon';
import { TaskHeading, TaskMenuButton } from '../../components/TaskCard';
import type { TreeRenderMeta } from '../../components/TreeList';
import { usePlugin } from '../../pluginContext';
import type { ListRow } from '../../utils/listProjection';
import { canEditRow, TableEditCell } from '../taskTable/edit';
import { copy } from './layout';

export function TaskTitle({row, showCheckbox, searchHit, onRevealHidden}: TreeRenderMeta & {row: ListRow; showCheckbox: boolean}) {
	const {app, settings} = usePlugin();
	const {task, preview} = row;
	const segments = useMemo(()=>parseDescriptionSegments(task.description),[task.description]);
	const linked = canEditRow(row) && segments.some(segment=>'type' in segment);
	const prefix = settings.showGlobalFilterInTaskText && settings.globalTaskFilter?.trim();
	const menuLabel = copy('设置任务','Task settings');
	return <div data-table-title>
		{showCheckbox && (preview
			? <TextInput type="checkbox" disabled checked={task.completed} aria-label={task.description}/>
			: <TableEditCell row={row} field="checkbox"/>)}
		<TaskHeading progress={row.stats} relationWarning={row.warning} searchHit={searchHit}
			hiddenCount={row.hidden} onRevealHidden={onRevealHidden}>
			<div className={TaskCardClasses.elements.text}>
				<TableEditCell row={row} field="description" linked={linked}>
					{prefix ? prefix + ' ' : ''}
					<DescriptionSegments segments={segments} app={app} interactive={linked}/>
				</TableEditCell>
			</div>
		</TaskHeading>
		{(preview || task.repeat) && <Icon icon={preview ? 'calendar-clock' : 'repeat'} aria-label={task.repeat}/>}
		{task.warning && <span className={TaskCardClasses.elements.warning} title={task.warning}>
			<Icon icon="alert-triangle" aria-label={task.warning}/>
		</span>}
		{canEditRow(row) && <TaskMenuButton icon="ellipsis" label={menuLabel} title={menuLabel}/>}
	</div>;
}
