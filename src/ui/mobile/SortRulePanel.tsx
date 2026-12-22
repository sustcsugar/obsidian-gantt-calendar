import { useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { i18n } from '../../i18n/i18n';
import type { SortField, SortOrder } from '../../types';
import { DropdownMenuClasses } from '../../utils/bem';
import { Icon } from '../components/Icon';
import { useMobileDismiss } from './useMobileDismiss';
import { label, mobile } from './TaskRows';
import { defaultOrderForField, MAX_MOBILE_SORT_RULES, MOBILE_SORT_FIELDS, type MobileSortRule } from './model';

const fieldLabel = (field: SortField) => {
	switch (field) {
		case 'priority': return i18n.t('mobile.sortFields.priority');
		case 'description': return i18n.t('mobile.sortFields.description');
		case 'createdDate': return i18n.t('mobile.sortFields.createdDate');
		case 'startDate': return i18n.t('mobile.sortFields.startDate');
		case 'scheduledDate': return i18n.t('mobile.sortFields.scheduledDate');
		case 'dueDate': return i18n.t('mobile.sortFields.dueDate');
		case 'completionDate': return i18n.t('mobile.sortFields.completionDate');
		default: return field;
	}
};
const orderLabel = (order: SortOrder) => i18n.t(order === 'asc' ? 'mobile.sortAsc' : 'mobile.sortDesc');
const ruleLabel = (rule: MobileSortRule) =>
	i18n.t('mobile.sortRuleLabel', { field: fieldLabel(rule.field), order: orderLabel(rule.order) });

interface SortFieldMenuProps {
	anchor: DOMRect;
	value: SortField;
	used: ReadonlySet<SortField>;
	trigger: HTMLElement;
	onSelect: (field: SortField) => void;
	onClose: () => void;
}

function SortFieldMenu({ anchor, value, used, trigger, onSelect, onClose }: SortFieldMenuProps): JSX.Element {
	const ref = useRef<HTMLDivElement | null>(null);
	const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const left = Math.max(8, Math.min(anchor.left, window.innerWidth - rect.width - 8));
		const below = anchor.bottom + 4;
		const top = below + rect.height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - rect.height - 4);
		setPosition({ top, left });
	}, [anchor]);
	useMobileDismiss(true, ref, {
		inside: (target) => !!ref.current?.contains(target) || trigger.contains(target),
		outside: () => onClose(),
		keyDown: (event) => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
			onClose();
		},
	});
	return createPortal(
		<div
			ref={ref}
			className={`${DropdownMenuClasses.container} ${mobile('sort-field-menu')}`}
			data-sort-field-menu
			role="menu"
			aria-label={i18n.t('mobile.sortFieldTitle')}
			style={{
				position: 'fixed',
				top: position?.top ?? anchor.bottom + 4,
				left: position?.left ?? anchor.left,
				visibility: position ? 'visible' : 'hidden',
			}}
		>
			{MOBILE_SORT_FIELDS.map((field) => {
				const isUsed = used.has(field);
				return (
					<button
						key={field}
						type="button"
						role="menuitemradio"
						aria-checked={field === value}
						disabled={isUsed}
						data-sort-field-option={field}
						data-used={isUsed ? 'true' : undefined}
						className={`${DropdownMenuClasses.item}${field === value ? ` ${DropdownMenuClasses.itemChecked}` : ''}`}
						onClick={() => {
							if (isUsed) return;
							onSelect(field);
							onClose();
						}}
					>
						<span className={DropdownMenuClasses.itemLabel}>{fieldLabel(field)}</span>
						{isUsed && <span className={mobile('sort-used')}>{i18n.t('mobile.sortUsed')}</span>}
						{field === value && <Icon icon="check" className={DropdownMenuClasses.itemCheck} />}
					</button>
				);
			})}
		</div>,
		activeDocument.body,
	);
}

interface SortRulePanelProps {
	rules: MobileSortRule[];
	onChange: (rules: MobileSortRule[]) => void;
	onClear: () => void;
}

/** 手机任务库多规则排序面板：空状态、增删规则、字段下拉、方向切换与即时生效。 */
export function SortRulePanel({ rules, onChange, onClear }: SortRulePanelProps): JSX.Element {
	const [fieldMenu, setFieldMenu] = useState<{ index: number; anchor: DOMRect; trigger: HTMLElement } | null>(null);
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
		const rule: MobileSortRule = { field, order: defaultOrderForField(field) };
		pendingFocus.current = rules.length;
		onChange([...rules, rule]);
		setLive(i18n.t('mobile.sortRuleAdded', { rule: ruleLabel(rule) }));
	};
	const update = (index: number, patch: Partial<MobileSortRule>) => {
		onChange(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
	};
	const toggleDirection = (index: number) => {
		const order: SortOrder = rules[index].order === 'asc' ? 'desc' : 'asc';
		update(index, { order });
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
		onClear();
		setFieldMenu(null);
		setLive(i18n.t('mobile.sortCleared'));
	};
	return (
		<div className={mobile('popover') + ' ' + mobile('sort-panel')} data-popover="sort" data-sort-panel>
			<div className={mobile('sort-head')}>
				<strong>{label('sort')}</strong>
				<button type="button" className={mobile('sort-clear')} data-sort-clear disabled={!rules.length} onClick={clear}>
					{i18n.t('mobile.sortClear')}
				</button>
			</div>
			<div className={mobile('sort-rules')} data-sort-rules>
				{rules.length === 0 ? (
					<div className={mobile('sort-empty')}>
						<button
							ref={addRef}
							type="button"
							className={mobile('sort-empty-add')}
							data-sort-add
							aria-label={i18n.t('mobile.sortAdd')}
							onClick={add}
						>
							<Icon icon="plus" />
						</button>
						<p className={mobile('sort-hint')}>{i18n.t('mobile.sortEmptyHint')}</p>
					</div>
				) : (
					<>
						{rules.map((rule, index) => (
							<div key={rule.field} className={mobile('sort-rule')} data-sort-rule={index}
								ref={(el) => { rowRefs.current[index] = el; }}
								data-dragging={drag?.from === index || undefined}
								style={drag ? { order: preview.indexOf(rule) - rules.length } : undefined}>
								<button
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
								</button>
								<button
									ref={(el) => {
										triggers.current[index] = el;
									}}
									type="button"
									className={mobile('sort-field-trigger')}
									data-sort-field-trigger={index}
									aria-haspopup="menu"
									aria-expanded={fieldMenu?.index === index}
									onClick={(event) =>
										setFieldMenu(
											fieldMenu?.index === index
												? null
												: { index, anchor: event.currentTarget.getBoundingClientRect(), trigger: event.currentTarget },
										)
									}
								>
									<span>{fieldLabel(rule.field)}</span>
									<Icon icon="chevron-down" />
								</button>
								<button
									type="button"
									className={mobile('sort-direction')}
									data-sort-direction={index}
									aria-label={i18n.t(rules[index].order === 'asc' ? 'mobile.sortToggleToAsc' : 'mobile.sortToggleToDesc')}
									onClick={() => toggleDirection(index)}
								>
									<Icon icon={rules[index].order === 'asc' ? 'arrow-up' : 'arrow-down'} />
								</button>
								<button
									type="button"
									className={mobile('sort-delete')}
									data-sort-delete={index}
									aria-label={i18n.t('mobile.sortDeleteRule', { rule: ruleLabel(rule) })}
									onClick={() => remove(index)}
								>
									<Icon icon="x" />
								</button>
							</div>
						))}
						<button ref={addRef} type="button" className={mobile('sort-add')} data-sort-add disabled={!canAdd} onClick={add}>
							<Icon icon="plus" />
							{i18n.t('mobile.sortAdd')}
						</button>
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
					anchor={fieldMenu.anchor}
					trigger={fieldMenu.trigger}
					value={rules[fieldMenu.index].field}
					used={new Set(rules.filter((_, i) => i !== fieldMenu.index).map((rule) => rule.field))}
					onSelect={(field) => update(fieldMenu.index, { field })}
					onClose={() => setFieldMenu(null)}
				/>
			)}
		</div>
	);
}
