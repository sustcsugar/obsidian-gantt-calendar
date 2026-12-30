import { Button } from '../components/Controls';
import { useEffect, useState } from 'react';
import { useCalendarStore } from '../store/calendarStore';
import { dateId, priorities, type LibraryStatus, normalizeSortRules } from './model';
import { useViewQuery } from '../views/viewQuery';
import type { QueryControls } from '../views/taskTable/query/controller';
import { maxNodes, nodeCount, statusOperator, type TaskQueryCondition } from '../views/taskTable/query/preferences';
import type { GCTask } from '../../types';
import { label, mobile, priorityName, MobileRow } from './TaskRows';
import { useListMode, TreeList } from '../components/TreeList';

const empty:GCTask[]=[];

export interface MobileLibraryBatch {
	maxDepth: number;
	depth: (level: number) => void;
}

export interface MobileLibraryController {
	active: boolean;
	tasks: GCTask[];
	today: Date;
	status: LibraryStatus;
	setStatus: (status: LibraryStatus) => void;
	search: string;
	setSearch: (search: string) => void;
	tag: string;
	setTag: (tag: string) => void;
	priority: string;
	setPriority: (priority: string) => void;
	controls:QueryControls;
	tags: string[];
	result: GCTask[];
	count: number;
	setCount: (count: number) => void;
	resetFilters: () => void;
	treeEnabled: boolean;
	flat: boolean;
	tree: boolean;
	toggleTree: () => void;
	batch: MobileLibraryBatch | null;
	setBatch: (batch: MobileLibraryBatch | null) => void;
}

/** 任务库筛选、排序、层级与树投影共用的受控状态；标题行和列表必须读取同一份状态。 */
export function useMobileLibraryController(
	tasks: GCTask[],
	today: Date,
	active: boolean,
): MobileLibraryController {
	const [search, setSearch] = useState('');
	const [count, setCount] = useState(0);
	const [batch, setBatch] = useState<MobileLibraryBatch | null>(null);
	const {controls,rows:result}=useViewQuery('mobile',active?tasks:empty);
	const mode = useListMode('mobile');
	const {expression,changeFilter,tags}=controls;
	// Compact shortcuts edit the same root nodes as the full editor. Never pre-filter an OR group.
	const shortcut=(field:'status'|'tags'|'priority')=>{
		const index=expression.children.findIndex(item=>!('join' in item) && !item.not && item.field===field &&
			(field==='status'?statusOperator(item.operator):item.operator==='equals'));
		const current=expression.children[index] as TaskQueryCondition|undefined;
		function change(next?:TaskQueryCondition) {
			if (index<0 && next && nodeCount(expression)>=maxNodes) return;
			const children=expression.children.slice();
			if(index>=0) children.splice(index,1);
			if(next) children.splice(index<0?children.length:index,0,next);
			changeFilter({...expression,children});
		}
		return {current,change};
	};
	const quick=shortcut('status');
	const status=quick.current?.operator??'all';
	const setStatus=(value:LibraryStatus)=>quick.change(value==='all'?undefined:{field:'status',operator:value});
	const priorityRule=shortcut('priority'),tagRule=shortcut('tags');
	const priority=priorityRule.current?.value??'',tag=tagRule.current?.value??'';
	const setPriority=(value:string)=>priorityRule.change(value?{field:'priority',operator:'equals',value}:undefined);
	const setTag=(value:string)=>tagRule.change(value?{field:'tags',operator:'equals',value}:undefined);
	const resetFilters=controls.clearFilters;
	return {
		active,
		tasks,
		today,
		status:status as LibraryStatus,
		setStatus,
		search,
		setSearch,
		tag,
		setTag,
		priority,
		setPriority,
		controls,
		tags,
		result,
		count,
		setCount,
		resetFilters,
		treeEnabled: mode.enabled,
		flat: mode.flat,
		tree: mode.tree,
		toggleTree: mode.toggle,
		batch,
		setBatch,
	};
}

export function MobileLibrary({
	controller,
	compact = false,
}: {
	controller: MobileLibraryController;
	compact?: boolean;
}) {
	const [scheduled, setScheduled] = useState<Date | null>(null);
	useEffect(() => {
		if (!scheduled) return;
		const timer = window.setTimeout(() => setScheduled(null), 5500);
		return () => window.clearTimeout(timer);
	}, [scheduled]);
	if (!controller.active) return null;
	return (
		<>
			{scheduled && (
				<Button
					data-scheduled
					onClick={() => {
						useCalendarStore.setState({ currentDate: scheduled, viewType: 'day' });
						setScheduled(null);
					}}
				>
					{label('show')} · {dateId(scheduled)}
				</Button>
			)}
			<TreeList
				view="mobile"
				tasks={controller.tasks}
				filtered={controller.result}
				query={controller.search}
				className={mobile('scroll')}
				compact={compact}
				showControls={false}
				onCount={controller.setCount}
				onBatch={controller.setBatch}
				empty={<p>{controller.search.trim() ? label('noResults') : label('empty')}</p>}
				renderTask={(task, _index, row, meta) => (
					<MobileRow
						task={task}
						sortField={normalizeSortRules(controller.controls.rules.slice(0,1))[0]?.field}
						row={row}
						trailing={meta.trailing}
						compact={compact}
						query={controller.search}
						progress={row.stats}
						relationWarning={row.warning}
						searchHit={meta.searchHit}
						hiddenCount={row.hidden}
						onRevealHidden={meta.onRevealHidden}
						onScheduled={setScheduled}
					/>
				)}
			/>
		</>
	);
}

export function mobilePriorityName(priority: string) {
	return priorityName(priority);
}

export { priorities };
