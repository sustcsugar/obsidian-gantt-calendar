import { useState } from 'react';
import { formatDate } from '../../../../dateUtils/format';
import { Button, TextInput } from '../../../components/Controls';
import { DayPicker } from '../../../components/DateTimePicker';
import { Icon } from '../../../components/Icon';
import { MobileChoice, type Choice } from '../../../mobile/MobileChoice';
import type { QueryControls } from './controller';
import { copy, conditionName, fieldOption, operand, opLabel, summarize, valueOptions } from './labels';
import {
	conditionIssue, emptyExpression, isDateField, maxDepth, maxNodes, multiOperator, nodeCount,
	numericField, operatorsFor, taskSortFields, unaryOperator, validBound,
	type TaskExpression, type TaskQueryCondition,
} from './preferences';

type Node = TaskExpression | TaskQueryCondition;
type Change<T> = (value:T)=>void;

export function Action({label,icon,action,onClick,disabled,pressed}:{
	label:string; icon:string; action:string; onClick:()=>void; disabled?:boolean; pressed?:boolean;
}) {
	return <Button data-query-action={action} aria-label={label} disabled={disabled}
		aria-pressed={pressed} onClick={onClick}><Icon icon={icon}/></Button>;
}

export function RowActions({index,length,move,remove,label}:{
	index:number;length:number;move:(offset:-1|1)=>void;remove:()=>void;label:string;
}) {
	return <span data-query-actions>
		<Action action="up" icon="chevron-up" label={copy('上移 ','Move up ')+label}
			disabled={index===0} onClick={()=>move(-1)}/>
		<Action action="down" icon="chevron-down" label={copy('下移 ','Move down ')+label}
			disabled={index===length-1} onClick={()=>move(1)}/>
		<Action action="remove" icon="x" label={copy('移除 ','Remove ')+label} onClick={remove}/>
	</span>;
}

export function rearrange<T>(rows:T[],index:number,offset:-1|1) {
	const next=rows.slice();
	next.splice(index+offset,0,...next.splice(index,1));
	return next;
}

function fieldChoice(value:string): TaskQueryCondition {
	if (value==='anchor') return {field:'anchor',operator:'today'};
	const field=taskSortFields.find(f=>f===value);
	return field ? {field,operator:operatorsFor(field)[0]} :
		{field:'metadata',key:value.slice('metadata:'.length),operator:'contains'};
}

function DateBound({value,change,label}:{value?:string;change:Change<string|undefined>;label:string}) {
	const day=value?.slice(0,10);
	const time=value?.slice(11);
	return <span data-query-bound>
		<DayPicker label={label} value={day && validBound(day)?new Date(day+'T00:00'):null}
			onPick={date=>change(formatDate(date)+(time?'T'+time:''))}/>
		{day && <>
			{time && <TextInput type="time" aria-label={label+' · '+copy('时间','Time')} value={time}
				onChange={e=>change(e.currentTarget.value?day+'T'+e.currentTarget.value:day)}/>}
			<Action action="time" icon="clock" pressed={!!time} label={label+' · '+copy('精确到分钟','Include time')}
				onClick={()=>change(time?day:day+'T00:00')}/>
			<Action action="clearDate" icon="x" label={copy('清除','Clear ')+label} onClick={()=>change(undefined)}/>
		</>}
	</span>;
}

function ValueMenu({query,rule,options,change}:{
	query:QueryControls; rule:TaskQueryCondition; options:Choice[]; change:Change<TaskQueryCondition>;
}) {
	const [find,search]=useState('');
	const multi=multiOperator(rule.operator);
	const selected=multi ? rule.values ?? [] : rule.value ? [rule.value] : [];
	const picked=new Set(selected);
	const choices=new Map(options.map(o=>[o.value,o]));
	for (const value of selected) if (!choices.has(value)) choices.set(value,{value,label:operand(query,rule.field,value)});
	const label=copy('选择值','Choose value');
	const first=choices.get(selected[0])?.label;
	const matches=Array.from(choices.values()).filter(o=>!find || o.label.toLowerCase().includes(find.toLowerCase()));
	const results=matches.slice(0,100);
	for (const value of selected) if (!results.some(o=>o.value===value)) results.push(choices.get(value)!);
	return <span data-query-values>
		{choices.size>100 && <TextInput type="search" value={find} aria-label={copy('查找选项','Find option')}
			placeholder={copy('查找选项','Find option')} onChange={e=>search(e.currentTarget.value)}/>}
		{!choices.size ? <small>{copy('没有可选值','No available values')}</small> :
		<MobileChoice compact kind="query-value" label={label} value={multi?undefined:rule.value}
			triggerLabel={first ? first+(selected.length>1?' +'+(selected.length-1):'') : label}
			options={results.map(o=>multi && picked.has(o.value)?{...o,icon:'check',hint:copy('已选','Selected')}:o)}
			onSelect={value=>{
				search('');
				if (!multi) return change({...rule,value});
				change({...rule,values:picked.has(value)?selected.filter(v=>v!==value):[...selected,value]});
			}}/>}
	</span>;
}

function Operand({query,rule,change}:{
	query:QueryControls; rule:TaskQueryCondition; change:Change<TaskQueryCondition>;
}) {
	const {field,operator}=rule;
	if (unaryOperator(operator)) return null;
	const options=(field==='tags' && !multiOperator(operator)) || operator==='contains' ? undefined : valueOptions(query,field);
	if (options?.length || multiOperator(operator)) return <ValueMenu {...{query,rule,change}} options={options??[]}/>;
	const bound=(side:'value'|'end')=>{
		const label=side==='end'?copy('至','Through'):operator==='range'?copy('从','From'):conditionName(rule);
		const update=(value?:string)=>change({...rule,[side]:value});
		if (isDateField(field)) return <DateBound label={label} value={rule[side]} change={update}/>;
		return <TextInput type={numericField(field)?'number':'text'} aria-label={label}
			placeholder={field==='progress'?'0–100':operator==='range'?label:copy('输入值','Enter a value')}
			value={rule[side]??''} onChange={e=>update(e.currentTarget.value)}/>;
	};
	return <span data-query-operands>{bound('value')}{operator==='range' && <><span>–</span>{bound('end')}</>}</span>;
}

function Condition({query,rule,change,fields}:{
	query:QueryControls;rule:TaskQueryCondition;change:Change<TaskQueryCondition>;fields:Choice[];
}) {
	const {field,operator}=rule;
	const operators=operatorsFor(field);
	const issue=conditionIssue(rule);
	const value=field==='metadata'?'metadata:'+rule.key:field;
	return <div data-query-condition={field}>
		<MobileChoice compact kind="query-field" label={copy('属性','Property')} value={value}
			triggerLabel={conditionName(rule)} options={fields} onSelect={v=>{
				if (v===value) return;
				const next=fieldChoice(v);
				change({...next,not:rule.not,...(isDateField(field)&&isDateField(next.field)?{operator,value:rule.value,end:rule.end}:{})});
			}}/>
		<MobileChoice compact kind="query-operator" label={copy('运算符','Operator')} value={operator}
			options={operators.map(value=>({value,label:opLabel(field,value)}))}
			onSelect={v=>{
				const next=operators.find(o=>o===v);
				if (next && next!==operator) change({field,key:rule.key,not:rule.not,operator:next,
					values:multiOperator(next)?rule.values:undefined});
			}}/>
		<Operand {...{query,rule,change}}/>
		{issue && <small role="alert">{issue==='range'?copy('起点不能晚于终点','End precedes start'):
			issue==='missing'?copy('待填写，暂未应用','Enter a value to apply'):
			issue==='date'?copy('日期或时间无效','Invalid date or time'):
			field==='progress'?copy('进度应为 0–100','Use 0–100'):copy('请输入正整数','Use a positive integer')}</small>}
	</div>;
}

interface GroupProps {
	query:QueryControls;
	group:TaskExpression;
	change:Change<TaskExpression>;
	fields:Choice[];
	depth:number;
	full:boolean;
}

function Group({group,change,query,fields,depth,full}:GroupProps) {
	const {children,join}=group;
	const replace=(index:number,next?:Node)=>change({...group,children:next
		? children.map((v,i)=>i===index?next:v) : children.filter((_,i)=>i!==index)});
	const add=(item:Node)=>change({...group,children:[...children,item]});
	return <div data-query-expression={depth} role="group" aria-label={copy('条件组','Condition group')+' '+depth}>
		<div data-query-line>
			{(['and','or'] as const).map(op=><Button key={op} data-query-join={op} aria-pressed={join===op}
				onClick={()=>change({...group,join:op})}>{op==='and'?copy('且','AND'):copy('或','OR')}</Button>)}
			<Button data-query-not="group" aria-pressed={!!group.not}
				onClick={()=>change({...group,not:!group.not})}>{copy('非','NOT')}</Button>
		</div>
		{children.map((item,index)=>{
			const nested='join' in item;
			const label=nested?copy('条件组','Group'):conditionName(item);
			return <div key={index} data-query-node={nested?'group':'rule'}>
				{nested?<Group query={query} group={item} fields={fields} depth={depth+1} full={full}
					change={next=>replace(index,next)}/>:
					<Condition query={query} rule={item} fields={fields} change={next=>replace(index,next)}/>}
				<div data-query-node-actions>
					{!nested && <Button data-query-not="rule" tooltip={copy('取反','Negate')} aria-pressed={!!item.not}
						onClick={()=>replace(index,{...item,not:!item.not})}>{copy('非','NOT')}</Button>}
					<RowActions index={index} length={children.length} label={label}
						move={offset=>change({...group,children:rearrange(children,index,offset)})} remove={()=>replace(index)}/>
				</div>
			</div>;
		})}
		<div data-query-line>
			{!full && <MobileChoice compact kind="query-filter" label={copy('添加条件','Add condition')}
				options={fields} onSelect={value=>add(fieldChoice(value))}/>}
			{!full && depth<maxDepth && <Button data-query-action="addGroup" onClick={()=>add(emptyExpression())}>
				<Icon icon="list-plus"/>{copy('添加条件组','Add group')}
			</Button>}
			{full && <small>{copy('已达条件数量上限','Condition limit reached')}</small>}
		</div>
	</div>;
}

export function ExpressionEditor({query,group,change}:Pick<GroupProps,'query'|'group'|'change'>) {
	const fields:Choice[]=[
		...taskSortFields.map(fieldOption),
		{value:'anchor',label:copy('排期日期','Planned date'),icon:'calendar'},
		...query.metadata.map(key=>({value:'metadata:'+key,label:copy('属性 · ','Property · ')+key,icon:'braces'})),
	];
	const summary=summarize(query,group);
	return <>
		<Group {...{query,group,change,fields}} depth={1} full={nodeCount(group)>=maxNodes}/>
		<div data-query-preview aria-live="polite">
			<strong>{copy('表达式','Expression')}</strong>
			<span>{summary.text}</span>
			{!summary.active && <small>{copy('空组和未填完的条件不参与计算','Empty groups and incomplete rules are ignored')}</small>}
		</div>
	</>;
}
