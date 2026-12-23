import { ContextMenuClasses, DropdownMenuClasses } from '../../utils/bem';
import { Button } from './Controls';
import { Icon } from './Icon';
import type { DropdownMenuSection } from './DropdownMenu';

export function MenuSections({ sections, close, context }: {
	sections: DropdownMenuSection[];
	close: () => void;
	context?: boolean;
}) {
	const classes = context ? ContextMenuClasses : DropdownMenuClasses;
	return <>{sections.map((section, index) => (
		<div key={index} className={classes.section}>
			{section.items.map(item => (
				<Button key={item.key} disabled={item.disabled}
					role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked}
					className={[classes.item, item.checked && DropdownMenuClasses.itemChecked, item.disabled && classes.itemDisabled].filter(Boolean).join(' ')}
					onClick={() => {
						if (!item.keepOpen) close();
						item.onClick?.();
					}}>
					{item.icon && <Icon icon={item.icon} className={classes.itemIcon}/>}
					<span className={classes.itemLabel}>{item.title}</span>
					{item.checked && <Icon icon="check" className={DropdownMenuClasses.itemCheck}/>}
				</Button>
			))}
		</div>
	))}</>;
}
