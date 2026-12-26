/**
 * @jest-environment jsdom
 *
 * TSK-221 · R07-04 / R07-05 · 「待处理」区块的挂载测试。
 * 通过与集成代理完全相同的公开入口（registerDayExecutionScheduleSlot → listDayExecutionSlots → slot.render(ctx)）
 * 渲染真实组件，用合成笔记与内存 vault 验证 R07-A3 / A4 的用户可见行为。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TFile } from 'obsidian';
import { PluginContext } from '../../pluginContext';
import { __resetDayExecutionSlots, listDayExecutionSlots, type DayExecutionContext } from '../dayExecutionSlots';
import { DayExecutionSchedulePanel, registerDayExecutionScheduleSlot } from '../DayExecutionSchedulePanel';
import { buildDayTimelineModel } from '../week/timelineModel';
import { parseSingleTaskLine } from '../../../tasks/taskParser/main';
import { generateVirtualInstances } from '../../../tasks/virtualTaskGenerator';
import { setLanguage } from '../../../i18n/i18n';
import type { GCTask, IPluginContext } from '../../../types';

const DAY = new Date(2026, 11, 25);
const NOW = new Date(2026, 11, 25, 10, 20);
const A_LINE = '- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 10:00';
const B_LINE = '- [ ] B 🛫 2026-12-25 10:25 📅 2026-12-25 11:00';

/** 把一份合成笔记解析成任务列表（按行号） */
function tasksFrom(content: string): GCTask[] {
	return content.split('\n').map((l, i) => parseSingleTaskLine(l, 'notes/p.md', 'p.md', i + 1, ['tasks', 'dataview'])).filter((t): t is GCTask => !!t);
}

function makePlugin(content: { text: string }, writes: string[], opts: { fail?: boolean; refreshed?: string[] } = {}): IPluginContext {
	const fileOf = (path: string) => { const f = new TFile(); f.path = path; return f; };
	return {
		app: {
			vault: {
				getAbstractFileByPath: (path: string) => fileOf(path),
				read: async (file: TFile) => content.text,
				modify: async (file: TFile, text: string) => {
					if (opts.fail) throw new Error('disk full');
					content.text = text;
					writes.push(text);
				},
			},
			workspace: { on: () => ({ offref: () => {} }), offref: () => {} },
		},
		settings: {
			ganttStartField: 'startDate', ganttEndField: 'dueDate', enabledTaskFormats: ['tasks', 'dataview'],
			enableDailyNote: false,
		},
		taskCache: {
			getAllTasks: () => [],
			refreshFile: async (p: string) => { opts.refreshed?.push(p); },
		},
		saveSettings: async () => {},
		refreshCalendarViews: () => {},
	} as unknown as IPluginContext;
}

function makeContext(
	tasks: GCTask[],
	refresh: () => void,
	mode: 'execution' | 'review' | 'preview' = 'execution',
	doc: Document | null = document,
): DayExecutionContext {
	return {
		day: DAY, mode, tasks, model: buildDayTimelineModel(tasks, DAY, 'startDate', 'dueDate'),
		openItem: () => {}, jumpTo: () => {}, openJournal: () => {}, openExecution: () => {}, refresh,
		doc,
	};
}

/** 代表分离窗口的窗口桩：记录计时器的注册 / 清除，便于验证随 context.doc 重绑 */
function popoutWindow(): { win: Window; setInterval: jest.Mock; clearInterval: jest.Mock } {
	let id = 0;
	const setInterval = jest.fn(() => ++id);
	const clearInterval = jest.fn();
	const win = {
		setInterval, clearInterval,
		setTimeout: jest.fn(() => 0), clearTimeout: jest.fn(),
		addEventListener: jest.fn(), removeEventListener: jest.fn(),
	} as unknown as Window;
	return { win, setInterval, clearInterval };
}

function popoutDoc(win: Window): Document {
	const doc = document.implementation.createHTMLDocument('popout');
	Object.defineProperty(doc, 'defaultView', { configurable: true, get: () => win });
	Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });
	return doc;
}

describe('DayExecutionSchedulePanel（待处理 / 延长 / 重排）', () => {
	let container: HTMLDivElement;
	let root: Root;
	let writes: string[];
	let refreshed: string[];
	let refreshCount: number;
	let content: { text: string };
	let unregister: () => void;

	function render(tasks: GCTask[], mode: 'execution' | 'review' | 'preview' = 'execution', doc: Document | null = document): Promise<void> {
		const slot = listDayExecutionSlots().find((s) => s.id === 'day-execution-schedule')!;
		const ctx = makeContext(tasks, () => { refreshCount++; }, mode, doc);
		const node = slot.when && !slot.when(ctx) ? null : slot.render(ctx);
		return act(async () => {
			root.render(createElement(PluginContext.Provider, { value: makePlugin(content, writes, { refreshed }) }, node));
		});
	}

	const q = <T extends Element = HTMLElement>(sel: string): T | null => container.querySelector<T>(sel);
	const click = (sel: string) => act(() => { q<HTMLButtonElement>(sel)!.click(); });
	/** React 受控输入：必须走原生 value setter，否则 value tracker 认为没变、不触发 onChange */
	function setInputValue(el: HTMLInputElement, value: string): void {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
		el.dispatchEvent(new Event('input', { bubbles: true }));
		el.dispatchEvent(new Event('change', { bubbles: true }));
	}
	function setSelectValue(el: HTMLSelectElement, value: string): void {
		Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(el, value);
		el.dispatchEvent(new Event('change', { bubbles: true }));
	}

	beforeEach(() => {
		(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
		setLanguage('en');
		__resetDayExecutionSlots();
		content = { text: `${A_LINE}\n${B_LINE}` };
		writes = [];
		refreshed = [];
		refreshCount = 0;
		unregister = registerDayExecutionScheduleSlot({ now: () => NOW });
		container = document.createElement('div');
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await act(async () => { root.unmount(); });
		unregister();
		container.remove();
	});

	test('registers a single slot that renders only in execution mode', async () => {
		const tasks = tasksFrom(content.text);
		await render(tasks, 'review');
		expect(q('[data-day-schedule]')).toBeNull();
		await render(tasks, 'preview');
		expect(q('[data-day-schedule]')).toBeNull();
		await render(tasks, 'execution');
		expect(q('[data-day-schedule]')).not.toBeNull();
	});

	test('lists only passed, unfinished, uncancelled slots of today with complete / reschedule / extend actions', async () => {
		content = { text: [A_LINE, B_LINE, '- [x] done 🛫 2026-12-25 08:00 📅 2026-12-25 08:30', '- [-] gone 🛫 2026-12-25 08:00 📅 2026-12-25 08:30', '- [ ] later 🛫 2026-12-25 14:00 📅 2026-12-25 15:00'].join('\n') };
		await render(tasksFrom(content.text));
		const items = container.querySelectorAll('[data-day-schedule-item]');
		expect(items).toHaveLength(1);
		expect(items[0].textContent).toContain('A');
		expect(items[0].textContent).toContain('09:00 – 10:00');
		expect(items[0].querySelector('[data-schedule-action="complete"]')).not.toBeNull();
		expect(items[0].querySelector('[data-schedule-action="reschedule"]')).not.toBeNull();
		expect(items[0].querySelector('[data-schedule-action="extend"]')).not.toBeNull();
		// R07-01：待处理项标题可打开事项详情并定位（复用 DayExecutionContext.openItem）
		expect(items[0].querySelector('[data-schedule-action="open"]')).not.toBeNull();
	});

	test('点击待处理项标题把任务交给 openItem（定位原文），不直接写回', async () => {
		const opened: GCTask[] = [];
		const tasks = tasksFrom(content.text);
		const ctx = { ...makeContext(tasks, () => {}), openItem: (task: GCTask) => { opened.push(task); } };
		const slot = listDayExecutionSlots().find((s) => s.id === 'day-execution-schedule')!;
		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: makePlugin(content, writes) }, slot.render(ctx)));
		});
		click('[data-schedule-action="open"]');
		expect(opened).toHaveLength(1);
		expect(opened[0].description).toBe('A');
		expect(writes).toHaveLength(0);
		expect(content.text).toBe(A_LINE + '\n' + B_LINE);
	});

	test('R07-A3: 10:20 extend 09:00–10:00 by 15 → preview 09:00–10:35, flags B, requires explicit confirm, saves once', async () => {
		await render(tasksFrom(content.text));
		click('[data-schedule-action="extend"]');
		const dialog = q('[data-day-schedule-dialog]')!;
		expect(dialog.getAttribute('data-kind')).toBe('extend');
		expect(q('[data-schedule-proposal]')!.textContent).toContain('09:00 – 10:35');
		expect(q('[data-schedule-conflict]')!.textContent).toContain('B');
		// 第一次点击「应用调整」：有冲突 → 只确认，不写入
		const submit = q<HTMLButtonElement>('[data-schedule-action="submit"]')!;
		expect(submit.textContent).toContain('Apply');
		click('[data-schedule-action="submit"]');
		expect(writes).toHaveLength(0);
		expect(q<HTMLButtonElement>('[data-schedule-action="submit"]')!.textContent).toContain('Confirm overlapping slot');
		// 第二次点击：真正保存，且只保存一次
		await act(async () => { q<HTMLButtonElement>('[data-schedule-action="submit"]')!.click(); });
		await act(async () => { await Promise.resolve(); });
		expect(writes).toHaveLength(1);
		expect(content.text).toContain('🛫 2026-12-25 09:00');
		expect(content.text).toContain('📅 2026-12-25 10:35');
		expect(content.text).toContain(B_LINE);
		expect(refreshed).toEqual(['notes/p.md']);
		expect(refreshCount).toBe(1);
		expect(q('[data-day-schedule-dialog]')).toBeNull();
		expect(q('[role="status"]')!.textContent).toContain('09:00 – 10:35');
	});

	test('R07-A3: B starting at 10:35 is not flagged; a clean proposal saves on the first click', async () => {
		content = { text: `${A_LINE}\n- [ ] B2 🛫 2026-12-25 10:35 📅 2026-12-25 11:30` };
		await render(tasksFrom(content.text));
		click('[data-schedule-action="extend"]');
		expect(q('[data-schedule-conflict]')).toBeNull();
		expect(q<HTMLButtonElement>('[data-schedule-action="submit"]')!.textContent).toContain('Apply');
		await act(async () => { q<HTMLButtonElement>('[data-schedule-action="submit"]')!.click(); });
		await act(async () => { await Promise.resolve(); });
		expect(writes).toHaveLength(1);
		expect(content.text).toContain('📅 2026-12-25 10:35');
	});

	test('cancel and Esc close the dialog without writing', async () => {
		await render(tasksFrom(content.text));
		click('[data-schedule-action="extend"]');
		expect(q('[data-day-schedule-dialog]')).not.toBeNull();
		click('[data-schedule-action="cancel"]');
		expect(q('[data-day-schedule-dialog]')).toBeNull();
		expect(writes).toHaveLength(0);

		click('[data-schedule-action="extend"]');
		await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
		expect(q('[data-day-schedule-dialog]')).toBeNull();
		expect(writes).toHaveLength(0);
	});

	test('changing the extension after confirming a conflict resets the confirmation', async () => {
		await render(tasksFrom(content.text));
		click('[data-schedule-action="extend"]');
		click('[data-schedule-action="submit"]'); // confirm 15
		expect(q<HTMLButtonElement>('[data-schedule-action="submit"]')!.textContent).toContain('Confirm overlapping slot');
		// 改为 30 分钟：预览变化，必须重新确认
		const select = q<HTMLSelectElement>('[data-schedule-field="extendBy"]')!;
		await act(async () => { setSelectValue(select, '30'); });
		expect(q('[data-schedule-proposal]')!.textContent).toContain('09:00 – 10:50');
		expect(q<HTMLButtonElement>('[data-schedule-action="submit"]')!.textContent).toContain('Apply');
		expect(writes).toHaveLength(0);
	});

	test('reschedule keeps the duration, defaults to now, previews the new span and writes both time fields', async () => {
		await render(tasksFrom(content.text));
		click('[data-schedule-action="reschedule"]');
		expect(q('[data-day-schedule-dialog]')!.getAttribute('data-kind')).toBe('reschedule');
		expect(q<HTMLInputElement>('[data-schedule-field="newStart"]')!.value).toBe('10:20');
		expect(q('[data-schedule-proposal]')!.textContent).toContain('10:20 – 11:20');
		// 默认 10:20–11:20 与 B 10:25–11:00 重叠 → 需确认
		expect(q('[data-schedule-conflict]')).not.toBeNull();
		// 改到 14:00：无冲突，直接保存
		const input = q<HTMLInputElement>('[data-schedule-field="newStart"]')!;
		await act(async () => { setInputValue(input, '14:00'); });
		expect(q('[data-schedule-conflict]')).toBeNull();
		expect(q('[data-schedule-proposal]')!.textContent).toContain('14:00 – 15:00');
		await act(async () => { q<HTMLButtonElement>('[data-schedule-action="submit"]')!.click(); });
		await act(async () => { await Promise.resolve(); });
		expect(writes).toHaveLength(1);
		expect(content.text).toContain('🛫 2026-12-25 14:00');
		expect(content.text).toContain('📅 2026-12-25 15:00');
	});

	test('write failure keeps the dialog open with an error and leaves the note unchanged', async () => {
		const failing = makePlugin(content, writes, { fail: true, refreshed: [] });
		const slot = listDayExecutionSlots().find((s) => s.id === 'day-execution-schedule')!;
		const ctx = makeContext(tasksFrom(content.text), () => {});
		await act(async () => { root.render(createElement(PluginContext.Provider, { value: failing }, slot.render(ctx))); });
		click('[data-schedule-action="extend"]');
		click('[data-schedule-action="submit"]'); // confirm conflict
		await act(async () => { q<HTMLButtonElement>('[data-schedule-action="submit"]')!.click(); });
		await act(async () => { await Promise.resolve(); });
		expect(q('[data-day-schedule-dialog]')).not.toBeNull();
		expect(q('[data-schedule-error]')!.textContent).toContain('Save failed');
		expect(content.text).toBe(`${A_LINE}\n${B_LINE}`);
	});

	test('complete uses the existing task action: checkbox flips and the slot leaves the pending list', async () => {
		await render(tasksFrom(content.text));
		click('[data-schedule-action="complete"]');
		await act(async () => { await Promise.resolve(); });
		expect(writes).toHaveLength(1);
		expect(content.text.split('\n')[0]).toMatch(/^- \[x\] A /);
		// 视图按刷新后的任务列表重渲染：已完成项离开待处理
		await render(tasksFrom(content.text));
		expect(container.querySelectorAll('[data-day-schedule-item]')).toHaveLength(0);
	});

	test('a stale preview (task edited elsewhere after opening) is rejected with zero writes', async () => {
		await render(tasksFrom(content.text));
		click('[data-schedule-action="extend"]');
		// 预览打开后，笔记里的 A 被别处改成 09:00–12:00
		content.text = `- [ ] A 🛫 2026-12-25 09:00 📅 2026-12-25 12:00\n${B_LINE}`;
		click('[data-schedule-action="submit"]');
		await act(async () => { q<HTMLButtonElement>('[data-schedule-action="submit"]')!.click(); });
		await act(async () => { await Promise.resolve(); });
		expect(writes).toHaveLength(0);
		expect(q('[data-schedule-error]')!.textContent).toContain('changed after the preview');
	});

	test('Chinese copy is used when the interface language is zh', async () => {
		setLanguage('zh');
		await render(tasksFrom(content.text));
		expect(q('[data-day-schedule]')!.textContent).toContain('待处理');
		click('[data-schedule-action="extend"]');
		expect(q('[data-day-schedule-dialog]')!.textContent).toContain('延长时段');
		expect(q('[data-schedule-proposal]')!.textContent).toContain('调整后');
	});

	test('per-precision cross-day formatting: late-night extension previews the next day and flags next-day occupancy', async () => {
		setLanguage('en');
		content = {
			text: [
				'- [ ] Late 🛫 2026-12-25 23:00 📅 2026-12-25 23:45',
				'- [ ] N1 🛫 2026-12-26 00:00 📅 2026-12-26 00:30',
			].join('\n'),
		};
		// 23:50 的时钟：用可注入 now 的独立注册，避免改动其他用例的固定 10:20
		unregister();
		unregister = registerDayExecutionScheduleSlot({ now: () => new Date(2026, 11, 25, 23, 50) });
		await render(tasksFrom(content.text));
		expect(q('[data-day-schedule-item]')!.textContent).toContain('23:00 – 23:45');
		click('[data-schedule-action="extend"]');
		expect(q('[data-schedule-proposal]')!.textContent).toContain('23:00 – next day 00:05');
		expect(q('[data-schedule-conflict]')!.textContent).toContain('N1');
		expect(q('[data-schedule-conflict]')!.textContent).toContain('next day 00:00 – 00:30');
	});

	test('virtual recurring instances are listed read-only with all actions disabled', async () => {
		const recurringLine = '- [ ] R 🔁 every day 🛫 2026-12-24 09:00 📅 2026-12-24 10:00';
		const recurring = parseSingleTaskLine(recurringLine, 'notes/p.md', 'p.md', 1, ['tasks', 'dataview'])!;
		// 以 startDate 为展开基准：实例落在今天 00:00–01:00，已过待处理列表可见
		const instances = generateVirtualInstances([recurring], DAY, DAY, 'startDate');
		expect(instances.length).toBeGreaterThan(0);
		content = { text: recurringLine };
		await render(instances);
		const item = q('[data-day-schedule-item]')!;
		expect(item.getAttribute('data-readonly')).toBe('true');
		expect(item.textContent).toContain('Read-only');
		expect(q<HTMLButtonElement>('[data-schedule-action="complete"]')!.disabled).toBe(true);
		expect(q<HTMLButtonElement>('[data-schedule-action="reschedule"]')!.disabled).toBe(true);
		expect(q<HTMLButtonElement>('[data-schedule-action="extend"]')!.disabled).toBe(true);
	});

	test('moving the leaf to another window rebinds Esc/focus to context.doc and keeps the open dialog state', async () => {
		await render(tasksFrom(content.text));
		const trigger = q<HTMLButtonElement>('[data-schedule-action="extend"]')!;
		trigger.focus();
		click('[data-schedule-action="extend"]');
		const select = q<HTMLSelectElement>('[data-schedule-field="extendBy"]')!;
		await act(async () => { setSelectValue(select, '30'); });
		expect(q('[data-schedule-proposal]')!.textContent).toContain('09:00 – 10:50');
		expect(document.activeElement).not.toBe(trigger);

		const pop = popoutWindow();
		const doc = popoutDoc(pop.win);
		await render(tasksFrom(content.text), 'execution', doc);
		// 同一份对话框状态保留（不重挂载、不丢已选时长）
		expect(q('[data-day-schedule-dialog]')).not.toBeNull();
		expect(q<HTMLSelectElement>('[data-schedule-field="extendBy"]')!.value).toBe('30');
		expect(q('[data-schedule-proposal]')!.textContent).toContain('09:00 – 10:50');
		expect(q('[data-schedule-conflict]')!.textContent).toContain('B');

		// 旧文档上的 Esc 不再生效；新文档上的 Esc 关闭并把焦点还给原触发按钮
		await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
		expect(q('[data-day-schedule-dialog]')).not.toBeNull();
		await act(async () => { doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
		expect(q('[data-day-schedule-dialog]')).toBeNull();
		expect(document.activeElement).toBe(trigger);
		expect(writes).toHaveLength(0);
	});

	test('rebinds the minute clock timer to the new window on context.doc change and preserves dialog state', async () => {
		jest.useFakeTimers();
		try {
			jest.setSystemTime(NOW);
			const pop1 = popoutWindow();
			const doc1 = popoutDoc(pop1.win);
			const plugin = makePlugin(content, writes, { refreshed });
			const ctx1 = makeContext(tasksFrom(content.text), () => {}, 'execution', doc1);
			await act(async () => {
				root.render(createElement(PluginContext.Provider, { value: plugin },
					createElement(DayExecutionSchedulePanel, { context: ctx1 })));
			});
			expect(pop1.setInterval).toHaveBeenCalledTimes(1);
			click('[data-schedule-action="extend"]');
			const select = q<HTMLSelectElement>('[data-schedule-field="extendBy"]')!;
			await act(async () => { setSelectValue(select, '30'); });
			expect(q('[data-schedule-proposal]')!.textContent).toContain('09:00 – 10:50');

			const pop2 = popoutWindow();
			const doc2 = popoutDoc(pop2.win);
			const ctx2 = makeContext(tasksFrom(content.text), () => {}, 'execution', doc2);
			await act(async () => {
				root.render(createElement(PluginContext.Provider, { value: plugin },
					createElement(DayExecutionSchedulePanel, { context: ctx2 })));
			});
			expect(pop1.clearInterval).toHaveBeenCalledWith(1);
			expect(pop2.setInterval).toHaveBeenCalledTimes(1);
			expect(q('[data-day-schedule-dialog]')).not.toBeNull();
			expect(q<HTMLSelectElement>('[data-schedule-field="extendBy"]')!.value).toBe('30');
			expect(q('[data-schedule-proposal]')!.textContent).toContain('09:00 – 10:50');
		} finally {
			jest.useRealTimers();
		}
	});

	test('while a save is in flight, Esc/cancel/close are ignored and the change is written once', async () => {
		content = { text: `${A_LINE}\n- [ ] B2 🛫 2026-12-25 10:35 📅 2026-12-25 11:30` };
		let release!: () => void;
		const gate = new Promise<void>((resolve) => { release = resolve; });
		const base = makePlugin(content, writes, { refreshed });
		const baseVault = base.app.vault as unknown as {
			getAbstractFileByPath: (p: string) => TFile;
			read: (f: TFile) => Promise<string>;
		};
		const slowPlugin = {
			...base,
			app: {
				...base.app,
				vault: {
					getAbstractFileByPath: baseVault.getAbstractFileByPath,
					read: baseVault.read,
					modify: async (file: TFile, text: string) => {
						await gate;
						content.text = text;
						writes.push(text);
					},
				},
			},
		} as unknown as IPluginContext;
		const slot = listDayExecutionSlots().find((s) => s.id === 'day-execution-schedule')!;
		const ctx = makeContext(tasksFrom(content.text), () => {});
		await act(async () => {
			root.render(createElement(PluginContext.Provider, { value: slowPlugin }, slot.render(ctx)));
		});
		click('[data-schedule-action="extend"]');
		// 10:35 开始的 B2 与 09:00–10:35 边界相接 → 无冲突，第一次点击立即保存
		await act(async () => { q<HTMLButtonElement>('[data-schedule-action="submit"]')!.click(); });
		await act(async () => { await Promise.resolve(); });
		expect(q('[data-day-schedule-dialog]')!.getAttribute('data-busy')).toBe('true');
		await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
		expect(q('[data-day-schedule-dialog]')).not.toBeNull();
		click('[data-schedule-action="cancel"]');
		click('[data-schedule-action="close"]');
		expect(q('[data-day-schedule-dialog]')).not.toBeNull();
		expect(writes).toHaveLength(0);
		await act(async () => {
			release();
			await gate;
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(writes).toHaveLength(1);
		expect(content.text).toContain('📅 2026-12-25 10:35');
		expect(q('[data-day-schedule-dialog]')).toBeNull();
	});
});
