import type { DOMAttributes, ReactNode } from 'react';
import { Button } from '../../../components/Controls';
import type { DropdownMenuSection } from '../../../components/DropdownMenu';
import { Icon } from '../../../components/Icon';
import type { TaskQueryController } from './controller';
import { copy, direction, fieldLabel, groupLabel } from './labels';
import { isMetadataField, taskGroupFields, type TaskSortField } from './preferences';
import type { TaskQueryGroup } from './projection';

interface HeaderProps {
	query: TaskQueryController;
	field: TaskSortField;
	children?: ReactNode;
	gestures?: DOMAttributes<HTMLButtonElement>;
	suppressClick?: () => boolean;
}

export function TaskSortHeader({ query, field, children, gestures, suppressClick }: HeaderProps) {
	const index = query.rules.findIndex(rule => rule.field === field);
	const order = query.rules[index]?.order;
	const hint = copy('单击排序，按住 Shift 添加或反转排序条件', 'Click to sort. Shift-click to add or reverse a rule.');
	const label = [fieldLabel(field), order && direction(order), order && String(index + 1), hint].filter(Boolean).join(' · ');
	return <Button {...gestures} data-sort data-query-header={field} data-active={!!order} title={label} aria-label={label}
		onClick={event => {
			event.stopPropagation();
			if (!event.detail || !suppressClick?.()) query.clickSort(field, event.shiftKey);
		}}>
		<span>{children ?? fieldLabel(field)}</span>
		{order && <span aria-hidden="true" data-query-rank>
			<Icon icon={order === 'asc' ? 'arrow-up' : 'arrow-down'} />{query.rules.length > 1 && index + 1}
		</span>}
	</Button>;
}

/** Merge with the host column's DropdownMenu sections (hide, freeze, width, …). */
export function taskColumnActions(query: TaskQueryController, field: TaskSortField): DropdownMenuSection[] {
	const index = query.rules.findIndex(rule => rule.field === field);
	const group = taskGroupFields.find(option => option === field);
	const active = group && query.preferences.groupBy === group;
	const actions: DropdownMenuSection = { items: [
		{ key: 'sort-asc', icon: 'arrow-up', title: direction('asc'), onClick: () => query.setRules([{ field, order: 'asc' }]) },
		{ key: 'sort-desc', icon: 'arrow-down', title: direction('desc'), onClick: () => query.setRules([{ field, order: 'desc' }]) },
		{ key: 'sort-add', icon: index < 0 ? 'plus' : 'arrow-up-down',
			title: index < 0 ? copy('追加排序条件', 'Add sort rule') : copy('反转排序方向', 'Reverse direction'),
			onClick: () => query.clickSort(field, true) },
	] };
	if (index >= 0) actions.items.push({
		key: 'sort-remove', icon: 'x', title: copy('移除此排序条件', 'Remove sort rule'), onClick: () => query.removeSort(field),
	});
	const filters: DropdownMenuSection = { items: [
		{ key: 'filter', icon: 'filter', title: copy('按此列筛选', 'Filter by this column'),
			onClick: () => isMetadataField(field) ? query.addCondition('metadata',field.slice(5)) : query.addCondition(field) },
	] };
	if (group) filters.items.push({
		key: 'group', icon: 'group', title: active ? copy('取消分组', 'Ungroup') : copy('按此列分组', 'Group by this column'),
		onClick: () => query.update({ groupBy: active ? 'none' : group }),
	});
	return [actions, filters];
}

export function TaskGroupHeading({ query, group }: { query: TaskQueryController; group: TaskQueryGroup }) {
	return <Button data-query-group={group.field} aria-expanded={!group.collapsed} onClick={() => query.toggleGroup(group.key)}>
		<Icon icon={group.collapsed ? 'chevron-right' : 'chevron-down'} />
		<span>{groupLabel(query, group)}</span>
		<small>{group.count}</small>
	</Button>;
}
