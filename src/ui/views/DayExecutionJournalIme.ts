import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * 日视图执行面板的输入法（IME）组合状态（TSK-223 · R07-07）。
 *
 * 随想与按日回顾都是按日草稿：组合输入（拼音、候选）期间只更新输入框，
 * 等 compositionend 把整段文本一次性写回「开始组合的那一天」。
 * - 组合未结束时不提交、不清草稿，也不把半成品拼音当成已保存输入；
 * - 切日或视图跨窗搬运时，未结束的组合结算回开始日，绝不写进另一日；
 * - 组合监听绑定在 `context.doc`（视图当前所属文档）上：Obsidian 把 leaf 搬进 /
 *   移出分离窗口时不重建 React 树，换文档即解绑旧文档、绑定新文档，草稿与组件状态保留。
 *
 * DOM 监听集中在 .ts 逻辑 hook（TSK-218 既有约定），组件只消费本 hook。
 */

export interface DayExecutionJournalImeOptions {
	/** 视图当前所属文档（DayExecutionContext.doc）；尚未挂载时为 null，不绑定监听。 */
	doc: Document | null;
	/** 受控输入框。 */
	target: RefObject<HTMLTextAreaElement | null>;
	/** 当前渲染的日期键（本地日历日）。 */
	day: string;
	/** 输入框当前文本（含尚未提交的组合文本），结算时作为最终值。 */
	value: () => string;
	/** 把完整文本归属到指定日；组合被切日或跨窗打断时归属开始组合的那一天。 */
	commit: (day: string, value: string) => void;
}

export interface DayExecutionJournalIme {
	/** 渲染用：当前是否在组合输入中（保存按钮据此禁用）。 */
	composing: boolean;
	/** 同步判断：事件处理器在重新渲染前也拿到最新的组合状态。 */
	isComposing: () => boolean;
}

export function useDayExecutionJournalIme(options: DayExecutionJournalImeOptions): DayExecutionJournalIme {
	const { doc, target, day, value, commit } = options;
	const [composing, setComposing] = useState(false);
	const composingRef = useRef(false);
	const dayRef = useRef(day);
	const docRef = useRef(doc);
	const compositionDay = useRef(day);
	// 回调与输入框引用都走 latest ref：重新渲染不重绑文档监听，也不丢开始日。
	const live = useRef({ target, value, commit });
	live.current = { target, value, commit };

	function readValue(): string {
		// 优先读输入框当前文本：部分浏览器在 compositionend 后不再补发 input，
		// 此时 React 的受控状态可能还停在中间态，而 DOM 已经是提交后的完整文本。
		return live.current.target.current?.value ?? live.current.value();
	}

	function settle(): void {
		if (!composingRef.current) return;
		const owner = compositionDay.current;
		composingRef.current = false;
		setComposing(false);
		live.current.commit(owner, readValue());
	}

	// 文档级组合监听：随 context.doc 重绑，旧文档上的监听在清理函数里撤除。
	useEffect(() => {
		if (!doc) return;
		const ours = (event: Event): boolean => event.target === target.current;
		const onStart = (event: Event): void => {
			if (!ours(event) || composingRef.current) return;
			composingRef.current = true;
			compositionDay.current = dayRef.current;
			setComposing(true);
		};
		const onEnd = (event: Event): void => {
			if (!ours(event)) return;
			settle();
		};
		doc.addEventListener('compositionstart', onStart, true);
		doc.addEventListener('compositionend', onEnd, true);
		return () => {
			doc.removeEventListener('compositionstart', onStart, true);
			doc.removeEventListener('compositionend', onEnd, true);
		};
	}, [doc, target]);

	// 切日：未结束的组合按开始日结算，随后由调用方把输入框重置为新一日的草稿。
	useEffect(() => {
		if (dayRef.current === day) return;
		const previous = dayRef.current;
		dayRef.current = day;
		if (composingRef.current) {
			composingRef.current = false;
			setComposing(false);
			live.current.commit(previous, readValue());
		}
	}, [day]);

	// 跨窗搬运：文档变化说明旧窗口的组合已不可能继续，按开始日保留已输入文本。
	useEffect(() => {
		if (docRef.current === doc) return;
		docRef.current = doc;
		settle();
	}, [doc]);

	return { composing, isComposing: () => composingRef.current };
}
