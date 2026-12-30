import type { Kind } from './layout';

// Outer pixels. The editor rounds up to its current grid pitch.
// Board = 2 × 10 padding + 192 per project + 8 between columns.
export function widgetMinimum(kind: Kind, projectColumns?: number): { width: number; height?: number } | undefined {
	if (kind === 'focus') return { width: 240, height: 300 };
	if (kind === 'projects') return { width: projectColumns === 2 ? 412 : 216 };
	return undefined;
}
