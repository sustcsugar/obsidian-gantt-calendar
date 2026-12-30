import {
	createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode,
} from 'react';
import { NoTooltips } from '../../../components/Tooltip';
import { usePlugin } from '../../../pluginContext';
import { refreshAfterSave } from '../../../../tasks/refreshAfterSave';
import { canEditRow, emptySelection, reconcileSelection, sameProjectedRow, selectionOf, selectRow, type TableEditRow } from './selection';
import { applyTableAction, type TableEditResult } from './write';
import type { TableAction } from './actions';
import { AttributePanel, type PanelField } from './panel';

export interface TableEditProviderProps {
	/** All visible data rows, in display order, after grouping, filtering and folding. */
	rows: readonly TableEditRow[];
	onRefresh?: () => void;
	children?: ReactNode;
}

interface Draft {row: TableEditRow; text: string}
interface Panel { field: PanelField; rows: TableEditRow[]; anchor: DOMRect; batch: boolean }
interface Outcome { action: TableAction; result: TableEditResult; batch: boolean }
interface Controller {
	selectedKeys: ReadonlySet<string>;
	selectedRows: TableEditRow[];
	select: (row: TableEditRow, event: MouseEvent) => void;
	clearSelection: () => void;
	onBlankClick: (event: MouseEvent) => void;
	onRefresh?: () => void;
	busy: boolean;
	draftFor: (row: TableEditRow) => Draft | undefined;
	startTitle: (row: TableEditRow) => void;
	cancelTitle: () => void;
	showPanel: (field: PanelField, target: HTMLElement, row?: TableEditRow) => void;
	submit: (rows: TableEditRow[], action: TableAction, batch?: boolean, doc?: Document) => Promise<TableEditResult | undefined>;
	outcome?: Outcome;
	dismiss: () => void;
	retry: () => void;
	retryable: boolean;
}

const EditContext = createContext<Controller | null>(null);

export function useTableEdit() {
	const edit = useContext(EditContext);
	if (!edit) throw new Error('Missing TableEditProvider');
	return edit;
}

export function TableEditProvider({rows, children, onRefresh}: TableEditProviderProps) {
	const plugin = usePlugin();
	const { app, settings, taskCache } = plugin;
	const [selection, setSelection] = useState(emptySelection);
	const [draft, setDraft] = useState<Draft>();
	const [panel, setPanel] = useState<Panel>();
	const [outcome, setOutcome] = useState<Outcome>();
	const [busy, setBusy] = useState(false);
	const lock = useRef(false);
	const byKey = useMemo(() => new Map(rows.map(r => [r.key,r])),[rows]);
	const visible = useRef(byKey);
	useLayoutEffect(() => {
		visible.current = byKey;
		return () => { visible.current = new Map(); };
	},[byKey]);
	const current = useMemo(() => reconcileSelection(selection,rows),[selection,rows]);
	const selectedRows = useMemo(() => current.keys.size ? Array.from(byKey.values()).filter(r => current.keys.has(r.key)) : [],[current,byKey]);
	const available = (row: TableEditRow, index = byKey) => {
		const match = index.get(row.key);
		return !!match && canEditRow(match) && sameProjectedRow(row,match);
	};
	useLayoutEffect(() => {
		if (current !== selection) setSelection(current);
		if (draft && (!available(draft.row) || !rows.some(r => r.key === draft.row.key && r.slotKey === draft.row.slotKey))) setDraft(undefined);
		if (panel && !panel.rows.every(row => available(row))) setPanel(undefined);
	}, [byKey,current,selection,draft,panel,rows]);

	const clearSelection = () => setSelection(emptySelection);
	// A task may be visible in multiple tag groups. Only the clicked occurrence hosts the editor.
	const draftFor = (row:TableEditRow) => draft?.row.key === row.key && draft.row.slotKey === row.slotKey ? draft : undefined;
	const dismiss = () => setOutcome(undefined);
	const cancelTitle = () => {
		setDraft(undefined);
		if (outcome?.action.kind === 'description') dismiss();
	};
	const submit: Controller['submit'] = async (targets, action, batch = false, ownerDocument) => {
		if (lock.current || !targets.length) return;
		lock.current = true;
		setBusy(true);
		try {
			const result = await applyTableAction({
				app, plugin, formats:settings.enabledTaskFormats ?? ['tasks'], onRefresh, ownerDocument,
				isCurrent:row => available(row,visible.current),
				refresh:async path => {
					if (!await refreshAfterSave(taskCache,path)) throw new Error('Refresh failed');
				},
			},targets,action);
			if (result.cancelled) return result;
			if (batch && action.kind !== 'open') {
				const failed = new Set(result.failed.map(f => f.row.key));
				setSelection(selectionOf(targets,failed));
			}
			if (!result.failed.length && action.kind === 'description') setDraft(undefined);
			setOutcome(result.failed.length || result.staleFiles.length || result.undoUnavailable ? {action,result,batch} : undefined);
			return result;
		} finally {
			lock.current = false;
			setBusy(false);
		}
	};
	const retryRows = outcome?.result.failed.map(item => item.row) ?? [];
	const retryable = !!retryRows.length && retryRows.every(row => outcome?.action.kind === 'open' || available(row));
	const controller: Controller = {
		selectedKeys: current.keys, selectedRows, busy, onRefresh, draftFor, cancelTitle, submit, outcome, dismiss, retryable,
		retry: () => {
			if (!outcome || !retryable) return;
			const action = draft && outcome.action.kind === 'description'
				? {...outcome.action,value:draft.text} : outcome.action;
			void submit(retryRows,action,outcome.batch);
		},
		select: (row,event) => {
			if (lock.current) return;
			const {ctrlKey,metaKey,shiftKey} = event;
			setSelection(previous => selectRow(previous,rows,row.key,{ctrlKey,metaKey,shiftKey},row.slotKey));
		},
		clearSelection,
		onBlankClick: event => {
			const target = event.target as Element;
			if (!lock.current && event.currentTarget.contains(target) &&
				!target.closest('[role="row"],tr,button,input,a,dialog,[data-gc-table-edit],[data-gc-table-batch]')) clearSelection();
		},
		startTitle: row => {
			if (draftFor(row)) return;
			if (!lock.current && available(row)) {
				dismiss();
				setDraft({row,text:row.task.description});
			}
		},
		showPanel: (field, target, row) => {
			const targets = row ? [row] : selectedRows;
			if (!lock.current && targets.length && targets.every(item => available(item))) {
				dismiss();
				setPanel({field,rows:targets,anchor:target.getBoundingClientRect(),batch:!row});
			}
		},
	};
	return <EditContext.Provider value={controller}><NoTooltips>
		{children}
		{panel && <AttributePanel {...panel} busy={busy} allTasks={taskCache.getAllTasks('taskTable.edit')}
			onClose={() => { if (!lock.current) setPanel(undefined); }}
			error={outcome?.result.failed[0]?.reason}
			onSave={async action => {
				const result = await submit(panel.rows,action,panel.batch);
				if (result && (panel.batch || !result.failed.length)) setPanel(undefined);
			}}/>}
	</NoTooltips></EditContext.Provider>;
}
