import { App, TFile } from 'obsidian';
import { GCTask, type IPluginContext } from '../types';
import { label, membership, readProject, writable } from '../projects/model';
import { serializeTask, TaskUpdates } from './taskSerializer';
import { configuredStatuses } from './taskStatus';
import { taskBodyLines } from './taskParser/step1';
import { parseSingleTaskLine } from './taskParser/main';
import { RegularExpressions } from '../utils/RegularExpressions';
import { isVirtualTask } from './virtualTaskGenerator';

// ==================== 文件级写锁 ====================
// 同一文件的多次更新（如快速连续勾选、批量拖拽）必须串行执行，
// 否则后一次读取会基于前一次写入前的旧内容，整文件覆盖时丢失修改。
const fileWriteLocks = new Map<string, Promise<unknown>>();

export async function withFileLock<T>(filePath: string, fn: () => Promise<T>): Promise<T> {
	const previous = fileWriteLocks.get(filePath) ?? Promise.resolve();
	const run = previous.then(fn, fn);
	const tail = run.catch(() => { });
	fileWriteLocks.set(filePath, tail);
	void tail.then(() => {
		if (fileWriteLocks.get(filePath) === tail) fileWriteLocks.delete(filePath);
	});
	return run;
}

// ==================== 未识别字段保留 ====================
// 序列化是整行重建，只输出已知字段。混合格式任务中的未知 dataview
// 内联字段与非结构化 %%注释%% 不在 GCTask 中，重建时会丢失——
// 这里从原行提取并原样追加回写。
const KNOWN_DV_FIELDS = new Set([
	'priority', 'created', 'start', 'scheduled', 'due',
	'cancelled', 'completion', 'repeat', 'guid',
]);

function extractUnrecognizedTokens(line: string): string[] {
	const tokens: string[] = [];
	let m: RegExpExecArray | null;
	// 未知 [key:: value] 内联字段（%%[key::value]%% 形式由 metadataFields 回写，跳过）
	const dvRegex = /\[([a-zA-Z_][\w-]*)::\s*[^\]]*\]/g;
	while ((m = dvRegex.exec(line))) {
		if (KNOWN_DV_FIELDS.has(m[1].toLowerCase())) continue;
		if (line.includes(`%%${m[0]}%%`)) continue;
		tokens.push(m[0]);
	}
	// 非结构化 %%注释%%（%%[key::value]%% 除外）
	const commentRegex = new RegExp(RegularExpressions.DescriptionExtraction.matchTicktick);
	while ((m = commentRegex.exec(line))) {
		if (!m[1].trim().startsWith('[')) tokens.push(m[0]);
	}
	return tokens;
}

// ==================== 写回后即时刷新 ====================
// 文件修改事件要经过 50ms 防抖 + 75ms maxWait 才回流到视图；
// 用户主动写回（右键命令、表单保存等）完成后调用 refreshTaskView
// 立即重建该文件的 Repository 缓存并推送最新任务，消除 1~2s 的延迟感。

interface PluginTaskCache {
	getTasksByFilePath?: (path: string) => GCTask[];
	refreshFile: (filePath: string) => Promise<void>;
	getAllTasks: (caller?: string) => GCTask[];
}

export function getPluginTaskCache(app: App): PluginTaskCache | null {
	const appWithPlugins = app as App & {
		plugins?: { getPlugin?: (id: string) => { taskCache?: PluginTaskCache } | null };
	};
	return appWithPlugins.plugins?.getPlugin?.('gantt-calendar')?.taskCache ?? null;
}

/**
 * 写回任务文件后的即时刷新：跳过文件事件防抖，立即更新缓存并通知视图。
 */
export async function refreshTaskView(app: App, filePath: string, taskCache = getPluginTaskCache(app)): Promise<void> {
	if (!taskCache?.refreshFile) return;
	const { refreshAfterSave } = await import('./refreshAfterSave');
	await refreshAfterSave(taskCache, filePath);
}

// ==================== 行内容校验 ====================

export function getGlobalTaskFilter(app: App): string {
	const appWithPlugins = app as App & {
		plugins?: { getPlugin?: (id: string) => { settings?: { globalTaskFilter?: string } } | null };
	};
	return appWithPlugins.plugins?.getPlugin?.('gantt-calendar')?.settings?.globalTaskFilter || '';
}

export class TaskConflictError extends Error {}

export function projectValues(task:GCTask) {
	return task.metadataFields?.filter(f=>f.key==='gc-project').map(f=>f.value)??[];
}

/** Preserve Markdown, including unknown tokens, on a project-only edit or move. */
export function changeProjectLink(line:string, value:string|null):string {
	if(value!==null&&!RegularExpressions.projectId.test(value))throw new TaskConflictError('Invalid project');
	const body=line.trimEnd();
	const suffix=line.slice(body.length);
	const field=value===null?'':'%%[gc-project:: '+value+']%%';
	let seen=false;
	const next=body.replace(RegularExpressions.projectField,()=>{
		if(seen)return '';
		seen=true;
		return field;
	});
	return (seen?next.trimEnd():field?body+' '+field:body)+suffix;
}

type FormField = 'description' | 'tags' | 'priority' | 'repeat' | 'status' |
	'createdDate' | 'startDate' | 'dueDate' | 'scheduledDate' | 'completionDate' | 'cancelledDate';

export class TaskEditConflict extends TaskConflictError {
	constructor(readonly field: FormField, readonly latest: GCTask, readonly requested: unknown) {
		super('Edited field changed in the note');
	}
}

/** Check only fields owned by the form, against the file read inside the write lock. */
export function checkFormEdits(original: GCTask, latest: GCTask, patch: TaskUpdates): void {
	const check = (field: FormField, before: unknown, current: unknown, requested: unknown) => {
		if (requested === undefined) return;
		const encode = (value: unknown) => JSON.stringify(value ?? null);
		if (encode(before) !== encode(current) && encode(current) !== encode(requested)) {
			throw new TaskEditConflict(field, latest, requested);
		}
	};
	check('description', original.description, latest.description, patch.content);
	check('tags', original.tags ?? [], latest.tags ?? [], patch.tags);
	check('priority', original.priority ?? 'normal', latest.priority ?? 'normal', patch.priority);
	check('repeat', original.repeat, latest.repeat, patch.repeat);
	check('status', original.status, latest.status, patch.status);
	if (patch.status === 'done' && patch.repeat === undefined && original.repeat !== latest.repeat) {
		throw new TaskEditConflict('repeat', latest, original.repeat);
	}
	for (const field of ['createdDate', 'startDate', 'dueDate', 'scheduledDate', 'completionDate', 'cancelledDate'] as const) {
		if (patch[field] === undefined) continue;
		check(field, original[field], latest[field], patch[field]);
		if (original[field] && latest[field]) {
			check(field, original.datePrecision?.[field] ?? 'day', latest.datePrecision?.[field] ?? 'day', patch.datePrecision?.[field] ?? 'day');
		}
	}
}

export async function readLatestTask(app: App, task: GCTask): Promise<GCTask> {
	const file = app.vault.getAbstractFileByPath(task.filePath);
	if (!(file instanceof TFile)) throw new TaskConflictError(`File not found: ${task.filePath}`);
	return latestTaskInFile(app, task, (await app.vault.read(file)).split('\n'));
}

/** 只接受唯一匹配。即使原行号恰好还是同名任务，也不能据此断定没有发生插行。 */
export function locateTaskLine(lines: readonly string[], task: GCTask, globalFilter: string, cache?: PluginTaskCache | null): number {
	if (isVirtualTask(task) || task.lineNumber <= 0) return -1;
	const candidates: GCTask[] = [];
	for (const i of taskBodyLines(lines)) {
		const parsed = parseSingleTaskLine(lines[i], task.filePath, task.fileName, i + 1, ['tasks', 'dataview'], globalFilter);
		if (!parsed) continue;
		const matches = task.tid ? parsed.tid === task.tid
			: task.feishuGuid ? parsed.feishuGuid === task.feishuGuid
			: parsed.description === task.description;
		if (matches) candidates.push(parsed);
	}
	if (candidates.length === 1) return candidates[0].lineNumber - 1;
	if (!candidates.length || task.tid || task.feishuGuid || !cache) return -1;

	// 同名无标识：仅在选中行和所有同名行的数量、位置、原文与勾选符号都未变时允许操作。
	const cached = cache.getTasksByFilePath?.(task.filePath) ?? cache.getAllTasks('taskUpdater.locateTaskLine');
	const snapshot = new Map<number, GCTask>();
	for (const entry of cached) {
		if (entry.filePath === task.filePath && entry.description === task.description) snapshot.set(entry.lineNumber, entry);
	}
	const unchanged = (entry: GCTask) => {
		const old = snapshot.get(entry.lineNumber);
		return old && old.content === entry.content && old.checkboxSymbol === entry.checkboxSymbol;
	};
	if (snapshot.size !== candidates.length || !unchanged(task) || !candidates.every(unchanged)) return -1;
	if (task.stableId && snapshot.get(task.lineNumber)?.stableId !== task.stableId) return -1;
	return task.lineNumber - 1;
}

/**
 * 确定任务使用的格式
 */
export function determineTaskFormat(
	task: GCTask,
	taskLine: string,
	enabledFormats: string[]
): 'dataview' | 'tasks' {
	// 优先使用任务本身的格式
	let formatToUse: 'dataview' | 'tasks' | undefined = task.format;
	if (!formatToUse) {
		if (/\[(priority|created|start|scheduled|due|cancelled|completion)::\s*[^\]]+\]/.test(taskLine)) {
			formatToUse = 'dataview';
		} else if (/([➕🛫⏳📅❌✅])\s*\d{4}-\d{2}-\d{2}/u.test(taskLine)) {
			formatToUse = 'tasks';
		} else if (enabledFormats.includes('dataview') && enabledFormats.includes('tasks')) {
			// 两者都支持时：如果行中已有方括号则 dataview，否则 tasks
			formatToUse = taskLine.includes('[') ? 'dataview' : 'tasks';
		} else if (enabledFormats.includes('dataview')) {
			formatToUse = 'dataview';
		} else {
			formatToUse = 'tasks';
		}
	}
	return formatToUse;
}

/** 使用宿主原子读改写，兼容只提供 read/modify 的文件接口。提交响应丢失时先核对落盘内容。 */
export async function processTaskFile<T>(
	app: App, file: TFile, edit: (lines: string[]) => T,
	reconcile?: (actual: string[], unchanged: boolean) => T | undefined
): Promise<T> {
	return withFileLock(file.path, async () => {
		let result!: T;
		let original: string | undefined;
		let expected: string | undefined;
		const transform = (content: string) => {
			original = content;
			const lines = content.split('\n');
			result = edit(lines);
			expected = lines.join('\n');
			return expected;
		};
		try {
			if (app.vault.process) await app.vault.process(file, transform);
			else {
				const before = await app.vault.read(file);
				// 旧接口不具备原子性。发现读取期间已有外部编辑时放弃写回。
				if (await app.vault.read(file) !== before) throw new TaskConflictError('File changed before save');
				const after = transform(before);
				if (before !== after) await app.vault.modify(file, after);
			}
		} catch (error) {
			if (expected === undefined) throw error;
			const actual = await app.vault.read(file);
			if (actual !== expected) {
				const restored = reconcile?.(actual.split('\n'), actual === original);
				if (restored !== undefined) return restored;
				if (actual !== original) throw new TaskConflictError('File changed during save');
				throw error;
			}
		}
		return result;
	});
}

export function latestTaskInFile(app: App, task: GCTask, lines: readonly string[]): GCTask {
	const filter = getGlobalTaskFilter(app);
	const index = locateTaskLine(lines, task, filter, getPluginTaskCache(app));
	if (index < 0) throw new TaskConflictError(`Task not found in file or ambiguous: ${task.filePath}:${task.lineNumber}`);
	return parseSingleTaskLine(lines[index], task.filePath, task.fileName, index + 1, ['tasks', 'dataview'], filter, configuredStatuses(app))!;
}

/**
 * 更新任务的完成状态
 *
 * **使用场景**：
 * 1. **BaseViewRenderer.ts:107** - 任务复选框点击事件
 *    - 用户点击任务前的复选框时，调用此函数切换任务完成状态
 *    - 完成时自动添加完成日期（completionDate）
 *    - 取消完成时自动移除完成日期
 *
 * @param app Obsidian App 实例
 * @param task 要更新的任务
 * @param completed 是否完成
 * @param enabledFormats 启用的任务格式
 */
export async function updateTaskCompletion(
	app: App,
	task: GCTask,
	completed: boolean,
	enabledFormats: string[]
): Promise<GCTask> {
	const updates: TaskUpdates = {
		completed,
		status: completed ? 'done' : 'todo',
		completionDate: completed ? new Date() : null,
	};
	// 延迟到达的重复提交不重置已经确认的完成日期。
	return updateTaskProperties(app, task, updates, enabledFormats, latest =>
		latest.completed === completed ? null : { updates });
}

/**
 * 更新任务的日期字段（由日期筛选字段指定）
 *
 * **使用场景**：
 * 1. **WeekView.ts:89** - 拖拽任务到不同日期时，更新任务的日期字段
 * 2. **contextMenu/commands/cancelTask.ts:16** - 右键菜单取消任务时，设置取消日期
 *
 * @param app Obsidian App
 * @param task 任务对象
 * @param dateFieldName 日期字段名（dueDate, startDate, scheduledDate, createdDate, cancelledDate, completionDate）
 * @param newDate 新的日期值
 * @param enabledFormats 启用的任务格式
 */
export async function updateTaskDateField(
	app: App,
	task: GCTask,
	dateFieldName: string,
	newDate: Date,
	enabledFormats: string[]
): Promise<void> {
	const updates: TaskUpdates = {
		[dateFieldName]: newDate
	};

	await updateTaskProperties(app, task, updates, enabledFormats);
}

/** 仅在对应操作存活期间保留实际写入前后行，不附加到缓存任务或持久化数据。 */
export interface PropertyWrite {
	task: GCTask;
	before: GCTask;
	after: GCTask;
	original: string;
	written: string;
}

const propertyWrites = new WeakMap<TaskUpdates, PropertyWrite>();

export function takePropertyWrite(task: GCTask, updates: TaskUpdates): PropertyWrite | undefined {
	const write = propertyWrites.get(updates);
	if (write?.task !== task) return undefined;
	propertyWrites.delete(updates);
	return write;
}

/**
 * 批量更新任务属性（优先级、完成状态、各日期字段）
 * 未提供的字段不做更改；传入 null 的日期字段表示清除该字段。
 */
export async function updateTaskProperties(
	app: App,
	task: GCTask,
	updates: TaskUpdates,
	enabledFormats: string[],
	prepare?: (latest: GCTask, lines: readonly string[]) => {
		updates: TaskUpdates;
		nextOccurrence?: TaskUpdates;
		undo?: PropertyWrite;
		/** Reject a lossy round trip before the host commits the transformed file. */
		validate?: (saved: GCTask) => void;
	} | null
): Promise<GCTask> {
	const file = app.vault.getAbstractFileByPath(task.filePath);
	if (!(file instanceof TFile)) throw new TaskConflictError(`File not found: ${task.filePath}`);
	let receipt: PropertyWrite | undefined;
	const saved = await processTaskFile(app, file, lines => {
		const latest = latestTaskInFile(app, task, lines);
		const change = prepare ? prepare(latest, lines) : { updates };
		if (!change) return { ...latest, stableId: task.stableId };
		const index = latest.lineNumber - 1;
		const line = lines[index];
		const format = determineTaskFormat(latest, line, enabledFormats);
		const marker = line.match(RegularExpressions.taskRegex);
		if (!marker) throw new TaskConflictError('Invalid task format');
		const serialize = (patch: TaskUpdates) => {
			if (patch.projectLink !== undefined) {
				if (JSON.stringify(projectValues(latest))!==JSON.stringify(projectValues(task)))
					throw new TaskConflictError('Project link changed');
				if (Object.keys(patch).length===1) return changeProjectLink(line,patch.projectLink);
			}
			// 日周月视图将拖拽精度附在 task 上，只采纳本次修改的日期字段。
			const precision = { ...latest.datePrecision };
			for (const key of Object.keys(task.datePrecision ?? {}) as (keyof typeof precision)[]) {
				if (patch[key] !== undefined) precision[key] = task.datePrecision?.[key];
			}
			const body = serializeTask(app, latest, { ...patch, datePrecision: { ...precision, ...patch.datePrecision } }, format);
			const extra = extractUnrecognizedTokens(line).filter(token => !body.includes(token));
			return [`${marker[1]}${marker[2]} ${body}`, ...extra].join(' ') + (line.endsWith('\r') ? '\r' : '');
		};
		const undo = change.undo;
		// 仅在实际写入的行仍完全匹配时还原原文，否则只回退目标字段。
		if (undo && line === undo.written && undo.before.filePath === file.path) {
			lines[index] = undo.original;
		} else {
			lines[index] = serialize(change.updates);
		}
		if (change.nextOccurrence) {
			const next=serialize(change.nextOccurrence);
			const host=app as App & {plugins?:{getPlugin?:(key:string)=>IPluginContext|undefined}};
			const projects=host.plugins?.getPlugin?.('gantt-calendar')?.projects?.snapshot();
			if(projects){
				const parsed=parseSingleTaskLine(next,file.path,file.name,index+2,['tasks','dataview'],getGlobalTaskFilter(app),configuredStatuses(app));
				const owner=parsed?membership(parsed,projects):':missing';
				const destination=readProject(file.path,lines);
				const current=projects.byPath.get(file.path);
				if(destination?.id!==current?.id||destination?.status!==current?.status||
					(destination&&(!projects.byId.has(destination.id)||!writable(destination)))||
					(owner!=='none'&&(!projects.byId.has(owner)||!writable(projects.byId.get(owner)!))))
					throw new TaskConflictError(label('closedRepeat'));
			}
			lines.splice(index+1,0,next);
		}
		const updated = parseSingleTaskLine(lines[index], task.filePath, task.fileName, index + 1, ['tasks', 'dataview'], getGlobalTaskFilter(app), configuredStatuses(app));
		if (!updated) throw new TaskConflictError('Invalid task after update');
		change.validate?.(updated);
		const link=change.updates.projectLink;
		if(link!==undefined && !(undo&&line===undo.written&&undo.before.filePath===file.path) && JSON.stringify(projectValues(updated))!==JSON.stringify(link===null?[]:[link]))
			throw new TaskConflictError('Invalid project link');
		if (updates === change.updates && !change.nextOccurrence && !change.undo) receipt = { task, before: latest, after: updated, original: line, written: lines[index] };
		return { ...updated, stableId: task.stableId };
	});
	if (receipt) propertyWrites.set(updates, receipt);
	return saved;
}
