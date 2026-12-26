import type { GCTask } from '../../types';
import type { Mode, Pomodoro, Session } from '../../tasks/pomodoro';
import { isVirtualTask } from '../../tasks/virtualTaskGenerator';
import { fingerprintTask } from '../../data-layer/taskIdentity';
import type { DayExecutionContext } from './dayExecutionSlots';
import {
	dayKeyOf,
	dayMinuteOf,
	executionKeyOf,
	isSameCalendarDay,
	projectExecutionItems,
	resolveCurrent,
	todayOf,
	type DayExecutionFocusLink,
} from './DayExecutionSelection';

/**
 * TSK-222 · R07-03 · 关联任务专注与完成结算（纯逻辑，无 React / DOM 依赖）。
 *
 * 复用插件既有专注服务（Pomodoro）并保持单一会话：
 * - 关联以「会话标识 → 任务稳定身份」记录，优先 stableId，位置（filePath:lineNumber）只在
 *   重启后 stableId 重新分配时兜底；标题与项目不参与匹配，同名任务按路径区分。
 * - 开始/暂停/继续/结束直接调用 Pomodoro 的既有方法，不新建第二个计时器。
 * - 完成结算使用 `clock.stop()` 而不是伪造 `complete`：写回成功后结束一次，记录保留
 *   实际累计时长（`summary.status = stopped` / `actualDurationMs`），不把提前结束虚计成
 *   完整番茄；既有 Home 的完整轮次统计（`sessions`）口径保持不变。
 * - 关联表只属于本模块，不改专注服务、专注记录或日志的存储格式。
 */

export const DAY_EXECUTION_FOCUS_STORAGE_KEY = 'gantt-calendar:day-execution-focus-v1';
const MINUTE = 60000;

/** 与 Pomodoro 构造函数相同的宿主本地存储注入面 */
export interface DayExecutionFocusStorage {
	loadLocalStorage(key: string): unknown;
	saveLocalStorage(key: string, data: unknown): void;
}

export interface DayExecutionFocusAssociation {
	/** 专注服务的会话标识（active.id / trace.id） */
	sessionKey: string;
	/** 关联任务的稳定键（与 executionKeyOf 同口径） */
	taskKey: string;
	/** 任务位置键（filePath:lineNumber）；跨进程恢复不单凭它认领（见 fingerprint） */
	locationKey: string;
	/**
	 * 任务内容指纹（与 taskIdentity.fingerprintTask 同口径）。
	 * 重启后 stableId 会重新分配（序号可能复用），路径加行号在插行/删行后也可能指向
	 * 别的任务，所以跨进程只按内容指纹唯一匹配，绝不单凭路径加行号或复用的 stableId 认领。
	 */
	fingerprint?: string;
	/**
	 * 任务标题（与 GCTask.description 同口径）。旧版同进程二次确认只比标题；现在只作 `proof` 缺失时的
	 * 兜底（见 `isProvenSameTask`）。
	 */
	contentKey?: string;
	/**
	 * 启动专注时的任务快照（D-R07-1 残余：只靠标题或继承的 stableId 都不足以证明同一任务）。
	 * 结算时用它逐项核对真实来源、持久身份、项目、标签与标题：只有「可证明仍是同一任务」才结算；
	 * 身份不明（含无持久身份时的改标题）拒绝结算并保留计时，由界面提示可手动结束。
	 * 时段不参与证明：改期 / 延长是同一任务的合法改写，而同时段换另一件事也无法与改标题区分。
	 */
	proof?: DayExecutionFocusProof;
	/** 持久标识（tid / guid），提供时作为附加的跨进程身份约束 */
	tid?: string;
	feishuGuid?: string;
	/** 是否从本地存储恢复（上一个进程的关联）；同进程内新建的关联为 false */
	persisted?: boolean;
}

/**
 * 启动专注时的任务快照：结算时据此判断「仍是同一任务」。
 * 不记录时段——时段相同不能证明同一任务（复审 v3 1n），时段不同也不能否定（改期 / 延长）。
 */
export interface DayExecutionFocusProof {
	/** 真实来源：文件路径（stableId / 位置之外的硬约束） */
	filePath: string;
	/** 标题（description.trim()） */
	title: string;
	/** 项目归属（projectIdForTask 解析结果；未提供解析器时为 undefined） */
	projectKey?: string;
	/** 标签（排序后逗号连接） */
	tagsKey: string;
	tid?: string;
	feishuGuid?: string;
}

function tagsKeyOf(task: GCTask): string {
	return [...(task.tags ?? [])].sort().join(',');
}

/**
 * 标题归一化：折叠多余空格并修剪首尾（「写周报」与「写 周报」视为同一标题，
 * 但任意实质字符变化都算改标题）。不用正则字面量，遵守项目静态规则。
 */
function titleKeyOf(task: GCTask): string {
	return (task.description ?? '').split(' ').filter(Boolean).join(' ').trim();
}

/** 持久身份：两边都有且相同才算可靠；返回 null 表示任务侧没有可比的持久身份 */
function hardIdentityMatches(proof: DayExecutionFocusProof, task: GCTask): boolean | null {
	const checks: Array<[string | undefined, string | undefined]> = [
		[proof.tid, task.tid],
		[proof.feishuGuid, task.feishuGuid],
	];
	let any = false;
	for (const [expected, actual] of checks) {
		if (expected === undefined) continue;
		if (actual !== expected) return false;
		any = true;
	}
	return any ? true : null;
}

/** 本地存储里的 proof 形状校验（字段缺失或类型不符即视为无快照，退回旧兜底） */
function isProof(value: unknown): value is DayExecutionFocusProof {
	if (!value || typeof value !== 'object') return false;
	const p = value as Record<string, unknown>;
	return typeof p.filePath === 'string' && typeof p.title === 'string'
		&& typeof p.tagsKey === 'string';
}

/**
 * 判断 `task` 是否仍是启动专注时的那个任务（能证明才返回 true，否则一律 false）。
 *
 * 规则（R07-03 / TSK-222「完成其他任务不误结束」优先于「结算合法改名」）：
 * - 来源：文件必须相同。
 * - 可靠身份：启动快照记有 tid / guid 且任务仍带相同值 → 同一任务，允许改名与改期；
 *   快照记有而任务缺失或不同 → 不是同一任务。
 * - 无持久身份（普通叶子任务常态，tid 只在成为父任务被引用时才懒写入）：项目与标签必须相同，
 *   且标题（归一化空白后）必须未变——标题未变时改期 / 延长 / 勾选完成都是同一任务；
 *   标题变了则「改标题」与「换成另一件事」在 Markdown 里产生完全相同的数据，无法判定，
 *   保留计时并提示手动结束，不凭时段单独结算（复审 v3 探针 1n / 1r）。
 * - 没有 proof 的旧记录同样保守：不放行（也不为此静默给任务写 ID）。
 */
export function isProvenSameTask(
	association: Pick<DayExecutionFocusAssociation, 'proof'>,
	task: GCTask,
	projectIdForTask?: (task: GCTask) => string | undefined,
): boolean {
	const proof = association.proof;
	if (!proof) return false;
	if (proof.filePath !== task.filePath) return false;
	const hard = hardIdentityMatches(proof, task);
	if (hard !== null) return hard;
	const projectKey = projectIdForTask?.(task);
	if ((projectKey ?? undefined) !== (proof.projectKey ?? undefined)) return false;
	if (tagsKeyOf(task) !== proof.tagsKey) return false;
	return titleKeyOf(task) === proof.title;
}

export interface DayExecutionFocusControllerOptions {
	clock: Pomodoro;
	/** 插件 app 的本地存储；缺省只在内存保存关联（例如测试桩） */
	storage?: DayExecutionFocusStorage;
	/** 为关联会话补充项目归属（Home 项目范围统计用） */
	projectIdForTask?: (task: GCTask) => string | undefined;
}

export type DayExecutionFocusReason =
	| 'busy'
	| 'inactive'
	| 'virtual'
	| 'no-session'
	| 'unlinked'
	| 'already-paused'
	| 'not-paused'
	| 'write-failed'
	| 'other-task'
	| 'already-settled'
	| 'failed';

export interface DayExecutionFocusControlResult {
	ok: boolean;
	reason?: DayExecutionFocusReason;
	sessionKey?: string;
	taskKey?: string;
	elapsedMs?: number;
}

export interface DayExecutionFocusSettlement {
	settled: boolean;
	reason?: DayExecutionFocusReason;
	sessionKey?: string;
	taskKey?: string;
	/** 结束时保留的实际累计专注毫秒数（不含暂停） */
	elapsedMs?: number;
	/** 该会话原本的番茄时长（分钟 × 60000） */
	plannedMs?: number;
	/** 是否恰好走满整轮（由专注服务自动 complete）；提前结束为 false */
	fullRound?: boolean;
}

export interface DayExecutionFocusView {
	active: boolean;
	status: 'idle' | 'running' | 'paused';
	paused: boolean;
	sessionKey?: string;
	taskKey?: string;
	locationKey?: string;
	/** 快照生成时刻的实际累计专注毫秒数；运行中请用 elapsedMs(now) 取实时值 */
	elapsedMs: number;
	plannedMs: number;
	mode?: Mode;
	label: string;
	capturedAt: number;
}

type ClockSnapshot = ReturnType<Pomodoro['snapshot']>;

const IDLE_VIEW: Omit<DayExecutionFocusView, 'capturedAt'> = {
	active: false,
	status: 'idle',
	paused: false,
	elapsedMs: 0,
	plannedMs: 0,
	label: '',
};

/** 任务位置键（与 executionKeyOf 的兜底口径一致） */
export function focusTaskLocationKey(task: GCTask): string {
	return `${task.filePath}:${task.lineNumber}`;
}

/**
 * 任务标题键：与解析器写入的 `description` 同口径（已移除日期、标签等元数据标记）。
 * 用于同进程内在 stableId 之外二次确认「还是不是同一个任务」。
 */
export function focusContentKeyOf(task: GCTask): string {
	return (task.description ?? '').trim();
}

/** 实际累计时长格式：HH:MM:SS（原型计时读法） */
export function formatFocusElapsed(ms: number): string {
	const seconds = Math.max(0, Math.floor(ms / 1000));
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

/**
 * 当前活动会话的实际专注时长（不含暂停）：以专注服务事件轨迹的 elapsedMs 为基线，
 * 运行中再加上最后一次事件到现在的墙钟增量，并限制在计划时长内。
 */
export function liveFocusElapsedMs(snapshot: ClockSnapshot, nowMs = Date.now(), sessionKey?: string): number {
	const active = snapshot.active;
	if (!active?.id) return 0;
	if (sessionKey && active.id !== sessionKey) return 0;
	const row = snapshot.records.find((entry) => entry.trace?.id === active.id);
	if (!row) return 0;
	const events = row.trace?.events ?? [];
	const last = events.at(-1);
	const planned = row.minutes * MINUTE;
	let elapsed = last?.elapsedMs ?? planned;
	if (active.until !== null && last) elapsed += Math.max(0, nowMs - last.at);
	return Math.min(planned, Math.max(0, elapsed));
}

/** 任一会话记录（含已停止/已完成）的实际专注毫秒数；仅对仍在计时的活动会话追加增量 */
export function recordedFocusElapsedMs(row: Session, snapshot: ClockSnapshot, nowMs = Date.now()): number {
	const events = row.trace?.events ?? [];
	const last = events.at(-1);
	const planned = row.minutes * MINUTE;
	let elapsed = last?.elapsedMs ?? planned;
	const active = snapshot.active;
	if (active?.id && active.id === row.trace?.id && active.until !== null && last) {
		elapsed += Math.max(0, nowMs - last.at);
	}
	return Math.min(planned, Math.max(0, elapsed));
}

/**
 * 读取当前上下文（无固定时）按既有自动规则解析的当前任务；过去/未来返回 undefined。
 * 「今天」按配置时区、「现在几点」相对选中日按系统本地时分（与 useDayExecutionSelection 同口径）。
 */
export function currentTaskFromContext(
	controller: DayExecutionFocusController,
	context: DayExecutionContext,
	now: Date = new Date(),
): GCTask | undefined {
	const today = todayOf(now);
	if (context.mode !== 'execution' || !isSameCalendarDay(context.day, today)) return undefined;
	const items = projectExecutionItems(context.model, context.tasks, context.day);
	const current = resolveCurrent(items, { focus: controller.linkFor(context.tasks) }, dayMinuteOf(context.day, now), dayKeyOf(today));
	return current.item?.task;
}

export class DayExecutionFocusController {
	private readonly clock: Pomodoro;
	private readonly storage?: DayExecutionFocusStorage;
	private readonly projectIdForTask?: (task: GCTask) => string | undefined;
	private readonly associations = new Map<string, DayExecutionFocusAssociation>();
	private readonly listeners = new Set<() => void>();
	private readonly settledSessions = new Set<string>();
	/** 最近一次 linkFor / source 看到的任务集：用于识别 tid / guid 身份冲突（多个任务同一身份） */
	private lastTasks?: readonly GCTask[];
	private lastSettled?: Pick<DayExecutionFocusAssociation, 'sessionKey' | 'taskKey' | 'locationKey' | 'contentKey' | 'proof'>;
	private view: DayExecutionFocusView;
	private readonly unsubscribeClock: () => void;

	/** 供 dayExecutionWiring 的 DayExecutionFocusSource 使用的稳定入口 */
	readonly source: (context: DayExecutionContext) => DayExecutionFocusLink | undefined;

	subscribe = (listener: () => void): (() => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};

	getSnapshot = (): DayExecutionFocusView => this.view;

	constructor(options: DayExecutionFocusControllerOptions) {
		this.clock = options.clock;
		this.storage = options.storage;
		this.projectIdForTask = options.projectIdForTask;
		this.source = (context) => this.linkFor(context.tasks);
		this.associations = new Map();
		this.loadAssociations();
		this.view = this.buildView();
		this.unsubscribeClock = this.clock.subscribe(this.handleClockChange);
	}

	private handleClockChange = (): void => {
		this.pruneAssociations();
		this.refreshView();
		this.emit();
	};

	snapshot(): DayExecutionFocusView {
		return this.view;
	}

	/** 当前活动会话与任务的关联；未关联或没有活动会话时返回 undefined（不按标题回退） */
	linkFor(tasks?: readonly GCTask[]): DayExecutionFocusLink | undefined {
		if (tasks?.length) this.lastTasks = tasks;
		const active = this.clock.snapshot().active;
		if (!active?.id) return undefined;
		const association = this.associations.get(active.id);
		if (!association) return undefined;
		// 身份冲突（多个任务带同一 tid / guid）时无法判定原任务，不认领
		if (this.identityIsAmbiguous(association)) return undefined;
		// 跨进程恢复时若任务集已给出却无法唯一认出原任务，不凭位置或复用的 stableId 断言关联
		if (tasks?.length && !this.findAssociatedTask(association, tasks)) return undefined;
		return {
			sessionKey: active.id,
			taskKey: this.resolveTaskKey(association, tasks),
			paused: active.until === null,
		};
	}

	/** 活动会话是否仍关联当前任务 */
	hasActiveSession(): boolean {
		return this.linkFor() !== undefined;
	}

	/**
	 * 身份冲突：快照记有 tid / guid，而最近一次任务集里有多个任务带同一身份
	 * （数据异常，如复制行后未换 tid）。此时无法判定哪个是原任务，认领与结算一律拒绝。
	 */
	private identityIsAmbiguous(association: Pick<DayExecutionFocusAssociation, 'proof'>): boolean {
		const proof = association.proof;
		if (!proof || !this.lastTasks?.length) return false;
		const ids = [proof.tid, proof.feishuGuid].filter((id): id is string => id !== undefined);
		const tasks = this.lastTasks;
		return ids.some((id) => tasks.filter((t) => t.tid === id || t.feishuGuid === id).length > 1);
	}

	/** 活动会话是否正关联这份任务（稳定键或位置兜底） */
	isActiveTask(task: GCTask): boolean {
		const active = this.clock.snapshot().active;
		if (!active?.id) return false;
		const association = this.associations.get(active.id);
		return association ? this.associationMatchesTask(association, task) : false;
	}

	/** 当前关联会话的实际累计专注毫秒数；无关联会话为 0 */
	elapsedMs(now: number | Date = Date.now()): number {
		const active = this.clock.snapshot().active;
		if (!active?.id || !this.associations.has(active.id)) return 0;
		const nowMs = typeof now === 'number' ? now : now.getTime();
		return liveFocusElapsedMs(this.clock.snapshot(), nowMs, active.id);
	}

	/**
	 * 对任务开始专注。同一时刻只允许一个会话：已有活动会话（含 Home 手动计时）时返回 busy，
	 * 不抢占、不覆盖关联。
	 */
	start(task: GCTask, options: { projectId?: string } = {}): DayExecutionFocusControlResult {
		const existing = this.clock.snapshot().active;
		if (existing) {
			return {
				ok: false,
				reason: 'busy',
				sessionKey: existing.id,
				taskKey: existing.id ? this.associations.get(existing.id)?.taskKey : undefined,
			};
		}
		if (isVirtualTask(task)) return { ok: false, reason: 'virtual' };
		if (task.completed || task.cancelled) return { ok: false, reason: 'inactive' };

		this.clock.select('focus');
		const label = (task.description ?? '').trim();
		const projectId = options.projectId ?? this.projectIdForTask?.(task);
		this.clock.start(label, projectId);
		const active = this.clock.snapshot().active;
		if (!active?.id) return { ok: false, reason: 'failed' };

		const association: DayExecutionFocusAssociation = {
			sessionKey: active.id,
			taskKey: executionKeyOf(task),
			locationKey: focusTaskLocationKey(task),
			fingerprint: fingerprintTask(task),
			contentKey: focusContentKeyOf(task),
			proof: {
				filePath: task.filePath,
				title: titleKeyOf(task),
				projectKey: projectId,
				tagsKey: tagsKeyOf(task),
				tid: task.tid,
				feishuGuid: task.feishuGuid,
			},
			tid: task.tid,
			feishuGuid: task.feishuGuid,
			persisted: false,
		};
		this.associations.set(active.id, association);
		this.persist();
		this.refreshView();
		this.emit();
		return { ok: true, sessionKey: active.id, taskKey: association.taskKey };
	}

	pause(): DayExecutionFocusControlResult {
		const active = this.clock.snapshot().active;
		if (!active?.id) return { ok: false, reason: 'no-session' };
		if (!this.associations.has(active.id)) return { ok: false, reason: 'unlinked', sessionKey: active.id };
		if (active.until === null) return { ok: false, reason: 'already-paused', sessionKey: active.id };
		this.clock.pause();
		return { ok: true, sessionKey: active.id };
	}

	resume(): DayExecutionFocusControlResult {
		const active = this.clock.snapshot().active;
		if (!active?.id) return { ok: false, reason: 'no-session' };
		if (!this.associations.has(active.id)) return { ok: false, reason: 'unlinked', sessionKey: active.id };
		if (active.until !== null) return { ok: false, reason: 'not-paused', sessionKey: active.id };
		this.clock.resume();
		return { ok: true, sessionKey: active.id };
	}

	stop(): DayExecutionFocusControlResult {
		const active = this.clock.snapshot().active;
		if (!active?.id) return { ok: false, reason: 'no-session' };
		if (!this.associations.has(active.id)) return { ok: false, reason: 'unlinked', sessionKey: active.id };
		const elapsedMs = this.elapsedMs();
		this.clock.stop();
		return { ok: true, sessionKey: active.id, elapsedMs };
	}

	/** 原型的「结束」入口；语义与 stop 相同 */
	end(): DayExecutionFocusControlResult {
		return this.stop();
	}

	/**
	 * 仅当任务写回成功时结算关联会话。失败信号、其他任务（含同名跨文件任务）都保持会话。
	 * `outcome` 缺省表示调用方已按成功信号调用（例如现有 schedule 的 onCompleted）。
	 */
	settleAfterWriteback(task: GCTask, outcome?: { ok: boolean }): DayExecutionFocusSettlement {
		if (outcome && outcome.ok !== true) return { settled: false, reason: 'write-failed' };

		const active = this.clock.snapshot().active;
		if (!active?.id) {
			if (this.lastSettled && this.associationMatchesTask(this.lastSettled, task)) {
				return {
					settled: false,
					reason: 'already-settled',
					sessionKey: this.lastSettled.sessionKey,
					taskKey: this.lastSettled.taskKey,
				};
			}
			return { settled: false, reason: 'no-session' };
		}
		const association = this.associations.get(active.id);
		if (!association) return { settled: false, reason: 'unlinked', sessionKey: active.id };
		if (this.settledSessions.has(active.id)) {
			return { settled: false, reason: 'already-settled', sessionKey: active.id, taskKey: association.taskKey };
		}
		if (!this.associationMatchesTask(association, task)) {
			return { settled: false, reason: 'other-task', sessionKey: active.id, taskKey: association.taskKey };
		}

		const sessionKey = active.id;
		const before = this.metricsForSession(sessionKey);
		this.clock.stop();
		if (this.clock.snapshot().active?.id === sessionKey) {
			return { settled: false, reason: 'failed', sessionKey, taskKey: association.taskKey };
		}

		this.settledSessions.add(sessionKey);
		this.lastSettled = {
			sessionKey, taskKey: association.taskKey, locationKey: association.locationKey,
			contentKey: association.contentKey,
			proof: association.proof,
		};
		const after = this.metricsForSession(sessionKey);
		this.refreshView();
		this.emit();
		return {
			settled: true,
			sessionKey,
			taskKey: association.taskKey,
			elapsedMs: after.elapsedMs,
			plannedMs: before.plannedMs,
			fullRound: after.fullRound,
		};
	}

	/** 完成入口已确认写回成功时调用（写回失败绝不能调用本方法） */
	settleOnCompleted(task: GCTask): DayExecutionFocusSettlement {
		return this.settleAfterWriteback(task);
	}

	/**
	 * 某任务已保存的实际专注时长（不含暂停）。
	 * 传入 dayKey 时只统计该本地日；早期被 stop 的会话按实际时长计入，不会被当作完整番茄。
	 */
	actualFocusMsForTask(task: GCTask, dayKey?: string, nowMs = Date.now()): number {
		const snapshot = this.clock.snapshot();
		let total = 0;
		for (const row of snapshot.records) {
			const sessionKey = row.trace?.id;
			if (!sessionKey || row.trace?.mode !== 'focus') continue;
			if (dayKey && row.day !== dayKey) continue;
			const association = this.associations.get(sessionKey);
			if (!association || !this.associationMatchesTask(association, task)) continue;
			total += recordedFocusElapsedMs(row, snapshot, nowMs);
		}
		return total;
	}

	dispose(): void {
		this.unsubscribeClock();
		this.listeners.clear();
	}

	private associationMatchesTask(
		association: Pick<DayExecutionFocusAssociation, 'taskKey' | 'locationKey' | 'fingerprint' | 'contentKey' | 'proof' | 'persisted'>,
		task: GCTask,
	): boolean {
		if (this.identityIsAmbiguous(association)) return false;
		if (association.persisted) {
			// 跨进程：stableId 重新分配甚至复用，路径加行号在插行后也会指向别的任务；
			// 只按内容指纹确认同一任务。没有指纹的旧记录同样保守：键 / 位置可能被复用或指到别的任务，不放行。
			if (association.fingerprint) return fingerprintTask(task) === association.fingerprint;
			return false;
		}
		// 同进程：有 stableId 时以 stableId 为准（它随行移动沿用），但步骤 3 会让同一行上被替换的
		// 新任务继承旧身份，所以再按启动快照判断仍是同一任务（D-R07-1 残余：只靠标题或继承的
		// stableId 都不够——来源 / 持久身份 / 项目 / 标签 / 标题逐项核对，身份不明即拒绝）。
		const sameKey = association.taskKey.startsWith('s:')
			? executionKeyOf(task) === association.taskKey
			: focusTaskLocationKey(task) === association.locationKey;
		return sameKey && this.provenSameTask(association, task);
	}

	/** 按启动快照判断仍是同一任务（无快照的旧记录一律不放行） */
	private provenSameTask(
		association: Pick<DayExecutionFocusAssociation, 'proof' | 'contentKey'>,
		task: GCTask,
	): boolean {
		return isProvenSameTask(association, task, this.projectIdForTask);
	}

	/**
	 * 在给定任务集中找出关联对应的任务。
	 * 跨进程恢复要求唯一命中：同名或同内容的多个任务无法证明是谁时宁可不断言，也不误认。
	 */
	private findAssociatedTask(
		association: DayExecutionFocusAssociation,
		tasks?: readonly GCTask[],
	): GCTask | undefined {
		if (!tasks?.length) return undefined;
		if (association.persisted) {
			if (association.fingerprint) {
				let candidates = tasks.filter((task) => fingerprintTask(task) === association.fingerprint);
				if (association.tid) candidates = candidates.filter((task) => task.tid === association.tid);
				if (association.feishuGuid) candidates = candidates.filter((task) => task.feishuGuid === association.feishuGuid);
				return candidates.length === 1 ? candidates[0] : undefined;
			}
			// 没有指纹的旧记录：键 / 位置不可信，不认领（界面提示可手动结束）
			return undefined;
		}
		if (association.taskKey.startsWith('s:')) {
			const matches = tasks.filter((task) => executionKeyOf(task) === association.taskKey && this.provenSameTask(association, task));
			return matches.length === 1 ? matches[0] : undefined;
		}
		const byLocation = tasks.filter((task) => focusTaskLocationKey(task) === association.locationKey && this.provenSameTask(association, task));
		return byLocation.length === 1 ? byLocation[0] : undefined;
	}

	private resolveTaskKey(association: DayExecutionFocusAssociation, tasks?: readonly GCTask[]): string {
		if (!tasks?.length) return association.taskKey;
		const matched = this.findAssociatedTask(association, tasks);
		return matched ? executionKeyOf(matched) : association.taskKey;
	}

	private metricsForSession(sessionKey: string): { elapsedMs: number; plannedMs: number; fullRound: boolean } {
		const snapshot = this.clock.snapshot();
		const row = snapshot.records.find((entry) => entry.trace?.id === sessionKey);
		if (!row) {
			const plannedMs = this.clock.minutes('focus') * MINUTE;
			return { elapsedMs: liveFocusElapsedMs(snapshot, Date.now(), sessionKey), plannedMs, fullRound: false };
		}
		const events = row.trace?.events ?? [];
		const last = events.at(-1);
		return {
			elapsedMs: recordedFocusElapsedMs(row, snapshot),
			plannedMs: row.minutes * MINUTE,
			fullRound: row.trace?.mode === 'focus' && last?.action === 'complete',
		};
	}

	private buildView(): DayExecutionFocusView {
		const capturedAt = Date.now();
		const snapshot = this.clock.snapshot();
		const active = snapshot.active;
		const association = active?.id ? this.associations.get(active.id) : undefined;
		if (!active?.id || !association) return { ...IDLE_VIEW, capturedAt };
		const row = snapshot.records.find((entry) => entry.trace?.id === active.id);
		const paused = active.until === null;
		return {
			active: true,
			status: paused ? 'paused' : 'running',
			paused,
			sessionKey: active.id,
			taskKey: association.taskKey,
			locationKey: association.locationKey,
			elapsedMs: liveFocusElapsedMs(snapshot, capturedAt, active.id),
			plannedMs: (row?.minutes ?? this.clock.minutes('focus')) * MINUTE,
			mode: row?.trace?.mode,
			label: row?.label ?? active.label ?? '',
			capturedAt,
		};
	}

	private refreshView(): void {
		this.view = this.buildView();
	}

	private emit(): void {
		this.listeners.forEach((listener) => listener());
	}

	private pruneAssociations(): void {
		const snapshot = this.clock.snapshot();
		const live = new Set<string>();
		for (const row of snapshot.records) {
			if (row.trace?.id) live.add(row.trace.id);
		}
		if (snapshot.active?.id) live.add(snapshot.active.id);
		let changed = false;
		for (const sessionKey of [...this.associations.keys()]) {
			if (!live.has(sessionKey)) {
				this.associations.delete(sessionKey);
				changed = true;
			}
		}
		if (changed) this.persist();
	}

	private persist(): void {
		if (!this.storage) return;
		try {
			const snapshot = this.clock.snapshot();
			const live = new Set<string>();
			for (const row of snapshot.records) {
				if (row.trace?.id) live.add(row.trace.id);
			}
			if (snapshot.active?.id) live.add(snapshot.active.id);
			const associations: Record<string, {
				taskKey: string; locationKey: string; fingerprint?: string; contentKey?: string;
				proof?: DayExecutionFocusProof; tid?: string; feishuGuid?: string;
			}> = {};
			for (const [sessionKey, association] of this.associations) {
				if (!live.has(sessionKey)) continue;
				associations[sessionKey] = {
					taskKey: association.taskKey,
					locationKey: association.locationKey,
					fingerprint: association.fingerprint,
					contentKey: association.contentKey,
					proof: association.proof,
					tid: association.tid,
					feishuGuid: association.feishuGuid,
				};
			}
			this.storage.saveLocalStorage(DAY_EXECUTION_FOCUS_STORAGE_KEY, { version: 1, associations });
		} catch {
			// 关联仍保存在内存中；存储失败不中断当前会话
		}
	}

	private loadAssociations(): void {
		this.associations.clear();
		if (!this.storage) return;
		try {
			const raw = this.storage.loadLocalStorage(DAY_EXECUTION_FOCUS_STORAGE_KEY);
			if (!raw || typeof raw !== 'object') return;
			const { version, associations } = raw as { version?: unknown; associations?: unknown };
			if (version !== 1 || !associations || typeof associations !== 'object') return;
			const snapshot = this.clock.snapshot();
			const live = new Set<string>();
			for (const row of snapshot.records) {
				if (row.trace?.id) live.add(row.trace.id);
			}
			if (snapshot.active?.id) live.add(snapshot.active.id);
			for (const [sessionKey, value] of Object.entries(associations as Record<string, unknown>)) {
				if (!live.has(sessionKey) || !value || typeof value !== 'object') continue;
				const { taskKey, locationKey, fingerprint, contentKey, proof, tid, feishuGuid } = value as {
					taskKey?: unknown; locationKey?: unknown; fingerprint?: unknown; contentKey?: unknown;
					proof?: unknown; tid?: unknown; feishuGuid?: unknown;
				};
				if (typeof taskKey !== 'string' || !taskKey || typeof locationKey !== 'string' || !locationKey) continue;
				this.associations.set(sessionKey, {
					sessionKey, taskKey, locationKey,
					fingerprint: typeof fingerprint === 'string' && fingerprint ? fingerprint : undefined,
					contentKey: typeof contentKey === 'string' ? contentKey : undefined,
					proof: isProof(proof) ? proof : undefined,
					tid: typeof tid === 'string' && tid ? tid : undefined,
					feishuGuid: typeof feishuGuid === 'string' && feishuGuid ? feishuGuid : undefined,
					persisted: true,
				});
			}
		} catch {
			this.associations.clear();
		}
	}
}

export function createDayExecutionFocusController(
	options: DayExecutionFocusControllerOptions,
): DayExecutionFocusController {
	return new DayExecutionFocusController(options);
}
