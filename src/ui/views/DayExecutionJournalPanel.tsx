import { useEffect, useRef, useState, type JSX } from 'react';
import { Button, TextArea } from '../components/Controls';
import { Icon } from '../components/Icon';
import type { DayExecutionContext } from './dayExecutionSlots';
import { DayExecutionJournal, dayJournalKey, pickJournalText } from './DayExecutionJournal';
import { useDayExecutionJournalIme } from './DayExecutionJournalIme';

interface Props {
	context: DayExecutionContext;
	/** 由面板宿主持有的按日状态。 */
	journal: DayExecutionJournal;
}

/**
 * 右侧面板的「日记」内容（R07-07 · TSK-223）：按日回顾 + 当日随想 + 回到执行。
 *
 * - 宽窗替换右面板内容，窄窗作为抽屉内容；本组件不关心布局，由宿主决定。
 * - 「按日回顾」按选中日期保存在 journal 中，切换日期互不串写。
 * - 组合输入（IME）期间只更新输入框，compositionend 后整段落回开始日；组合监听随 context.doc 跨窗重绑。
 * - 不自动创建日记：日记正文由宿主既有的 EmbeddedNoteEditor 流程按需打开（缺文件走显式创建/打开）。
 * - 「回到执行」通过宿主 openExecution 切换，不触碰专注会话（会话归专注服务持有）。
 */
export function DayExecutionJournalPanel({ context, journal }: Props): JSX.Element {
	const key = dayJournalKey(context.day);
	const text = pickJournalText();
	const [review, setReview] = useState(() => journal.reviewOf(key));
	const [memos, setMemos] = useState(() => journal.memosOf(key));
	const [saved, setSaved] = useState(false);
	const reviewRef = useRef<HTMLTextAreaElement | null>(null);
	const renderedDay = useRef(key);
	renderedDay.current = key;
	const ime = useDayExecutionJournalIme({
		doc: context.doc,
		target: reviewRef,
		day: key,
		value: () => review,
		commit: (day, value) => {
			journal.setReview(day, value);
			if (renderedDay.current === day) {
				setReview(value);
				setSaved(false);
			}
		},
	});

	useEffect(() => {
		renderedDay.current = key;
		setReview(journal.reviewOf(key));
		setMemos(journal.memosOf(key));
		setSaved(false);
	}, [journal, key]);

	function change(value: string): void {
		setReview(value);
		setSaved(false);
		// 组合输入期间只更新输入框；完整文本在 compositionend 时落回开始日
		if (!ime.isComposing()) journal.setReview(key, value);
	}

	function saveReview(): void {
		if (ime.isComposing()) return;
		journal.setReview(key, review);
		setSaved(true);
	}

	return (
		<div data-day-journal-panel data-day-journal-day={key}>
			<section data-day-journal-section="review">
				<h4 data-day-journal-heading><Icon icon="notebook-pen"/>{text.dailyReview}</h4>
				<form data-day-journal-review-form onSubmit={(e) => { e.preventDefault(); saveReview(); }}>
					<TextArea data-day-journal-review rows={4} value={review} ref={reviewRef} aria-label={text.dailyReview}
						placeholder={text.reviewPlaceholder} onChange={(e) => change(e.target.value)}/>
					<div data-day-journal-actions>
						<span data-day-journal-hint>{saved ? text.reviewSaved : text.savedLocally}</span>
						<Button data-day-journal-save-review type="submit" intent="primary" disabled={ime.composing}>
							<Icon icon="check"/>{text.saveReview}
						</Button>
					</div>
				</form>
			</section>
			<section data-day-journal-section="memos">
				<h4 data-day-journal-heading><Icon icon="notebook-pen"/>{text.quickMemo}</h4>
				{memos.length === 0
					? <p data-day-journal-empty>{text.emptyMemos}</p>
					: <ul data-day-journal-memo-list>
						{memos.map((memo, index) => (
							<li key={`${memo.time}-${index}`} data-day-journal-memo>
								<time data-day-journal-memo-time>{memo.time}</time>
								<p data-day-journal-memo-body>{memo.body}</p>
							</li>
						))}
					</ul>}
			</section>
			<div data-day-journal-footer>
				<Button data-day-journal-back onClick={() => context.openExecution()}>
					<Icon icon="panel-right"/>{text.backToExecution}
				</Button>
			</div>
		</div>
	);
}
