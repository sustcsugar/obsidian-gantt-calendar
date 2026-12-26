import { useEffect, useState, type RefObject } from 'react';

/**
 * 日视图「抽屉 / 停靠」的宽度断点（px）。
 *
 * 单一来源：JS 的判定与 CSS 的容器查询必须用同一个数值。
 * `src/styles/day-projects.css` 中的 `@container (max-width: 720px)` 与此对应，
 * 由 tests/dayLeafNarrow.test.ts 守住两者一致。改动时请同步。
 */
export const LEAF_DRAWER_BREAKPOINT_PX = 720;

export interface LeafNarrowState {
	/** 是否为窄 leaf（宽度 ≤ 断点） */
	narrow: boolean;
	/** 首次测量是否完成；完成前宽度未知 */
	measured: boolean;
}

/**
 * 按视图自身容器的宽度判断是否为窄 leaf（TSK-218 · D1/D2）。
 *
 * 为什么不用 window.matchMedia：
 * - 断点针对的是 leaf 的可用空间，而 Obsidian 的 leaf 可以远窄于窗口
 *   （带文件管理器侧栏时首屏即落入此态），窗口媒体查询会判错。
 * - Obsidian 把 leaf 移入分离窗口（popout）时只搬运 DOM、不重建 React 树，
 *   闭包里的 `window` 仍是主窗口。因此这里不用闭包里的全局 window，
 *   而是每次绑定都从节点当前所属的文档取窗口；`doc` 变化即重新绑定。
 *
 * `doc` 是节点当前所属的文档，由调用方在渲染时读取 `ref.current?.ownerDocument`
 * 传入——渲染期读 DOM 不是副作用，且能捕捉到 leaf 被搬运到另一窗口的时刻。
 *
 * 本 hook 只返回状态，不渲染任何内容。
 */
export function useLeafNarrow(ref: RefObject<HTMLElement | null>, doc: Document | null): LeafNarrowState {
	const [narrow, setNarrow] = useState(false);
	const [measured, setMeasured] = useState(false);

	useEffect(() => {
		const el = ref.current;
		if (!el || !doc) return;
		const measure = (width: number): void => {
			setNarrow(width <= LEAF_DRAWER_BREAKPOINT_PX);
			setMeasured(true);
		};
		// 首次同步测量用 clientWidth；之后的回调用观察者报告的 contentRect（与布局同帧，更可靠）
		measure(el.clientWidth);
		const win = doc.defaultView;
		if (!win || typeof win.ResizeObserver === 'undefined') return;
		const observer = new win.ResizeObserver((entries) => {
			const entry = entries[entries.length - 1];
			if (entry) measure(entry.contentRect.width || el.clientWidth);
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [ref, doc]);

	return { narrow, measured };
}
