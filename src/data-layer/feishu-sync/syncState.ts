/**
 * 同步状态管理
 *
 * 持久化飞书任务同步状态到 .feishu-sync-state.json。
 * 用于检测任务是否需要重新同步，避免重复操作。
 */

import { App, normalizePath } from 'obsidian';
import { isFieldBaseline, type FieldBaseline } from './fieldBaseline';

const STATE_FILE = '.feishu-sync-state.json';

/** 单条同步记录 */
export interface SyncRecord {
    fields?: FieldBaseline;
    /** 仅导出时笔记没有 GUID，需同时核对上次导出的位置和标题。 */
    exportedTitle?: string;
    exportedTid?: string;
    missingLocal?: boolean;
    /** 未确认的 POST 使用独立键，保留实际出站字段供重启核对。 */
    pending?: {
        summary: string;
        start?: string;
        due?: string;
        startAllDay?: boolean;
        dueAllDay?: boolean;
        existingGuids?: string[];
    };
    /** 最后同步时间 (ISO 8601) */
    lastSyncAt: string;
    /** Obsidian 任务标识 (文件路径:行号) */
    obsidianTaskId: string;
    /** 飞书任务最后更新时间 (毫秒时间戳字符串) */
    feishuUpdatedAt: string;
    /** 上次同步时的 Obsidian 任务内容哈希 */
    lastSyncedContent: string;
    /** 上次同步时飞书任务的完成状态 */
    feishuCompleted?: boolean;
}

/** 同步状态数据 (key 为 feishuGuid) */
type SyncStateData = Record<string, SyncRecord>;

/**
 * 同步状态管理器
 *
 * 将同步元数据持久化到 vault 根目录的 .feishu-sync-state.json。
 * 以飞书 GUID 为键建立索引。
 */
export class SyncStateManager {
    private app: App;
    private data: SyncStateData = {};
    private loaded = false;

    constructor(app: App) {
        this.app = app;
    }

    /** 获取状态文件路径 */
    get statePath(): string {
        return normalizePath(STATE_FILE);
    }

    /** 从磁盘加载状态 */
    async load(): Promise<void> {
        const { adapter } = this.app.vault;
        const path = this.statePath;
        const backup = path + '.bak';
        this.loaded = false;
        // 在轮换和提交之间退出时，先恢复上次成功的状态。
        if (!await adapter.exists(path) && await adapter.exists(backup)) await adapter.rename(backup, path);
        const data: unknown = await adapter.exists(path) ? JSON.parse(await adapter.read(path)) : {};
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid sync state');
        for (const record of Object.values(data as Record<string, unknown>)) {
            if (!record || typeof record !== 'object' || ('fields' in record && record.fields !== undefined && !isFieldBaseline(record.fields))) {
                throw new Error('Invalid synchronization field baseline');
            }
        }
        this.data = data as SyncStateData;
        this.loaded = true;
    }

    /** 先写临时文件，保留上一版直到新文件就位。错误交给同步入口报告。 */
    async save(): Promise<void> {
        if (!this.loaded) return;
        const { adapter } = this.app.vault;
        const path = this.statePath;
        const temp = path + '.tmp';
        const backup = path + '.bak';
        await adapter.write(temp, JSON.stringify(this.data, null, 2));
        if (await adapter.exists(backup)) await adapter.remove(backup);
        const previous = await adapter.exists(path);
        if (previous) await adapter.rename(path, backup);
        try {
            await adapter.rename(temp, path);
        } catch (error) {
            if (previous && !await adapter.exists(path)) await adapter.rename(backup, path);
            throw error;
        }
        if (previous) await adapter.remove(backup);
    }

    /** 获取指定 GUID 的同步记录 */
    getRecord(guid: string): SyncRecord | undefined {
        return this.data[guid];
    }

    /** 设置同步记录 */
    setRecord(guid: string, record: SyncRecord): void {
        this.data[guid] = record;
    }

    /** 删除同步记录 */
    removeRecord(guid: string): void {
        delete this.data[guid];
    }

    /** 获取所有 GUID */
    getAllGuids(): string[] {
        return Object.keys(this.data);
    }

    /**
     * 判断任务是否需要同步
     *
     * 比较飞书任务的更新时间与本地记录的同步时间。
     * 如果飞书任务在最后同步之后被修改过，则需要重新同步。
     *
     * @param guid - 飞书任务 GUID
     * @param feishuUpdatedAt - 飞书任务的更新时间 (毫秒时间戳字符串)
     * @returns true 表示需要同步
     */
    needsSync(guid: string, feishuUpdatedAt: string): boolean {
        const record = this.data[guid];
        if (!record) return true;

        // 飞书更新时间比记录的同步时间晚 → 需要同步
        return feishuUpdatedAt > record.feishuUpdatedAt;
    }

    /**
     * 生成 Obsidian 任务标识
     */
    static makeTaskId(filePath: string, lineNumber: number): string {
        return `${filePath}:${lineNumber}`;
    }
}
