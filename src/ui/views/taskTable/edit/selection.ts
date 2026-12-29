import type { ListRow } from '../../../utils/listProjection';
import { isVirtualTask } from '../../../../tasks/virtualTaskGenerator';

export type TableEditRow = Pick<ListRow, 'key' | 'task'> & Partial<Pick<ListRow, 'context' | 'preview' | 'index' | 'slotKey'>>;
export interface TableSelection {
	readonly keys: ReadonlySet<string>;
	readonly anchor?: string;
	readonly anchorSlot?: string;
	readonly originals?: ReadonlyMap<string,TableEditRow>;
}
export const emptySelection: TableSelection = { keys: new Set() };

export function canEditRow(row: TableEditRow): boolean {
	return !row.context && !row.preview && !isVirtualTask(row.task) && row.task.lineNumber > 0 && !!row.task.filePath;
}

/** A projection without a stable ID may reuse a key after deleting a line. */
export function sameProjectedRow(previous: TableEditRow, current: TableEditRow) {
	const a = previous.task, b = current.task;
	return previous.key === current.key && a.filePath === b.filePath && a.tid === b.tid &&
		a.feishuGuid === b.feishuGuid && a.stableId === b.stableId &&
		(!!a.tid || !!a.feishuGuid || !!a.stableId || a.description === b.description);
}

export function selectionOf(rows: readonly TableEditRow[], keys: ReadonlySet<string>, anchor?: string, anchorSlot?: string): TableSelection {
	if (!keys.size) return emptySelection;
	return {keys,anchor,anchorSlot,originals:new Map(rows.filter(r=>keys.has(r.key) || r.key === anchor).map(r=>[r.key,r]))};
}

/** Reconcile against the full visible projection, never the mounted window. */
export function reconcileSelection(selection: TableSelection, rows: readonly TableEditRow[]): TableSelection {
	if (!selection.keys.size && selection.anchor === undefined) return selection;
	const visible = new Set(rows.filter(r => {
		const original = selection.originals?.get(r.key);
		return canEditRow(r) && (!original || sameProjectedRow(original,r));
	}).map(r => r.key));
	const anchor = selection.anchor && visible.has(selection.anchor) ? selection.anchor : undefined;
	const keys = new Set([...selection.keys].filter(k => visible.has(k)));
	return keys.size === selection.keys.size && anchor === selection.anchor ? selection : selectionOf(rows,keys,anchor,selection.anchorSlot);
}

export function selectRow(
	selection: TableSelection, rows: readonly TableEditRow[], key: string,
	{ ctrlKey, metaKey, shiftKey }: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean },
	slotKey?: string,
): TableSelection {
	const visible = rows.filter(canEditRow);
	const index = visible.findIndex(r => r.key === key && (!slotKey || r.slotKey === slotKey));
	const current = reconcileSelection(selection, rows);
	if (index < 0) return current;
	const toggle = ctrlKey || metaKey;
	const keys = new Set(toggle ? current.keys : []);
	if (shiftKey && current.anchor) {
		const slot = visible.findIndex(r => r.key === current.anchor && r.slotKey === current.anchorSlot);
		const from = slot >= 0 ? slot : visible.findIndex(r => r.key === current.anchor);
		for (let i = Math.min(from, index); i <= Math.max(from, index); i++) keys.add(visible[i].key);
		return selectionOf(rows,keys,current.anchor,current.anchorSlot);
	}
	if (keys.has(key)) keys.delete(key);
	else keys.add(key);
	return selectionOf(rows,keys,key,slotKey);
}
