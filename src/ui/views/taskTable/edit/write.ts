import { TFile, type App } from 'obsidian';
import type { GCTask, IPluginContext } from '../../../../types';
import { approveAssignment } from '../../../../projects/actions';
import { readProject } from '../../../../projects/model';
import { assertCurrent } from '../../../../projects/routing';
import { resolveAnchorDateField } from '../../../../types';
import { prepareRecurringCompletion } from '../../../../tasks/recurringTaskCompleter';
import { settleCompletedTask } from '../../../../tasks/completionSettlement';
import { taskUndo } from '../../../../tasks/taskUndo';
import { getVirtualMetadata } from '../../../../tasks/virtualTaskGenerator';
import {
	latestTaskInFile, processTaskFile, projectValues, readLatestTask, refreshTaskView, TaskConflictError, updateTaskProperties,
} from '../../../../tasks/taskUpdater';
import { openFileInExistingLeaf } from '../../../../utils/fileOpener';
import { showConfirmDialog } from '../../../modals/ConfirmDialog';
import { canEditRow, type TableEditRow } from './selection';
import { tablePatch, TableEditError, type TableAction } from './actions';
import { protectChildren, verifyPatch, verifyRoundTrip, verifySource } from './guard';
import { tr, type FailureReason } from './labels';

export interface TableEditHost {
	app: App;
	plugin?: IPluginContext;
	formats: string[];
	refresh?: (path: string) => Promise<void>;
	onRefresh?: () => void;
	confirmDelete?: (rows: readonly TableEditRow[]) => Promise<boolean>;
	isCurrent?: (row: TableEditRow) => boolean;
	ownerDocument?: Document;
}
export interface TableEditResult {
	succeeded: string[];
	failed: { row: TableEditRow; reason: FailureReason }[];
	staleFiles: string[];
	cancelled: boolean;
	undoUnavailable?: boolean;
}

async function confirmRemoval(host: TableEditHost, rows: TableEditRow[]) {
	if (host.confirmDelete) return host.confirmDelete(rows);
	const names = rows.slice(0,5).map(({task:t}) => t.description + ' · ' + t.filePath + ':' + t.lineNumber);
	if (rows.length > names.length) names.push('…');
	return showConfirmDialog(host.app, tr('删除所选任务','Delete selected tasks'),
		tr('将从笔记中删除 ' + rows.length + ' 条任务。未选中的子任务不会级联删除。',
			'Delete ' + rows.length + ' task(s) from the notes? Unselected subtasks will be kept.') + '\n' + names.join('\n'),
		{isDestructive:true, confirmText:tr('删除','Delete'), ownerDocument:host.ownerDocument});
}

function requireCurrent(host: TableEditHost, row: TableEditRow) {
	if (!canEditRow(row) || (host.isCurrent && !host.isCurrent(row))) throw new TableEditError('readonly');
}

async function remove(host: TableEditHost, row: TableEditRow) {
	const { app } = host;
	const { task } = row;
	const file = app.vault.getAbstractFileByPath(task.filePath);
	if (!(file instanceof TFile)) throw new TableEditError('conflict');
	const receipt = await processTaskFile(app, file, lines => {
		requireCurrent(host,row);
		const latest = latestTaskInFile(app, task, lines);
		verifySource(app, task, latest, lines);
		protectChildren(lines, latest);
		const lineIndex = latest.lineNumber - 1;
		const [line] = lines.splice(lineIndex, 1);
		return { lineIndex, line, neighbors:{ before:lines[lineIndex-1], after:lines[lineIndex] },
			remainingCopies: lines.filter(l => l === line).length, hadOtherLines:lines.length > 0 };
	});
	return () => taskUndo.registerDeletedLine({
		app, filePath:task.filePath, ...receipt, onRefresh:host.onRefresh ?? (() => {}),
	}, tr('任务已删除','Task deleted'));
}

/** A binding edits only gc-project. The file path, note declaration and other tasks stay untouched. */
async function assign(host: TableEditHost, row: TableEditRow, action: Extract<TableAction,{kind:'project'}>) {
	const {plugin,app,formats} = host;
	const {task} = row;
	const {value,inherited} = action;
	const registry = plugin?.projects;
	if (!plugin || !registry || registry.ready === false) throw new TableEditError('readonly');
	const links = projectValues(task);
	if (links.length > 1) throw new TableEditError('projects');
	const updates = {projectLink:value === 'none' ? 'none' : value?.id ?? null};
	if (updates.projectLink === (links[0] ?? null)) return;
	const owner = value ?? inherited;
	if (!await approveAssignment(plugin,owner)) return {cancelled:true} as const;
	await updateTaskProperties(app,task,updates,formats,(latest,lines)=>{
		requireCurrent(host,row);
		verifySource(app,task,latest,lines);
		const index = registry.snapshot();
		if (typeof owner === 'object') assertCurrent(index,owner);
		// The source frontmatter can change while the picker or the paused-project prompt is open.
		if (!links.length || value === undefined) {
			const current = index.byPath.get(task.filePath);
			const declared = readProject(task.filePath,[...lines]);
			if (current?.id !== inherited?.id || current?.status !== inherited?.status ||
				declared?.id !== inherited?.id || declared?.status !== inherited?.status) throw new TableEditError('conflict');
		}
		// The updater checks both the old link and the exact parsed link after the narrow replacement.
		return {updates};
	});
	return {undo:()=>taskUndo.registerProperty({
		app, oldTask:task, updates, enabledFormats:formats, onRefresh:host.onRefresh ?? (() => {}),
	},tr('任务已更新','Task updated'))};
}

async function change(host: TableEditHost, row: TableEditRow, action: TableAction, now: Date) {
	const { app, formats } = host;
	const { task } = row;
	if (action.kind === 'open') {
		const source = getVirtualMetadata(task)?.sourceTask ?? task;
		const latest = await readLatestTask(app, source);
		await openFileInExistingLeaf(app, latest.filePath, latest.lineNumber);
		return;
	}
	if (action.kind === 'delete') {
		return {undo: await remove(host, row)};
	}
	if (action.kind === 'project') return assign(host,row,action);
	const updates = tablePatch(task, action, now);
	let inserted = false;
	const saved = await updateTaskProperties(app, task, updates ?? {}, formats, (latest, lines) => {
		requireCurrent(host,row);
		verifyPatch(app, task, latest, lines, updates ?? {});
		if (!updates) return null;
		const prepared = updates.status === 'done' && !latest.completed && latest.repeat
			? prepareRecurringCompletion(latest, updates, resolveAnchorDateField(latest) ?? 'dueDate') : { updates };
		inserted = !!prepared.nextOccurrence;
		if (inserted) protectChildren(lines, latest);
		return { ...prepared, validate: (after: GCTask) => verifyRoundTrip(latest, updates, after) };
	});
	if (!updates) return;
	if (updates.completed && !task.completed) settleCompletedTask(saved);
	return {undo: inserted ? undefined : () => taskUndo.registerProperty({
		app, oldTask:task, updates, enabledFormats:formats, onRefresh:host.onRefresh ?? (() => {}),
	}, tr('任务已更新','Task updated'))};
}

/** Plan once from the projected rows, work bottom-up per file and refresh each changed path once.
 * A failed refresh is never replayed as a write. Retry uses only the original failed snapshots. */
export async function applyTableAction(
	host: TableEditHost, rows: readonly TableEditRow[], action: TableAction,
): Promise<TableEditResult> {
	const result: TableEditResult = { succeeded:[], failed:[], staleFiles:[], cancelled:false };
	const groups = new Map<string, TableEditRow[]>();
	const seen = new Set<string>();
	const targets: TableEditRow[] = [];
	for (const row of rows) {
		if (action.kind !== 'open' && !canEditRow(row)) {
			result.failed.push({row,reason:'readonly'});
			continue;
		}
		const { filePath, lineNumber } = row.task;
		const location = filePath + ':' + lineNumber;
		if (seen.has(location)) continue;
		seen.add(location);
		targets.push(row);
		const group = groups.get(filePath) ?? [];
		group.push(row);
		groups.set(filePath,group);
	}
	if (action.kind === 'delete' && targets.length) {
		try {
			if (!await confirmRemoval(host, targets)) {
				result.cancelled = true;
				return result;
			}
		} catch {
			for (const row of targets) result.failed.push({row,reason:'write'});
			return result;
		}
	}
	const now = new Date();
	const paths = new Set<string>();
	for (const [path, group] of groups) {
		if (action.kind !== 'open') group.sort((a,b) => b.task.lineNumber - a.task.lineNumber);
		for (const row of group) {
			try {
				if (action.kind === 'project' && targets.length !== 1) throw new TableEditError('invalid');
				const receipt = await change(host,row,action,now);
				if (receipt && 'cancelled' in receipt) {
					result.cancelled = true;
					return result;
				}
				if (receipt) paths.add(path);
				result.succeeded.push(row.key);
				// The shared undo service has one slot. Never claim it covers a multi-row edit.
				if (targets.length === 1 && receipt?.undo) {
					try {receipt.undo();} catch {result.undoUnavailable = true;}
				}
			} catch (error) {
				const reason = error instanceof TableEditError ? error.reason :
					error instanceof TaskConflictError ? 'conflict' : action.kind === 'open' ? 'open' : 'write';
				result.failed.push({ row, reason });
			}
		}
	}
	for (const path of paths) {
		try {
			if (host.refresh) await host.refresh(path);
			else await refreshTaskView(host.app, path);
		} catch { result.staleFiles.push(path); }
	}
	if (paths.size) {
		try { host.onRefresh?.(); } catch { result.staleFiles = [...paths]; }
	}
	return result;
}
