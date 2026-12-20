/**
 * 日历任务列表的触屏滚动守卫。
 *
 * 纵向普通滚动必须交给浏览器原生滚动与惯性；React 的 onTouchMove 在根容器
 * 注册为被动监听，无法在月历收展边界阻止浏览器接管，因此这里用原生非被动
 * 监听，只在「列表顶部下拉展开 / 展开态顶部上推收起」时拦截 touchmove。
 */
export type AgendaTouchAxis = 'x' | 'y' | 'native';

export interface AgendaTouchGuardOptions {
	/** 横滑切日回弹动画期间不接管手势 */
	isSettling: () => boolean;
	/** 列表当前纵向滚动位置 */
	scrollTop: () => number;
	/** 月历当前是否展开 */
	expanded: () => boolean;
}

export interface AgendaTouchGuard {
	dispose: () => void;
}

interface TouchPan {
	x: number;
	y: number;
	scroll: number;
	expanded: boolean;
	axis?: AgendaTouchAxis;
}

/** 边缘手势保护带宽度，与指针手势一致 */
const EDGE_PX = 20;
/** 首次锁定横竖轴所需的最小位移，与指针手势一致 */
const AXIS_SLOP_PX = 10;

export function attachAgendaTouchGuard(
	container: HTMLElement,
	options: AgendaTouchGuardOptions,
): AgendaTouchGuard {
	const win = container.ownerDocument.defaultView ?? window;
	let pan: TouchPan | null = null;
	const start = (event: TouchEvent): void => {
		if (options.isSettling() || event.touches.length !== 1) {
			pan = null;
			return;
		}
		const touch = event.touches[0];
		if (touch.clientX < EDGE_PX || touch.clientX > win.innerWidth - EDGE_PX) {
			pan = null;
			return;
		}
		pan = {
			x: touch.clientX,
			y: touch.clientY,
			scroll: options.scrollTop(),
			expanded: options.expanded(),
		};
	};
	const move = (event: TouchEvent): void => {
		const current = pan;
		if (!current || event.touches.length !== 1) {
			pan = null;
			return;
		}
		const touch = event.touches[0];
		if (!current.axis) {
			const dx = touch.clientX - current.x;
			const dy = touch.clientY - current.y;
			if (Math.max(Math.abs(dx), Math.abs(dy)) <= AXIS_SLOP_PX) return;
			if (Math.abs(dx) > Math.abs(dy) * 1.15) {
				current.axis = 'x';
				return;
			}
			const edge = current.scroll <= 0 && (current.expanded ? dy < 0 : dy > 0);
			current.axis = edge ? 'y' : 'native';
		}
		if (current.axis === 'y' && event.cancelable) event.preventDefault();
	};
	const end = (): void => {
		pan = null;
	};
	container.addEventListener('touchstart', start, { passive: true });
	container.addEventListener('touchmove', move, { passive: false });
	container.addEventListener('touchend', end, { passive: true });
	container.addEventListener('touchcancel', end, { passive: true });
	return {
		dispose: () => {
			container.removeEventListener('touchstart', start);
			container.removeEventListener('touchmove', move);
			container.removeEventListener('touchend', end);
			container.removeEventListener('touchcancel', end);
		},
	};
}
