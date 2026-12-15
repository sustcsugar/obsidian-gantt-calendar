/**
 * 复选框符号往返：`[X]` 与自定义符号
 *
 * 背景（2026-12-13 审查 P0）：解析端只按内置状态表匹配、且大小写敏感；
 * 写回端按 `settings.taskStatuses` 取符号。两边不对齐的后果是静默改写用户文件：
 *   - `[X]`（大写）解析成 `{status:'todo', completed:true}`，任意属性编辑后写出 `[ ]`
 *     → 已完成任务被改成未完成；
 *   - 自定义符号 `[a]` 解析成 `todo`，编辑后同样被写成 `[ ]` → 用户自定义状态被抹平。
 *
 * 本文件只锁这两条：大写完成符被正确识别；无法识别的符号原样保留。
 */

import { App } from 'obsidian';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { serializeTask } from '../src/tasks/taskSerializer';

const app = {} as App;

function parse(line: string) {
	const task = parseSingleTaskLine(line, 'notes/p.md', 'p.md', 1, ['tasks']);
	if (!task) throw new Error(`未能解析任务行：${line}`);
	return task;
}

function writeBack(line: string, updates: Record<string, unknown> = {}): string {
	return serializeTask(app, parse(line), updates, 'tasks');
}

describe('复选框符号往返', () => {
	it('大写 [X] 解析为 done，而不是降级成 todo', () => {
		const task = parse('- [X] 已完成任务');
		expect(task.completed).toBe(true);
		expect(task.status).toBe('done');
	});

	it('大写 [X] 写回后仍是完成态（当前会被写成 [ ]）', () => {
		expect(writeBack('- [X] 已完成任务').startsWith('[x]')).toBe(true);
	});

	it('无法识别的自定义符号 [a] 写回时原样保留（当前会被写成 [ ]）', () => {
		expect(writeBack('- [a] 自定义状态').startsWith('[a]')).toBe(true);
	});

	it('显式改状态时以新状态为准，不沿用旧的未知符号', () => {
		const task = parse('- [a] 自定义状态');
		expect(serializeTask(app, task, { status: 'done' }, 'tasks').startsWith('[x]')).toBe(true);
	});

	it('G13 · 已配置的自定义符号也应原样保留', () => {
		const settings = { taskStatuses: [{ key: 'todo', symbol: ' ' }, { key: 'review', symbol: 'a' }] };
		const configured = { plugins: { getPlugin: () => ({ settings }) } } as unknown as App;
		const line = serializeTask(configured, parse('- [a] 自定义状态'), { dueDate: new Date(2026, 11, 17) }, 'tasks');
		expect(line).toBe('[a] 自定义状态 📅 2026-12-17');
	});
});
