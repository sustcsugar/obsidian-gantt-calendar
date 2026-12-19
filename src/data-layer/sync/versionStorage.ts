import type { App } from 'obsidian';
import type { VersionStorage } from './versionTracker';

/** Independent storage for the generic synchronization associations; does not alter existing Feishu state. */
export function vaultVersionStorage(app: App): VersionStorage {
    const adapter = app.vault.adapter;
    const path = '.gantt-calendar-sync-versions.json';
    const backup = path + '.bak';
    const temp = path + '.tmp';
    return {
        lockKey: app.vault,
        async load() {
            if (!await adapter.exists(path) && await adapter.exists(backup)) await adapter.rename(backup, path);
            return await adapter.exists(path) ? adapter.read(path) : undefined;
        },
        async save(value) {
            await adapter.write(temp, value);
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
        },
    };
}
