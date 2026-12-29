import { TaskSnapshot, revision, type Row } from './TaskSnapshot';
/**
 * MarkdownDataSource - Markdown 数据源
 *
 * 适配现有的 Markdown 文件解析功能，将其封装为数据源接口。
 *
 * 职责：
 * - 扫描 Markdown 文件并解析任务
 * - 监听文件变化（modify、delete、rename）
 * - 检测任务变化并发布事件
 * - 复用现有的 parseTasksFromListItems 函数
 * - 直接使用 GCTask 格式，无需转换
 *
 * 【内存优化】
 * - 文件缓存只存储任务 ID 引用，不存储完整 GCTask 对象
 * - 完整任务由 TaskRepository 统一存储
 */

import { App, TFile, EventRef } from 'obsidian';
import { v4 as uuidv4 } from 'uuid';
import { processTaskFile, updateTaskProperties } from '../tasks/taskUpdater';
import { serializeTask, type TaskUpdates } from '../tasks/taskSerializer';
import { parseSingleTaskLine } from '../tasks/taskParser/main';
import { parseTaskLine, taskBodyLines } from '../tasks/taskParser/step1';
import { setMetadataField } from '../tasks/taskMetadata';
import { configuredStatuses } from '../tasks/taskStatus';
import { parseTasksFromListItems } from '../tasks/taskParser/main';
import { areTasksEqual } from '../tasks/taskUtils';
import type { TaskFormatType } from '../tasks/taskSerializerSymbols';
import { EventBus } from './EventBus';
import type { GCTask } from '../types';
import {
	DataSourceChanges,
	DataSourceConfig,
	TaskChanges
} from './types';
import { IDataSource, ChangeEventHandler } from './IDataSource';
import { Logger } from '../utils/logger';
import { assignStableIds, fingerprintTask } from './taskIdentity';

/**
 * 生成任务ID
 */
function generateTaskId(task: GCTask): string {
	return `${task.filePath}:${task.lineNumber}`;
}

/**
 * Markdown 文件缓存
 *
 * 【内存优化】只存储任务 ID 引用，不存储完整对象
 * 完整的 GCTask 由 TaskRepository 统一管理
 */
interface MarkdownFileCache {
	revision: string;
	rows: Row[];
	taskIds: string[];      // 任务ID列表
	lastModified: number;   // 文件修改时间
	taskCount: number;      // 任务数量（用于快速判断）
	// 与 taskIds 同序的轻量指纹：修改事件中用于字段级 diff，
	// 未变化的任务不再进入 updated（事件风暴修复）
	taskFingerprints: string[];
	// 上一次解析出的任务对象（与仓库共享引用，不额外复制内容）：
	// 新一轮解析要用它做身份匹配，把 stableId 沿用到下移/编辑后的任务上
	tasks: GCTask[];
}

/**
 * 生成任务的轻量指纹：覆盖视图渲染依赖的全部字段。
 * content 已包含描述/标签/状态标记原文；datePrecision 影响时间显示；
 * metadataFields 含同步 GUID。任一字段变化指纹即变化。
 */
/**
 * Markdown 数据源
 */
export class MarkdownDataSource implements IDataSource {
	readonly sourceId = 'markdown';
	readonly sourceName = 'Markdown Files';
	readonly isReadOnly = false;

	private app: App;
	private config: DataSourceConfig;
	private cache: Map<string, MarkdownFileCache> = new Map();
	private eventBus: EventBus;
	private changeHandler?: ChangeEventHandler;

	// 性能优化：防抖处理文件修改事件
	private debounceTimers: Map<string, number> = new Map();
	private readonly DEBOUNCE_MS = 50;
	/** 防抖最大等待：连续编辑下最迟重解析间隔 */
	private readonly MAX_WAIT_MS = 500;
	/** 各文件防抖窗口首次事件时间（maxWait 用） */
	private debounceFirstAt: Map<string, number> = new Map();
	// 显式写后重读与后台文件事件共用同一队列，避免迟到结果冲掉更新的状态。
	private readonly refreshes = new Map<string, Promise<void>>();
	// 防止重复注册事件监听器
	readonly snapshot: TaskSnapshot;
	onPreview?: (tasks: GCTask[]) => void;
	private forceRescan = false;
	private statusKey = '';
	private fileWatchersRegistered: boolean = false;
	// 保存事件监听器引用，用于清理
	private vaultEventRefs: EventRef[] = [];
	private metadataRef?: EventRef;
	private scanning?: { changed: Set<string>; pending: Set<string>; negative: Map<string, string> };
	/**
	 * 生命周期代际（TSK-153）：destroy 时递增，使所有在途的读取、扫描与 rename 解析失效。
	 * 旧代的结果返回后不得写缓存、发布变更或通知订阅；重建后的新一代只含新数据。
	 */
	private generation = 0;

	constructor(app: App, eventBus: EventBus, config: DataSourceConfig) {
		this.app = app;
		this.snapshot = new TaskSnapshot(app);
		this.eventBus = eventBus;
		this.config = config;
	}

	private statusMappingKey(): string {
		return JSON.stringify(configuredStatuses(this.app)?.map(({ key, symbol }) => [key, symbol]) ?? []);
	}

	hasStatusChanges(): boolean {
		return this.statusKey !== this.statusMappingKey();
	}

	/**
	 * 初始化数据源
	 */
	async initialize(config: DataSourceConfig): Promise<void> {
		Logger.debug('MarkdownDataSource', 'initialize() started');
		const scanStartTime = performance.now();

		// 【性能优化】仅当筛选符、格式或状态映射变化时强制重扫：
		// 配置不变（如无关设置的保存触发重初始化）时，mtime 未变的文件
		// 可直接跳过重解析（配合 scanAllFiles 的增量跳过），
		// 大库的重初始化从全量扫描降为只扫变更文件
		const statusKey = this.statusMappingKey();
		const configChanged = this.forceRescan || this.statusKey !== statusKey ||
			this.config.globalFilter !== config.globalFilter ||
			(this.config.enabledFormats || []).join(',') !== (config.enabledFormats || []).join(',');

		this.forceRescan = configChanged;
		this.config = config;

		if (!this.fileWatchersRegistered) {
			this.setupFileWatchers();
			this.fileWatchersRegistered = true;
		}

		const scan = { changed: new Set<string>(), pending: new Set<string>(), negative: new Map<string, string>() };
		this.scanning = scan;
		this.snapshot.start(JSON.stringify([statusKey, config.globalFilter, config.enabledFormats]));
		try {
			const staged = await this.scanAllFiles(configChanged);
			if (this.scanning !== scan) return;
			while (scan.pending.size) {
				const paths = [...scan.pending];
				scan.pending.clear();
				await this.pool(paths, async path => {
					scan.changed.delete(path);
					const parsed = await this.parseFileFromContent(path);
					staged.set(path, parsed?.cache ?? null);
				});
				if (this.scanning !== scan) return;
			}
			const deleted: GCTask[] = [];
			const allTasks: GCTask[] = [];
			// 读取整轮成功后才发布。期间发生的显式刷新、删除和移动优先。
			for (const [path, next] of staged) {
				if (scan.changed.has(path)) continue;
				const old = this.cache.get(path);
				if (old) {
					const ids = new Set(next?.taskIds);
					for (const task of old.tasks) {
						if (!ids.has(generateTaskId(task))) deleted.push(task);
					}
				}
				if (next) allTasks.push(...next.tasks);
			}
			await this.notifyInitialTasks(allTasks, deleted);
			if (this.scanning !== scan) return;
			for (const [path, next] of staged) {
				if (scan.changed.has(path)) continue;
				this.snapshot.update(path, next ? [next.revision, next.rows] : undefined);
				if (next) this.cache.set(path, next);
				else this.cache.delete(path);
			}
			this.snapshot.prune(new Set(this.cache.keys()));
			this.statusKey = statusKey;
			this.forceRescan = false;
		} catch (error) {
			if (this.scanning === scan) {
				this.forceRescan = true;
				for (const path of scan.pending) {
					const file = this.app.vault.getAbstractFileByPath(path);
					if (file instanceof TFile) this.scheduleBackgroundRead(file);
				}
			}
			throw error;
		} finally {
			if (this.scanning === scan) this.scanning = undefined;
		}
		await this.pool([...scan.pending], path => this.processFileModification(path));

		const scanElapsed = performance.now() - scanStartTime;
		Logger.stats('MarkdownDataSource', `initialize() completed in ${scanElapsed.toFixed(2)}ms`);
	}

	/**
	 * 通知初始任务（用于初始化时）
	 * 【性能优化】直接使用扫描阶段收集的任务，避免重复解析
	 */
	private async notifyInitialTasks(allTasks: GCTask[], deleted: GCTask[]): Promise<void> {
		if (!this.changeHandler) {
			return;
		}

		await this.changeHandler({
			sourceId: this.sourceId,
			created: allTasks,
			updated: [],
			deleted
		}, { initial: true });
	}

	/**
	 * 获取所有任务
	 */
	async getTasks(): Promise<GCTask[]> {
		const tasks: GCTask[] = [];

		// 需要重新解析文件获取完整任务
		for (const [filePath] of this.cache) {
			if (filePath === this.config.syncTargetFile || !this.cache.get(filePath)?.taskCount) continue;
			const fileTasks = await this.parseFile(filePath);
			if (fileTasks) {
				tasks.push(...fileTasks);
			}
		}

		const target = this.config.syncTargetFile && this.app.vault.getAbstractFileByPath(this.config.syncTargetFile);
		if (target instanceof TFile) {
			const lines = (await this.app.vault.read(target)).split('\n');
			const formats = (this.config.enabledFormats ?? ['tasks', 'dataview']) as TaskFormatType[];
			for (const index of taskBodyLines(lines)) {
				const parsed = parseSingleTaskLine(lines[index], target.path, target.basename, index + 1,
					formats, this.config.globalFilter, configuredStatuses(this.app));
				if (parsed) tasks.push(parsed);
			}
		}
		return tasks;
	}

	/**
	 * 监听数据变化
	 */
	onChange(handler: ChangeEventHandler): void {
		this.changeHandler = handler;
	}

	setSyncTargetFile(path?: string): void {
		this.config = { ...this.config, syncTargetFile: path };
	}

	private syncIdentity(task: GCTask): string {
		return task.tid ? task.filePath + ':tid:' + task.tid : generateTaskId(task);
	}

	async createTask(task: GCTask): Promise<string> {
		const target = this.config.syncTargetFile;
		if (!target) throw new Error('Markdown synchronization target file is required');
		const file = this.app.vault.getAbstractFileByPath(target);
		if (!(file instanceof TFile)) throw new Error('Markdown synchronization target file does not exist: ' + target);
		const formats = (this.config.enabledFormats ?? ['tasks', 'dataview']) as TaskFormatType[];
		const tid = uuidv4();
		const actual = await processTaskFile(this.app, file, lines => {
			const line = '- ' + serializeTask(this.app, task, {
				content: task.description, completed: task.completed,
				metadataFields: setMetadataField(undefined, 'tid', tid),
			}, formats[0] ?? 'tasks');
			const index = lines.length && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
			const newline = lines.some(item => item.endsWith('\r')) ? '\r' : '';
			lines.splice(index, 0, line + newline);
			if (![...taskBodyLines(lines)].includes(index)) throw new Error('Cannot append a synchronized task inside a code fence');
			const parsed = parseSingleTaskLine(lines[index], file.path, file.basename, index + 1, formats, this.config.globalFilter, configuredStatuses(this.app));
			if (!parsed || parsed.tid !== tid) throw new Error('Invalid synchronized task');
			return parsed;
		});
		await this.processFileModification(file.path);
		return this.syncIdentity(actual);
	}

	async updateTask(taskId: string, changes: TaskChanges, expected?: GCTask): Promise<void> {
		const candidates = expected ? [expected].filter(task => this.syncIdentity(task) === taskId)
			: [...this.cache.values()].flatMap(entry => entry.tasks).filter(task => this.syncIdentity(task) === taskId);
		if (candidates.length !== 1) throw new Error('Markdown task identity missing or ambiguous: ' + taskId);
		const [task] = candidates;
		const { description, priority, ...rest } = changes;
		const updates: TaskUpdates = { ...rest, content: description, priority: priority as TaskUpdates['priority'] };
		for (const field of ['createdDate', 'startDate', 'scheduledDate', 'dueDate', 'completionDate', 'cancelledDate'] as const) {
			if (Object.prototype.hasOwnProperty.call(changes, field) && changes[field] === undefined) updates[field] = null;
		}
		await updateTaskProperties(this.app, task, updates, this.config.enabledFormats ?? ['tasks', 'dataview'], latest => {
			if (latest.tid !== task.tid || latest.content !== task.content) throw new Error('Markdown task changed during synchronization');
			return { updates };
		});
		await this.processFileModification(task.filePath);
	}
	/**
	 * 删除任务（暂不实现）
	 */
	async deleteTask(taskId: string): Promise<void> {
		throw new Error('Deleting tasks directly in Markdown files is not yet supported');
	}

	/**
	 * 获取同步状态
	 */
	async getSyncStatus(): Promise<{
		lastSyncAt?: Date;
		syncDirection: 'bidirectional' | 'import-only' | 'export-only';
		conflictResolution: 'local-win' | 'remote-win' | 'manual';
	}> {
		return {
			syncDirection: 'import-only',
			conflictResolution: 'local-win'
		};
	}

	/**
	 * 处理文件修改
	 * 【修复Bug 2】将文件处理逻辑提取为独立方法，支持待处理队列机制
	 *
	 * 工作流程：
	 * 1. 标记文件为处理中
	 * 2. 获取旧任务ID列表
	 * 3. 解析新任务
	 * 4. 检测变化并通知
	 * 5. 清除处理中标记
	 * 6. 如果有待处理标记，递归重新检查（避免遗漏快速连续的修改）
	 */

	/**
	 * 带重置与 maxWait 的文件级防抖。
	 * 纯 trailing 防抖在连续编辑（间隔 < DEBOUNCE_MS）下会无限期推迟重解析，
	 * 首次事件后最多 MAX_WAIT_MS 强制冲刷一次，保证视图数据最迟刷新间隔。
	 * 取 min：孤立事件按 DEBOUNCE_MS 快速响应；突发临近 maxWait 截止点时
	 * 截止项归零强制冲刷（若取 max，孤立事件反而要等满 MAX_WAIT_MS）。
	 */
	private scheduleFileDebounce(path: string, run: () => void): void {
		const now = Date.now();
		const firstAt = this.debounceFirstAt.get(path) ?? now;
		this.debounceFirstAt.set(path, firstAt);
		const delay = Math.min(this.DEBOUNCE_MS, Math.max(0, this.MAX_WAIT_MS - (now - firstAt)));

		const existing = this.debounceTimers.get(path);
		if (existing !== undefined) window.clearTimeout(existing);

		const timer = window.setTimeout(() => {
			this.debounceTimers.delete(path);
			this.debounceFirstAt.delete(path);
			run();
		}, delay);
		this.debounceTimers.set(path, timer);
	}

	async processFileModification(filePath: string): Promise<void> {
		const previous = this.refreshes.get(filePath);
		const read = () => this.readAndPublish(filePath);
		const pending = previous ? previous.then(read, read) : read();
		this.refreshes.set(filePath, pending);
		try {
			await pending;
		} finally {
			if (this.refreshes.get(filePath) === pending) this.refreshes.delete(filePath);
		}
	}

	private async readAndPublish(filePath: string): Promise<void> {
		const generation = this.generation;
		const before = this.cache.get(filePath);
		let parsed = await this.parseFileFromContent(filePath);
		// 读取期间数据源已销毁或重建：旧代结果直接丢弃。
		if (generation !== this.generation) return;
		// A scan may have committed a newer snapshot during this read.
		if (before !== this.cache.get(filePath)) parsed = await this.parseFileFromContent(filePath);
		if (generation !== this.generation) return;
		const oldCache = this.cache.get(filePath);
		this.scanning?.changed.add(filePath);
		this.scanning?.pending.delete(filePath);
		if (this.changeHandler) {
			const changes = this.detectChangesByIds(oldCache, parsed?.tasks ?? []);
			if (changes) await this.changeHandler(changes);
		}
		// 读取或发布失败时保留上一版基线，重试才能重新发出变更。
		if (generation !== this.generation || oldCache !== this.cache.get(filePath)) return;
		this.snapshot.update(filePath, parsed ? [parsed.cache.revision, parsed.cache.rows] : undefined);
		if (parsed) this.cache.set(filePath, parsed.cache);
		else this.cache.delete(filePath);
	}

	private scheduleBackgroundRead(file: TFile): void {
		this.scheduleFileDebounce(file.path, () => {
			void this.processFileModification(file.path).catch((error) => {
				Logger.error('MarkdownDataSource', 'File refresh failed: ' + file.path, error);
			});
		});
	}

	/**
	 * 销毁数据源
	 */
	destroy(): void {
		// 先使在途读取失效，再摘监听、清缓存；顺序保证迟到的回调拿不到旧代结果可写的时机。
		this.generation++;
		this.snapshot.stop();
		// 移除所有 vault 事件监听器
		this.vaultEventRefs.forEach((eventRef) => {
			this.app.vault.offref(eventRef);
		});
		this.vaultEventRefs = [];
		if (this.metadataRef) this.app.metadataCache.offref?.(this.metadataRef);
		this.metadataRef = undefined;
		this.scanning = undefined;
		this.fileWatchersRegistered = false;

		this.debounceTimers.forEach((timer) => window.clearTimeout(timer));
		this.debounceTimers.clear();
		this.debounceFirstAt.clear();
		this.refreshes.clear();
		this.cache.clear();
		this.statusKey = '';
	}

	// Obsidian 1.16.2 omits item.task for astral characters that taskRegex
	// accepts. A missing marker alone can only lower priority, never veto a file.
	private taskHint(file: TFile): boolean {
		const items = this.app.metadataCache.getFileCache?.(file)?.listItems;
		return items?.some(item => item.task !== undefined) ?? false;
	}

	private async scanAllFiles(force: boolean) {
		const markdownFiles = this.app.vault.getMarkdownFiles();
		Logger.stats('MarkdownDataSource', `Scanning ${markdownFiles.length} markdown files`);

		const scan = this.scanning;
		const paths = markdownFiles.filter(file => file.extension === 'md').map(file => file.path);
		const present = new Set(paths);
		const staged = new Map<string, MarkdownFileCache | null>();
		for (const path of this.cache.keys()) if (!present.has(path)) staged.set(path, null);
		const preview: GCTask[] = [];
		let shown = false;
		let yieldToView: Promise<void> | undefined;
		const started = performance.now();
		let sliceStart = started;
		// Restoring entries otherwise occupies an uninterrupted microtask chain.
		// All workers share one yield, including the first paint of the preview.
		const yieldRestore = () => {
			if (yieldToView || typeof window === 'undefined') return;
			yieldToView = new Promise<void>(resolve => window.setTimeout(resolve, 0)).then(() => {
				yieldToView = undefined;
				sliceStart = performance.now();
			});
		};
		const show = () => {
			if (shown || !preview.length || this.scanning !== scan || !this.onPreview) return;
			shown = true;
			this.onPreview(preview);
		};
		const unresolved: string[] = [];
		const visit = async (path: string, retry: boolean) => {
			if (yieldToView) await yieldToView;
			if (scan !== this.scanning) return;
			const file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile)) return;
			const cached = this.cache.get(path);
			if (!force && !scan?.pending.has(path) && cached?.revision === revision(file)) return;
			const dirty = scan?.pending.has(path);
			const rows = !this.statusKey && !dirty && this.snapshot.get(file);
			if (!rows && !dirty && !cached && !retry && typeof this.app.metadataCache.getFileCache === 'function'
				&& !this.taskHint(file)) {
				unresolved.push(path);
				return;
			}
			if (!dirty && !rows && (file.stat.size === 0 || scan?.negative.get(path) === revision(file))) {
				staged.set(path, this.restore(file, []) ?? null);
				return;
			}
			scan?.pending.delete(path);
			const next = rows ? this.restore(file, rows) : undefined;
			const entry = next ?? (await this.parseFileFromContent(path))?.cache ?? null;
			if (scan !== this.scanning || scan?.changed.has(path)) return;
			staged.set(path, entry);
			if (!shown && !this.statusKey && entry?.tasks.length && paths.length > 128) {
				preview.push(...entry.tasks);
				if (preview.length >= 280 || (retry && performance.now() - started >= 120)) {
					show();
					if (next) yieldRestore();
				}
			}
			if (next && performance.now() - sliceStart >= 12) yieldRestore();
		};
		await this.pool(paths, path => visit(path, false));
		// Known task files get the first read slots. During that pass the host
		// may confirm negative results via changed(file, data, cache).
		if (unresolved.length) {
			// Sparse vaults may have fewer than 280 tasks among all candidates.
			show();
			await this.pool(unresolved, path => visit(path, true));
		}
		// Keep vault order independent of read completion order.
		const ordered = new Map<string, MarkdownFileCache | null>();
		for (const path of paths) if (staged.has(path)) ordered.set(path, staged.get(path) ?? null);
		for (const path of staged.keys()) if (!present.has(path)) ordered.set(path, null);
		return ordered;
	}

	private async pool(paths: string[], visit: (path: string) => Promise<void>): Promise<void> {
		let cursor = 0;
		const worker = async () => {
			while (cursor < paths.length) {
				const path = paths[cursor++];
				try {
					await visit(path);
				} catch (error) {
					cursor = paths.length;
					throw error;
				}
			}
		};
		await Promise.all(Array.from({ length: Math.min(24, paths.length) }, worker));
	}

	private restore(file: TFile, rows: Row[]): MarkdownFileCache | undefined {
		const tasks: GCTask[] = [];
		for (const [line, text, parentLine] of rows) {
			const task = parseSingleTaskLine(text, file.path, file.basename, line,
				this.config.enabledFormats as TaskFormatType[] || ['tasks', 'dataview'],
				this.config.globalFilter, configuredStatuses(this.app));
			if (!task) return;
			if (parentLine) task.indentParentLine = parentLine;
			tasks.push(task);
		}
		assignStableIds([], tasks);
		return { revision: revision(file), rows, tasks, lastModified: file.stat.mtime,
			taskIds: tasks.map(generateTaskId), taskFingerprints: tasks.map(fingerprintTask), taskCount: tasks.length };

	}

	/**
	 * 从文件内容直接解析任务，不依赖 metadataCache
	 * 用于文件修改事件中 metadataCache 可能未及时更新的场景
	 */
	private async parseFileFromContent(filePath: string, retries = 2): Promise<{
		filePath: string;
		tasks: GCTask[];
		cache: MarkdownFileCache;
	} | null> {
		if (!filePath.toLowerCase().endsWith('.md')) return null;
		const file = this.app.vault.getAbstractFileByPath(filePath);
		if (!(file instanceof TFile) || file.extension !== 'md') return null;

		const lastModified = file.stat.mtime;
		const stamp = revision(file);
		const content = await this.app.vault.read(file);
		if (file.path !== filePath || !(this.app.vault.getAbstractFileByPath(filePath) instanceof TFile)) return null;
		if (revision(file) !== stamp) {
			if (!retries) throw new Error('File changed during read: ' + filePath);
			return this.parseFileFromContent(filePath, retries - 1);
		}
		const lines = content.split('\n');
		const tasks = parseTasksFromListItems(file, lines, undefined, {
			enabledFormats: this.config.enabledFormats as TaskFormatType[] || ['tasks', 'dataview'],
			globalTaskFilter: this.config.globalFilter,
			statuses: configuredStatuses(this.app),
		});

		assignStableIds(this.cache.get(filePath)?.tasks ?? [], tasks);

		return {
			filePath,
			tasks,
			cache: {
				revision: stamp,
				rows: tasks.map(task => {
					const row: Row = [task.lineNumber, lines[task.lineNumber - 1]];
					if (task.indentParentLine) row.push(task.indentParentLine);
					return row;
				}),
				taskIds: tasks.map(t => generateTaskId(t)),
				taskFingerprints: tasks.map(t => fingerprintTask(t)),
				lastModified,
				taskCount: tasks.length,
				tasks,
			},
		};
	}

	/**
	 * 解析单个文件（用于扫描阶段，返回任务和缓存信息）
	 */
	private async parseFileForScan(filePath: string): Promise<{
		filePath: string;
		tasks: GCTask[];
		cache: MarkdownFileCache;
	} | null> {
		const file = this.app.vault.getAbstractFileByPath(filePath);
		if (!(file instanceof TFile)) {
			return null;
		}

		return this.parseFileFromContent(filePath);
	}

	/**
	 * 设置文件监听
	 */
	private setupFileWatchers(): void {
		// 监听文件修改（使用防抖处理）
		// 【修复Bug 2】改进并发处理：使用待处理队列而非直接跳过
		const modifyRef = this.app.vault.on('modify', (file) => {
			if (file instanceof TFile && file.extension === 'md') {
				Logger.debug('MarkdownDataSource', `File modify event received: ${file.path}`);

				if (this.scanning) this.scanning.pending.add(file.path);
				else this.scheduleBackgroundRead(file);
			}
		});
		this.vaultEventRefs.push(modifyRef);

		// 【修复Bug 1】监听文件创建
		// QuickAdd 等插件创建新文件时需要此监听器才能检测到新任务
		const createRef = this.app.vault.on('create', async (file) => {
			if (file instanceof TFile && file.extension === 'md') {
				Logger.debug('MarkdownDataSource', `File create event: ${file.path}`);

				if (this.scanning) this.scanning.pending.add(file.path);
				else this.scheduleBackgroundRead(file);
			}
		});
		this.vaultEventRefs.push(createRef);

		// 监听文件删除
		const deleteRef = this.app.vault.on('delete', (file) => {
			if (file instanceof TFile && file.extension === 'md') {
				this.scanning?.changed.add(file.path);
				const oldCache = this.cache.get(file.path);
				this.snapshot.update(file.path);
				this.cache.delete(file.path);

				if (this.changeHandler && oldCache) {
					// 发送文件路径，让仓库清理该文件的所有任务
					void this.changeHandler({
						sourceId: this.sourceId,
						created: [],
						updated: [],
						deleted: [],
						deletedFilePaths: [file.path]
					});
				}
			}
		});
		this.vaultEventRefs.push(deleteRef);

		// 监听文件重命名
		// 任务 ID 含路径，rename 后旧 ID 全部失效。必须：
		// 1) 以 deletedFilePaths 通知仓库清除旧路径下的全部缓存任务
		// 2) 用新路径重新解析产出 created（携带新路径 ID）
		// 仅换 cache key 会让 L2 缓存永久指向旧路径（P0 缓存脏数据）
		const renameRef = this.app.vault.on('rename', (file, oldPath) => {
			if (file instanceof TFile && (file.extension === 'md' || oldPath.toLowerCase().endsWith('.md'))) {
				this.snapshot.update(oldPath);
				if (this.scanning) {
					this.scanning.pending.add(oldPath);
					if (file.extension === 'md') this.scanning.pending.add(file.path);
					return;
				}
				const oldCache = this.cache.get(oldPath);
				if (!oldCache) {
					if (file.extension === 'md') this.scheduleBackgroundRead(file);
					return;
				}
				this.cache.delete(oldPath);
				const generation = this.generation;
				void (async () => {
					const path = file.path;
					const parsed = file.extension === 'md' ? await this.parseFileForScan(path).catch(() => null) : null;
					// 解析期间已销毁或重建：不再写缓存或发布旧路径的删除。
					if (generation !== this.generation) return;
					if (parsed && file.path === path && this.app.vault.getAbstractFileByPath(path) === file) {
						this.snapshot.update(file.path, [parsed.cache.revision, parsed.cache.rows]);
						this.cache.set(file.path, parsed.cache);
						await this.changeHandler?.({
							sourceId: this.sourceId,
							created: parsed.tasks,
							updated: [],
							deleted: [],
							deletedFilePaths: [oldPath]
						});
					} else {
						// 解析失败（如 metadataCache 未就绪）退化为仅清缓存，
						// 文件下次被编辑时会走正常 modify 路径补齐
						await this.changeHandler?.({
							sourceId: this.sourceId,
							created: [],
							updated: [],
							deleted: [],
							deletedFilePaths: [oldPath]
						});
					}
				})();
			}
		});
		this.vaultEventRefs.push(renameRef);

		// 首扫可能早于宿主的列表索引。仅补未缓存、无刷新排队的文件。
		const appWithPlugins = this.app as App & { plugins?: { plugins?: Record<string, Record<string, unknown>> } };
		const isDev = appWithPlugins.plugins?.plugins?.['gantt-calendar']?.['__dev_mode__'] === true;
		this.metadataRef = this.app.metadataCache.on?.('changed', (file, data) => {
			if (!(file instanceof TFile) || file.extension !== 'md') return;
			if (isDev) {
				this.scheduleBackgroundRead(file);
				return;
			}
			if (this.scanning) {
				// Keep only the revision, never the host-supplied document text.
				if (typeof data === 'string') {
					if (!data.includes('[') || !data.split('\n').some(line => parseTaskLine(line))) {
						this.scanning.negative.set(file.path, revision(file));
					} else {
						this.scanning.negative.delete(file.path);
					}
				}
				return;
			}
			if (this.cache.has(file.path) || this.debounceTimers.has(file.path) || this.refreshes.has(file.path)) return;
			if (!this.taskHint(file) && typeof data === 'string' && !data.split('\n').some(line => parseTaskLine(line))) return;
			void this.processFileModification(file.path).catch(error => {
				Logger.error('MarkdownDataSource', 'Late index refresh failed: ' + file.path, error);
			});
		});
	}

	/**
	 * 解析单个文件获取任务
	 */
	private async parseFile(filePath: string): Promise<GCTask[] | null> {
		return (await this.parseFileForScan(filePath))?.tasks ?? null;
	}

	/**
	 * 更新单个文件的缓存
	 */
	private detectChangesByIds(oldCache: MarkdownFileCache | undefined, newTasks: GCTask[]): DataSourceChanges | null {
		const oldTaskIds = oldCache?.taskIds || [];
		const oldFingerprints = oldCache?.taskFingerprints;
		const oldIdSet = new Set(oldTaskIds);
		const oldFingerprintMap = oldFingerprints
			? new Map(oldTaskIds.map((id, i) => [id, oldFingerprints[i]]))
			: undefined;
		const newIdMap = new Map(newTasks.map(t => [generateTaskId(t), t]));

		const changes: DataSourceChanges = {
			sourceId: this.sourceId,
			created: [],
			updated: [],
			deleted: []
		};

		// 检测新增
		for (const [id, task] of newIdMap) {
			if (!oldIdSet.has(id)) {
				changes.created.push(task);
			}
		}

		// 检测删除
		// 用上一代任务对象（而不是从 ID 反解）作为删除占位：它带着 stableId，
		// 渲染层才能按稳定身份精确移除，而不是等下一次全量重绘
		const oldById = new Map((oldCache?.tasks ?? []).map(t => [generateTaskId(t), t]));
		for (const id of oldTaskIds) {
			if (!newIdMap.has(id)) {
				const oldTask = oldById.get(id);
				if (oldTask) {
					changes.deleted.push(oldTask);
					continue;
				}
				// 缓存里没有对象（理论上不会发生）：退回最小占位
				const [filePath, lineNumber] = id.split(':');
				changes.deleted.push({
					filePath,
					lineNumber: parseInt(lineNumber),
					fileName: filePath.split('/').pop() || '',
					content: '',
					description: '',
					completed: false,
					priority: 'normal'
				});
			}
		}

		// 检测更新：ID 交集且指纹变化（无指纹缓存时退化为全量 updated，
		// 与旧行为一致，保证正确性优先）
		for (const [id, newTask] of newIdMap) {
			if (oldIdSet.has(id)) {
				const oldFp = oldFingerprintMap?.get(id);
				if (oldFingerprintMap && oldFp === fingerprintTask(newTask)) {
					continue; // 内容未变化，跳过
				}
				changes.updated.push({
					id,
					changes: {},
					task: newTask
				});
			}
		}

		// ---- 二次匹配：行号漂移重配 ----
		// 上方插行/删行时，下方任务 ID（含行号）全部变化，第一轮产生
		// 大量伪 deleted + created。通过内容指纹重新配对，将它们从
		// deleted+created 降级为 updated（原地更新），避免：
		// 1. React key 全变 → 卡片全部卸载重挂（最坏 0.5-4s 卡顿）
		// 2. 甘特增量更新 added+removed > 5 → 全量重绘
		//
		// 复杂度：配对与撤回都走 Map，O(k)；旧实现每次配对都 filter/findIndex
		// 整个 deleted/created 数组（O(k²)），且有 500 条静默上限——超过就直接
		// 退化成全量增删。两条都去掉。
		if (oldFingerprintMap && oldFingerprintMap.size > 0) {
			// 收集第一轮未匹配的旧任务（指纹 → 旧ID）
			const unmatchedOld = new Map<string, string>(); // fingerprint → oldId
			for (const id of oldTaskIds) {
				if (!newIdMap.has(id)) {
					const fp = oldFingerprintMap.get(id);
					if (fp !== undefined && !unmatchedOld.has(fp)) {
						unmatchedOld.set(fp, id);
					}
				}
			}

			if (unmatchedOld.size > 0) {
				// 收集第一轮新创建的任务（指纹 → newTask）
				const unmatchedNew = new Map<string, GCTask>();
				for (const [id, task] of newIdMap) {
					if (!oldIdSet.has(id)) {
						const fp = fingerprintTask(task);
						if (!unmatchedNew.has(fp)) {
							unmatchedNew.set(fp, task);
						}
					}
				}

				// 撤回用的索引：一次性建好，避免逐个 filter / findIndex
				const deletedById = new Map(changes.deleted.map(t => [generateTaskId(t), t]));
				const createdById = new Map(changes.created.map(t => [generateTaskId(t), t]));

				// 指纹匹配：相同内容 → 行号漂移，不是真创建/删除
				for (const [fp, oldId] of unmatchedOld) {
					const newTask = unmatchedNew.get(fp);
					if (!newTask) continue;

					const newId = generateTaskId(newTask);
					unmatchedOld.delete(fp);
					unmatchedNew.delete(fp);

					// 从 deleted/created 撤回，改为 updated
					deletedById.delete(oldId);
					createdById.delete(newId);

					// 用旧 ID 做 updated，保持缓存键稳定
					// （新任务对象的 lineNumber 已经是新值，写回正确；
					//   仓库侧会把键迁移到任务自身的规范 ID，见 TaskRepository.storeTask）
					changes.updated.push({ id: oldId, changes: {}, task: newTask });
				}

				changes.deleted = [...deletedById.values()];
				changes.created = [...createdById.values()];
			}
		}

		if (changes.created.length === 0 &&
			changes.updated.length === 0 &&
			changes.deleted.length === 0) {
			return null;
		}

		return changes;
	}

	/**
	 * 检测文件变化
	 */
	private detectChanges(
		oldTasks: GCTask[],
		newTasks: GCTask[]
	): DataSourceChanges | null {
		const oldMap = new Map(oldTasks.map(t => [generateTaskId(t), t]));
		const newMap = new Map(newTasks.map(t => [generateTaskId(t), t]));

		const changes: DataSourceChanges = {
			sourceId: this.sourceId,
			created: [],
			updated: [],
			deleted: []
		};

		// 检测新增和修改
		for (const [id, task] of newMap) {
			if (!oldMap.has(id)) {
				changes.created.push(task);
			} else if (!areTasksEqual([oldMap.get(id)!], [task])) {
				changes.updated.push({
					id,
					changes: this.diffTasks(oldMap.get(id)!, task)
				});
			}
		}

		// 检测删除
		for (const [id, task] of oldMap) {
			if (!newMap.has(id)) {
				changes.deleted.push(task);
			}
		}

		if (changes.created.length === 0 &&
			changes.updated.length === 0 &&
			changes.deleted.length === 0) {
			return null;
		}

		return changes;
	}

	/**
	 * 计算任务差异
	 */
	private diffTasks(oldTask: GCTask, newTask: GCTask): TaskChanges {
		const changes: TaskChanges = {};

		if (oldTask.description !== newTask.description) {
			changes.description = newTask.description;
		}

		if (oldTask.completed !== newTask.completed) {
			changes.completed = newTask.completed;
		}

		if (oldTask.status !== newTask.status) {
			changes.status = newTask.status;
		}

		if (oldTask.priority !== newTask.priority) {
			changes.priority = newTask.priority;
		}

		if (oldTask.dueDate !== newTask.dueDate) {
			changes.dueDate = newTask.dueDate;
		}

		return changes;
	}
}
