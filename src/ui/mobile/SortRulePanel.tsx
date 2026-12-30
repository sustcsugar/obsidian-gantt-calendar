import { Button } from '../components/Controls';
import { useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react';
import { choiceAlignment } from './useChoicePosition';
import { ChoiceMenu } from './MobileChoice';
import { i18n } from '../../i18n/i18n';
import type { SortOrder } from '../../types';
import { sortOptions, fieldLabel as sharedLabel, copy } from '../views/taskTable/query/labels';
import { ExpressionEditor } from '../views/taskTable/query/ExpressionEditor';
import type { QueryControls } from '../views/taskTable/query/controller';
import { taskSortFields, type TaskSortField, type TaskSortRule } from '../views/taskTable/query/preferences';
import { Icon } from '../components/Icon';
import { label, mobile } from './TaskRows';
import { defaultOrderForField, MAX_MOBILE_SORT_RULES, MOBILE_SORT_FIELDS } from './model';

const fieldLabel = (field: TaskSortRule['field']) => {
	switch (field) {
		case 'priority': return i18n.t('mobile.sortFields.priority');
		case 'description': return i18n.t('mobile.sortFields.description');
		case 'createdDate': return i18n.t('mobile.sortFields.createdDate');
		case 'startDate': return i18n.t('mobile.sortFields.startDate');
		case 'scheduledDate': return i18n.t('mobile.sortFields.scheduledDate');
		case 'dueDate': return i18n.t('mobile.sortFields.dueDate');
		case 'completionDate': return i18n.t('mobile.sortFields.completionDate');
		default: return field==='expression'?copy('条件排序','Conditional sort'):sharedLabel(field);
	}
};
const orderLabel = (order: SortOrder) => i18n.t(order === 'asc' ? 'mobile.sortAsc' : 'mobile.sortDesc');
const ruleLabel = (rule: TaskSortRule) =>
	i18n.t('mobile.sortRuleLabel', { field: fieldLabel(rule.field), order: orderLabel(rule.order) });

interface SortFieldMenuProps {
	value: TaskSortField;
	fields: TaskSortField[];
	used: ReadonlySet<TaskSortRule['field']>;
	trigger: HTMLElement;
	alignment: number;
	onSelect: (field: TaskSortField) => void;
	onClose: () => void;
}

function SortFieldMenu({ value, fields, used, trigger, alignment, onSelect, onClose }: SortFieldMenuProps) {
	return <ChoiceMenu kind="sort" label={i18n.t('mobile.sortFieldTitle')} value={value}
		trigger={trigger} alignment={alignment} className={mobile('sort-field-menu')} onClose={onClose}
		onSelect={field => onSelect(field as TaskSortField)}
		options={sortOptions(fields).map(option => ({
			...option, disabled: used.has(option.value as TaskSortField),
			hint: used.has(option.value as TaskSortField) ? i18n.t('mobile.sortUsed') : undefined,
		}))}/>;
}

// Keep the phone's drag handles, roving focus and live announcements inside the shared panel.
export function SortRulePanel({query}:{query:QueryControls}): JSX.Element {
	const {rules,setRules:onChange}=query;
	const fields=[...new Set<TaskSortField>([...MOBILE_SORT_FIELDS,...taskSortFields,
		...query.metadata.map(key=>'meta:'+key as `meta:${string}`)])];
	const [fieldMenu, setFieldMenu] = useState<{ index: number; trigger: HTMLElement; alignment: number } | null>(null);
	const [live, setLive] = useState('');
	const rowRefs = useRef<Array<HTMLDivElement | null>>([]);
	const [drag, setDrag] = useState<{
		from: number;
		to: number;
		handle: HTMLButtonElement;
		pointer?: { id: number; centers: number[] };
	} | null>(null);
	const pickup = (handle: HTMLButtonElement, index: number, pointerId?: number) => {
		if (drag) return;
		handle.focus({ preventScroll: true });
		// Freeze hit targets before previewing a different visual order.
		const centers = rules.map((_, i) => {
			const rect = rowRefs.current[i]!.getBoundingClientRect();
			return rect.top + rect.height / 2;
		});
		const pointer = pointerId === undefined ? undefined : { id: pointerId, centers };
		setDrag({ from: index, to: index, handle, pointer });
		setLive(i18n.t('mobile.sortPicked', { rule: ruleLabel(rules[index]) }));
	};
	const startPointer = (event: PointerEvent<HTMLButtonElement>, index: number) => {
		if (drag || !event.isPrimary || event.button !== 0) return;
		event.preventDefault();
		event.currentTarget.setPointerCapture(event.pointerId);
		pickup(event.currentTarget, index, event.pointerId);
	};
	const movePointer = (event: PointerEvent<HTMLButtonElement>) => {
		if (!drag?.pointer || drag.pointer.id !== event.pointerId) return;
		const { centers } = drag.pointer;
		const distance = (y: number) => Math.abs(event.clientY - y);
		move(centers.reduce((best, y, i) => distance(y) < distance(centers[best]) ? i : best, 0));
	};
	// Preview without moving the focused DOM node or writing transient preferences.
	const preview = rules.slice();
	if (drag) {
		preview.splice(drag.from, 1);
		preview.splice(drag.to, 0, rules[drag.from]);
	}
	const move = (to: number) => {
		if (!drag || to === drag.to || to < 0 || to >= rules.length) return;
		setDrag({ ...drag, to });
		setLive(i18n.t('mobile.sortMoved', { position: to + 1 }));
	};
	const finish = (commit: boolean) => {
		if (!drag) return;
		setDrag(null);
		if (commit && drag.from !== drag.to) {
			pendingFocus.current = drag.handle;
			onChange(preview);
		}
		setLive(commit ? i18n.t('mobile.sortDropped', { position: drag.to + 1 }) : i18n.t('mobile.sortCanceled'));
	};
	const handleKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
		const toggle = event.key === ' ' || event.key === 'Enter';
		if (!toggle && (!drag || !['ArrowUp', 'ArrowDown', 'Escape'].includes(event.key))) return;
		event.preventDefault();
		event.stopPropagation();
		if (toggle && event.repeat) return;
		if (!drag) {
			pickup(event.currentTarget, index);
		} else if (toggle || event.key === 'Escape') {
			finish(toggle);
		} else {
			move(drag.to + (event.key === 'ArrowUp' ? -1 : 1));
		}
	};
	const triggers = useRef<Array<HTMLButtonElement | null>>([]);
	const addRef = useRef<HTMLButtonElement | null>(null);
	const pendingFocus = useRef<number | 'add' | HTMLButtonElement | null>(null);
	useLayoutEffect(() => {
		const target = pendingFocus.current;
		if (target === null) return;
		pendingFocus.current = null;
		const button = typeof target === 'number' ? triggers.current[target] : target === 'add' ? addRef.current : target;
		button?.focus();
	}, [rules]);
	const canAdd =
		rules.length < MAX_MOBILE_SORT_RULES &&
		MOBILE_SORT_FIELDS.some((field) => !rules.some((rule) => rule.field === field));
	const add = () => {
		if (!canAdd) return;
		const field = MOBILE_SORT_FIELDS.find((candidate) => !rules.some((rule) => rule.field === candidate));
		if (!field) return;
		const rule: TaskSortRule = { field, order: defaultOrderForField(field) };
		pendingFocus.current = rules.length;
		onChange([...rules, rule]);
		setLive(i18n.t('mobile.sortRuleAdded', { rule: ruleLabel(rule) }));
	};
	const update = (index: number, next:TaskSortRule) => {
		onChange(rules.map((rule, i) => i===index?next:rule));
	};
	const toggleDirection = (index: number) => {
		const order: SortOrder = rules[index].order === 'asc' ? 'desc' : 'asc';
		update(index, { ...rules[index],order });
		setLive(i18n.t(order === 'asc' ? 'mobile.sortChangedToAsc' : 'mobile.sortChangedToDesc'));
	};
	const remove = (index: number) => {
		const rule = rules[index];
		pendingFocus.current = 'add';
		onChange(rules.filter((_, i) => i !== index));
		setFieldMenu(null);
		setLive(i18n.t('mobile.sortRuleDeleted', { rule: ruleLabel(rule) }));
	};
	const clear = () => {
		pendingFocus.current = 'add';
		onChange([]);
		setFieldMenu(null);
		setLive(i18n.t('mobile.sortCleared'));
	};
	return (
		<div className={mobile('sort-panel')} data-sort-panel>
			<div className={mobile('sort-head')}>
				<strong>{label('sort')}</strong>
				<Button type="button" className={mobile('sort-clear')} data-sort-clear disabled={!rules.length} onClick={clear}>
					{i18n.t('mobile.sortClear')}
				</Button>
			</div>
			<div className={mobile('sort-rules')} data-sort-rules>
				{rules.length === 0 ? (
					<div className={mobile('sort-empty')}>
						<Button
							ref={addRef}
							type="button"
							className={mobile('sort-empty-add')}
							data-sort-add
							aria-label={i18n.t('mobile.sortAdd')}
							onClick={add}
						>
							<Icon icon="plus" />
						</Button>
						<p className={mobile('sort-hint')}>{i18n.t('mobile.sortEmptyHint')}</p>
					</div>
				) : (
					<>
						{rules.map((rule, index) => (
							<div key={rule.field==='expression'?'expression'+index:rule.field} className={mobile('sort-rule')} data-sort-rule={index} data-query-rule={rule.field}
								ref={(el) => { rowRefs.current[index] = el; }}
								data-dragging={drag?.from === index || undefined}
								style={drag ? { order: preview.indexOf(rule) - rules.length } : undefined}>
								<Button
									type="button"
									className={mobile('sort-drag')}
									data-sort-drag
									onPointerDown={(event) => startPointer(event, index)}
									onPointerMove={movePointer}
									onPointerUp={(event) => { if (drag?.pointer?.id === event.pointerId) finish(true); }}
									onPointerCancel={(event) => { if (drag?.pointer?.id === event.pointerId) finish(false); }}
									onLostPointerCapture={(event) => { if (drag?.pointer?.id === event.pointerId) finish(false); }}
									onKeyDown={(event) => handleKey(event, index)}
									onBlur={() => { if (drag?.from === index) finish(false); }}
									aria-roledescription="sortable"
									aria-label={i18n.t('mobile.sortDrag', { rule: ruleLabel(rule) })}
								>
									<Icon icon="grip-vertical" />
								</Button>
								<Button
									ref={(el) => {
										triggers.current[index] = el;
									}}
									type="button"
									className={mobile('sort-field-trigger')}
									disabled={rule.field==='expression'}
									data-sort-field-trigger={index}
									aria-haspopup="menu"
									aria-expanded={fieldMenu?.index === index}
									onClick={(event) =>
										setFieldMenu(
											fieldMenu?.index === index
												? null
												: { index, trigger: event.currentTarget, alignment: choiceAlignment(event) },
										)
									}
								>
									<span>{rule.field==='expression'?
										(rule.order==='asc'?copy('匹配优先','Matches first'):copy('不匹配优先','Non-matches first')):fieldLabel(rule.field)}</span>
									<Icon icon="chevron-down" />
								</Button>
								<Button
									type="button"
									className={mobile('sort-direction')}
									data-sort-direction={index}
									aria-label={i18n.t(rules[index].order === 'asc' ? 'mobile.sortToggleToAsc' : 'mobile.sortToggleToDesc')}
									onClick={() => toggleDirection(index)}
								>
									<Icon icon={rules[index].order === 'asc' ? 'arrow-up' : 'arrow-down'} />
								</Button>
								<Button
									type="button"
									className={mobile('sort-delete')}
									data-sort-delete={index}
									aria-label={i18n.t('mobile.sortDeleteRule', { rule: ruleLabel(rule) })}
									onClick={() => remove(index)}
								>
									<Icon icon="x" />
								</Button>
								{rule.field==='expression' && <ExpressionEditor query={query} group={rule.expression}
									change={expression=>update(index,{...rule,expression})}/>}
							</div>
						))}
						<Button ref={addRef} type="button" className={mobile('sort-add')} data-sort-add disabled={!canAdd} onClick={add}>
							<Icon icon="plus" />
							{i18n.t('mobile.sortAdd')}
						</Button>
						{rules.length >= MAX_MOBILE_SORT_RULES && (
							<p className={mobile('sort-hint')} data-sort-max>
								{i18n.t('mobile.sortMax')}
							</p>
						)}
					</>
				)}
			</div>
			<span role="status" aria-live="polite" className={mobile('sort-live')} data-sort-live>
				{live}
			</span>
			{fieldMenu && triggers.current[fieldMenu.index] && (
				<SortFieldMenu
					trigger={fieldMenu.trigger} alignment={fieldMenu.alignment}
					fields={fields} value={rules[fieldMenu.index].field as TaskSortField}
					used={new Set(rules.filter((_, i) => i !== fieldMenu.index).map((rule) => rule.field))}
					onSelect={(field) => update(fieldMenu.index, { field,order:rules[fieldMenu.index].order })}
					onClose={() => setFieldMenu(null)}
				/>
			)}
		</div>
	);
}
