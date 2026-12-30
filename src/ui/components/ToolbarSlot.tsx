import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIsPresent } from 'motion/react';

// Each calendar window owns its own toolbar. Embedded and mobile views render inline.
export const ToolbarTarget = createContext<HTMLElement | null>(null);

export function ToolbarSlot({children, inline}: {children: ReactNode; inline?: boolean}) {
	const target = useContext(ToolbarTarget);
	const present = useIsPresent();
	if (!target || inline) return <>{children}</>;
	// A fading pane is still mounted and can re-render after an async update.
	return present ? createPortal(children, target) : null;
}
