import { notifyTask } from '../ui/mobile/feedback';
/**
 * Daily Note Helper
 *
 * 处理 Daily Note 的检测、创建和任务插入逻辑
 */

import { App, TFile, TFolder } from 'obsidian';
import type { GanttCalendarSettings } from '../settings';
import { i18n } from '../i18n/i18n';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import { HierarchyWriteError, prepareParent } from '../tasks/taskHierarchyUpdater';
import { getPluginTaskCache, processTaskFile, refreshTaskView, TaskConflictError } from '../tasks/taskUpdater';
import { taskBodyLines } from '../tasks/taskParser/step1';
import { parseSingleTaskLine } from '../tasks/taskParser/main';
import { serializeTask } from '../tasks/taskSerializer';
import type { GCTask, IPluginContext } from '../types';
import { label, projectInsertion, readProject, writable, type Project } from '../projects/model';
import type { DailyNoteIndex } from './dailyNoteSettingsBridge';
import { getDailyNote as getDailyNoteFromIndex, createDailyNote } from 'obsidian-daily-notes-interface';
import { showConfirmDialog } from '../ui/modals/ConfirmDialog';

/**
 * 搜索结果接口
 */
export interface DailyNoteSearchResult {
	file: TFile;
	relativePath: string; // 相对于指定根文件夹的路径
}

/**
 * 递归搜索指定文件夹及其子文件夹中的 Daily Note 文件
 *
 * @param app Obsidian App 实例
 * @param rootFolderPath 根文件夹路径
 * @param fileName 目标文件名（如 '2026-01-23.md'）
 * @returns 找到的文件信息，如果未找到则返回 null
 */
export function findDailyNoteRecursive(
	app: App,
	rootFolderPath: string,
	fileName: string
): DailyNoteSearchResult | null {
	const rootFolder = app.vault.getAbstractFileByPath(rootFolderPath);

	if (!rootFolder || !(rootFolder instanceof TFolder)) {
		return null;
	}

	// 使用深度优先搜索递归查找
	return searchFolderRecursive(rootFolder, fileName, rootFolderPath);
}

/**
 * 递归搜索文件夹
 */
function searchFolderRecursive(
	folder: TFolder,
	targetFileName: string,
	rootPath: string
): DailyNoteSearchResult | null {
	// 检查文件夹中的所有子文件
	for (const child of folder.children) {
		// 如果是目标文件，直接返回
		if (child instanceof TFile && child.name === targetFileName) {
			return {
				file: child,
				relativePath: child.path.substring(rootPath.length + 1)
			};
		}

		// 如果是子文件夹，递归搜索
		if (child instanceof TFolder) {
			const result = searchFolderRecursive(child, targetFileName, rootPath);
			if (result) {
				return result;
			}
		}
	}

	return null;
}

/**
 * 新任务数据接口
 */
export interface CreateTaskData {
	projectLink?:string|null;
	onDailyCreated?:(file:TFile)=>Promise<boolean>;
	validateTarget?:(file:TFile,declared:Project|undefined)=>void;
	status?: string;
	receipt?: CreationReceipt;
	parent?: GCTask;
	description: string;
	priority?: 'highest' | 'high' | 'medium' | 'low' | 'lowest';
	repeat?: string;
	createdDate: Date;
	startDate?: Date | null;
	scheduledDate?: Date | null;
	dueDate: Date | null;
	completionDate?: Date | null;
	cancelledDate?: Date | null;
	tags?: string[];
	datePrecision?: Record<string, 'day' | 'time'>;
}

/** Resolve the same file for both the route preview and the actual manual daily-note write. */
export function manualDay(app:App,settings:GanttCalendarSettings,date:Date) {
	const folder=settings.dailyNotePath??'DailyNotes';
	const prefix=folder&&folder!=='/'?(folder.endsWith('/')?folder:folder+'/'):'';
	const relative=formatDate(date,settings.dailyNoteNameFormat||'yyyy-MM-dd')+'.md';
	const name=relative.split('/').pop();
	const candidates=app.vault.getMarkdownFiles().filter(f=>f.path.startsWith(prefix)&&f.name===name);
	return {path:candidates[0]?.path??prefix+relative,file:candidates[0],ambiguous:candidates.length>1};
}

/**
 * 在 Daily Note 中创建任务
 * 支持 Obsidian 核心日记插件、Periodic Notes 插件和手动配置
 *
 * @param app Obsidian App 实例
 * @param taskData 任务数据
 * @param settings 插件设置
 * @param dailyNoteIndex 日记索引缓存（Obsidian 模式时使用）
 * @returns 实际插入的新任务，用户取消时返回 null
 */
export async function createTaskInDailyNote(
	app: App,
	taskData: CreateTaskData,
	settings: GanttCalendarSettings,
	dailyNoteIndex?: DailyNoteIndex
): Promise<GCTask | null> {
	if (settings.followObsidianDailyNote && dailyNoteIndex) {
		// Obsidian 模式：使用 obsidian-daily-notes-interface
		const momentDate = window.moment();
		const dailyNotes = dailyNoteIndex.getIndex();
		let file = getDailyNoteFromIndex(momentDate, dailyNotes);

		if (!file) {
			// 弹出确认对话框
			const confirmed = await showConfirmDialog(
				app, 'Daily Note 不存在', '当天的 Daily Note 尚未创建，是否现在创建？',
				{ confirmText: '创建', cancelText: '取消' }
			);
			if (!confirmed) {
				notifyTask(i18n.t('dailyNote.createCancelled'));
				return null;
			}
			file = await createDailyNote(momentDate);
			dailyNoteIndex.invalidate();
			if(file && taskData.onDailyCreated && !await taskData.onDailyCreated(file))return null;
		}

		return file ? insertTaskToFile(app, file, taskData, settings) : null;
	}

	// 手动模式
	const {file,path,ambiguous}=manualDay(app,settings,new Date());
	if(ambiguous)throw new TaskConflictError(label('dailyConflict'));
	return file?insertTaskToFile(app,file,taskData,settings):handleMissingDailyNote(app,path,taskData,settings);
}

/**
 * 处理 Daily Note 不存在的情况
 * @returns 实际插入的新任务，用户取消时返回 null
 */
async function handleMissingDailyNote(
	app: App,
	filePath: string,
	taskData: CreateTaskData,
	settings: GanttCalendarSettings
): Promise<GCTask | null> {
	// 弹出确认对话框
	const confirmed = await showConfirmDialog(
		app, 'Daily Note 不存在', '当天的 Daily Note 尚未创建，是否现在创建？',
		{ confirmText: '创建', cancelText: '取消' }
	);

	if (!confirmed) {
		notifyTask(i18n.t('dailyNote.createCancelled'));
		return null;
	}

	await createDailyNoteFromTemplate(app, filePath, settings.dailyNoteTemplatePath);
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) throw new TaskConflictError(filePath);
	if(taskData.onDailyCreated && !await taskData.onDailyCreated(file))return null;
	return insertTaskToFile(app, file, taskData, settings);
}

/**
 * 使用模板文件创建 Daily Note
 */
async function createDailyNoteFromTemplate(
	app: App,
	filePath: string,
	templatePath: string
): Promise<void> {
	// 确保文件夹存在
	const folderPath = filePath.split('/').slice(0, -1).join('/');
	if (folderPath) {
		const folder = app.vault.getAbstractFileByPath(folderPath);
		if (!folder) {
			await app.vault.createFolder(folderPath);
		}
	}

	let content = '';

	if (templatePath) {
		const templateFile = app.vault.getAbstractFileByPath(templatePath);
		if (templateFile instanceof TFile) {
			content = await app.vault.read(templateFile);
			content = replaceTemplateVariables(content, filePath);
		} else {
			throw new Error(`模板文件未找到: ${templatePath}`);
		}
	}

	await app.vault.create(filePath, content);
}

/**
 * 替换模板变量
 * 支持 {{date}}、{{time}}、{{title}}、{{date:FORMAT}}、{{yesterday}}、{{tomorrow}}
 */
function replaceTemplateVariables(content: string, filePath: string): string {
	const moment = window.moment;
	const date = moment();
	const filename = filePath.split('/').pop()!.replace(/\.md$/, '');

	// 先处理带格式和偏移的复杂模式 {{date:FORMAT}}、{{date+1d:FORMAT}}
	content = content.replace(
		/{{\s*(date|time)\s*(([+-]\d+)([yqmwdhs]))?\s*(:.+?)?}}/gi,
		(_match: string, _key: string, _calc?: string, delta?: string, unit?: string, fmt?: string) => {
			const current = date.clone();
			if (delta && unit) {
				current.add(parseInt(delta, 10), unit as unknown as 'y' | 'Q' | 'M' | 'w' | 'd' | 'h' | 'm' | 's' | 'ms');
			}
			if (fmt) {
				return current.format(fmt.substring(1).trim());
			}
			return current.format('YYYY-MM-DD');
		}
	);

	content = content.replace(/{{\s*date\s*}}/gi, filename);
	content = content.replace(/{{\s*time\s*}}/gi, moment().format('HH:mm'));
	content = content.replace(/{{\s*title\s*}}/gi, filename);
	content = content.replace(/{{\s*yesterday\s*}}/gi, date.clone().subtract(1, 'day').format('YYYY-MM-DD'));
	content = content.replace(/{{\s*tomorrow\s*}}/gi, date.clone().add(1, 'day').format('YYYY-MM-DD'));

	return content;
}

/** 保留在当前表单。提交结果不明时重试只能核对这一次插入，不能再次追加。 */
export interface CreationReceipt {
	pending?: { task: GCTask; line: string; count: number; above?: string; below?: string };
}

function recoverCreation(receipt: CreationReceipt, lines: string[]): GCTask {
	const { task, line, count, above, below } = receipt.pending!;
	const matches = lines.flatMap((candidate, i) => candidate === line ? [i] : []);
	const located = matches.filter(i => !count || (lines[i - 1] === above && lines[i + 1] === below));
	if (matches.length !== count + 1 || located.length !== 1) throw new TaskConflictError('Ambiguous insertion');
	return { ...task, lineNumber: located[0] + 1 };
}

export async function createTaskInProject(plugin:IPluginContext, target:Project, data:CreateTaskData):Promise<GCTask|null>{
	const latest=plugin.projects?.snapshot().byId.get(target.id);
	const file=plugin.app.vault.getFileByPath(target.path);
	if(!latest || !file || latest.path!==target.path || latest.status!==target.status || !writable(latest))
		throw new TaskConflictError(label('invalid'));
	return insertTaskToFile(plugin.app,file,data,plugin.settings,target);
}

export async function insertTaskToFile(
	app: App,
	file: TFile,
	data: CreateTaskData,
	settings: GanttCalendarSettings,
	project?: Project,
	atEnd=false
): Promise<GCTask> {
	const formats = settings.enabledTaskFormats ?? ['tasks'];
	const receipt = data.receipt ?? {};
	if (receipt.pending) {
		if (receipt.pending.task.filePath !== file.path) throw new TaskConflictError('Creation target changed');
		return recoverCreation(receipt, (await app.vault.read(file)).split('\n'));
	}
	const parent = data.parent;
	const parentTid = parent && await prepareParent(
		app, parent, getPluginTaskCache(app)?.getAllTasks('dailyNoteHelper.insertTaskToFile') ?? [], formats
	);

	try {
		return await processTaskFile(app, file, lines => {
			if(project && file.path!==project.path) throw new TaskConflictError(label('invalid'));
			const declared=readProject(file.path,lines);
			data.validateTarget?.(file,declared);
			if(declared && (!declared.id||!writable(declared)))throw new TaskConflictError(label('invalid'));
			const heading = project || atEnd ? undefined : settings.newTaskHeading;
			const headingIndex = heading ? findHeadingIndex(lines, heading) : -1;
			if (heading && headingIndex === -1) {
				lines.push('', heading.startsWith('#') ? heading : `## ${heading}`, '');
			} else if (!project && !heading && lines[lines.length - 1].trim()) {
				lines.push('');
			}
			const index = project ? projectInsertion(lines,project,settings.projectHeading) : headingIndex === -1 ? lines.length : findLastContentLineIndex(lines, headingIndex) + 1;
			const task: GCTask = {
				filePath: file.path, fileName: file.name, lineNumber: index + 1,
				content: data.description, description: data.description,
				priority: data.priority ?? 'normal', completed: false,
				metadataFields: parentTid ? [{ key: 'parent', value: parentTid }] : undefined,
			};
			const format = formats.includes('dataview') ? 'dataview' : 'tasks';
			if(!project && declared && data.projectLink===undefined) task.metadataFields=[...task.metadataFields??[],{key:'gc-project',value:'none'}];
			const body = serializeTask(app, task, data, format);
			const line = `- ${body}`;
			const created = parseSingleTaskLine(line, file.path, file.name, index + 1, ['tasks', 'dataview'], settings.globalTaskFilter, settings.taskStatuses);
			const links=created?.metadataFields?.filter(f=>f.key==='gc-project')??[];
			if(links.length>1 || (data.validateTarget || project) && (links[0]?.value??null)!==(data.projectLink??null))
				throw new TaskConflictError(label('invalid'));
			if(data.validateTarget){
				const probe=lines.slice();
				probe.splice(index,0,line);
				if(!Array.from(taskBodyLines(probe)).includes(index))throw new TaskConflictError(label('ambiguous'));
			}
			if (!created || created.parentTid !== parentTid) throw new TaskConflictError('Invalid task');
			receipt.pending = {
				task: created, line, count: lines.filter(existing => existing === line).length,
				above: lines[index - 1], below: lines[index],
			};
			lines.splice(index, 0, line);
			return created;
		}, (actual, unchanged) => {
			if (!unchanged) return recoverCreation(receipt, actual);
			receipt.pending = undefined;
			return undefined;
		});
	} catch (error) {
		if (!parent || error instanceof TaskConflictError) throw error;
		throw new HierarchyWriteError('child-create-failed', (error as Error).message);
	} finally {
		// 子项失败仍刷新已分配的父标识，重试时沿用该标识。
		if (parent && !parent.tid) await refreshTaskView(app, parent.filePath);
	}
}

/**
 * 查找标题行索引
 */
function findHeadingIndex(lines: string[], heading: string): number {
	// 移除 ## 前缀（如果用户输入了）
	const cleanHeading = heading.replace(/^#+\s*/, '').trim();
	const headingRegex = new RegExp(`^#{1,6}\\s+${cleanHeading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
	return lines.findIndex(line => headingRegex.test(line));
}

/**
 * 查找标题后的最后一个内容行索引
 */
function findLastContentLineIndex(lines: string[], startIdx: number): number {
	let lastContentIdx = startIdx;

	for (let i = startIdx + 1; i < lines.length; i++) {
		const line = lines[i];

		// 遇到同级或更高级标题则停止
		if (/^#{1,2}\s/.test(line)) {
			break;
		}

		// 记录最后一个非空行
		if (line.trim()) {
			lastContentIdx = i;
		}
	}

	return lastContentIdx;
}
