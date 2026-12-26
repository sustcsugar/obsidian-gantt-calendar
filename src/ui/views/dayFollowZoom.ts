/**
 * 日视图「跟随现在并缩放」的纯函数核心（TSK-219 · R07-06）。
 *
 * 无 React、无 DOM 副作用，供 useDayFollowZoom hook 和集成方调用。
 * 所有换算只依赖「分钟 ↔ 像素」的线性关系：px = minute / 60 × hourPx。
 *
 * 行为规格（R07-06 / R07-A5）：
 * - 今天默认跟随当前时间，把时间线标记定位到可视高度约 35% 处，边界处允许钳制。
 * - 默认 96 px/小时；缩放范围 64–160、步长 16（与第四轮原型一致，首轮为可逆运行时参数）。
 * - 缩放后保持当前浏览锚点：锚点 = 滚动位置 + 可视高度 × 35% 所对应的分钟。
 */

/** 默认每小时像素（R07-06 指定） */
export const DEFAULT_HOUR_PX = 96;
/** 缩放下限（px/小时） */
export const ZOOM_MIN_PX = 64;
/** 缩放上限（px/小时） */
export const ZOOM_MAX_PX = 160;
/** 每次缩放的步长（px/小时） */
export const ZOOM_STEP_PX = 16;
/** 「现在」在可视高度中的目标比例 */
export const FOLLOW_RATIO = 0.35;

/** 一天的分钟数 */
export const MINUTES_PER_DAY = 24 * 60;

/** 任意精度值 → 落在步长网格上并钳到 [ZOOM_MIN_PX, ZOOM_MAX_PX] */
export function clampZoom(hourPx: number): number {
	const clamped = Math.max(ZOOM_MIN_PX, Math.min(ZOOM_MAX_PX, hourPx));
	return Math.round(clamped / ZOOM_STEP_PX) * ZOOM_STEP_PX;
}

/** 在步长网格上前进或后退一格，边界处不再变化 */
export function stepZoom(hourPx: number, direction: 1 | -1): number {
	return clampZoom(clampZoom(hourPx) + direction * ZOOM_STEP_PX);
}

/** 分钟 → 像素 */
export function minuteToPx(minute: number, hourPx: number): number {
	return (minute / 60) * hourPx;
}

/** 像素 → 分钟 */
export function pxToMinute(px: number, hourPx: number): number {
	return (px / hourPx) * 60;
}

/**
 * 跟随定位的目标 scrollTop：把 minute 放在可视高度 FOLLOW_RATIO 处。
 * 顶部边界钳制到 0；底部由浏览器按 scrollHeight 自然钳制。
 */
export function followTop(minute: number, hourPx: number, viewportHeight: number): number {
	return Math.max(0, minuteToPx(minute, hourPx) - viewportHeight * FOLLOW_RATIO);
}

/**
 * 反解当前滚动位置下的浏览锚点分钟：
 * 滚动位置 + 可视高度 × 35% 所对应的时刻。
 * 与 followTop 互逆（未被钳制时）。
 */
export function zoomAnchorMinute(scrollTop: number, viewportHeight: number, hourPx: number): number {
	return pxToMinute(scrollTop + viewportHeight * FOLLOW_RATIO, hourPx);
}

/**
 * 让锚点分钟在新缩放下仍落在可视高度 35% 处的 scrollTop。
 * 顶部边界钳制到 0（锚点靠近凌晨时无法再往上滚）。
 */
export function zoomedTop(anchorMinute: number, hourPx: number, viewportHeight: number): number {
	return Math.max(0, minuteToPx(anchorMinute, hourPx) - viewportHeight * FOLLOW_RATIO);
}

/** 某时刻在当日已过去的分钟数（本地时间） */
export function minutesOfDay(date: Date): number {
	return date.getHours() * 60 + date.getMinutes();
}

/** 两个时刻是否同一日历日（比较本地年月日，而非时间戳） */
export function isSameDay(a: Date, b: Date): boolean {
	return a.getFullYear() === b.getFullYear()
		&& a.getMonth() === b.getMonth()
		&& a.getDate() === b.getDate();
}

/** 跟随刷新间隔（毫秒）：与 DayTimelineCanvas 当前时间指示线同为 30s */
export const FOLLOW_INTERVAL_MS = 30_000;

/** 程序定位后允许的滚动误差（像素）：不超过此值的 scroll 事件不视为用户主动滚动 */
export const PROGRAMMATIC_SCROLL_TOLERANCE_PX = 1;

/** 会主动滚动容器的键盘按键；其余按键不影响跟随 */
const SCROLL_KEYS = new Set([
	'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Space', ' ',
]);

export function isScrollKey(key: string): boolean {
	return SCROLL_KEYS.has(key);
}
