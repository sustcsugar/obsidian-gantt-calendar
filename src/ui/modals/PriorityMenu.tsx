import { ChoiceMenu } from '../mobile/MobileChoice';
import type { RefObject } from 'react';
import { PriorityMenuClasses } from '../../utils/bem';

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

export function PriorityMenu({anchor, alignment, fromShortcut, options, value, label, mobile, trigger, onSelect, onClose}: PriorityMenuProps) {
	if(!trigger.current)return null;
	return <ChoiceMenu kind="priority" compact={!mobile} label={label} value={value}
		className={PriorityMenuClasses.block} trigger={trigger.current} alignment={alignment}
		shortcutBounds={fromShortcut ? anchor : undefined} onSelect={onSelect} onClose={onClose} options={options}/>;
}
