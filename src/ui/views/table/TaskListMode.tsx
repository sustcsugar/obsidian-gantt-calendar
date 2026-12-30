import { useMemo, useState } from 'react';
import { Button } from '../../components/Controls';
import { DropdownMenu, type DropdownMenuSection } from '../../components/DropdownMenu';
import { Icon } from '../../components/Icon';
import type { TaskQueryController } from '../taskTable/query';
import { copy } from './layout';

interface Props {
	query: TaskQueryController;
	change: (flat: boolean, collapsed?: Set<string>) => void;
}

export function TaskListMode({query, change}: Props) {
	const {flat, treeLevels, preferences} = query;
	const grouped = preferences.groupBy !== 'none';
	const [open, setOpen] = useState(false);
	const levels = useMemo(() => open && !grouped ? treeLevels() : null, [open, grouped, treeLevels]);
	const label = copy('列表模式', 'List mode');
	const flatLabel = copy('平铺', 'Flat');
	const treeLabel = copy('层级展开', 'Hierarchical');
	const current = flat ? flatLabel : treeLabel;
	const title = label + ' · ' + (grouped
		? copy('分组时临时平铺，取消分组后可切换', 'Grouping uses a flat list. Ungroup to switch modes.')
		: current);
	const sections: DropdownMenuSection[] = [
		{items: [
			{key:'list-flat', icon:'list', title:flatLabel, checked:flat, onClick:()=>change(true)},
			{key:'list-tree', icon:'list-tree', title:treeLabel, checked:!flat, onClick:()=>change(false)},
		]},
		{items: [
			{key:'list-expand', icon:'unfold-vertical', title:copy('全部展开','Expand all'), onClick:()=>change(false, new Set())},
			{key:'list-collapse', icon:'fold-vertical', title:copy('全部折叠','Collapse all'), onClick:()=>change(false, levels?.collapsedAt(1))},
		]},
	];
	if (levels?.maxDepth) sections.push({
		items: Array.from({length:levels.maxDepth}, (_, i) => ({
			key:'list-level-' + (i+1), icon:'list-tree',
			title:copy('展开至第 ' + (i+1) + ' 层', 'Expand to level ' + (i+1)),
			onClick:()=>change(false, levels.collapsedAt(i+1)),
		})),
	});
	return <DropdownMenu sections={sections} onOpen={()=>setOpen(true)} onClose={()=>setOpen(false)}>
		{trigger=><Button {...trigger} data-task-list-mode aria-haspopup="menu" disabled={grouped}
			tooltip={title} aria-label={grouped ? title : label} aria-description={grouped ? undefined : current}
			onKeyDown={event=>{
				if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
					event.preventDefault();
					event.currentTarget.click();
				}
			}}>
			<Icon icon={flat ? 'list' : 'list-tree'}/>
			<span>{label}</span>
			<Icon icon={grouped ? 'lock' : 'chevron-down'}/>
		</Button>}
	</DropdownMenu>;
}
