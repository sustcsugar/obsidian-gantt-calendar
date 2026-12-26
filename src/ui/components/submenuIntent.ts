/**
 * 子菜单悬停意图判定（TSK-232 复盘）：纯状态机，不依赖 DOM。
 *
 * 采样点分类：
 * - 原行（origin row）或子面板内：受保护，撤销候选与全部计时。
 * - 越界但仍在容错带 / 走廊 / 楔形三角内：受保护但不无限期——容错带有累计预算，
 *   楔形内停滞有上限；朝子面板的水平进展会刷新这些计时。
 * - 明确越界（另一行且超出容差）：成为候选行，不会立即切换；
 *   有界停留后切换，明确垂直位移则快速切换；进展、回到原行或进入子面板都会撤销。
 */
export interface IntentRect { left:number; top:number; right:number; bottom:number }
export interface IntentHit { row:boolean; panel:boolean; candidate:string|null }
export type IntentAction = { type:'switch'; key:string|null };
export interface IntentResult { action:IntentAction|null; deadline:number|null }
export interface IntentConfig {
	/** 行外上下抖动容差（像素） */
	tolerance:number;
	/** 容错带内累计停留上限（毫秒），抖动不续期 */
	bandMs:number;
	/** 明确在另一行停留的有界切换时间（毫秒） */
	dwellMs:number;
	/** 明确垂直位移后的快速切换时间（毫秒） */
	fastMs:number;
	/** 楔形/走廊内无进展的停滞上限（毫秒） */
	stallMs:number;
	/** 视为朝子面板进展的水平增量（像素） */
	progressPx:number;
	/** 明确垂直位移所需超出容差的距离（像素） */
	verticalPx:number;
	extMax:number;
}

export const INTENT_DEFAULTS: IntentConfig = { tolerance: 8, bandMs: 500, dwellMs: 240, fastMs: 90, stallMs: 450, progressPx: 3, verticalPx: 6, extMax: 160 };

export class SubmenuIntent {
	private row: IntentRect | null = null;
	private panel: IntentRect | null = null;
	private stable: readonly [number, number] | null = null;
	private exit: readonly [number, number] | null = null;
	private dir: 'up' | 'down' | 'none' = 'none';
	private bandSince: number | null = null;
	private dwellSince: number | null = null;
	private fastSince: number | null = null;
	private stallSince: number | null = null;
	private progress = 0;
	private left = false;

	constructor(private cfg: IntentConfig = INTENT_DEFAULTS) {}

	get bound() { return this.row !== null; }

	unbind() {
		this.row = this.panel = null;
		this.reset();
	}

	bind(row: IntentRect, panel: IntentRect | null) {
		this.row = row;
		this.panel = panel;
	}

	reset() {
		this.stable = this.exit = null;
		this.dir = 'none';
		this.bandSince = this.dwellSince = this.fastSince = this.stallSince = null;
		this.progress = 0;
		this.left = false;
	}

	/** 朝子面板的水平进展（像素） */
	private toward(x: number): number {
		if (!this.exit || !this.panel || !this.row) return 0;
		return this.panel.left >= this.row.right ? x - this.exit[0] : this.exit[0] - x;
	}

	/** 容错带：原行上下各扩 tolerance，横向覆盖到子面板近边 */
	private inBand(x: number, y: number): boolean {
		const { row, panel } = this;
		if (!row) return false;
		const t = this.cfg.tolerance;
		const nearX = panel ? (panel.left >= row.right ? panel.left : panel.right) : row.right;
		const x0 = panel && panel.left >= row.right ? row.left - t : Math.min(row.left, nearX) - t;
		const x1 = panel && panel.left >= row.right ? Math.max(row.right, nearX) + t : row.right + t;
		return y >= row.top - t && y <= row.bottom + t && x >= x0 && x <= x1;
	}

	/** 楔形三角：从原行内最近稳定点跨过间隙指向子面板，含到斜边的容差 */
	private inWedge(x: number, y: number): boolean {
		const { row, panel, exit } = this;
		if (!row || !panel || !exit || this.dir === 'none') return false;
		const right = panel.left >= row.right;
		const nearX = right ? panel.left : panel.right;
		const edgeY = this.dir === 'down' ? row.bottom : row.top;
		const extent = Math.min(this.cfg.extMax, this.dir === 'down' ? Math.max(0, panel.bottom - row.bottom) : Math.max(0, row.top - panel.top));
		if (extent <= 0) return false;
		const farY = this.dir === 'down' ? edgeY + extent : edgeY - extent;
		// 三角：tip(exit.x, edgeY) → (nearX, edgeY) → (nearX, farY)
		const inTri = right ? x >= exit[0] && x <= nearX && (Math.abs(y - edgeY) <= ((x - exit[0]) / Math.max(1, nearX - exit[0])) * extent)
			: x <= exit[0] && x >= nearX && (Math.abs(y - edgeY) <= ((exit[0] - x) / Math.max(1, exit[0] - nearX)) * extent);
		if (inTri) return true;
		// 斜边容差
		const t = this.cfg.tolerance * 0.75;
		return this.distToSegment(x, y, exit[0], edgeY, nearX, farY) <= t;
	}

	private distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
		const dx = bx - ax, dy = by - ay;
		const l2 = dx * dx + dy * dy;
		const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
		return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
	}

	private deadlines(t: number): (number | null)[] {
		const c = this.cfg;
		return [
			this.bandSince !== null ? this.bandSince + c.bandMs : null,
			this.dwellSince !== null ? this.dwellSince + c.dwellMs : null,
			this.fastSince !== null ? this.fastSince + c.fastMs : null,
			this.stallSince !== null ? this.stallSince + c.stallMs : null,
		];
	}

	sample(x: number, y: number, t: number, hit: IntentHit): IntentResult {
		const c = this.cfg;
		if (hit.row || hit.panel) {
			// 回到原行或进入子面板：撤销候选，清空计时；原行内更新稳定点
			if (hit.row) this.stable = [x, y];
			this.exit = null; this.dir = 'none'; this.left = false;
			this.bandSince = this.dwellSince = this.fastSince = this.stallSince = null;
			this.progress = 0;
			return { action: null, deadline: null };
		}
		if (!this.left) {
			// 刚离开原行：从最近稳定点起算方向与出口
			this.left = true;
			const s = this.stable ?? [x, y];
			this.exit = [s[0], s[1]];
			const dx = x - s[0], dy = y - s[1];
			this.dir = Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 1 ? (dy < 0 ? 'up' : 'down') : 'none';
		}
		const toward = this.toward(x);
		const progressed = toward >= this.progress + c.progressPx;
		if (progressed) {
			this.progress = toward;
			// 朝子面板的进展：刷新全部停留计时
			this.bandSince = this.dwellSince = this.fastSince = this.stallSince = null;
		}
		const band = this.inBand(x, y);
		const wedge = this.inWedge(x, y);
		if (band || wedge) {
			this.dwellSince = this.fastSince = null;
			if (band && !wedge) { this.bandSince ??= t; this.stallSince = null; }
			else { this.stallSince ??= t; this.bandSince = null; }
			if (this.bandSince !== null && t - this.bandSince >= c.bandMs) return { action: { type: 'switch', key: hit.candidate }, deadline: null };
			if (this.stallSince !== null && t - this.stallSince >= c.stallMs) return { action: { type: 'switch', key: hit.candidate }, deadline: null };
			return { action: null, deadline: this.minDeadline(t) };
		}
		// 明确越界：候选行，有界停留；明确垂直位移快速切换
		this.bandSince = this.stallSince = null;
		this.dwellSince ??= t;
		if (!progressed) {
			const row = this.row;
			const beyond = row ? Math.max(0, row.top - y, y - row.bottom) : Infinity;
			if (beyond > c.tolerance + c.verticalPx && toward < c.progressPx) this.fastSince ??= t;
		}
		if (this.fastSince !== null && t - this.fastSince >= c.fastMs) return { action: { type: 'switch', key: hit.candidate }, deadline: null };
		if (t - this.dwellSince >= c.dwellMs) return { action: { type: 'switch', key: hit.candidate }, deadline: null };
		return { action: null, deadline: this.minDeadline(t) };
	}

	private minDeadline(t: number): number | null {
		const ds = this.deadlines(t).filter((d): d is number => d !== null && d > t);
		return ds.length ? Math.min(...ds) : null;
	}
}
