import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { serializeTask } from '../src/tasks/taskSerializer';
import type { TaskFormatType } from '../src/tasks/taskSerializerSymbols';
import { priorityLevelToDataview, priorityLevelToEmoji, parsePriorityFromDataview, parsePriorityFromEmoji } from '../src/tasks/taskSerializerSymbols';
import { App } from 'obsidian';

// 模拟 App（serializeTask 需要读插件设置）
const appWithPlugins = {} as App;

function roundTrip(line: string, format: TaskFormatType = 'tasks'): string {
    const parsed = parseSingleTaskLine(line, 'notes/p.md', 'p.md', 1, [format]);
    if (!parsed) throw new Error('Expected a task line');
    return serializeTask(appWithPlugins, parsed, {}, format);
}

describe('taskSerializer round-trip', () => {
    // ===== Tasks 格式 =====

    it('tasks: 完整任务行保留所有字段', () => {
        const line = '- [ ] 开发任务 ⏫ 🛫 2026-08-20 09:30 📅 2026-08-25 18:00 📋 2026-08-19';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('🛫 2026-08-20 09:30');
        expect(result).toContain('📅 2026-08-25 18:00');
        expect(result).toContain('📋 2026-08-19');
        expect(result).toContain('⏫');
    });

    it('tasks: 标签在描述中不丢失', () => {
        const line = '- [ ] 写报告 #work 交给老板 #urgent 📅 2026-08-25';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('#work');
        expect(result).toContain('#urgent');
        expect(result).toContain('写报告');
    });

    it('tasks: 完成状态与日期', () => {
        const line = '- [x] 已完成任务 ✅ 2026-08-20 📅 2026-08-25';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('✅ 2026-08-20');
        expect(result).toContain('📅 2026-08-25');
    });

    it('tasks: 优先级 emoji 保留', () => {
        const line = '- [ ] 低优先级 🔽 📅 2026-08-25';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('🔽');
    });

    it('tasks: 周期任务规则保留', () => {
        const line = '- [ ] 每日站会 🔁 every day 📅 2026-08-25';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('🔁 every day');
    });

    it('tasks: 仅描述的任务', () => {
        const line = '- [ ] 简单任务';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('简单任务');
    });

    it('tasks: 复选框状态符号不同', () => {
        const line = '- [!] 紧急任务 🔺 📅 2026-08-25';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('🔺');
        expect(result).toContain('[!]');
    });

    // ===== Dataview 格式 =====

    it('dataview: 字段在方括号内', () => {
        const line = '- [ ] 开发任务 [start:: 2026-08-20] [due:: 2026-08-25] [priority:: high]';
        const result = roundTrip(line, 'dataview');
        expect(result).toContain('[start:: 2026-08-20]');
        expect(result).toContain('[due:: 2026-08-25]');
        expect(result).toContain('[priority:: high]');
    });

    it('dataview: 时间字段保留', () => {
        const line = '- [ ] 任务 [start:: 2026-08-20 09:30] [due:: 2026-08-25 18:00]';
        const result = roundTrip(line, 'dataview');
        expect(result).toContain('[start:: 2026-08-20 09:30]');
        expect(result).toContain('[due:: 2026-08-25 18:00]');
    });

    it('dataview: 完成状态', () => {
        const line = '- [x] 已完成 [completion:: 2026-08-20] [due:: 2026-08-25]';
        const result = roundTrip(line, 'dataview');
        expect(result).toContain('[completion:: 2026-08-20]');
    });

    it('dataview: 周期规则', () => {
        const line = '- [ ] 周会 [repeat:: every monday] [due:: 2026-08-25]';
        const result = roundTrip(line, 'dataview');
        expect(result).toContain('[repeat:: every monday]');
    });

    it('dataview: 自定义元数据保留', () => {
        const line = '- [ ] 任务 %%[guid:: abc123]%% %%[custom:: val]%% [due:: 2026-08-25]';
        const result = roundTrip(line, 'dataview');
        expect(result).toContain('[due:: 2026-08-25]');
        for (const field of ['%%[guid:: abc123]%%', '%%[custom:: val]%%']) {
            expect(result.split(field)).toHaveLength(2);
        }
        expect(roundTrip('- ' + result, 'dataview')).toBe(result);
    });

    // ===== 边界情况 =====

    it('round-trip 两次应得到相同结果', () => {
        const line = '- [ ] 稳定任务 ⏫ 🛫 2026-08-20 📅 2026-08-25 #work';
        const parsed = parseSingleTaskLine(line, 'notes/p.md', 'p.md', 1, ['tasks']);
        expect(parsed).not.toBeNull();
        const serialized = serializeTask(appWithPlugins, parsed!, {}, 'tasks');
        expect(roundTrip('- ' + serialized, 'tasks')).toBe(serialized);
        expect(serialized).toContain('稳定任务');
        expect(serialized).toContain('⏫');
        expect(serialized).toContain('🛫 2026-08-20');
        expect(serialized).toContain('📅 2026-08-25');
    });

    it('空描述任务不丢失元数据', () => {
        const line = '- [ ] 🛫 2026-08-20 📅 2026-08-25';
        const result = roundTrip(line, 'tasks');
        expect(result).toContain('🛫 2026-08-20');
        expect(result).toContain('📅 2026-08-25');
    });
});

/**
 * TSK-103 F02 · 优先级与六日期的跨格式转换入口必须与序列化器逐字一致
 *
 * priorityLevelToDataview 之前直接返回 Tasks 的 emoji 符号表，违反自身文档契约；
 * 转换入口一旦被格式迁移或同步采用，就会把 ⏫ 写进 Dataview 字段位置。
 */
describe('TSK-103 F02 · 优先级与六日期跨格式往返', () => {
    const levels = ['highest', 'high', 'medium', 'normal', 'low', 'lowest'] as const;
    const dates = [
        ['createdDate', '➕ 2026-12-19'], ['startDate', '🛫 2026-12-19'], ['scheduledDate', '⏳ 2026-12-19'],
        ['dueDate', '📅 2026-12-19'], ['cancelledDate', '❌ 2026-12-19'], ['completionDate', '✅ 2026-12-19'],
    ] as const;

    it.each(levels)('%s：转换函数输出与序列化器实际写出的 Dataview 优先级逐字一致', level => {
        const tasksLine = `- [ ] 甲 ${priorityLevelToEmoji(level)}`.trimEnd();
        const parsed = parseSingleTaskLine(tasksLine, 'notes/p.md', 'p.md', 1, ['tasks'])!;
        const serialized = serializeTask(appWithPlugins, parsed, {}, 'dataview');
        const field = `[priority:: ${level}]`;
        expect(priorityLevelToDataview(level)).toBe(field);
        if (level === 'normal') return; // normal 按既有省略约定不输出
        expect(serialized).toContain(field);
        expect(serialized).not.toMatch(/[🔺⏫🔼🔽⏬]/u);
    });

    it.each(levels)('%s：转换结果可被 Dataview 解析入口原样读回', level => {
        expect(parsePriorityFromDataview(priorityLevelToDataview(level).slice('[priority:: '.length, -1))).toBe(level);
        expect(parsePriorityFromEmoji(priorityLevelToEmoji(level))).toBe(level);
    });

    it.each(dates)('%s：Tasks 日期 → Dataview 字段 → 再读回同一日期', (field, emojiDate) => {
        const parsed = parseSingleTaskLine(`- [ ] 甲 ${emojiDate}`, 'notes/p.md', 'p.md', 1, ['tasks'])!;
        const serialized = serializeTask(appWithPlugins, parsed, {}, 'dataview');
        // 序列化器不输出列表符，由调用方拼接缩进与 "- "
        const back = parseSingleTaskLine('- ' + serialized, 'notes/p.md', 'p.md', 1, ['dataview'])!;
        expect(back[field]?.getTime()).toBe(parsed[field]?.getTime());
        expect(serialized).toMatch(/\[(created|start|scheduled|due|cancelled|completion):: 2026-12-19\]/);
    });

    it('high 在 Tasks 与 Dataview 之间往返两次语义不变', () => {
        const tasks = parseSingleTaskLine('- [ ] 甲 ⏫ 📅 2026-12-19', 'notes/p.md', 'p.md', 1, ['tasks'])!;
        const asDataview = serializeTask(appWithPlugins, tasks, {}, 'dataview');
        expect(asDataview).toContain('[priority:: high]');
        const dv = parseSingleTaskLine('- ' + asDataview, 'notes/p.md', 'p.md', 1, ['dataview'])!;
        expect(dv.priority).toBe('high');
        const asTasks = serializeTask(appWithPlugins, dv, {}, 'tasks');
        expect(asTasks).toContain('⏫');
        expect(parseSingleTaskLine('- ' + asTasks, 'notes/p.md', 'p.md', 1, ['tasks'])!.priority).toBe('high');
    });
});
