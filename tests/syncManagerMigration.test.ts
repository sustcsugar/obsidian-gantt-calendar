import { TFile, type App } from 'obsidian';
import { MarkdownDataSource } from '../src/data-layer/MarkdownDataSource';
import { vaultVersionStorage } from '../src/data-layer/sync/versionStorage';
import { SyncManager } from '../src/data-layer/sync/syncManager';
import { EventBus } from '../src/data-layer/EventBus';
import type { IDataSource } from '../src/data-layer/IDataSource';
import type { GCTask } from '../src/types';
import type { TaskChanges } from '../src/data-layer/types';
import type { SyncConfiguration } from '../src/data-layer/sync/syncTypes';

function source(sourceId: string, tasks: GCTask[]) {
    const createTask = jest.fn(async (task: GCTask) => {
        const id = sourceId + ':' + (tasks.length + 1);
        tasks.push({ ...task, sourceId: id, filePath: sourceId === 'markdown' ? 'sync.md' : '', lineNumber: tasks.length + 1 });
        return id;
    });
    const updateTask = jest.fn(async (id: string, changes: TaskChanges) => {
        const task = tasks.find(t => t.sourceId === id);
        if (!task) throw new Error('missing task: ' + id);
        Object.assign(task, changes);
    });
    return { sourceId, sourceName: sourceId, isReadOnly: false, getTasks: async () => tasks.map(t => ({ ...t })),
        createTask, updateTask, onChange: jest.fn(), destroy: jest.fn() } as unknown as IDataSource & { createTask: typeof createTask; updateTask: typeof updateTask };
}
function task(id: string, title: string): GCTask {
    return { sourceId: id, description: title, completed: false, priority: 'normal', filePath: 'sync.md', fileName: 'sync', lineNumber: 1, content: title };
}
function config(syncDirection: SyncConfiguration['syncDirection']): SyncConfiguration {
    return { enabledSources: {}, syncDirection, syncInterval: 0, conflictResolution: 'remote-win' };
}

it('TSK-057 imports actual tasks and persists their association across new managers', async () => {
    const local = source('markdown', []);
    const remote = source('api-fixture', [task('r1', 'Remote')]);
    const storage = { value: undefined as string | undefined, async load() { return this.value; }, async save(value: string) { this.value = value; } };
    const manager = () => {
        const instance = new SyncManager(new EventBus(), config('import-only'), storage);
        instance.registerDataSource(local);
        instance.registerDataSource(remote);
        return instance;
    };
    expect((await manager().sync()).stats.created).toBe(1);
    expect(local.createTask).toHaveBeenCalledTimes(1);
    expect((await manager().sync()).stats.created).toBe(0);
    expect(local.createTask).toHaveBeenCalledTimes(1);
    expect(remote.createTask).not.toHaveBeenCalled();
});

it('TSK-057 reports failed local writing rather than reporting a successful create', async () => {
    const local = source('markdown', []);
    const remote = source('api-fixture', [task('r1', 'Remote')]);
    local.createTask.mockRejectedValueOnce(new Error('write failed'));
    const manager = new SyncManager(new EventBus(), config('import-only'));
    manager.registerDataSource(local);
    manager.registerDataSource(remote);
    const result = await manager.sync();
    expect(result.success).toBe(false);
    expect(result.stats.created).toBe(0);
    expect(result.errors).toHaveLength(1);
});

it.each(['import-only', 'export-only', 'bidirectional'] as const)('TSK-057 %s applies changes to the allowed endpoint only', async direction => {
    const localTasks = [task('l1', 'Alpha')];
    const remoteTasks = [task('r1', 'Alpha')];
    const local = source('markdown', localTasks);
    const remote = source('api-fixture', remoteTasks);
    const manager = new SyncManager(new EventBus(), config(direction));
    manager.registerDataSource(local);
    manager.registerDataSource(remote);
    expect((await manager.sync()).success).toBe(true);
    if (direction === 'export-only') localTasks[0].description = 'Local edit';
    else remoteTasks[0].description = 'Remote edit';
    expect((await manager.sync()).stats.updated).toBe(1);
    expect(localTasks[0].description).toBe(remoteTasks[0].description);
    expect((await manager.sync()).stats.updated).toBe(0);
    expect(local.updateTask).toHaveBeenCalledTimes(direction === 'export-only' ? 0 : 1);
    expect(remote.updateTask).toHaveBeenCalledTimes(direction === 'export-only' ? 1 : 0);
});

it('TSK-057 invokes field merge for differing concurrent edits', async () => {
    const localTasks = [task('l1', 'Alpha')];
    const remoteTasks = [task('r1', 'Alpha')];
    const local = source('markdown', localTasks);
    const remote = source('api-fixture', remoteTasks);
    const manager = new SyncManager(new EventBus(), { ...config('bidirectional'), fieldMergeRules: [{ field: 'description', winner: 'local' }, { field: 'dueDate', winner: 'remote' }] });
    manager.registerDataSource(local);
    manager.registerDataSource(remote);
    await manager.sync();
    localTasks[0].description = 'Local edit';
    remoteTasks[0].dueDate = new Date(2026, 11, 22);
    const result = await manager.sync();
    expect(result).toMatchObject({ success: true, stats: { conflicts: 1, updated: 2 } });
    expect(localTasks[0].dueDate).toEqual(remoteTasks[0].dueDate);
    expect(remoteTasks[0].description).toBe('Local edit');
});

it('TSK-057 actual Markdown source imports, updates and retains local-only text', async () => {
    const file = Object.assign(new TFile(), { path: 'sync.md', basename: 'sync', extension: 'md',
        stat: { mtime: 1, ctime: 1, size: 100 } });
    let text = '# Tasks\n';
    const app = {
        vault: {
            getAbstractFileByPath: (path: string) => path === file.path ? file : null,
            getMarkdownFiles: () => [file],
            read: async () => text,
            process: async (_file: TFile, transform: (content: string) => string) => {
                text = transform(text); file.stat.mtime++; return text;
            },
            on: jest.fn(), offref: jest.fn(),
        },
        metadataCache: {
            on: jest.fn(), offref: jest.fn(),
            getFileCache: () => ({ listItems: text.split('\n').map((_, line) => ({ position: { start: { line } } })) }),
        },
    } as unknown as App;
    const bus = new EventBus();
    const options = { syncDirection: 'import-only' as const, conflictResolution: 'remote-win' as const,
        enabledFormats: ['tasks'], syncTargetFile: 'sync.md' };
    const markdown = new MarkdownDataSource(app, bus, options);
    await markdown.initialize(options);
    const remoteTasks = [task('r1', 'Imported')];
    const remote = source('api-fixture', remoteTasks);
    const storage = { value: undefined as string | undefined, async load() { return this.value; }, async save(value: string) { this.value = value; } };
    const manager = () => {
        const instance = new SyncManager(bus, config('import-only'), storage);
        instance.registerDataSource(markdown);
        instance.registerDataSource(remote);
        return instance;
    };
    expect((await manager().sync()).stats.created).toBe(1);
    expect(text).toContain('- [ ] Imported');
    expect(text).toContain('tid::');
    expect(text).toContain('# Tasks');
    remoteTasks[0].description = 'Updated';
    expect((await manager().sync()).stats.updated).toBe(1);
    expect(text).toContain('Updated');
    expect(text).not.toContain('Imported');
    expect((await manager().sync()).stats.updated).toBe(0);
    markdown.destroy();
});

it('TSK-057 vault version storage keeps last committed data when rename fails', async () => {
    const disk = new Map<string, string>();
    const adapter = {
        exists: async (path: string) => disk.has(path),
        read: async (path: string) => disk.get(path)!,
        write: async (path: string, content: string) => { disk.set(path, content); },
        remove: async (path: string) => { disk.delete(path); },
        rename: jest.fn(async (from: string, to: string) => { disk.set(to, disk.get(from)!); disk.delete(from); }),
    };
    const storage = vaultVersionStorage({ vault: { adapter } } as unknown as App);
    await storage.save('previous');
    adapter.rename.mockImplementationOnce(async (from, to) => { disk.set(to, disk.get(from)!); disk.delete(from); });
    adapter.rename.mockRejectedValueOnce(new Error('rename interrupted'));
    await expect(storage.save('next')).rejects.toThrow('rename interrupted');
    expect(await storage.load()).toBe('previous');
});

it('TSK-057 response loss retains a durable create intent and recovers without another POST', async () => {
    const local = source('markdown', [task('l1', 'Export')]);
    const remoteTasks: GCTask[] = [];
    const remote = source('api-fixture', remoteTasks);
    const storage = { value: undefined as string | undefined, async load() { return this.value; }, async save(value: string) { this.value = value; } };
    const manager = () => {
        const instance = new SyncManager(new EventBus(), config('export-only'), storage);
        instance.registerDataSource(local);
        instance.registerDataSource(remote);
        return instance;
    };
    remote.createTask.mockImplementationOnce(async input => {
        remoteTasks.push({ ...input, sourceId: 'r1' });
        throw new Error('lost response');
    });
    expect((await manager().sync()).success).toBe(false);
    expect(await manager().sync()).toMatchObject({ success: true, stats: { created: 0 } });
    expect(remote.createTask).toHaveBeenCalledTimes(1);
    const restored = manager();
    await restored.sync();
    expect(restored.getStatus().stats).toMatchObject({ totalTasks: 1, syncedTasks: 1 });
    expect(JSON.parse(storage.value!) as unknown).toMatchObject({ associations: [{ remoteId: 'r1', version: 2 }] });
});

it('TSK-057 serializes managers sharing a durable version store', async () => {
    const local = source('markdown', []);
    const remote = source('api-fixture', [task('r1', 'Remote')]);
    let release!: () => void;
    const blocked = new Promise<void>(resolve => { release = resolve; });
    let value: string | undefined;
    const storage = { load: async () => { await blocked; return value; }, save: async (next: string) => { value = next; } };
    const create = () => {
        const manager = new SyncManager(new EventBus(), config('import-only'), storage);
        manager.registerDataSource(local);
        manager.registerDataSource(remote);
        return manager;
    };
    const first = create().sync();
    expect((await create().sync()).success).toBe(false);
    release();
    expect((await first).success).toBe(true);
    expect(local.createTask).toHaveBeenCalledTimes(1);
});

it('TSK-151 lets an active transaction settle before disposing remote sources', async () => {
    const local = source('markdown', []);
    const remote = source('api-fixture', [task('r1', 'Remote')]);
    const manager = new SyncManager(new EventBus(), config('import-only'));
    manager.registerDataSource(local);
    manager.registerDataSource(remote);
    const destroyRemote = jest.spyOn(remote, 'destroy');
    const destroyLocal = jest.spyOn(local, 'destroy');
    const pending = manager.sync();
    manager.destroy();
    expect(destroyRemote).not.toHaveBeenCalled();
    await pending;
    expect(destroyRemote).toHaveBeenCalledTimes(1);
    expect(destroyLocal).not.toHaveBeenCalled();
    expect((await manager.sync()).success).toBe(false);
});
