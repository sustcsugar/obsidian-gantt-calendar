import { ContextMenuClasses, DropdownMenuClasses } from '../../utils/bem';
import { Button } from './Controls';
import { Icon } from './Icon';
import type { DropdownMenuSection } from './DropdownMenu';
import { SubmenuItem } from './SubmenuItem';
import { useSubmenuController } from './useSubmenuController';

export function MenuSections({ sections, close, context, onHoverItem }: {
	sections: DropdownMenuSection[];
	close: () => void;
	context?: boolean;
	/** 指针移到普通项上的旁路通知 */
	onHoverItem?: (e: { clientX: number; clientY: number }) => void;
}) {
	const classes = context ? ContextMenuClasses : DropdownMenuClasses;
	const host = useSubmenuController(close);
	const hoverPlain = (e: React.MouseEvent) => {
		onHoverItem?.(e);
		host.hoverPlain();
	};
	const submenuKeys = new Set(sections.flatMap(s => s.items.filter(i => i.children?.length).map(i => i.key)));
	return <div data-menu-root onMouseLeave={() => host.hoverOut()} onFocusCapture={(e) => host.focusMoved(e.target)}>
		{sections.map((section, index) => (
		<div key={index} className={classes.section}>
			{section.items.map(item => (
				submenuKeys.has(item.key) ? <SubmenuItem key={item.key} item={item} host={host}/> :
				<Button key={item.key} disabled={item.disabled} onMouseEnter={hoverPlain} data-menu-key={item.key}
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
		))}
	</div>;
}
