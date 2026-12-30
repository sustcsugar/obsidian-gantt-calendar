import { useChoiceCascade } from './useChoiceCascade';
import { Tooltip } from '../components/Tooltip';
import { useSettingEscape } from '../components/useSettingEscape';
import { navigateMenu } from '../components/useMenuDismiss';
import { Button } from '../components/Controls';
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
	group?: { key:string; label:string };
}
interface ChoiceProps {
	kind: string;
	triggerLabel?: string;
	triggerIcon?: string;
	active?: boolean;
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
	const groups = new Map(options.flatMap(o=>o.group ? [[o.group.key,o.group] as const] : []));
	const current = options.find(o=>o.value===value)?.group?.key;
	const cascade = useChoiceCascade(ref, trigger, position, onClose);
	const {host, child, inline, back, enter, placement} = cascade;
	const active = groups.get(host.openKey ?? '');
	const classes = [menu.container, className].filter(Boolean).join(' ');
	useSettingEscape(kind === 'setting' ? doc : undefined, onClose);
	useMobileDismiss(true, ref, {
		captureKeys: true,
		inside: target => !!ref.current?.contains(target) || !!child.current?.contains(target) || trigger.contains(target),
		outside: onClose,
		keyDown: e => {
			if (groups.size && cascade.keyDown(e)) return;
			if (e.key === 'Escape' || e.key === 'BrowserBack' || e.key === 'Tab') {
				e.preventDefault();
				e.stopPropagation();
				onClose();
				return;
			}
			navigateMenu(e, ref.current);
		},
	});
	const items = options.filter(o=>o.group?.key===active?.key).map(option => {
		const checked = option.value === value;
		return <Button key={option.value} type="button" role={value === undefined ? 'menuitem' : 'menuitemradio'}
			aria-checked={value === undefined ? undefined : checked} disabled={option.disabled}
			data-value={option.value} data-sort-field-option={kind === 'sort' ? option.value : undefined}
			data-used={option.disabled || undefined}
			className={menu.item + (checked ? ' ' + menu.itemChecked : '')}
			onClick={() => { if (active) trigger.focus({preventScroll:true}); onSelect(option.value); onClose(); }}>
			<ChoiceIcon option={option}/>
			<span className={menu.itemLabel}>{option.label}</span>
			{option.hint && <small>{option.hint}</small>}
			{checked && <Icon icon="check" className={menu.itemCheck}/>}
		</Button>;
	});
	const submenu = active && <div key={active.key} ref={child} role="menu" aria-label={active.label}
		data-gc-submenu-popup data-choice-menu={inline ? undefined : kind} data-mobile={!compact}
		className={inline ? undefined : classes}
		style={inline ? undefined : {position:'fixed', ...placement}}>
		{inline && <Button type="button" role="menuitem" data-choice-back className={menu.item} onClick={back}>
			<Icon icon="chevron-left"/>{active.label}
		</Button>}
		{items}
	</div>;
	return createPortal(
		<><Tooltip><div ref={ref} role="menu" aria-label={label} data-mobile={!compact} data-choice-menu={kind}
			data-sort-field-menu={kind === 'sort' || undefined}
			className={classes}
			style={{ position:'fixed', opacity: position ? 1 : 0, ...position }}>
			{!groups.size ? items : inline && active ? submenu : Array.from(groups.values(), group=>{
				const {key}=group;
				return <Button key={key} type="button" role="menuitem" aria-haspopup="menu"
					aria-expanded={key===host.openKey} aria-current={key===current || undefined}
					ref={el=>host.registerTrigger(key,el)} data-menu-key={key}
					className={menu.item}
					onMouseEnter={()=>{if(!inline) host.hoverSub(key);}}
					onMouseLeave={()=>{host.unsuppress(key);host.hoverOut();}}
					onClick={()=>enter(key)}>
					<span className={menu.itemLabel}>{group.label}</span>
					{key===current && <Icon icon="check"/>}
					<Icon icon="chevron-right"/>
				</Button>;
			})}
		</div></Tooltip>{!inline && submenu}</>, trigger.closest('dialog[open]') ?? doc.body,
	);
}

export function MobileChoice(props: ChoiceProps) {
	const [anchor, setAnchor] = useState<{ trigger: HTMLButtonElement; alignment: number } | null>(null);
	const selected = props.options.find(o => o.value === props.value);
	const name = [props.label,selected?.label].filter(Boolean).join(props.kind === 'project' ? ' · ' : ' ');
	return <>
		<Button type="button" className={props.triggerIcon ? undefined : bem(BLOCKS.MOBILE,'choice')} data-choice={props.kind} data-compact={props.compact||undefined}
			data-tree-batch={props.kind === 'levels' || undefined}
			aria-haspopup="menu" aria-expanded={!!anchor}
			onKeyDown={e => {
				if ((!props.compact && !props.triggerLabel) || anchor || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
				e.preventDefault();
				setAnchor({trigger:e.currentTarget, alignment:0.5});
			}}
			aria-label={name} data-active={props.active} tooltip={props.triggerIcon ? name : undefined}
			onClick={e => setAnchor(anchor ? null : { trigger: e.currentTarget, alignment: choiceAlignment(e) })}>
			{props.triggerIcon ? <Icon icon={props.triggerIcon}/> : <>
				<ChoiceIcon option={selected}/>
				<span>{props.triggerLabel ?? selected?.label ?? props.label}</span>
				<Icon icon="chevron-down"/>
			</>}
		</Button>
		{anchor && <ChoiceMenu {...props} {...anchor} onClose={() => setAnchor(null)}/>}
	</>;
}
