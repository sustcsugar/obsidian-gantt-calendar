import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { TooltipManager } from '../../utils/tooltipManager';
import { useOptionalPlugin } from '../pluginContext';

const TooltipContext = createContext<TooltipManager | null>(null);

export function useTaskTooltip(): TooltipManager {
	const ctx = useContext(TooltipContext);
	if (!ctx) throw new Error('useTaskTooltip 必须在 TooltipProvider 内使用');
	return ctx;
}

// Providers own requests only. The document owns the lazily mounted details.
export function TooltipProvider({ children }: { children: ReactNode }) {
	const plugin = useOptionalPlugin();
	const manager = useMemo(() => new TooltipManager(plugin, true), [plugin]);
	useLayoutEffect(() => () => manager.cancel(), [manager]);
	return <TooltipContext.Provider value={manager}>{children}</TooltipContext.Provider>;
}
