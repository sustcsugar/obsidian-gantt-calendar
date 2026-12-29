import { formatDate } from '../../../../dateUtils/format';
import { Button, TextInput } from '../../../components/Controls';
import { DayPicker } from '../../../components/DateTimePicker';
import { Icon } from '../../../components/Icon';
import { MobileChoice } from '../../../mobile/MobileChoice';
import type { TaskQueryController } from './controller';
import { copy, direction, fieldLabel, fieldOption, operatorLabel, valueOptions } from './labels';
import {
	operatorsFor, taskGroupFields, taskSortFields, type TaskQueryCondition,
} from './preferences';

interface Props {
	query: TaskQueryController;
	/** Column ids, including pinned columns. Hidden sort keys remain editable. */
	visibleFields?: readonly string[];
}

function Action({ label, icon, action, onClick, disabled }: {
	label: string; icon: string; action: string; onClick: () => void; disabled?: boolean;
}) {
	return <Button data-query-action={action} title={label} aria-label={label} disabled={disabled} onClick={onClick}>
		<Icon icon={icon} />
	</Button>;
}

function SortPanel({ query, visibleFields }: Props) {
	const { rules, preferences } = query;
	const unused = [...taskSortFields,...query.metadata.map(key=>'meta:'+key as `meta:${string}`)]
		.filter(field => !rules.some(rule => rule.field === field));
	return <div data-query-panel="sort">
		{rules.map(({ field, order }, index) => {
			const name = fieldLabel(field);
			return <div data-query-rule={field} key={field}>
				<small>{index + 1}</small>
				<strong>{name}</strong>
				{visibleFields && !visibleFields.includes(field) && <small>{copy('已隐藏', 'Hidden')}</small>}
				<Button data-query-action="reverse" onClick={() => query.clickSort(field, true)}
					aria-label={name + ' · ' + direction(order) + ' · ' + copy('反转方向', 'Reverse direction')}>
					<Icon icon={order === 'asc' ? 'arrow-up' : 'arrow-down'} />{direction(order)}
				</Button>
				<Action action="up" icon="chevron-up" label={copy('上移 ', 'Move up ') + name}
					disabled={!index} onClick={() => query.moveSort(field, -1)} />
				<Action action="down" icon="chevron-down" label={copy('下移 ', 'Move down ') + name}
					disabled={index === rules.length - 1} onClick={() => query.moveSort(field, 1)} />
				<Action action="remove" icon="trash-2" label={copy('移除 ', 'Remove ') + name}
					onClick={() => query.removeSort(field)} />
			</div>;
		})}
		<div data-query-line>
			{!!unused.length && <MobileChoice compact kind="query-sort" label={copy('添加排序', 'Add sort')}
				options={unused.map(fieldOption)} onSelect={value => {
					const field = unused.find(option => option === value);
					if (field) query.clickSort(field, true);
				}} />}
			<Button data-query-action="emptyLast" aria-pressed={preferences.emptyLast}
				onClick={() => query.update({ emptyLast: !preferences.emptyLast })}>
				<Icon icon={preferences.emptyLast ? 'check-square' : 'square'} />{copy('空值始终置底', 'Empty values last')}
			</Button>
			<Button data-query-action="clearSort" disabled={!rules.length} onClick={() => query.setRules([])}>
				{copy('清除排序', 'Clear sort')}
			</Button>
			<Button data-query-action="defaultSort" onClick={query.resetSort}>
				{copy('恢复默认排序', 'Restore default sort')}
			</Button>
		</div>
	</div>;
}

function Condition({ query, rule, index }: { query: TaskQueryController; rule: TaskQueryCondition; index: number }) {
	const { field, operator, value, end } = rule;
	const label = field === 'metadata' ? rule.key : fieldLabel(field);
	const operators = operatorsFor(field);
	const change = (next: TaskQueryCondition) => query.editCondition(index, next);
	const choices = valueOptions(query, field);
	if (choices && value && !choices.some(option => option.value === value)) choices.push({ value, label: value });
	const picker = (side: 'value' | 'end', name: string) => {
		const date = rule[side];
		return <div data-query-bound>
			<DayPicker label={name} value={date ? new Date(date + 'T00:00:00') : null}
				onPick={next => change({ ...rule, [side]: formatDate(next) })} />
			{date && <Action action="clearDate" icon="x" label={copy('清除', 'Clear ') + name}
				onClick={() => change({ ...rule, [side]: undefined })} />}
		</div>;
	};
	return <div data-query-condition={field}>
		<strong>{label}</strong>
		<MobileChoice compact kind="query-operator" label={copy('匹配方式', 'Operator')} value={operator}
			options={operators.map(value => ({ value, label: operatorLabel(value) }))}
			onSelect={v => {
				const next = operators.find(op => op === v);
				if (next && next !== operator) change({ field, key: rule.key, operator: next });
			}} />
		{operator === 'range' ? <>
			{picker('value', copy('从', 'From'))}
			{picker('end', copy('至', 'Through'))}
			{value && end && end < value && <small role="alert">{copy('结束日期早于开始日期', 'End precedes start')}</small>}
		</> : operator !== 'empty' && operator !== 'notEmpty' && (
			choices ? <MobileChoice compact kind="query-value" label={copy('选择值', 'Choose value')}
				value={value} options={choices} onSelect={value => change({ ...rule, value })} /> :
				<TextInput type={field === 'progress' ? 'number' : 'text'} aria-label={label}
					placeholder={field === 'progress' ? '0–100' : copy('输入值', 'Enter a value')}
					value={value ?? ''} onChange={e => change({ ...rule, value: e.currentTarget.value })} />
		)}
		<Action action="remove" icon="trash-2" label={copy('移除条件 ', 'Remove condition ') + label}
			onClick={() => query.editCondition(index)} />
	</div>;
}

function FilterPanel({ query }: Props) {
	const { preferences, metadata } = query;
	const options = [
		...taskSortFields.map(fieldOption),
		...metadata.map(key => ({ value: 'metadata:' + key, label: copy('属性 · ', 'Property · ') + key, icon: 'braces' })),
	];
	return <div data-query-panel="filters">
		{preferences.conditions.map((rule, index) =>
			<Condition key={index} index={index} query={query} rule={rule} />)}
		<div data-query-line>
			<MobileChoice compact kind="query-filter" label={copy('添加条件', 'Add condition')} options={options}
				onSelect={value => {
					const field = taskSortFields.find(field => field === value);
					if (field) query.addCondition(field);
					else query.addCondition('metadata', value.slice('metadata:'.length));
				}} />
			<small>{copy('同时满足所有条件', 'Match all conditions')}</small>
			<Button data-query-action="clearFilters" onClick={query.clearFilters}>
				{copy('清除搜索与条件', 'Clear search and conditions')}
			</Button>
		</div>
	</div>;
}

export function TaskQueryToolbar({ query, visibleFields }: Props) {
	const { panel, preferences, search, rules, setPanel, setSearch } = query;
	const searchLabel = copy('搜索任务、标签、路径、项目或属性值', 'Search tasks, tags, paths, projects or values');
	const sortNames = rules.map(({ field, order }) => fieldLabel(field) + ' · ' + direction(order)).join(', ');
	return <div data-task-query onKeyDown={e => {
		if (e.key === 'Escape' && panel && !e.defaultPrevented) { e.stopPropagation(); setPanel(null); }
	}}>
		<div data-query-line>
			<span data-query-input>
				<Icon icon="search" />
				<TextInput data-query-search type="search" value={search} aria-label={searchLabel}
					placeholder={copy('搜索任务', 'Search tasks')} onChange={e => setSearch(e.currentTarget.value)} />
				{search && <Action action="clearSearch" icon="x" label={copy('清除搜索', 'Clear search')}
					onClick={() => setSearch('')} />}
			</span>
			<Button data-query-panel-toggle="filters" aria-expanded={panel === 'filters'}
				onClick={() => setPanel(panel === 'filters' ? null : 'filters')}>
				<Icon icon="filter" />{copy('筛选', 'Filters')} {preferences.conditions.length || ''}
			</Button>
			<Button data-query-panel-toggle="sort" aria-expanded={panel === 'sort'} title={sortNames}
				onClick={() => setPanel(panel === 'sort' ? null : 'sort')}>
				<Icon icon="arrow-up-down" />{copy('排序', 'Sort')} {rules.length || ''}
			</Button>
			{visibleFields && panel !== 'sort' && rules.map(({ field, order }, index) => !visibleFields.includes(field) &&
				<Button key={field} data-query-hidden-sort={field} onClick={() => setPanel('sort')}
					aria-label={[copy('隐藏列排序', 'Hidden sort key'), index + 1, fieldLabel(field), direction(order)].join(' · ')}>
					<Icon icon="eye-off" />{fieldLabel(field)}<Icon icon={order === 'asc' ? 'arrow-up' : 'arrow-down'} />{index + 1}
				</Button>)}
			<MobileChoice compact kind="query-group" label={copy('分组', 'Group by')} value={preferences.groupBy}
				options={taskGroupFields.map(field => field === 'none'
					? { value: field, label: copy('不分组', 'No grouping'), icon: 'list' } : fieldOption(field))}
				onSelect={value => query.update({ groupBy: taskGroupFields.find(field => field === value) ?? 'none' })} />
			<small role="status">{copy('匹配 ', 'Matches ')}{query.count}</small>
		</div>
		{panel === 'sort' && <SortPanel query={query} visibleFields={visibleFields} />}
		{panel === 'filters' && <FilterPanel query={query} />}
	</div>;
}
