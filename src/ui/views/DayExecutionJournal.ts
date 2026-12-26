import { isChineseLanguage } from '../../i18n/i18n';

/**
 * 日视图执行面板的「随想 · 回顾 · 日记」状态核心（TSK-223 · R07-07）。
 *
 * 纯逻辑、无 React、无 DOM 副作用。面板区块、日记内容与集成方都通过这里读写。
 *
 * 行为规格（R07-07 / R07-A6）：
 * - 草稿、回顾与随想列表全部**按日**保存。切换日期不得把草稿写入另一日。
 * - 「快速随想」沿用随想服务与配置，按选中日期保存，不自动关联当前任务或产生时间块。
 * - 执行、日记、收起之间切换时保留对应日期的未提交输入（由调用方保持实例存活）。
 * - 本模块不自动建日记；缺文件走宿主既有的显式打开或创建流程。
 */

/** 某日的一条随想（记录时间 + 正文）。 */
export interface DayJournalMemo {
	time: string;
	body: string;
}

/** 某日的日记状态快照（不可变）。 */
export interface DayJournalDay {
	draft: string;
	review: string;
	/** 已保存的随想，最新在前。 */
	memos: DayJournalMemo[];
}

/** 全部日期的状态：日期键 → 该日状态。 */
export type DayJournalSnapshot = Record<string, DayJournalDay>;

const EMPTY_DAY: DayJournalDay = Object.freeze({ draft: '', review: '', memos: [] });

/** 本地日历日键（YYYY-MM-DD），与 dayJournalKey 的入参一致。 */
function pad(value: number): string {
	return String(value).padStart(2, '0');
}

/** 把日期转为本地日历日键。只用本地字段，不受 UTC 偏移影响。 */
export function dayJournalKey(date: Date): string {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * 按日保存草稿、回顾与随想列表。所有写方法都返回新快照（结构共享），
 * 所以持有旧快照的闭包不会把某日的输入写进另一日。
 */
export class DayExecutionJournal {
	private days: DayJournalSnapshot = {};

	/** 只读快照（副本，调用方修改不影响内部状态）。 */
	snapshot(): DayJournalSnapshot {
		// 逐日浅拷贝：内部写方法每次都替换整日的对象，但若直接返回引用，
		// 持有旧快照的调用方仍会读到之后的变化。拷贝一层即可隔离。
		const copy: DayJournalSnapshot = {};
		for (const [key, day] of Object.entries(this.days)) copy[key] = { ...day, memos: [...day.memos] };
		return copy;
	}

	private dayOf(key: string): DayJournalDay {
		return this.days[key] ?? EMPTY_DAY;
	}

	private write(key: string, patch: Partial<DayJournalDay>): void {
		this.days = { ...this.days, [key]: { ...this.dayOf(key), ...patch } };
	}

	draftOf(key: string): string {
		return this.dayOf(key).draft;
	}

	reviewOf(key: string): string {
		return this.dayOf(key).review;
	}

	/** 某日已保存的随想，最新在前。返回副本：调用方改动不得影响已保存列表（D-R07-5）。 */
	memosOf(key: string): DayJournalMemo[] {
		return this.dayOf(key).memos.slice();
	}

	setDraft(key: string, text: string): void {
		this.write(key, { draft: text });
	}

	/** 清空某日草稿（保存成功后调用）。只影响该日。 */
	clearDraft(key: string): void {
		this.write(key, { draft: '' });
	}

	setReview(key: string, text: string): void {
		this.write(key, { review: text });
	}

	/** 登记一条已保存的随想（最新在前）。 */
	recordMemo(key: string, time: string, body: string): void {
		this.write(key, { memos: [{ time, body }, ...this.dayOf(key).memos] });
	}

	/**
	 * 取走并清空某日草稿，返回去首尾空白后的正文。
	 * 空白正文返回空串且同样清理草稿，保证永远不会提交空随想。
	 */
	takeDraft(key: string): string {
		const body = this.dayOf(key).draft.trim();
		this.clearDraft(key);
		return body;
	}

	/** 只保留给定日期键的状态，释放其余日期的内存。 */
	pruneExcept(keys: Set<string>): void {
		const next: DayJournalSnapshot = {};
		for (const key of keys) {
			if (this.days[key]) next[key] = this.days[key];
		}
		this.days = next;
	}
}

/** 中文文案。它是键集的唯一定义源。 */
const journalTextZh = {
	quickMemo: '快速随想',
	quickMemoPlaceholder: '记下一个想法…',
	record: '记录',
	dailyReview: '按日回顾',
	reviewPlaceholder: '记录今天的进展和后续计划…',
	saveReview: '保存回顾',
	reviewSaved: '当日回顾已保存',
	openJournal: '日记',
	backToExecution: '回到执行',
	emptyMemos: '这一天还没有随想。',
	memoCount: '条随想',
	memoSaved: '随想已记录',
	memoRequired: '先输入一条随想',
	memoSaveFailed: '保存失败，草稿已保留',
	savedLocally: '当前页面内保存',
};

/** 文案键。英文必须覆盖同一组键（由下方 satisfies 在编译期保证）。 */
export type DayExecutionJournalTextKey = keyof typeof journalTextZh;

/** 一份文案：键集固定，值为字符串。 */
export type DayExecutionJournalTextValue = Record<DayExecutionJournalTextKey, string>;

/**
 * 双语文案。不用 `as const`，值扩展为 string，两种语言才能互相赋值。
 * `pickJournalText` 按当前语言取一份，缺省英文。
 */
export const DayExecutionJournalText: { zh: DayExecutionJournalTextValue; en: DayExecutionJournalTextValue } = {
	zh: journalTextZh,
	en: {
		quickMemo: 'Quick memo',
		quickMemoPlaceholder: 'Write a thought…',
		record: 'Record',
		dailyReview: 'Day review',
		reviewPlaceholder: 'Note today\'s progress and what comes next…',
		saveReview: 'Save review',
		reviewSaved: 'Day review saved',
		openJournal: 'Journal',
		backToExecution: 'Back to execution',
		emptyMemos: 'No memos for this day yet.',
		memoCount: 'memos',
		memoSaved: 'Memo recorded',
		memoRequired: 'Enter a memo first',
		memoSaveFailed: 'Save failed; draft kept',
		savedLocally: 'Saved on this page',
	},
};

/** 按当前语言取文案。 */
export function pickJournalText(): DayExecutionJournalTextValue {
	return isChineseLanguage() ? DayExecutionJournalText.zh : DayExecutionJournalText.en;
}
