export interface WindowRange { first: number; end: number }

/** 半开区间。按缓冲块换窗，避免逐像素滚动时重复调和节点。 */
export function visibleRange(offset: number, size: number, step: number, count: number, block = 8): WindowRange {
	const start = Math.min(Math.max(0, offset), Math.max(0, count * step - size));
	return {
		first: Math.max(0, (Math.floor(start / step / block) - 1) * block),
		end: Math.min(count, (Math.ceil((start + size) / step / block) + 1) * block),
	};
}

export function sameRange(a: WindowRange | undefined, b: WindowRange): boolean {
	return a?.first === b.first && a.end === b.end;
}

/** 保持 DOM 顺序与 Tab 顺序一致。只移除离窗节点、插入新节点，不搬动重叠区。 */
export function reconcileGroups(
	layer: SVGGElement, previous: Map<string, SVGGElement>, next: Map<string, SVGGElement>
): void {
	for (const [id, group] of previous) if (!next.has(id)) group.remove();
	let cursor = layer.firstElementChild;
	for (const group of next.values()) {
		if (cursor === group) cursor = cursor.nextElementSibling;
		else layer.insertBefore(group, cursor);
	}
}
