import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// Each calendar window owns its own toolbar. Embedded and mobile views render inline.
export const ToolbarTarget = createContext<HTMLElement | null>(null);

export function ToolbarSlot({children, inline}: {children: ReactNode; inline?: boolean}) {
	const target = useContext(ToolbarTarget);
	return target && !inline ? createPortal(children, target) : <>{children}</>;
}
