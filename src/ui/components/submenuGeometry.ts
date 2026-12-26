/**
 * 子菜单几何（TSK-231 / TSK-232）：纯函数，无 DOM 依赖。
 *
 * placeSubmenu：按测量尺寸决定停靠方向与坐标，靠视口边缘时翻转或偏移。
 * buildSafePolygon：按触发项、子面板实际矩形与离开方向生成安全三角（含间隙桥）。
 */
export interface RectLike { left:number; top:number; right:number; bottom:number; width:number; height:number }
export type Pt = readonly [number, number];
export type Side = 'right' | 'left';

export interface Placement { side:Side; x:number; y:number }

export function placeSubmenu(
	trigger:RectLike, panel:{width:number;height:number}, viewport:{width:number;height:number},
	gap=4, margin=8,
):Placement {
	const fits = (side:Side) => side === 'right'
		? trigger.right + gap + panel.width <= viewport.width - margin
		: trigger.left - gap - panel.width >= margin;
	const room = (side:Side) => side === 'right' ? viewport.width - margin - (trigger.right + gap) : trigger.left - gap - margin;
	// 优先右开；右侧放不下则左开；两侧都不足时取较宽一侧并夹在边距内
	const side:Side = fits('right') ? 'right' : fits('left') ? 'left' : room('right') >= room('left') ? 'right' : 'left';
	const rawX = side === 'right' ? trigger.right + gap : trigger.left - gap - panel.width;
	const x = Math.min(Math.max(margin, rawX), Math.max(margin, viewport.width - margin - panel.width));
	const rawY = trigger.top;
	const y = Math.min(Math.max(margin, rawY), Math.max(margin, viewport.height - margin - panel.height));
	return { side, x, y };
}

/** 离开触发项的垂直方向：沿主菜单上下换项，或接近水平（斜穿）。 */
export function exitDirection(prev:Pt, next:Pt):'up'|'down'|'none' {
	const dx = next[0]-prev[0], dy = next[1]-prev[1];
	if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 1) return dy < 0 ? 'up' : 'down';
	return 'none';
}

/**
 * 安全多边形 = 触发行矩形 ∪ 跨间隙走廊 ∪ 按离开方向向子面板延伸的有界三角。
 * 垂直换项（指针在触发行正下方/正上方且未越过触发项边缘）落在多边形外，因此能及时切换。
 */
export function buildSafePolygon(
	trigger:RectLike, panel:RectLike, side:Side, dir:'up'|'down'|'none',
	exitX:number = side === 'right' ? trigger.right : trigger.left, extMax=160,
):Pt[] {
	const nearX = side === 'right' ? panel.left : panel.right;
	const { left, right, top, bottom } = trigger;
	// 触发行 + 走廊（按 x 单调顺序给出，保证简单多边形）
	const x0 = Math.min(left, nearX), x1 = Math.max(right, nearX);
	const tipX = Math.min(Math.max(exitX, left), right);
	const base:Pt[] = [[x0, top], [x1, top], [x1, bottom], [x0, bottom]];
	if (dir === 'none') return base;
	// 三角只在子面板确实超出触发行的一侧时存在，延伸量有界
	const extent = dir === 'down'
		? Math.min(extMax, Math.max(0, panel.bottom - bottom))
		: Math.min(extMax, Math.max(0, top - panel.top));
	if (extent <= 0) return base;
	const wedge:Pt[] = side === 'right'
		? [[nearX, dir === 'down' ? bottom + extent : top - extent], [tipX, dir === 'down' ? bottom : top]]
		: [[tipX, dir === 'down' ? bottom : top], [nearX, dir === 'down' ? bottom + extent : top - extent]];
	if (dir === 'down') return [...base.slice(0, 3), ...wedge, base[3]];
	return [base[0], ...wedge, ...base.slice(1)];
}

export function pointInPolygon([x, y]:Pt, poly:readonly Pt[]):boolean {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const [xi, yi] = poly[i], [xj, yj] = poly[j];
		const intersect = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
		if (intersect) inside = !inside;
	}
	return inside;
}
