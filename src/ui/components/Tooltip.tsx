import { cloneElement, createContext, useContext, useId, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Obsidian treats aria-label as a tooltip trigger even on an ancestor. Keep accessible
// names in a separate hidden container so they don't change cell text, layout or hit areas.
const Names = createContext<HTMLElement | null | undefined>(undefined);

export function NoTooltips({children, enabled = true}: {children: ReactNode; enabled?: boolean}) {
	const [host,setHost] = useState<HTMLSpanElement | null>(null);
	if (!enabled) return children;
	return <Names.Provider value={host}>
		{children}
		<span hidden ref={setHost}/>
	</Names.Provider>;
}

interface LabelProps {
	'aria-label'?: string;
	'aria-labelledby'?: string;
}

/** One Obsidian tooltip for a short hint. Preserve the control's name when it differs. */
export function Tooltip({text, children}: {text?: string; children: ReactElement<LabelProps>}) {
	const host = useContext(Names);
	const id = useId();
	const label = children.props['aria-label'] || text;
	const hint = host === undefined ? text || label : undefined;
	const labelledBy = children.props['aria-labelledby'];
	const separate = label && !labelledBy && label !== hint;
	if (!separate && hint === children.props['aria-label']) return children;
	const name = separate && <span hidden id={id}>{label}</span>;
	return <>
		{cloneElement(children, {
			'aria-label':hint,
			'aria-labelledby':separate ? id : labelledBy,
		})}
		{name && (host ? createPortal(name,host) : name)}
	</>;
}
