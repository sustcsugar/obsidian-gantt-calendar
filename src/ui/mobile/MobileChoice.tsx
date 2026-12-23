import { choiceAlignment, useChoicePosition } from './useChoicePosition';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { bem, BLOCKS, DropdownMenuClasses as menu } from '../../utils/bem';
import { Icon } from '../components/Icon';
import { useMobileDismiss } from './useMobileDismiss';

export interface Choice {
	value: string;
	label: string;
	icon?: string;
	disabled?: boolean;
	hint?: string;
}
interface ChoiceProps {
	kind: string;
	compact?: boolean;
	label: string;
	value?: string;
	options: Choice[];
	onSelect: (value: string) => void;
}

function ChoiceIcon({ option }: { option?: Choice }) {
	return option?.icon ? <span className={bem(BLOCKS.MOBILE, 'choice-icon')} aria-hidden="true" data-choice-icon={option.icon}><Icon icon={option.icon}/></span> : null;
}

export function ChoiceMenu({ kind, compact, label, value, options, onSelect, onClose, trigger, alignment, shortcutBounds, className }: ChoiceProps & {
	trigger: HTMLElement;
	alignment?: number;
	shortcutBounds?: DOMRect;
	className?: string;
	onClose: () => void;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const position = useChoicePosition(ref, trigger, compact ? 'left' : alignment, shortcutBounds);
	const doc = trigger.ownerDocument;
	useMobileDismiss(true, ref, {
		captureKeys: true,
		inside: target => !!ref.current?.contains(target) || trigger.contains(target),
		outside: onClose,
		keyDown: e => {
			if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'Tab') {
				e.preventDefault();
				e.stopPropagation();
				onClose();
				return;
			}
			const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? []);
			if (!buttons.length || !['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
			e.preventDefault();
			e.stopPropagation();
			const index = buttons.findIndex(b => b === doc.activeElement);
			const n = buttons.length;
			buttons[e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (index + (e.key === 'ArrowUp' ? -1 : 1) + n) % n].focus();
		},
	});
	return createPortal(
		<div ref={ref} role="menu" aria-label={label} data-mobile={!compact} data-choice-menu={kind}
			data-sort-field-menu={kind === 'sort' || undefined}
			className={[menu.container, className].filter(Boolean).join(' ')}
			style={{ position:'fixed', opacity: position ? 1 : 0, ...position }}>
			{options.map(option => {
				const checked = option.value === value;
				return <button key={option.value} type="button" role={value === undefined ? 'menuitem' : 'menuitemradio'}
					aria-checked={value === undefined ? undefined : checked} disabled={option.disabled}
					data-value={option.value} data-sort-field-option={kind === 'sort' ? option.value : undefined}
					data-used={option.disabled || undefined}
					className={menu.item + (checked ? ' ' + menu.itemChecked : '')}
					onClick={() => { onSelect(option.value); onClose(); }}>
					<ChoiceIcon option={option}/>
					<span className={menu.itemLabel}>{option.label}</span>
					{option.hint && <small>{option.hint}</small>}
					{checked && <Icon icon="check" className={menu.itemCheck}/>}
				</button>;
			})}
		</div>, trigger.closest('dialog[open]') ?? doc.body,
	);
}

export function MobileChoice(props: ChoiceProps) {
	const [anchor, setAnchor] = useState<{ trigger: HTMLButtonElement; alignment: number } | null>(null);
	const selected = props.options.find(o => o.value === props.value);
	return <>
		<button type="button" className={bem(BLOCKS.MOBILE,'choice')} data-choice={props.kind}
			data-tree-batch={props.kind === 'levels' || undefined}
			aria-haspopup="menu" aria-expanded={!!anchor}
			title={props.compact ? selected?.label : undefined}
			onKeyDown={e => {
				if (!props.compact || anchor || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
				e.preventDefault();
				setAnchor({trigger:e.currentTarget, alignment:0.5});
			}}
			aria-label={[props.label,selected?.label].filter(Boolean).join(' ')}
			onClick={e => setAnchor(anchor ? null : { trigger: e.currentTarget, alignment: choiceAlignment(e) })}>
			<ChoiceIcon option={selected}/>
			<span>{selected?.label ?? props.label}</span>
			<Icon icon="chevron-down"/>
		</button>
		{anchor && <ChoiceMenu {...props} {...anchor} onClose={() => setAnchor(null)}/>}
	</>;
}
