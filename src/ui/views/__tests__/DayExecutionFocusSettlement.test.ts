/** @jest-environment jsdom */
/**
 * TSK-222 · R07-A2 · 合成笔记上的任务完成写回与专注结算。
 * 只在内存 vault 中读写合成任务行，不接触任何用户笔记。
 */
import { TFile } from 'obsidian';
import type { App } from 'obsidian';
import { Pomodoro } from '../../../tasks/pomodoro';
import { parseSingleTaskLine } from '../../../tasks/taskParser/main';
import type { GCTask } from '../../../types';
import { createDayExecutionFocusController } from '../DayExecutionFocus';
import { completeTaskAndSettleFocus } from '../DayExecutionFocusSettlement';

const LINE_A = '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';
const LINE_A2 = '- [ ] A 🛫 2026-12-25 09:30 📅 2026-12-25 11:00';

interface SyntheticFile {
	text: string;
}

function parseLine(line: string, path: string, lineNumber: number): GCTask {
	const task = parseSingleTaskLine(line, path, path.split('/').pop(), lineNumber, ['tasks', 'dataview']);
	if (!task) throw new Error(`invalid fixture: ${line}`);
	return task;
}

function makeApp(files: Record<string, SyntheticFile>, writes: string[], options: { fail?: boolean } = {}) {
	const refreshed: string[] = [];
	const app = {
		vault: {
			getAbstractFileByPath: (path: string) => {
				const file = files[path];
				if (!file) return null;
				const tfile = new TFile();
				tfile.path = path;
				return tfile;
			},
			read: async (file: TFile) => files[file.path].text,
			modify: async (file: TFile, text: string) => {
				if (options.fail) throw new Error('disk full');
				files[file.path].text = text;
				writes.push(text);
			},
		},
	} as unknown as App;
	return { app, refreshed };
}

beforeEach(() => {
	jest.useFakeTimers();
	jest.setSystemTime(new Date(2026, 11, 25, 9, 0));
});

afterEach(() => {
	jest.useRealTimers();
});

describe('DayExecutionFocus · 完成写回与结算', () => {
	test('写回成功后结束同一会话一次并保留 13 分钟实际时长；重复提交不重复结算', async () => {
		const files = { 'notes/p.md': { text: LINE_A }, 'notes/other.md': { text: LINE_A2 } };
		const writes: string[] = [];
		const { app, refreshed } = makeApp(files, writes);
		const clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
		const controller = createDayExecutionFocusController({ clock });
		try {
			const a = parseLine(LINE_A, 'notes/p.md', 1);
			const other = parseLine(LINE_A2, 'notes/other.md', 1);
			expect(controller.start(a).ok).toBe(true);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(11 * 60000);
			controller.pause();
			jest.advanceTimersByTime(2 * 60000);
			controller.resume();
			jest.advanceTimersByTime(2 * 60000);
			let refreshCount = 0;

			const result = await completeTaskAndSettleFocus({
				app,
				task: a,
				enabledFormats: ['tasks', 'dataview'],
				refreshFile: async (path) => {
					refreshed.push(path);
				},
				refresh: () => {
					refreshCount += 1;
				},
				controller,
			});
			expect(result.ok).toBe(true);
			if (!result.ok) return;
			expect(result.updated.completed).toBe(true);
			expect(result.settlement).toMatchObject({
				settled: true,
				sessionKey,
				elapsedMs: 13 * 60000,
				plannedMs: 25 * 60000,
				fullRound: false,
			});
			expect(files['notes/p.md'].text.split('\n')[0]).toMatch(/^- \[x\] A /);
			expect(files['notes/other.md'].text).toBe(LINE_A2);
			expect(writes).toHaveLength(1);
			expect(refreshed).toEqual(['notes/p.md']);
			expect(refreshCount).toBe(1);
			expect(clock.snapshot().active).toBeUndefined();
			expect(clock.snapshot().sessions).toHaveLength(0);
			expect(clock.snapshot().records).toHaveLength(1);
			expect(clock.snapshot().records[0].trace?.events.at(-1)?.elapsedMs).toBe(13 * 60000);
			expect(controller.actualFocusMsForTask(a)).toBe(13 * 60000);
			expect(controller.actualFocusMsForTask(other)).toBe(0);

			// 再点一次（等价于连续点击的第二次到达）：任务已是完成状态，不写第二行、不再结算
			const repeated = await completeTaskAndSettleFocus({
				app,
				task: a,
				enabledFormats: ['tasks', 'dataview'],
				refreshFile: async (path) => {
					refreshed.push(path);
				},
				refresh: () => {
					refreshCount += 1;
				},
				controller,
			});
			expect(repeated.ok).toBe(true);
			if (!repeated.ok) return;
			expect(repeated.settlement).toMatchObject({ settled: false, reason: 'already-settled', sessionKey });
			expect(writes).toHaveLength(1);
			expect(clock.snapshot().records).toHaveLength(1);
			expect(controller.actualFocusMsForTask(a)).toBe(13 * 60000);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('写回失败不结束会话也不改笔记；恢复后重试成功才结算一次', async () => {
		const files = { 'notes/p.md': { text: LINE_A } };
		const writes: string[] = [];
		const options = { fail: true };
		const { app, refreshed } = makeApp(files, writes, options);
		const clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
		const controller = createDayExecutionFocusController({ clock });
		try {
			const a = parseLine(LINE_A, 'notes/p.md', 1);
			controller.start(a);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(4 * 60000);
			let refreshCount = 0;

			const failed = await completeTaskAndSettleFocus({
				app,
				task: a,
				enabledFormats: ['tasks', 'dataview'],
				refreshFile: async (path) => {
					refreshed.push(path);
				},
				refresh: () => {
					refreshCount += 1;
				},
				controller,
			});
			expect(failed.ok).toBe(false);
			expect(files['notes/p.md'].text).toBe(LINE_A);
			expect(writes).toHaveLength(0);
			expect(refreshed).toEqual([]);
			expect(refreshCount).toBe(0);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(controller.source({
				day: new Date(2026, 11, 25), mode: 'execution', model: { blocks: [], allday: [] },
				tasks: [a], openItem: () => {}, jumpTo: () => {}, openJournal: () => {}, openExecution: () => {},
				refresh: () => {}, doc: null,
			})).toMatchObject({ sessionKey, taskKey: 'notes/p.md:1', paused: false });
			expect(clock.snapshot().records).toHaveLength(1);
			expect(controller.actualFocusMsForTask(a)).toBe(4 * 60000);

			// 磁盘恢复后重试：写回成功并结算同一会话一次
			options.fail = false;
			jest.advanceTimersByTime(60000);
			const retried = await completeTaskAndSettleFocus({
				app,
				task: a,
				enabledFormats: ['tasks', 'dataview'],
				refreshFile: async (path) => {
					refreshed.push(path);
				},
				refresh: () => {
					refreshCount += 1;
				},
				controller,
			});
			expect(retried.ok).toBe(true);
			if (!retried.ok) return;
			expect(retried.settlement).toMatchObject({ settled: true, sessionKey, elapsedMs: 5 * 60000, fullRound: false });
			expect(files['notes/p.md'].text.split('\n')[0]).toMatch(/^- \[x\] A /);
			expect(writes).toHaveLength(1);
			expect(refreshed).toEqual(['notes/p.md']);
			expect(refreshCount).toBe(1);
			expect(clock.snapshot().active).toBeUndefined();
			expect(clock.snapshot().records).toHaveLength(1);
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});

	test('完成同名但不同文件的任务不结束正在计时的关联会话', async () => {
		const files = { 'notes/p.md': { text: LINE_A }, 'notes/other.md': { text: LINE_A2 } };
		const writes: string[] = [];
		const { app } = makeApp(files, writes);
		const clock = new Pomodoro({ loadLocalStorage: () => null, saveLocalStorage: jest.fn() }, jest.fn());
		const controller = createDayExecutionFocusController({ clock });
		try {
			const a = parseLine(LINE_A, 'notes/p.md', 1);
			const sameName = parseLine(LINE_A2, 'notes/other.md', 1);
			expect(a.description).toBe(sameName.description);
			controller.start(a);
			const sessionKey = clock.snapshot().active?.id;
			jest.advanceTimersByTime(2 * 60000);

			const otherDone = await completeTaskAndSettleFocus({
				app,
				task: sameName,
				enabledFormats: ['tasks', 'dataview'],
				controller,
			});
			expect(otherDone.ok).toBe(true);
			if (!otherDone.ok) return;
			expect(otherDone.settlement).toMatchObject({ settled: false, reason: 'other-task', sessionKey });
			expect(files['notes/other.md'].text.split('\n')[0]).toMatch(/^- \[x\] A /);
			expect(files['notes/p.md'].text).toBe(LINE_A);
			expect(clock.snapshot().active?.id).toBe(sessionKey);
			expect(controller.source({
				day: new Date(2026, 11, 25), mode: 'execution', model: { blocks: [], allday: [] },
				tasks: [a, sameName], openItem: () => {}, jumpTo: () => {}, openJournal: () => {}, openExecution: () => {},
				refresh: () => {}, doc: null,
			})?.taskKey).toBe('notes/p.md:1');

			const targetDone = await completeTaskAndSettleFocus({
				app,
				task: a,
				enabledFormats: ['tasks', 'dataview'],
				controller,
			});
			expect(targetDone.ok).toBe(true);
			if (!targetDone.ok) return;
			expect(targetDone.settlement).toMatchObject({ settled: true, sessionKey, elapsedMs: 2 * 60000 });
			expect(clock.snapshot().active).toBeUndefined();
		} finally {
			controller.dispose();
			clock.dispose();
		}
	});
});
