import { useEffect, useRef, useState, type JSX } from 'react';
import { Button, TextArea } from '../components/Controls';
import { Icon } from '../components/Icon';
import { usePlugin } from '../pluginContext';
import { availableViews } from '../../settings/views';
import { storeFor, settings, destination, now } from '../../memo/service';
import { notifyTask } from '../mobile/feedback';
import { registerDayExecutionSlot, type DayExecutionContext } from './dayExecutionSlots';
import { DayExecutionJournal, dayJournalKey, pickJournalText } from './DayExecutionJournal';
import { useDayExecutionJournalIme } from './DayExecutionJournalIme';

/** 注册到 dayExecutionSlots 的稳定区块 id（集成方接线时使用）。 */
export const DAY_JOURNAL_QUICK_MEMO_SLOT_ID = 'day-execution-journal';

interface SlotProps {
	context: DayExecutionContext;
	/** 由面板宿主持有的按日状态；切换内容时保持同一实例，草稿不丢。 */
	journal: DayExecutionJournal;
}

/**
 * 「快速随想」区块（R07-07 · TSK-223）。
 *
 * - 按选中日期保存，沿用随想服务与配置（destination / capture），不自动关联当前任务或产生时间块。
 * - 草稿按日保存在 journal 中；父组件以 day 为 key 重挂，切换日期不会把草稿写到另一日。
 * - 「日记」按钮通过宿主的 openJournal 把右面板切到日记（宽窗替换内容 / 窄窗抽屉），编辑器与草稿保留。
 * - 组合输入（IME）期间只更新输入框，compositionend 后整段落回开始日；组合监听随 context.doc 跨窗重绑。
 * - 在途保存按日隔离：某日写回慢不会锁住另一日的输入与保存；连续提交同日只写一次。
 *
 * 随想功能未启用（视图被禁用或未开启日视图随想）时不渲染，避免出现无法保存的编辑器。
 */
export function DayExecutionJournalQuickMemoSlot({ context, journal }: SlotProps): JSX.Element | null {
	const plugin = usePlugin();
	const config = plugin.settings;
	const enabled = !config.disabledViews?.includes('memo') &&
		availableViews(config).includes('memo') && !!config.memo?.showDayMemos;
	const key = dayJournalKey(context.day);
	const text = pickJournalText();
	const store = storeFor(plugin);
	const [draft, setDraft] = useState(() => journal.draftOf(key));
	const [busyDays, setBusyDays] = useState<ReadonlySet<string>>(() => new Set());
	// 错误带日期：切日后不把提交日的失败提示显示在另一日，切回提交日仍可见。
	const [error, setError] = useState<{ day: string; message: string } | null>(null);
	const [memos, setMemos] = useState(() => journal.memosOf(key));
	const draftRef = useRef<HTMLTextAreaElement | null>(null);
	// 当前渲染所属的日期。保存是异步的：await 期间宿主可能已切日，
	// 结果必须归提交日，且只有组件仍停在提交日时才回写界面（否则会污染另一日）。
	// 渲染期即更新：不等 effect，避免慢写回到达与切日渲染之间出现一帧旧归属。
	const renderedDay = useRef(key);
	renderedDay.current = key;
	// 同步在途守卫：状态更新前的连点不会重复发起同一天的写回。
	const inFlight = useRef(new Set<string>());
	// 保存成功且仍在提交日时，等在途状态解除（输入框恢复可编辑）后再把焦点还给输入框。
	const focusAfterSave = useRef<string | null>(null);
	const ime = useDayExecutionJournalIme({
		doc: context.doc,
		target: draftRef,
		day: key,
		value: () => draft,
		commit: (day, value) => {
			journal.setDraft(day, value);
			if (renderedDay.current === day) setDraft(value);
		},
	});
	const busy = busyDays.has(key);
	const visibleError = error && error.day === key ? error.message : '';

	useEffect(() => {
		renderedDay.current = key;
		setDraft(journal.draftOf(key));
		setMemos(journal.memosOf(key));
		focusAfterSave.current = null;
	}, [journal, key]);

	useEffect(() => {
		if (focusAfterSave.current !== key || busyDays.has(key)) return;
		focusAfterSave.current = null;
		draftRef.current?.focus({ preventScroll: true });
	}, [busyDays, key]);

	if (!enabled) return null;

	function change(value: string): void {
		setDraft(value);
		if (error?.day === key) setError(null);
		// 组合输入期间只更新输入框；完整文本在 compositionend 时落回开始日
		if (!ime.isComposing()) journal.setDraft(key, value);
	}

	async function save(): Promise<void> {
		const body = draft.trim();
		const day = key;
		if (!body) {
			notifyTask(text.memoRequired);
			return;
		}
		// 组合中的半成品不提交；同一天在途保存不重入（同步判断，早于渲染）
		if (ime.isComposing() || inFlight.current.has(day)) return;
		inFlight.current.add(day);
		setBusyDays((prev) => new Set(prev).add(day));
		setError((prev) => (prev?.day === day ? null : prev));
		try {
			const memo = settings(plugin);
			const time = now().slice(0, memo.seconds ? 8 : 5);
			// 沿用随想服务：目标由服务按配置解析（日记 / 独立笔记 / 白板…），不在此另起写回路径
			const path = destination(plugin, memo.destination, day, time);
			await store.capture(body, day, time, memo.destination, memo.checkbox, path);
			// await 期间宿主可能已切到另一日：结果仍归提交日，绝不写进另一日
			const stillSameDay = renderedDay.current === day;
			// 只清本次提交的草稿：期间若用户继续输入，保留新输入
			if (journal.draftOf(day) === draft) journal.clearDraft(day);
			journal.recordMemo(day, time.slice(0, 5), body);
			// 只有仍在提交日时才回写界面；切日后该日的 effect 会重新同步状态
			if (stillSameDay) {
				setDraft(journal.draftOf(day));
				setMemos(journal.memosOf(day));
				setError((prev) => (prev?.day === day ? null : prev));
				focusAfterSave.current = day;
			}
			notifyTask(text.memoSaved);
		} catch (e) {
			setError({ day, message: e instanceof Error ? e.message : text.memoSaveFailed });
		} finally {
			inFlight.current.delete(day);
			setBusyDays((prev) => {
				const next = new Set(prev);
				next.delete(day);
				return next;
			});
		}
	}

	return (
		<div data-day-journal-slot data-day-journal-day={key}>
			<div data-day-journal-slot-head>
				<span data-day-journal-slot-title><Icon icon="notebook-pen"/>{text.quickMemo}</span>
				<span data-day-journal-count>{memos.length} {text.memoCount}</span>
				<Button data-day-journal-open aria-label={text.openJournal} title={text.openJournal}
					onClick={() => context.openJournal()}>
					<Icon icon="book-open"/>
				</Button>
			</div>
			<form data-day-journal-form onSubmit={(e) => { e.preventDefault(); void save(); }}>
				<TextArea data-day-journal-draft rows={3} value={draft} disabled={busy} ref={draftRef}
					aria-label={text.quickMemo} placeholder={text.quickMemoPlaceholder}
					onChange={(e) => change(e.target.value)}/>
				<div data-day-journal-actions>
					{visibleError && <span data-day-journal-error role="alert">{visibleError}</span>}
					<Button data-day-journal-save type="submit" intent="primary"
						disabled={busy || ime.composing || !draft.trim()}>
						<Icon icon="send"/>{text.record}
					</Button>
				</div>
			</form>
			{memos.length > 0 && <ul data-day-journal-slot-memos>
				{memos.map((memo, index) => (
					<li key={`${memo.time}-${index}`} data-day-journal-slot-memo>
						<time data-day-journal-slot-time>{memo.time}</time>
						<span data-day-journal-slot-body>{memo.body}</span>
					</li>
				))}
			</ul>}
		</div>
	);
}

/**
 * 把「快速随想」区块注册到执行面板。返回取消注册函数。
 * 由集成方（DayView 装配处）调用一次；本模块不改注册表与 DayView。
 */
export function registerDayExecutionJournalSlot(journal: DayExecutionJournal): () => void {
	return registerDayExecutionSlot({
		id: DAY_JOURNAL_QUICK_MEMO_SLOT_ID,
		title: pickJournalText().quickMemo,
		order: 90,
		render: (context) => <DayExecutionJournalQuickMemoSlot context={context} journal={journal}/>,
	});
}
