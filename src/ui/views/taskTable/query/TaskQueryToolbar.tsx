import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, TextInput } from '../../../components/Controls';
import { Icon } from '../../../components/Icon';
import { sortOptions } from './labels';
import { MobileChoice } from '../../../mobile/MobileChoice';
import type { Panel, QueryControls } from './controller';
import { copy, direction, fieldLabel, fieldOption, operatorLabel, summarize } from './labels';
import {
	emptyExpression, isDateField, maxNodes, nodeCount, taskGroupFields, taskSortFields,
	type TaskExpression, type TaskSortField, type TaskSortRule,
} from './preferences';
import { Action, ExpressionEditor, rearrange, RowActions } from './ExpressionEditor';
import { useQueryPopup } from './useQueryPopup';

interface Props {
	query: QueryControls;
	visibleFields?: readonly string[];
	sortable?:boolean;
	table?:boolean;
	compact?:boolean;
	rows?:ReactNode;
	full?:boolean;
}

const booleanName=()=>copy('条件排序','Conditional sort');
const sortName=(rule:TaskSortRule)=>rule.field==='expression'?booleanName():fieldLabel(rule.field);
const orderName=(rule:TaskSortRule)=>rule.field==='expression'
	? rule.order==='asc'?copy('匹配优先','Matches first'):copy('不匹配优先','Non-matches first')
	: direction(rule.order);

export function SortPanel({query,visibleFields,rows,full}:Props) {
	const {rules,preferences,setRules}=query;
	const fields:TaskSortField[]=[...taskSortFields,...query.metadata.map(key=>'meta:'+key as `meta:${string}`)];
	const unused=fields.filter(field=>!rules.some(r=>r.field===field));
	const replace=(index:number,rule:TaskSortRule)=>setRules(rules.map((item,i)=>index===i?rule:item));
	const append=(expression:TaskExpression)=>setRules([...rules,{field:'expression',order:'asc',expression}]);
	const empty=preferences.emptyLast?'last':preferences.emptyFirst?'first':'auto';
	return <>
		{rows ?? rules.map((rule,index)=>{
			const {field,order}=rule;
			const label=sortName(rule);
			return <div data-query-rule={field} key={index}>
				<div data-query-line>
					<small data-query-position>{index+1}</small>
					{field==='expression'?<strong>{label}</strong>:<>
						<MobileChoice compact kind="query-sort-field" label={copy('排序属性','Sort property')} value={field}
							options={sortOptions([field,...unused])} onSelect={value=>{
								const next=unused.find(option=>option===value);
								if(next) replace(index,{field:next,order});
							}}/>
						{visibleFields && !visibleFields.includes(field) && <small>{copy('已隐藏','Hidden')}</small>}
					</>}
					<Button data-query-action="reverse" onClick={()=>replace(index,{...rule,order:order==='asc'?'desc':'asc'})}
						aria-label={label+' · '+orderName(rule)+' · '+copy('反转方向','Reverse direction')}>
						<Icon icon={order==='asc'?'arrow-up':'arrow-down'}/>{orderName(rule)}
					</Button>
					<RowActions label={label} index={index} length={rules.length} move={offset=>setRules(rearrange(rules,index,offset))}
						remove={()=>setRules(rules.filter((_,i)=>i!==index))}/>
				</div>
				{rule.field==='expression' && <ExpressionEditor query={query} group={rule.expression}
					change={expression=>replace(index,{...rule,expression})}/>}
			</div>;
		})}
		<div data-query-line>
			{!rows && !!unused.length && <MobileChoice compact kind="query-sort" label={copy('添加排序','Add sort')}
				options={sortOptions(unused)} onSelect={value=>{
					const field=unused.find(option=>option===value);
					if (field) query.clickSort(field,true);
				}}/>}
			<Button disabled={full} data-query-action="boolean" onClick={()=>append(emptyExpression())}>
				<Icon icon="list-filter-plus"/>{copy('添加条件排序','Add conditional sort')}
			</Button>
			{!!summarize(query,query.expression).active && <Button disabled={full} data-query-action="use-filter" onClick={()=>append(query.expression)}>
				<Icon icon="copy"/>{copy('复制筛选条件','Copy filter conditions')}
			</Button>}
		</div>
		<div data-query-line>
			<small>{copy('空值','Empty values')}</small>
			{(['auto','first','last'] as const).map(policy=><Button key={policy}
				data-query-action={policy==='last'?'emptyLast':policy==='first'?'emptyFirst':'emptyAuto'}
				aria-pressed={empty===policy} onClick={()=>query.update({emptyLast:policy==='last',emptyFirst:policy==='first'})}>
				{policy==='auto'?copy('随方向','Automatic'):policy==='first'?copy('始终置顶','First'):copy('始终置底','Last')}
			</Button>)}
		</div>
		<small>{copy('条件排序只调整顺序。结果相同时，依次比较后面的规则。','Conditional sorts keep all rows. Later rules break ties.')}</small>
	</>;
}

export function Filters({query}:Props) {
	const {expression,changeFilter}=query;
	const quick=['today','week','month','overdue'] as const;
	const index=expression.children.findIndex(n=>!('join' in n) && !n.not && isDateField(n.field) &&
		quick.some(op=>n.operator===op));
	const current=expression.children[index];
	return <>
		<div data-query-line>
			<small>{copy('快捷日期','Quick dates')}</small>
			<Button data-query-quick="all" aria-pressed={index<0} disabled={index<0}
				onClick={()=>changeFilter({...expression,children:expression.children.filter((_,i)=>i!==index)})}>
				{copy('不限','Any time')}
			</Button>
			{quick.map(operator=><Button key={operator} data-query-quick={operator}
				aria-pressed={!!current && !('join' in current) && current.operator===operator}
				disabled={index<0 && nodeCount(expression)>=maxNodes} onClick={()=>{
					if (current && !('join' in current)) {
						changeFilter({...expression,children:expression.children.map((n,i)=>i===index?{...current,operator}:n)});
					} else changeFilter({...expression,children:[...expression.children,{field:'dueDate',operator}]});
				}}>{operatorLabel(operator)}</Button>)}
		</div>
		<ExpressionEditor query={query} group={expression} change={changeFilter}/>
	</>;
}

function panelName(kind:NonNullable<Panel>) {
	return kind==='filters'?copy('筛选','Filters'):kind==='search'?copy('搜索任务','Search tasks'):copy('排序','Sort');
}

function Popup({query,visibleFields,trigger,kind,table}:Props & {trigger:HTMLButtonElement;kind:NonNullable<Panel>}) {
	const {setPanel,search,setSearch}=query;
	function close(restore:boolean) {
		setPanel(null);
		if (restore) {
			if (kind==='search') setSearch('');
			trigger.focus({preventScroll:true});
		}
	}
	const {ref,position}=useQueryPopup(trigger,close);
	const title=panelName(kind);
	return createPortal(<div data-query-panel={kind} ref={ref} tabIndex={-1} style={position} role="dialog" aria-label={title}>
		{kind==='search'?<div data-query-input>
			<Icon icon="search"/>
			<TextInput data-query-search type="search" value={search} aria-label={title}
				placeholder={copy('任务、标签、路径、项目或属性','Tasks, tags, paths, projects or properties')}
				onChange={e=>setSearch(e.currentTarget.value)}/>
			<small role="status">{query.count}</small>
			<Action action="clearSearch" label={copy('清除搜索','Clear search')} icon="x" onClick={()=>close(true)}/>
		</div>:<>
			<div data-query-caption>
				<Icon icon={kind==='filters'?'filter':'arrow-down-up'}/>
				<strong>{title}</strong>
				<small role="status">{copy('匹配 ','Matches ')}{query.count}</small>
				<Action action="close" icon="x" label={copy('关闭','Close')} onClick={()=>close(true)}/>
			</div>
			<div data-query-content>
				{kind==='filters'?<Filters query={query}/>:<SortPanel query={query} visibleFields={visibleFields}/>}
			</div>
			<div data-query-footer>
				{kind==='filters'?<Button data-query-action="clearFilters" onClick={query.clearFilters}>
					{table?copy('清除搜索与条件','Clear search and filters'):copy('清除条件','Clear filters')}
				</Button>:<>
					<Button data-query-action="clearSort" disabled={!query.rules.length} onClick={()=>query.setRules([])}>
						{copy('清除排序','Clear sort')}
					</Button>
					<Button data-query-action="defaultSort" onClick={query.resetSort}>{copy('恢复默认排序','Restore default sort')}</Button>
				</>}
				<Button intent="primary" data-query-action="done" onClick={()=>close(true)}>{copy('完成','Done')}</Button>
			</div>
		</>}
	</div>,trigger.ownerDocument.body);
}

function Toggle({query,kind,visibleFields,table,compact}: Props & {kind:NonNullable<Panel>}) {
	const [trigger,setTrigger]=useState<HTMLButtonElement|null>(null);
	const {panel,setPanel,rules,expression,search}=query;
	const expanded=panel===kind;
	const filters=kind==='filters'?summarize(query,expression):undefined;
	const count=kind==='sort'?rules.length:filters?.active??0;
	const active=kind==='search'?!!search:count>0;
	const missing=kind==='sort' && visibleFields ? rules.filter(r=>r.field!=='expression'&&!visibleFields.includes(r.field)):[];
	const summary=kind==='sort'?rules.map((r,i)=>(i+1)+' '+sortName(r)+' · '+orderName(r)).join(', '):
		kind==='search'?search:count?filters?.text:'';
	const title=[panelName(kind),summary].filter(Boolean).join(' · ');
	return <>
		<Button ref={setTrigger} data-query-panel-toggle={kind} aria-expanded={expanded} aria-haspopup="dialog"
			data-title-action={compact?(kind==='filters'?'filter':kind):undefined}
			aria-pressed={active} data-active={active} aria-label={compact?panelName(kind):title} tooltip={compact?panelName(kind):title} onClick={()=>setPanel(expanded?null:kind)}>
			<Icon icon={kind==='search'?'search':kind==='sort'?'arrow-down-up':'filter'}/>
			{!compact && kind!=='search' && <span data-query-button-label>{panelName(kind)}</span>}
			{!compact && count>0 && <small>{count}</small>}
			{!!filters?.issues && <Icon icon="alert-circle"/>}
			{missing.length>0 && <span data-query-hidden-sort={missing[0].field}><Icon icon="eye-off"/></span>}
			{kind==='search' && active && <span data-query-term>{search}</span>}
		</Button>
		{!compact && expanded && trigger && <Popup {...{query,visibleFields,kind,trigger,table}}/>}
	</>;
}

export function TaskQueryToolbar(props:Props) {
	return <QueryToolbar {...props} table/>;
}

export function QueryToolbar(props:Props) {
	const {query}=props;
	return <div data-task-query>
		{props.table && <Toggle {...props} kind="search"/>}
		<Toggle {...props} kind="filters"/>
		{props.sortable!==false && <Toggle {...props} kind="sort"/>}
		{props.table && <MobileChoice compact kind="query-group" label={copy('分组','Group by')} value={query.preferences.groupBy}
			options={taskGroupFields.map(field=>field==='none'
				? {value:field,label:copy('不分组','No grouping'),icon:'group'} : fieldOption(field))}
			onSelect={value=>query.update({groupBy:taskGroupFields.find(field=>field===value)??'none'})}/>}
	</div>;
}
