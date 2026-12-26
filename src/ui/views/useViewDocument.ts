import { useCallback, useLayoutEffect, useState, type RefObject } from 'react';
import type { EventRef } from 'obsidian';

/**
 * 追踪视图根「当前所属的文档」（TSK-218 · D2-R）。
 *
 * 为什么需要它：Obsidian 把 leaf 搬进 / 移出分离窗口（popout）时只搬运 DOM、不重建 React 树。
 * 搬运本身不改变任何 props 或 state，因此 **没有渲染发生**——仅在渲染期读 `ownerDocument`
 * 是不够的：读到的值是对的，但没有人来读。
 *
 * 两个信号共同保证所属文档变化能及时生效：
 * 1. 宿主的 `workspace.on('layout-change')`：Obsidian 在 leaf 搬运、popout 创建 / 关闭时派发，
 *    是「布局已变」的可靠宿主信号。回调里比对文档，变化才 setState，所以频繁的 layout-change
 *    （侧栏开合等）不会引起多余渲染。
 * 2. 每次渲染后在 layout effect 里再比对一次：覆盖「搬运恰好与某次渲染同帧」的情形，
 *    使下游在同一提交内就拿到新文档，避免一帧的旧绑定。
 *
 * 返回值是 state：文档变化即触发一次重渲染，下游（useLeafNarrow、useDayDrawerDismiss、
 * useDayFollowZoom）以它为依赖，用新窗口的观察者 / 监听 / 计时器重新绑定，并解绑旧窗口的。
 *
 * 本 hook 不渲染任何内容。卸载时退订宿主事件。
 */
export function useViewDocument(
	ref: RefObject<HTMLElement | null>,
	workspace: {
		on?: (name: 'layout-change', cb: () => void) => EventRef;
		offref?: (eventRef: EventRef) => void;
	} | undefined,
): Document | null {
	const [doc, setDoc] = useState<Document | null>(null);

	// 读取节点当前所属文档；节点未挂载时保持 null
	const sync = useCallback((): void => {
		const current = ref.current?.ownerDocument ?? null;
		setDoc((prev) => (prev === current ? prev : current));
	}, [ref]);

	// 首次挂载 + 每次渲染后：若文档已变（或首次拿到），同步
	// 用 layout effect：与提交同帧，下游 effect 在同一提交里就能看到新文档
	useLayoutEffect(() => {
		sync();
	});

	// 宿主信号：leaf 搬运不触发渲染，但一定触发 layout-change
	useLayoutEffect(() => {
		if (!workspace?.on) return;
		const eventRef = workspace.on('layout-change', sync);
		return () => {
			workspace.offref?.(eventRef);
		};
	}, [workspace, sync]);

	return doc;
}
