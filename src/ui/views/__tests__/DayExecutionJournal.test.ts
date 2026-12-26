/**
 * @jest-environment jsdom
 *
 * TSK-223 · R07-07 / R07-A6：执行面板按日速记、按日回顾与按需日记。
 *
 * 通过公共接口观察行为：
 * - DayExecutionJournal.ts（纯逻辑：按日草稿、随想行归档、日期键、回顾读写投影）
 * - DayExecutionJournalQuickMemoSlot.tsx（注册到 dayExecutionSlots 的「快速随想」区块）
 * - DayExecutionJournalPanel.tsx（右侧面板的日记内容：按日回顾 + 随想列表 + 打开日记）
 */
import { act, createElement as h } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TFile } from 'obsidian';
import { installObsidianDom } from '../../../../tests/harness/obsidianDom';
import { initializeI18n, setLanguage } from '../../../i18n/i18n';
import { PluginContext } from '../../pluginContext';
import type { IPluginContext } from '../../../types';
import type { DayExecutionContext } from '../dayExecutionSlots';
import {
	DayExecutionJournal,
	DayExecutionJournalText,
	dayJournalKey,
	pickJournalText,
} from '../DayExecutionJournal';
import { DAY_JOURNAL_QUICK_MEMO_SLOT_ID, DayExecutionJournalQuickMemoSlot, registerDayExecutionJournalSlot } from '../DayExecutionJournalQuickMemoSlot';
import { __resetDayExecutionSlots, listDayExecutionSlots } from '../dayExecutionSlots';
import { DayExecutionJournalPanel } from '../DayExecutionJournalPanel';

const moment = jest.requireActual<typeof import('moment')>('moment');

/** 合成库：一篇日记 + 若干随想行，记录 capture / process 调用 */
function fixture() {
	Object.assign(window, { moment, IS_REACT_ACT_ENVIRONMENT: true });
	const sources: Record<string, string> = {
		'Daily/2026-12-24.md': '## memos\n- 18:10 归档前的随想 #昨\n## Tasks\n- [ ] 昨日任务',
		'Daily/2026-12-25.md': '## memos\n- 09:05 清晨记录 #today\n- 10:30 第二条\n## Tasks\n- [ ] 今日任务',
	};
	const files = Object.keys(sources).map((path) => {
		const base = path.slice(7, -3);
		return Object.assign(new TFile(), { path, extension: 'md', basename: base, name: base + '.md' });
	});
	const process = jest.fn(async (file: TFile, fn: (text: string) => string) => { sources[file.path] = fn(sources[file.path]); });
	const create = jest.fn(async (path: string, text: string) => {
		sources[path] = text;
		const base = path.slice(7, -3);
		const file = Object.assign(new TFile(), { path, extension: 'md', basename: base, name: base + '.md' });
		files.push(file);
		return file;
	});
	const vault = {
		getFiles: () => files,
		getMarkdownFiles: () => files,
		getFileByPath: (path: string) => files.find((f) => f.path === path) ?? null,
		getAbstractFileByPath: (path: string) => files.find((f) => f.path === path) ?? null,
		createFolder: jest.fn(async () => ({})),
		on: jest.fn(() => ({})),
		offref: jest.fn(),
		cachedRead: async (file: TFile) => sources[file.path],
		process,
		create,
	};
	const app = { vault, loadLocalStorage: jest.fn(), saveLocalStorage: jest.fn(), workspace: { rootSplit: {} } };
	const plugin = {
		app,
		settings: {
			dailyNotePath: 'Daily', globalTaskFilter: '', dailyNoteNameFormat: 'yyyy-MM-dd',
			enableDailyNote: true,
			// 与 DayView 读取 MemoStrip 的门禁一致：日视图随想需显式开启
			memo: { showDayMemos: true, enabled: ['daily'], destination: 'daily' },
		},
	} as unknown as IPluginContext;
	return { plugin, vault, sources, process, create, files };
}

/**
 * 构造与真实 DayView 一致的 DayExecutionContext。
 * `doc` 现为必填：缺省给当前文档（视图已挂载），用例可覆盖为 null（尚未挂载）
 * 或另一个 Document（leaf 搬进分离窗口）来验证跨窗口行为。
 */
function contextOf(overrides: Partial<DayExecutionContext> = {}): DayExecutionContext {
	const day = new Date(2026, 11, 25);
	return {
		day,
		mode: 'execution',
		model: { blocks: [], allday: [] },
		tasks: [],
		doc: document,
		openItem: jest.fn(),
		jumpTo: jest.fn(),
		openJournal: jest.fn(),
		openExecution: jest.fn(),
		refresh: jest.fn(),
		...overrides,
	};
}

/**
 * 可控的分离窗口文档桩（jsdom 造不出真正的第二窗口）：
 * 记录本模块绑定的文档级监听，并允许以「当前输入框」为目标派发组合事件，
 * 验证跨窗搬运后监听从旧文档清理、在新文档重绑。
 */
function fakePopoutDocument() {
	const listeners = new Map<string, Set<EventListener>>();
	const doc = {
		addEventListener: jest.fn((type: string, listener: EventListener) => {
			if (!listeners.has(type)) listeners.set(type, new Set());
			listeners.get(type)!.add(listener);
		}),
		removeEventListener: jest.fn((type: string, listener: EventListener) => {
			listeners.get(type)?.delete(listener);
		}),
	} as unknown as Document;
	return {
		doc,
		count: (type: string) => listeners.get(type)?.size ?? 0,
		fire: (type: string, target: EventTarget) => {
			for (const listener of [...(listeners.get(type) ?? [])]) {
				listener({ type, target } as unknown as Event);
			}
		},
	};
}

/** 仅统计本模块注册在给定文档上的 composition 监听次数。 */
function compositionCalls(spy: jest.SpyInstance): number {
	return spy.mock.calls.filter(([type]) => String(type).startsWith('composition')).length;
}

/** 以原生 value setter + input 事件模拟一次受控输入。 */
async function inputValue(element: HTMLTextAreaElement, value: string): Promise<void> {
	Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, value);
	element.dispatchEvent(new Event('input', { bubbles: true }));
}

beforeAll(() => {
	installObsidianDom();
});
beforeEach(async () => {
	await initializeI18n('zh');
});

// ============================================================================
// 1 · 纯逻辑：DayExecutionJournal
// ============================================================================
describe('DayExecutionJournal (pure logic)', () => {
	test('dayJournalKey is a local calendar day and never drifts across midnight or timezones', () => {
		expect(dayJournalKey(new Date(2026, 11, 25, 0, 0, 0, 0))).toBe('2026-12-25');
		expect(dayJournalKey(new Date(2026, 11, 25, 23, 59, 59, 999))).toBe('2026-12-25');
		expect(dayJournalKey(new Date(2026, 11, 26, 0, 0, 0, 1))).toBe('2026-12-26');
		// 跨年
		expect(dayJournalKey(new Date(2027, 0, 1, 12))).toBe('2027-01-01');
	});

	test('drafts are kept per day so switching days never writes one day\'s draft into another', () => {
		const journal = new DayExecutionJournal();
		journal.setDraft('2026-12-25', '今天的草稿');
		journal.setDraft('2026-12-26', '明天的草稿');
		expect(journal.draftOf('2026-12-25')).toBe('今天的草稿');
		expect(journal.draftOf('2026-12-26')).toBe('明天的草稿');
		expect(journal.draftOf('2026-12-24')).toBe('');
		// 切回 25 日仍是 25 日的草稿
		expect(journal.draftOf('2026-12-25')).toBe('今天的草稿');
	});

	test('clearing a draft only touches that day', () => {
		const journal = new DayExecutionJournal();
		journal.setDraft('2026-12-25', 'A');
		journal.setDraft('2026-12-26', 'B');
		journal.clearDraft('2026-12-25');
		expect(journal.draftOf('2026-12-25')).toBe('');
		expect(journal.draftOf('2026-12-26')).toBe('B');
	});

	test('snapshots are immutable so a stale closure cannot write into another day', () => {
		const journal = new DayExecutionJournal();
		journal.setDraft('2026-12-25', 'first');
		const before = journal.snapshot();
		journal.setDraft('2026-12-25', 'second');
		expect(before['2026-12-25'].draft).toBe('first');
		expect(journal.snapshot()['2026-12-25'].draft).toBe('second');
		// 某日的随想列表同样是副本
		const withMemos = (() => {
			journal.recordMemo('2026-12-25', '09:05', 'm');
			return journal.snapshot();
		})();
		withMemos['2026-12-25'].memos.length = 0;
		expect(journal.memosOf('2026-12-25')).toHaveLength(1);
		expect(journal.draftOf('2026-12-25')).toBe('second');
	});

	test('memosOf returns a copy so callers cannot mutate the saved list (D-R07-5)', () => {
		const journal = new DayExecutionJournal();
		journal.recordMemo('2026-12-25', '09:05', '第一条');
		const exposed = journal.memosOf('2026-12-25');
		exposed.length = 0;
		exposed.push({ time: '23:59', body: '伪造' });
		expect(journal.memosOf('2026-12-25').map((m) => m.body)).toEqual(['第一条']);
	});

	test('archive returns the memo body for the selected day and clears only that day', () => {
		const journal = new DayExecutionJournal();
		journal.setDraft('2026-12-25', '  记一条带空白的随想  ');
		journal.setDraft('2026-12-26', '另一天');
		const body = journal.takeDraft('2026-12-25');
		expect(body).toBe('记一条带空白的随想');
		expect(journal.draftOf('2026-12-25')).toBe('');
		expect(journal.draftOf('2026-12-26')).toBe('另一天');
	});

	test('takeDraft refuses blank text so no empty memo is ever captured', () => {
		const journal = new DayExecutionJournal();
		journal.setDraft('2026-12-25', '   \n\t ');
		expect(journal.takeDraft('2026-12-25')).toBe('');
		// 空白草稿也一并清理，不留脏状态
		expect(journal.draftOf('2026-12-25')).toBe('');
	});

	test('saved memos for a day are listed newest first and survive draft clearing', () => {
		const journal = new DayExecutionJournal();
		journal.recordMemo('2026-12-25', '09:05', '第一条');
		// 按时间顺序登记，列表最新在前
		journal.recordMemo('2026-12-25', '10:30', '第二条');
		journal.recordMemo('2026-12-24', '18:10', '昨天');
		expect(journal.memosOf('2026-12-25').map((m) => m.time)).toEqual(['10:30', '09:05']);
		expect(journal.memosOf('2026-12-25').map((m) => m.body)).toEqual(['第二条', '第一条']);
		expect(journal.memosOf('2026-12-24')).toHaveLength(1);
		expect(journal.memosOf('2026-12-26')).toEqual([]);
	});

	test('review text is kept per day like drafts and is independent from memos', () => {
		const journal = new DayExecutionJournal();
		journal.setReview('2026-12-25', '今天的进展');
		expect(journal.reviewOf('2026-12-25')).toBe('今天的进展');
		expect(journal.reviewOf('2026-12-24')).toBe('');
		journal.recordMemo('2026-12-25', '11:00', 'x');
		expect(journal.reviewOf('2026-12-25')).toBe('今天的进展');
	});

	test('pruning keeps only the given day keys so memory stays bounded to mounted days', () => {
		const journal = new DayExecutionJournal();
		journal.setDraft('2026-12-20', 'old');
		journal.setDraft('2026-12-25', 'kept');
		journal.setReview('2026-12-20', 'old review');
		journal.recordMemo('2026-12-20', '08:00', 'old memo');
		journal.pruneExcept(new Set(['2026-12-25']));
		expect(journal.draftOf('2026-12-20')).toBe('');
		expect(journal.reviewOf('2026-12-20')).toBe('');
		expect(journal.memosOf('2026-12-20')).toEqual([]);
		expect(journal.draftOf('2026-12-25')).toBe('kept');
	});
});

// ============================================================================
// 2 · 双语文案
// ============================================================================
describe('DayExecutionJournalText (bilingual copy)', () => {
	test('every key has a Chinese and an English string', () => {
		for (const key of Object.keys(DayExecutionJournalText.zh) as (keyof typeof DayExecutionJournalText.zh)[]) {
			expect(DayExecutionJournalText.zh[key]).toBeTruthy();
			expect(DayExecutionJournalText.en[key]).toBeTruthy();
			expect(DayExecutionJournalText.zh[key]).not.toBe(DayExecutionJournalText.en[key]);
		}
	});
	test('pick follows the current language', () => {
		setLanguage('zh');
		expect(pickJournalText().quickMemo).toBe(DayExecutionJournalText.zh.quickMemo);
		setLanguage('en');
		expect(pickJournalText().quickMemo).toBe(DayExecutionJournalText.en.quickMemo);
		setLanguage('zh');
	});
});

// ============================================================================
// 3 · 「快速随想」区块（注册到 dayExecutionSlots）
// ============================================================================
describe('DayExecutionJournalQuickMemoSlot', () => {
	let host: HTMLDivElement;
	let root: Root;
	const render = async (ui: ReturnType<typeof h>) => {
		await act(async () => { root.render(ui); });
	};

	beforeEach(() => {
		host = document.body.createDiv();
		root = createRoot(host);
	});
	afterEach(async () => {
		await act(async () => { root.unmount(); });
		host.remove();
	});

	test('registerDayExecutionJournalSlot registers under a stable slot id with journal switching enabled', () => {
		__resetDayExecutionSlots();
		const unregister = registerDayExecutionJournalSlot(new DayExecutionJournal());
		try {
			expect(DAY_JOURNAL_QUICK_MEMO_SLOT_ID).toBe('day-execution-journal');
			expect(listDayExecutionSlots().map((slot) => slot.id)).toEqual([DAY_JOURNAL_QUICK_MEMO_SLOT_ID]);
			// 重复注册替换同一 id，不叠加（注册表语义：后到者替换先到者）
			const second = registerDayExecutionJournalSlot(new DayExecutionJournal());
			expect(listDayExecutionSlots()).toHaveLength(1);
			// 先到的取消函数已被替换，调用后不再移除当前区块
			unregister();
			expect(listDayExecutionSlots()).toHaveLength(1);
			// 当前注册者的取消函数才移除区块
			second();
			expect(listDayExecutionSlots()).toHaveLength(0);
		} finally {
			__resetDayExecutionSlots();
		}
	});

	test('typing keeps the draft on the selected day and saving captures exactly one memo via the memo service', async () => {
		const { plugin, sources } = fixture();
		const journal = new DayExecutionJournal();
		const ctx = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx, journal })));
		const area = host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		expect(area).toBeTruthy();
		const type = (value: string) => act(async () => {
			area.focus();
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, value);
			area.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await type('今天上午的进展 #day');
		expect(journal.draftOf('2026-12-25')).toBe('今天上午的进展 #day');
		const save = host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!;
		expect(save.disabled).toBe(false);
		await act(async () => { save.click(); });
		// 走随想服务：写入当日日记（目标由服务解析），不创建时段、不绑定任务
		expect(sources['Daily/2026-12-25.md']).toContain('#day');
		expect(sources['Daily/2026-12-25.md']).toContain('## memos');
		expect(journal.draftOf('2026-12-25')).toBe('');
		// 记录到当日随想列表（最新在前）
		expect(host.textContent).toContain('今天上午的进展 #day');
	});

	test('switching the day keeps each draft where it belongs and never writes into the other day', async () => {
		const { plugin, sources } = fixture();
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx25, journal })));
		const area = host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, '25 日的草稿');
			area.dispatchEvent(new Event('input', { bubbles: true }));
		});
		// 切到 26 日（父组件以 day 为 key 重挂）
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { key: '2026-12-26', context: ctx26, journal })));
		const area26 = host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		expect(area26.value).toBe('');
		expect(journal.draftOf('2026-12-26')).toBe('');
		// 在 26 日保存一条，不能把 25 日的草稿带过去
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area26, '26 日的随想');
			area26.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.click(); });
		expect(sources['Daily/2026-12-26.md']).toContain('26 日的随想');
		expect(sources['Daily/2026-12-26.md'] ?? '').not.toContain('25 日的草稿');
		expect(journal.draftOf('2026-12-25')).toBe('25 日的草稿');
	});

	test('the journal button opens the diary through the host context without unmounting the draft', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		const ctx = contextOf({ day: new Date(2026, 11, 25) });
		const openJournal = ctx.openJournal as jest.Mock;
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx, journal })));
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
				.call(host.querySelector('textarea')!, '未提交');
			host.querySelector('textarea')!.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-open]')!.click(); });
		expect(openJournal).toHaveBeenCalledTimes(1);
		expect(journal.draftOf('2026-12-25')).toBe('未提交');
	});

	// R07-07：切换日期不得把草稿写入另一日。保存是异步的：若 await 期间切日，
	// 结果仍须归「提交日」，且不得回写或污染切往的那一天。
	// 关键：面板区块由 DayView 挂载后「不随日期重设 key」，切日是同一实例的重新渲染，
	// 所以过期闭包里的 setState 仍会落到当前实例——这正是守卫要挡的情形。
	test('a save that finishes after the host switched days still lands on the submitted day only', async () => {
		const { plugin, sources, vault } = fixture();
		// 让真实写回悬停，直到我们显式放行，模拟慢速 vault（这是 capture 真正落盘的接缝）
		let release!: () => void;
		const gate = new Promise<void>((resolve) => { release = resolve; });
		const slowProcess = jest.fn(async (file: TFile, fn: (text: string) => string) => {
			await gate;
			sources[file.path] = fn(sources[file.path]);
		});
		Object.assign(vault, { process: slowProcess });
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx25, journal })));
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
				.call(host.querySelector('textarea')!, '25 日提交的随想');
			host.querySelector('textarea')!.dispatchEvent(new Event('input', { bubbles: true }));
		});
		// 发起保存，但写回仍悬停
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.click(); });
		// 宿主在写回完成前切到 26 日：同一实例重新渲染（不设 key），与 DayView 实际接线一致
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx26, journal })));
		// 用户已在 26 日开始输入（此时 25 日的写回仍未完成）
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
				.call(host.querySelector('textarea')!, '26 日正在写的草稿');
			host.querySelector('textarea')!.dispatchEvent(new Event('input', { bubbles: true }));
		});
		// 放行写回
		await act(async () => { release(); });

		// 写入只落在提交日 25 日；26 日文件未被创建、未被污染
		expect(sources['Daily/2026-12-25.md']).toContain('25 日提交的随想');
		expect(sources['Daily/2026-12-26.md']).toBeUndefined();
		expect(journal.memosOf('2026-12-26')).toEqual([]);
		expect(journal.memosOf('2026-12-25').map((m) => m.body)).toEqual(['25 日提交的随想']);
		// 26 日正在写的草稿必须原样保留：25 日的保存完成不得把它清空
		expect(journal.draftOf('2026-12-26')).toBe('26 日正在写的草稿');
		expect(host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!.value).toBe('26 日正在写的草稿');
	});

	test('when the memo feature is disabled the slot hides instead of rendering a dead editor', async () => {
		const { plugin } = fixture();
		(plugin.settings as unknown as Record<string, unknown>).disabledViews = ['memo'];
		const ctx = contextOf();
		const journal = new DayExecutionJournal();
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx, journal })));
		expect(host.querySelector('[data-day-journal-slot]')).toBeNull();
	});

	// R07-07 / R07-A6：IME 组合输入。拼音等中间态只留在输入框，不写入按日草稿、
	// 不参与提交；组合结束后整段中文才落回当天并可记录。
	test('IME composition stays local until committed, blocks saving mid-composition, and captures the committed text once', async () => {
		const { plugin, sources, process } = fixture();
		const journal = new DayExecutionJournal();
		const ctx = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx, journal })));
		const area = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		const save = (): HTMLButtonElement => host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!;
		await act(async () => { area().dispatchEvent(new Event('compositionstart', { bubbles: true })); });
		await act(async () => { await inputValue(area(), 'ni'); });
		// 组合中的拼音可见，但不进入按日草稿
		expect(area().value).toBe('ni');
		expect(journal.draftOf('2026-12-25')).toBe('');
		// 组合未结束时保存入口禁用；直接提交表单也不得捕获半成品
		expect(save().disabled).toBe(true);
		await act(async () => {
			host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		});
		expect(process).not.toHaveBeenCalled();
		expect(journal.memosOf('2026-12-25')).toEqual([]);
		// 组合结束：整段中文落回当日草稿，随后才可记录
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area(), '你');
			area().dispatchEvent(new Event('compositionend', { bubbles: true }));
		});
		expect(journal.draftOf('2026-12-25')).toBe('你');
		expect(save().disabled).toBe(false);
		await act(async () => { save().click(); });
		expect(process).toHaveBeenCalledTimes(1);
		expect(sources['Daily/2026-12-25.md']).toContain('你');
		expect(sources['Daily/2026-12-25.md']).not.toContain('ni');
		expect(journal.memosOf('2026-12-25').map((memo) => memo.body)).toEqual(['你']);
	});

	test('an unfinished composition stays on the day it started when the host switches days', async () => {
		const { plugin, sources } = fixture();
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx25, journal })));
		const area = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		await act(async () => { area().dispatchEvent(new Event('compositionstart', { bubbles: true })); });
		await act(async () => { await inputValue(area(), 'pinyin'); });
		expect(journal.draftOf('2026-12-25')).toBe('');
		// 宿主切到 26 日（同一实例重新渲染，不设 key）
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx26, journal })));
		// 未完成的组合留在开始的 25 日，26 日草稿保持为空
		expect(journal.draftOf('2026-12-25')).toBe('pinyin');
		expect(journal.draftOf('2026-12-26')).toBe('');
		expect(area().value).toBe('');
		// 在新的一天结束组合也不会把旧文本写进 26 日，也不触发写回
		await act(async () => { area().dispatchEvent(new Event('compositionend', { bubbles: true })); });
		expect(journal.draftOf('2026-12-26')).toBe('');
		expect(sources['Daily/2026-12-26.md']).toBeUndefined();
	});

	// TSK-218 接入契约（context.doc）：视图未测得文档时不绑定；文档就绪后在所属文档绑定，
	// 搬进分离窗口时清理旧文档监听、在新文档重绑，DOM 节点与草稿状态保留。
	test('the slot follows context.doc across a popout move: rebinds and cleans composition listeners, keeps the draft', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		const ctxNull = contextOf({ day: new Date(2026, 11, 25), doc: null });
		const addSpy = jest.spyOn(document, 'addEventListener');
		const removeSpy = jest.spyOn(document, 'removeEventListener');
		try {
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalQuickMemoSlot, { context: ctxNull, journal })));
			// 尚未挂载：不绑定文档级组合监听，但普通输入仍按日保存
			expect(compositionCalls(addSpy)).toBe(0);
			const area = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
			const slotNode = host.querySelector('[data-day-journal-slot]');
			await act(async () => { await inputValue(area(), '25 日草稿'); });
			expect(journal.draftOf('2026-12-25')).toBe('25 日草稿');
			// 文档就绪：在主文档绑定组合监听（开始与结束各一）
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalQuickMemoSlot, { context: contextOf({ day: new Date(2026, 11, 25), doc: document }), journal })));
			expect(compositionCalls(addSpy)).toBe(2);
			// 搬进分离窗口：主文档监听全部清理，新文档重绑；同一节点、草稿保留
			const popout = fakePopoutDocument();
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalQuickMemoSlot, { context: contextOf({ day: new Date(2026, 11, 25), doc: popout.doc }), journal })));
			expect(compositionCalls(removeSpy)).toBe(2);
			expect(popout.count('compositionstart')).toBe(1);
			expect(popout.count('compositionend')).toBe(1);
			expect(host.querySelector('[data-day-journal-slot]')).toBe(slotNode);
			expect(area().value).toBe('25 日草稿');
			// 分离窗口里的组合输入照常生效（旧文档的监听已撤除，不重复提交）
			await act(async () => { popout.fire('compositionstart', area()); });
			await act(async () => { await inputValue(area(), '25 日草稿pinyin'); });
			expect(journal.draftOf('2026-12-25')).toBe('25 日草稿');
			await act(async () => {
				Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area(), '25 日草稿补齐');
				popout.fire('compositionend', area());
			});
			expect(journal.draftOf('2026-12-25')).toBe('25 日草稿补齐');
			// 移回主窗口：分离窗口监听清空，主文档重新绑定，状态保持
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalQuickMemoSlot, { context: contextOf({ day: new Date(2026, 11, 25), doc: document }), journal })));
			expect(popout.count('compositionstart')).toBe(0);
			expect(popout.count('compositionend')).toBe(0);
			expect(compositionCalls(addSpy)).toBe(4);
			expect(host.querySelector('[data-day-journal-slot]')).toBe(slotNode);
			expect(area().value).toBe('25 日草稿补齐');
		} finally {
			addSpy.mockRestore();
			removeSpy.mockRestore();
		}
	});

	test('a composition interrupted by moving the leaf to another window settles on its day and keeps the text', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		const ctx = contextOf({ day: new Date(2026, 11, 25), doc: document });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx, journal })));
		const area = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		await act(async () => { area().dispatchEvent(new Event('compositionstart', { bubbles: true })); });
		await act(async () => { await inputValue(area(), '跨窗组合'); });
		expect(journal.draftOf('2026-12-25')).toBe('');
		// 搬进分离窗口：旧文档的组合监听被撤除，已输入文本按开始日保留，不再卡在组合态
		const popout = fakePopoutDocument();
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: contextOf({ day: new Date(2026, 11, 25), doc: popout.doc }), journal })));
		expect(journal.draftOf('2026-12-25')).toBe('跨窗组合');
		expect(area().value).toBe('跨窗组合');
		expect(host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.disabled).toBe(false);
	});

	// 草稿跨日慢保存：25 日写回悬停期间切到 26 日，不能把 26 日一起锁死，
	// 两天的结果各自归位，保存完成后焦点回到输入框。
	test('a slow save on one day does not block editing or saving another day', async () => {
		const { plugin, sources, vault } = fixture();
		let release25!: () => void;
		const gate25 = new Promise<void>((resolve) => { release25 = resolve; });
		const process = jest.fn(async (file: TFile, fn: (text: string) => string) => {
			if (file.path === 'Daily/2026-12-25.md') await gate25;
			sources[file.path] = fn(sources[file.path]);
		});
		Object.assign(vault, { process });
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx25, journal })));
		const area = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		await act(async () => { await inputValue(area(), '25 日的慢保存'); });
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.click(); });
		// 25 日写回悬停中，宿主切到 26 日
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx26, journal })));
		// 26 日不被 25 日的在途保存阻塞：可继续输入并立即保存
		expect(area().disabled).toBe(false);
		await act(async () => { await inputValue(area(), '26 日的随想'); });
		const save26 = host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!;
		expect(save26.disabled).toBe(false);
		await act(async () => { save26.click(); });
		expect(sources['Daily/2026-12-26.md']).toContain('26 日的随想');
		expect(journal.memosOf('2026-12-26').map((memo) => memo.body)).toEqual(['26 日的随想']);
		expect(journal.draftOf('2026-12-26')).toBe('');
		// 放行 25 日：只落在 25 日，26 日保持原样
		await act(async () => { release25(); });
		expect(sources['Daily/2026-12-25.md']).toContain('25 日的慢保存');
		expect(sources['Daily/2026-12-26.md']).not.toContain('25 日的慢保存');
		expect(journal.memosOf('2026-12-25').map((memo) => memo.body)).toEqual(['25 日的慢保存']);
		expect(journal.draftOf('2026-12-25')).toBe('');
		expect(journal.draftOf('2026-12-26')).toBe('');
		expect(area().value).toBe('');
		expect(document.activeElement).toBe(area());
	});

	test('a failed save keeps the draft for its day, does not leak its error into another day, and can be retried', async () => {
		const { plugin, sources, vault } = fixture();
		let rejectNext = true;
		const process = jest.fn(async (file: TFile, fn: (text: string) => string) => {
			if (file.path === 'Daily/2026-12-25.md' && rejectNext) {
				rejectNext = false;
				throw new Error('磁盘忙');
			}
			sources[file.path] = fn(sources[file.path]);
		});
		Object.assign(vault, { process });
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx25, journal })));
		const area = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		await act(async () => { await inputValue(area(), '失败也要保留'); });
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.click(); });
		// 草稿保留在 25 日，界面显示错误且可重试
		expect(journal.draftOf('2026-12-25')).toBe('失败也要保留');
		expect(journal.memosOf('2026-12-25')).toEqual([]);
		expect(host.querySelector('[data-day-journal-error]')!.textContent).toContain('磁盘忙');
		expect(area().value).toBe('失败也要保留');
		expect(host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.disabled).toBe(false);
		// 切到 26 日：25 日的错误不显示在 26 日
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx26, journal })));
		expect(host.querySelector('[data-day-journal-error]')).toBeNull();
		expect(area().value).toBe('');
		// 切回 25 日重试成功：草稿清理、只记录一次、错误消失
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx25, journal })));
		expect(host.querySelector('[data-day-journal-error]')!.textContent).toContain('磁盘忙');
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!.click(); });
		expect(sources['Daily/2026-12-25.md']).toContain('失败也要保留');
		expect(journal.memosOf('2026-12-25').map((memo) => memo.body)).toEqual(['失败也要保留']);
		expect(journal.draftOf('2026-12-25')).toBe('');
		expect(host.querySelector('[data-day-journal-error]')).toBeNull();
	});

	test('repeated submits for the same day while a save is in flight only capture once', async () => {
		const { plugin, sources, vault } = fixture();
		let release!: () => void;
		const gate = new Promise<void>((resolve) => { release = resolve; });
		let callsFor25 = 0;
		const process = jest.fn(async (file: TFile, fn: (text: string) => string) => {
			if (file.path === 'Daily/2026-12-25.md') { callsFor25 += 1; await gate; }
			sources[file.path] = fn(sources[file.path]);
		});
		Object.assign(vault, { process });
		const journal = new DayExecutionJournal();
		const ctx = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalQuickMemoSlot, { context: ctx, journal })));
		const area = host.querySelector<HTMLTextAreaElement>('[data-day-journal-draft]')!;
		await act(async () => { await inputValue(area, '只记一次'); });
		const save = host.querySelector<HTMLButtonElement>('[data-day-journal-save]')!;
		// 同一次事件循环内连点两次，再在下一次渲染后再点一次
		await act(async () => { save.click(); save.click(); });
		await act(async () => { save.click(); });
		await act(async () => { release(); });
		expect(callsFor25).toBe(1);
		expect(journal.memosOf('2026-12-25')).toHaveLength(1);
		const lines = sources['Daily/2026-12-25.md'].split('\n').filter((line) => line.includes('只记一次'));
		expect(lines).toHaveLength(1);
	});
});

// ============================================================================
// 4 · 面板日记内容：按日回顾 + 随想列表 + 打开日记
// ============================================================================
describe('DayExecutionJournalPanel', () => {
	let host: HTMLDivElement;
	let root: Root;
	const render = (ui: ReturnType<typeof h>) => act(async () => { root.render(ui); });

	beforeEach(() => {
		host = document.body.createDiv();
		root = createRoot(host);
	});
	afterEach(async () => {
		await act(async () => { root.unmount(); });
		host.remove();
	});

	test('shows the selected day\'s memos and review, and saves the review per day', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		journal.recordMemo('2026-12-25', '09:05', '清晨记录');
		const ctx = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx, journal })));
		expect(host.textContent).toContain('清晨记录');
		const review = host.querySelector<HTMLTextAreaElement>('[data-day-journal-review]')!;
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(review, '今天完成了很多');
			review.dispatchEvent(new Event('input', { bubbles: true }));
		});
		expect(journal.reviewOf('2026-12-25')).toBe('今天完成了很多');
		expect(journal.reviewOf('2026-12-24')).toBe('');
	});

	test('a day with no memos shows an explicit empty state instead of a blank panel', async () => {
		const { plugin } = fixture();
		const ctx = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx, journal: new DayExecutionJournal() })));
		expect(host.querySelector('[data-day-journal-empty]')).toBeTruthy();
	});

	test('back to execution uses the host context so the shared focus session is untouched', async () => {
		const { plugin } = fixture();
		const ctx = contextOf();
		const openExecution = ctx.openExecution as jest.Mock;
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx, journal: new DayExecutionJournal() })));
		await act(async () => { host.querySelector<HTMLButtonElement>('[data-day-journal-back]')!.click(); });
		expect(openExecution).toHaveBeenCalledTimes(1);
	});

	test('IME composition in the day review is local until compositionend and is kept per day', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx25, journal })));
		const review = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-review]')!;
		const save = (): HTMLButtonElement => host.querySelector<HTMLButtonElement>('[data-day-journal-save-review]')!;
		await act(async () => { review().dispatchEvent(new Event('compositionstart', { bubbles: true })); });
		await act(async () => { await inputValue(review(), 'zongjie'); });
		// 组合中：只在输入框显示中间态，不写入按日回顾，保存禁用
		expect(review().value).toBe('zongjie');
		expect(journal.reviewOf('2026-12-25')).toBe('');
		expect(save().disabled).toBe(true);
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(review(), '总结');
			review().dispatchEvent(new Event('compositionend', { bubbles: true }));
		});
		expect(journal.reviewOf('2026-12-25')).toBe('总结');
		expect(save().disabled).toBe(false);
		await act(async () => { save().click(); });
		expect(host.textContent).toContain(DayExecutionJournalText.zh.reviewSaved);
		// 切到 26 日再切回 25 日：各日回顾独立保留
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx26, journal })));
		expect(review().value).toBe('');
		await act(async () => { await inputValue(review(), '明天的计划'); });
		expect(journal.reviewOf('2026-12-26')).toBe('明天的计划');
		expect(journal.reviewOf('2026-12-25')).toBe('总结');
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx25, journal })));
		expect(review().value).toBe('总结');
	});

	test('an unfinished review composition settles into its original day and never leaks into the newly selected day', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		const ctx25 = contextOf({ day: new Date(2026, 11, 25) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx25, journal })));
		const review = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-review]')!;
		await act(async () => { review().dispatchEvent(new Event('compositionstart', { bubbles: true })); });
		await act(async () => { await inputValue(review(), 'pinyin'); });
		expect(journal.reviewOf('2026-12-25')).toBe('');
		const ctx26 = contextOf({ day: new Date(2026, 11, 26) });
		await render(h(PluginContext.Provider, { value: plugin },
			h(DayExecutionJournalPanel, { context: ctx26, journal })));
		expect(journal.reviewOf('2026-12-25')).toBe('pinyin');
		expect(journal.reviewOf('2026-12-26')).toBe('');
		expect(review().value).toBe('');
	});

	test('the panel follows context.doc across a popout move: rebinds and cleans composition listeners, keeps the review', async () => {
		const { plugin } = fixture();
		const journal = new DayExecutionJournal();
		journal.setReview('2026-12-25', '已写回顾');
		const addSpy = jest.spyOn(document, 'addEventListener');
		const removeSpy = jest.spyOn(document, 'removeEventListener');
		try {
			// 尚未挂载：不绑定文档级组合监听，已有回顾照常显示
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalPanel, { context: contextOf({ day: new Date(2026, 11, 25), doc: null }), journal })));
			expect(compositionCalls(addSpy)).toBe(0);
			const review = (): HTMLTextAreaElement => host.querySelector<HTMLTextAreaElement>('[data-day-journal-review]')!;
			const panelNode = host.querySelector('[data-day-journal-panel]');
			expect(review().value).toBe('已写回顾');
			// 文档就绪：在主文档绑定开始与结束
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalPanel, { context: contextOf({ day: new Date(2026, 11, 25), doc: document }), journal })));
			expect(compositionCalls(addSpy)).toBe(2);
			// 搬进分离窗口：主文档清理、新文档绑定，同一节点与回顾状态保留
			const popout = fakePopoutDocument();
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalPanel, { context: contextOf({ day: new Date(2026, 11, 25), doc: popout.doc }), journal })));
			expect(compositionCalls(removeSpy)).toBe(2);
			expect(popout.count('compositionstart')).toBe(1);
			expect(popout.count('compositionend')).toBe(1);
			expect(host.querySelector('[data-day-journal-panel]')).toBe(panelNode);
			expect(review().value).toBe('已写回顾');
			// 分离窗口内组合输入照常生效
			await act(async () => { popout.fire('compositionstart', review()); });
			await act(async () => { await inputValue(review(), '已写回顾pinyin'); });
			expect(journal.reviewOf('2026-12-25')).toBe('已写回顾');
			await act(async () => {
				Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(review(), '已写回顾补齐');
				popout.fire('compositionend', review());
			});
			expect(journal.reviewOf('2026-12-25')).toBe('已写回顾补齐');
			// 移回主窗口：分离窗口监听清空，主文档重新绑定，状态保持
			await render(h(PluginContext.Provider, { value: plugin },
				h(DayExecutionJournalPanel, { context: contextOf({ day: new Date(2026, 11, 25), doc: document }), journal })));
			expect(popout.count('compositionstart')).toBe(0);
			expect(popout.count('compositionend')).toBe(0);
			expect(compositionCalls(addSpy)).toBe(4);
			expect(host.querySelector('[data-day-journal-panel]')).toBe(panelNode);
			expect(review().value).toBe('已写回顾补齐');
		} finally {
			addSpy.mockRestore();
			removeSpy.mockRestore();
		}
	});
});
