import { mobileFeedback } from '../ui/mobile/feedback';
import { App, Notice, TFile } from 'obsidian';
import { taskBodyLines } from './taskParser/step1';
import { parseSingleTaskLine } from './taskParser/main';
import type { GCTask } from '../types';
import type { TaskUpdates } from './taskSerializer';
import { HierarchyWriteError, setParentByTid } from './taskHierarchyUpdater';
import { projectValues, type PropertyWrite, takePropertyWrite, TaskConflictError, getPluginTaskCache, refreshTaskView, updateTaskProperties, processTaskFile } from './taskUpdater';
import { Logger } from '../utils/logger';
import { i18n } from '../i18n/i18n';

/** 撤销按钮可挂载的 Notice 最小结构。 */
export interface UndoNotice {
	noticeEl: HTMLElement;
	hide?: () => void;
}

export type UndoNoticeFactory = (message: string, timeout?: number) => UndoNotice;
export type UndoButtonFactory = () => HTMLButtonElement;

/** Node 测试环境下没有 document；生产环境通过 Obsidian 全局 createEl 创建真实按钮。 */
function createDefaultUndoButton(): HTMLButtonElement {
	if (typeof document === 'undefined') {
		return {} as unknown as HTMLButtonElement;
	}
	return createEl('button');
}

interface RelationshipSnapshot {
	app: App;
	task: GCTask;
	previous?: string;
	current?: string;
	enabledFormats: string[];
	onRefresh?: () => void;
}

type TaskUndoSnapshot =
	| {type:'move'; restore:()=>Promise<void>}
	| (RelationshipSnapshot & { type: 'relationship' })
	| {
		type: 'properties';
		write?: PropertyWrite;
		app: App;
		oldTask: GCTask;
		updates: TaskUpdates;
		enabledFormats: string[];
		onRefresh: () => void;
	}
	| {
		type: 'delete';
		app: App;
		filePath: string;
		lineIndex: number;
		line: string;
		remainingCopies?: number;
		hadOtherLines?: boolean;
		neighbors?: { before?: string; after?: string };
		onRefresh: () => void;
	};

/**
 * 任务操作撤销服务。
 *
 * 只保留最近一次可撤销操作：新操作会覆盖上一个快照；撤销开始时立即清空槽位，
 * 避免恢复本身失败后被重复触发。
 */
export class TaskUndoService {
	private dismissUndo?: () => void;
	private snapshot: TaskUndoSnapshot | null = null;

	constructor(
		private readonly noticeFactory: UndoNoticeFactory = (message, timeout) => new Notice(message, timeout),
		private readonly buttonFactory: UndoButtonFactory = createDefaultUndoButton,
	) {}

	registerProperty(input: {
		app: App;
		oldTask: GCTask;
		updates: TaskUpdates;
		enabledFormats: string[];
		onRefresh: () => void;
	}, successMessage: string): void {
		const write = takePropertyWrite(input.oldTask, input.updates);
		this.snapshot = {
			type: 'properties',
			write,
			app: input.app,
			oldTask: { ...(write?.before ?? input.oldTask) },
			updates: input.updates,
			enabledFormats: input.enabledFormats,
			onRefresh: input.onRefresh,
		};
		this.showUndoNotice(successMessage);
	}

	registerRelationship(input: RelationshipSnapshot, successMessage: string): void {
		this.snapshot = { ...input, type: 'relationship' };
		this.showUndoNotice(successMessage);
	}

	registerMove(restore:()=>Promise<void>,message:string) {
		this.snapshot={type:'move',restore};
		this.showUndoNotice(message);
	}

	registerDeletedLine(input: Omit<Extract<TaskUndoSnapshot, { type: 'delete' }>, 'type'>, successMessage: string): void {
		this.snapshot = {
			type: 'delete',
			...input,
		};
		this.showUndoNotice(successMessage);
	}

	/** 撤销最近一次操作；没有可撤销操作时返回 false。 */
	async undo(target: TaskUndoSnapshot | null = this.snapshot): Promise<boolean> {
		if (!target || this.snapshot !== target) return false;

		// 先清空槽位：恢复失败时不会再次触发同一条撤销。
		this.snapshot = null;
		this.dismissUndo?.();
		this.dismissUndo = undefined;

		try {
			if (target.type === 'move') await target.restore();
			else if (target.type === 'relationship') {
				const { app, task, previous, current, enabledFormats } = target;
				if (task.parentTid !== current) throw new TaskConflictError('Invalid relationship snapshot');
				await setParentByTid(app, task, previous ?? null, getPluginTaskCache(app)?.getAllTasks('taskUndo.undo') ?? [], enabledFormats);
				await refreshTaskView(target.app, target.task.filePath);
				target.onRefresh?.();
			} else if (target.type === 'properties') {
				await this.undoProperties(target);
			} else {
				await this.undoDeletedLine(target);
			}
			this.result(i18n.t('contextMenu.commands.undoSuccess'), 5000);
			return true;
		} catch (error) {
			Logger.error('taskUndo', 'Failed to undo task operation:', error);
			const conflict = error instanceof TaskConflictError || error instanceof HierarchyWriteError;
			this.result(target.type==='move'&&error instanceof TaskConflictError?error.message:
				conflict ? i18n.t('taskHierarchy.conflict') : i18n.t('contextMenu.commands.undoFailed'), 8000);
			return false;
		}
	}

	private async undoProperties(snapshot: Extract<TaskUndoSnapshot, { type: 'properties' }>): Promise<void> {
		const { app, oldTask, updates, enabledFormats, onRefresh, write } = snapshot;
		// 改名后无标识的任务要用新描述定位。即使有 tid，也不能覆盖第二次改名。
		const target = write?.after ?? (updates.content === undefined ? oldTask : { ...oldTask, description: updates.content });
		await updateTaskProperties(app, target, {}, enabledFormats, latest => {
			if (target.tid !== latest.tid || target.feishuGuid !== latest.feishuGuid) {
				throw new TaskConflictError('Task identity changed again');
			}
			const inverse: TaskUpdates = {};
			for (const key of Object.keys(updates) as (keyof TaskUpdates)[]) {
				if (updates[key] === undefined) continue;
				if (key === 'datePrecision') continue; // Restored per date, never replace unrelated precision.
				if (key === 'projectLink') {
					if (!write || JSON.stringify(projectValues(latest))!==JSON.stringify(projectValues(write.after)))
						throw new TaskConflictError('Project link changed');
					if(projectValues(write.before).length>1 && latest.content!==write.after.content)throw new TaskConflictError('Project conflict');
					inverse.projectLink=projectValues(write.before)[0]??null;
					continue;
				}
				if (key === 'tags') {
					const expected = write ? write.after.tags : updates.tags;
					if (JSON.stringify(latest.tags ?? []) !== JSON.stringify(expected ?? [])) throw new TaskConflictError('Tags changed again');
					inverse.tags = oldTask.tags ?? [];
					continue;
				}
				if (key === 'repeat') {
					const expected = write ? write.after.repeat : updates.repeat;
					if ((latest.repeat ?? null) !== (expected ?? null)) throw new TaskConflictError('Repeat rule changed again');
					inverse.repeat = oldTask.repeat ?? null;
					continue;
				}
				if (key === 'content') {
					if (latest.description !== target.description ||
						(!oldTask.tid && !oldTask.feishuGuid && latest.lineNumber !== oldTask.lineNumber)) {
						throw new TaskConflictError('Task renamed again');
					}
					inverse.content = oldTask.description;
				} else if (key === 'createdDate' || key === 'startDate' || key === 'scheduledDate' ||
					key === 'dueDate' || key === 'completionDate' || key === 'cancelledDate') {
					const expected = write ? write.after[key] : updates[key];
					if (write && write.after.datePrecision?.[key] !== latest.datePrecision?.[key]) {
						throw new TaskConflictError('Task date precision changed again');
					}
					const actual = latest[key];
					if (expected ? !actual || expected.toDateString() !== actual.toDateString() ||
						(latest.datePrecision?.[key] === 'time' && (expected.getHours() !== actual.getHours() ||
							expected.getMinutes() !== actual.getMinutes())) : actual) {
						throw new TaskConflictError('Task date changed again');
					}
					inverse[key] = oldTask[key] ?? null;
					if (oldTask.datePrecision?.[key]) {
						inverse.datePrecision = { ...inverse.datePrecision, [key]: oldTask.datePrecision[key] };
					}
				} else {
					if (key === 'priority' && latest.priority !== updates.priority) throw new TaskConflictError('Task priority changed again');
					if (key === 'status') {
						if (latest.status !== updates.status || (write && latest.checkboxSymbol !== write.after.checkboxSymbol)) {
							throw new TaskConflictError('Task status changed again');
						}
						inverse.checkboxSymbol = oldTask.checkboxSymbol;
					}
					Object.assign(inverse, { [key]: oldTask[key] });
				}
			}
			return { updates: inverse, undo: write };
		});
		await refreshTaskView(app, oldTask.filePath);
		onRefresh();
	}

	private async undoDeletedLine(snapshot: Extract<TaskUndoSnapshot, { type: 'delete' }>): Promise<void> {
		const { app, filePath, lineIndex, line, onRefresh } = snapshot;
		const file = app.vault.getAbstractFileByPath(filePath);
		if (!(file instanceof TFile)) {
			throw new Error(`Cannot undo deleted task: file not found: ${filePath}`);
		}

		await processTaskFile(app, file, lines => {
			const deleted = parseSingleTaskLine(line, filePath);
			if (deleted?.tid || deleted?.feishuGuid) {
				for (const index of taskBodyLines(lines)) {
					const current = parseSingleTaskLine(lines[index], filePath);
					if ((deleted.tid && current?.tid === deleted.tid) ||
						(deleted.feishuGuid && current?.feishuGuid === deleted.feishuGuid)) {
						throw new TaskConflictError('Deleted task already restored');
					}
				}
			}
			if (lines.filter(existing => existing === line).length !== (snapshot.remainingCopies ?? 0)) {
				throw new TaskConflictError('Deleted line count changed');
			}
			if (!snapshot.hadOtherLines && lines.length === 1 && lines[0] === '') lines.length = 0;
			const insertIndex = Math.max(0, Math.min(lineIndex, lines.length));
			const context = snapshot.neighbors;
			if (context && (lines[insertIndex - 1] !== context.before || lines[insertIndex] !== context.after)) {
				throw new TaskConflictError('Deleted task location changed');
			}
			lines.splice(insertIndex, 0, line);
			for (const index of taskBodyLines(lines)) {
				if (index === insertIndex) return;
			}
			throw new TaskConflictError('Cannot restore a task outside the note body');
		});

		await refreshTaskView(app, filePath);
		onRefresh();
	}

	private result(message: string, timeout: number) {
		if (!mobileFeedback('message', { message, timeout })) this.noticeFactory(message, timeout);
	}

	private showUndoNotice(message: string): void {
		const snapshot = this.snapshot;
		this.dismissUndo = mobileFeedback('undo', {
			message, timeout: 8000,
			action: { label: i18n.t('contextMenu.commands.undoAction'), icon: 'undo-2', run: () => void this.undo(snapshot) },
		});
		if (this.dismissUndo) return;
		const notice = this.noticeFactory(message, 8000);
		const button = this.buttonFactory();
		button.textContent = snapshot?.type === 'relationship' ? i18n.t('taskHierarchy.undoLink') : i18n.t('contextMenu.commands.undoAction');
		button.onclick = () => {
			notice.hide?.();
			void this.undo(snapshot);
		};
		notice.noticeEl.appendChild(button);
	}
}

/** 全局单槽撤销服务。 */
export const taskUndo = new TaskUndoService();
