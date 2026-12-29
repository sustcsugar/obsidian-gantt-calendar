import { TaskCardClasses } from '../../../utils/bem';
import { TextInput } from '../../components/Controls';
import { DescriptionWithLinks } from '../../components/DescriptionWithLinks';
import { Icon } from '../../components/Icon';
import { TaskHeading, TaskRelationships } from '../../components/TaskCard';
import type { TreeRenderMeta } from '../../components/TreeList';
import { usePlugin } from '../../pluginContext';
import type { ListRow } from '../../utils/listProjection';
import { TableEditCell } from '../taskTable/edit';

export function TaskTitle({row, showCheckbox, searchHit, onRevealHidden}: TreeRenderMeta & {row: ListRow; showCheckbox: boolean}) {
	const {app, settings} = usePlugin();
	const {task, preview} = row;
	const prefix = settings.showGlobalFilterInTaskText && settings.globalTaskFilter?.trim();
	return <div data-table-title>
		{showCheckbox && (preview
			? <TextInput type="checkbox" disabled checked={task.completed} aria-label={task.description}/>
			: <TableEditCell row={row} field="checkbox"/>)}
		<TaskHeading progress={row.stats} relationWarning={row.warning} searchHit={searchHit}
			hiddenCount={row.hidden} onRevealHidden={onRevealHidden}>
			<div className={TaskCardClasses.elements.text}>
				<TableEditCell row={row} field="description">
					{prefix ? prefix + ' ' : ''}
					<DescriptionWithLinks text={task.description} app={app}/>
				</TableEditCell>
			</div>
		</TaskHeading>
		{(preview || task.repeat) && <Icon icon={preview ? 'calendar-clock' : 'repeat'} aria-label={task.repeat}/>}
		{task.warning && <span className={TaskCardClasses.elements.warning} title={task.warning}>
			<Icon icon="alert-triangle" aria-label={task.warning}/>
		</span>}
		{!preview && settings.enableTaskHierarchy && <TaskRelationships task={task}/>}
	</div>;
}
