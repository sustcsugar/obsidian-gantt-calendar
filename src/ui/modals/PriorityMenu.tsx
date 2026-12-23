import { ChoiceMenu } from '../mobile/MobileChoice';
import { priorityIcons } from '../mobile/choiceIcons';
import { useEffect, useLayoutEffect, useRef, useState, type JSX, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { DropdownMenuClasses, PriorityMenuClasses } from '../../utils/bem';
import { Icon } from '../components/Icon';
import { useMobileDismiss } from '../mobile/useMobileDismiss';

export interface PriorityMenuOption {
	value: string;
	label: string;
	icon: string;
}

interface PriorityMenuProps {
	anchor: DOMRect;
	alignment?: number;
	fromShortcut?: boolean;
	options: PriorityMenuOption[];
	value: string;
	label: string;
	mobile: boolean;
	trigger: RefObject<HTMLElement | null>;
	onSelect: (value: string) => void;
	onClose: () => void;
}

/**
 * 任务优先级下拉菜单：自定义浮层，不使用系统 select。
 * 复用 Obsidian 风格的下拉容器与条目，移动端放大到 44px 触控行高。
 */
export function PriorityMenu({
	anchor,
	alignment,
	fromShortcut,
	options,
	value,
	label,
	mobile,
	trigger,
	onSelect,
	onClose,
}: PriorityMenuProps): JSX.Element {
	if (mobile && trigger.current) return <ChoiceMenu kind="priority" label={label} value={value}
		className={PriorityMenuClasses.block} trigger={trigger.current} alignment={alignment}
		shortcutBounds={fromShortcut ? anchor : undefined} onSelect={onSelect} onClose={onClose}
		options={options.map(o => ({...o,icon:priorityIcons[o.value]}))}/>;
	return <DesktopPriorityMenu {...{anchor,options,value,label,mobile,trigger,onSelect,onClose}}/>;
}

function DesktopPriorityMenu({anchor,options,value,label,mobile,trigger,onSelect,onClose}: PriorityMenuProps) {
	const ref = useRef<HTMLDivElement | null>(null);
	const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const left = Math.max(8, Math.min(anchor.left, window.innerWidth - rect.width - 8));
		const below = anchor.bottom + 6;
		const top =
			below + rect.height <= window.innerHeight - 8
				? below
				: Math.max(8, anchor.top - rect.height - 6);
		setPosition({ top, left });
	}, [anchor]);

	useMobileDismiss(true, ref, {
		inside: (target) => !!ref.current?.contains(target) || !!trigger.current?.contains(target),
		outside: () => onClose(),
		keyDown: (event) => {
			if (event.key !== 'Escape') return;
			event.preventDefault();
			event.stopPropagation();
			onClose();
		},
	});

	useEffect(() => () => { trigger.current?.focus(); }, [trigger]);

	return createPortal(
		<div
			ref={ref}
			className={`${DropdownMenuClasses.container} ${PriorityMenuClasses.block}`}
			data-mobile={mobile ? 'true' : 'false'}
			role="menu"
			aria-label={label}
			style={{
				position: 'fixed',
				top: position?.top ?? anchor.bottom + 6,
				left: position?.left ?? anchor.left,
				visibility: position ? 'visible' : 'hidden',
			}}
		>
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					role="menuitemradio"
					aria-checked={option.value === value}
					className={`${DropdownMenuClasses.item}${option.value === value ? ` ${DropdownMenuClasses.itemChecked}` : ''}`}
					onClick={() => {
						onSelect(option.value);
						onClose();
					}}
				>
					<span className={PriorityMenuClasses.icon} aria-hidden="true">{option.icon}</span>
					<span className={DropdownMenuClasses.itemLabel}>{option.label}</span>
					{option.value === value && <Icon icon="check" className={DropdownMenuClasses.itemCheck} />}
				</button>
			))}
		</div>,
		activeDocument.body,
	);
}
