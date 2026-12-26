import { useEffect, useRef } from 'react';

/**
 * TSK-221 · 调整对话框（延长 / 重排）的键盘与焦点。
 *
 * 纯逻辑 hook，不渲染任何内容；DOM 监听放在 .ts 而非 .tsx（项目静态规则 project/conventions · dom）。
 *
 * - 打开时把焦点移入对话框（落在第一个可用控件），键盘用户随后的 Esc / Tab 都落在对话框内；
 * - Esc 关闭（焦点归还由调用方 close 统一处理）；输入法组合中的 Esc 保留原生语义；
 * - 关闭后焦点回到打开它的触发按钮（失焦时不抢焦点，preventScroll）；
 * - `doc` 是视图当前所属的文档：Obsidian 把 leaf 搬进分离窗口时不重建 React 树，
 *   依赖 doc 后搬运会重新绑定（与 TSK-218 · D2 同一修法）。
 *   搬运只更换文档，不重新打开对话框：触发元素保留，已打开的对话框状态不变。
 */

/** 对话框容器选择器（data 属性，不依赖类名） */
export const SCHEDULE_DIALOG_SELECTOR = '[data-day-schedule-dialog]';

export function useDayScheduleDialog(
	active: boolean,
	doc: Document | null,
	close: () => void,
): void {
	// 打开对话框的触发按钮：关闭后把焦点还给它
	const invokerRef = useRef<HTMLElement | null>(null);
	// 区分「新打开」（记录触发元素）与「已打开时跨窗搬运」（保留原触发元素）
	const wasActiveRef = useRef(false);

	useEffect(() => {
		if (!active) {
			wasActiveRef.current = false;
			return;
		}
		const newlyOpened = !wasActiveRef.current;
		wasActiveRef.current = true;
		if (!doc) return;
		if (newlyOpened || invokerRef.current === null) {
			// 记录触发元素（打开瞬间的 activeElement），并把焦点移入对话框
			// 跨窗口安全：leaf 搬进分离窗口后 activeElement 来自另一个 window 的 HTMLElement，
			// instanceof 会误判为 false。按「是元素且可聚焦」的能力判定，不依赖构造函数，
			// 也不依赖 Obsidian 运行时才有的 Node.prototype.instanceOf（jsdom 测试环境没有）。
			const current = doc.activeElement;
			const invoker = current && current.nodeType === 1 && typeof (current as HTMLElement).focus === 'function'
				? (current as HTMLElement)
				: null;
			invokerRef.current = invoker;
		}
		const dialog = doc.querySelector<HTMLElement>(SCHEDULE_DIALOG_SELECTOR);
		if (!dialog) return;
		(dialog.querySelector<HTMLElement>('button:enabled, select:enabled, input:enabled') ?? dialog).focus({ preventScroll: true });
	}, [active, doc]);

	// 关闭时归还焦点
	useEffect(() => {
		if (active) return;
		const invoker = invokerRef.current;
		invokerRef.current = null;
		if (invoker && invoker.isConnected) invoker.focus({ preventScroll: true });
	}, [active]);

	useEffect(() => {
		if (!active || !doc) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
			// 对话框统一接管 Esc：无论焦点在按钮、下拉还是时间输入框上都关闭（原型同行为）。
			// 输入法组合中的 Esc 已在上面放行，保留其原生语义。
			e.preventDefault();
			e.stopPropagation();
			close();
		};
		doc.addEventListener('keydown', onKeyDown);
		return () => doc.removeEventListener('keydown', onKeyDown);
	}, [active, doc, close]);
}
