import { useEffect } from 'react';

/** 面板内应保留 Esc 原生语义的编辑目标（CodeMirror、输入框、文本域）。 */
const EDITOR_TARGET = '[data-day-side] .cm-editor, [data-day-side] input, [data-day-side] textarea';

/**
 * 日视图抽屉的关闭与焦点（R07-07）。
 *
 * - 打开时把焦点移入面板，键盘用户随后的 Esc / Tab 都落在抽屉内；
 * - Esc 关闭抽屉（焦点归还由调用方的 close 统一处理）；
 * - 焦点在抽屉之外时 Esc 仍然有效（监听在文档级）；
 * - 输入法组合输入中的 Esc、以及面板内编辑器的 Esc，保留其原生语义。
 *
 * `doc` 是视图当前所属的文档，由调用方在渲染时从视图根读取后传入。
 * Obsidian 把 leaf 搬进分离窗口（popout）时不重建 React 树，若在这里用闭包里的
 * `window`/`ownerDocument` 只求值一次，焦点与 Esc 监听就会留在主窗口——这正是
 * 真实宿主缺陷 D2 的根因。依赖 `doc` 后，搬运会触发重新聚焦与重新绑定（TSK-218 · D2）。
 *
 * 纯逻辑 hook，不渲染任何内容；布局由 DayView 负责。
 */
export function useDayDrawerDismiss(
	active: boolean,
	doc: Document | null,
	close: () => void,
): void {
	// 打开时把焦点移入抽屉
	useEffect(() => {
		if (!active || !doc) return;
		const panel = doc.querySelector<HTMLElement>('[data-day-side]');
		if (!panel) return;
		(panel.querySelector<HTMLElement>('button:enabled') ?? panel).focus({ preventScroll: true });
	}, [active, doc]);

	useEffect(() => {
		if (!active || !doc) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
			// 用当前文档的 activeElement 判定，不比较事件目标的构造函数，天然兼容分离窗口
			if (doc.activeElement?.closest(EDITOR_TARGET)) return;
			e.preventDefault();
			e.stopPropagation();
			close();
		};
		doc.addEventListener('keydown', onKeyDown);
		return () => doc.removeEventListener('keydown', onKeyDown);
	}, [active, doc, close]);
}
