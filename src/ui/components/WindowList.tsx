import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';

const LIMIT = 200;
const ESTIMATE = 60;

function locate(offsets: number[], y: number): number {
	let lo = 0;
	let hi = offsets.length - 1;
	while (lo + 1 < hi) {
		const mid = Math.floor((lo + hi) / 2);
		if (offsets[mid] <= y) lo = mid;
		else hi = mid;
	}
	return lo;
}

export function windowRange(offsets: number[], top: number, height: number): [number, number] {
	const count = offsets.length - 1;
	if (count <= LIMIT) return [0, count];
	return [Math.max(0, locate(offsets, top) - 8), Math.min(count, locate(offsets, top + height) + 9)];
}

// A newly attached Obsidian leaf can briefly expand to the full spacer height.
// Only the owner window can be visible. Never turn that measurement into a full render.
function viewportHeight(el: HTMLDivElement, table?: string) {
	const height = el.clientHeight || 800;
	return table ? Math.min(height, el.ownerDocument.defaultView?.innerHeight || 800) : height;
}

interface Props<T> {
	items: readonly T[];
	itemKey: (item: T) => string;
	renderItem: (item: T, index: number) => ReactNode;
	className?: string;
	scrollRef?: RefObject<HTMLDivElement | null>;
	/** Known row sizes include any preceding group heading. */
	fixedHeight?: (item: T) => number;
	header?: ReactNode;
	tableLabel?: string;
}

// Keep measured heights by identity, not by position: sorting or collapsing
// a branch can move every subsequent row without changing its height.
export function WindowList<T>({ items, itemKey, renderItem, className, scrollRef, fixedHeight, header, tableLabel }: Props<T>) {
	const own = useRef<HTMLDivElement>(null);
	const ref = scrollRef ?? own;
	const bottom = useRef(false);
	const heights = useRef(new Map<string, number>());
	const [version, invalidate] = useState(0);
	const [viewport, setViewport] = useState({ top: 0, height: 800 });
	const [pinned, pin] = useState<string>();
	const keys = useMemo(() => items.map(itemKey), [items, itemKey]);
	const virtual = keys.length > LIMIT;
	const offsets = useMemo(() => {
		const result = [0];
		for (const [i,key] of keys.entries()) {
			const height = fixedHeight ? fixedHeight(items[i]) : heights.current.get(key) ?? ESTIMATE;
			result.push(result[i] + height);
		}
		return result;
	}, [keys, version, fixedHeight, items]);
	const [first, end] = windowRange(offsets, viewport.top, viewport.height);
	const indices = Array.from({length: end - first}, (_, i) => first + i);
	const focused = useMemo(() => pinned ? keys.indexOf(pinned) : -1, [pinned, keys]);
	if (focused >= 0 && !indices.includes(focused)) indices.push(focused);

	// Keep the first visible identity when folding above it or changing density.
	// The sticky header occupies the same space in the flow and in the viewport.
	const previous = useRef<{keys:string[]; offsets:number[]; top:number} | null>(null);
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || !fixedHeight) return;
		const old = previous.current;
		if (old?.top && old.keys.length) {
			const anchor = locate(old.offsets,old.top);
			const next = keys.indexOf(old.keys[anchor]);
			if (next >= 0) el.scrollTop = offsets[next] + Math.min(old.top-old.offsets[anchor], offsets[next+1]-offsets[next]-1);
		}
		previous.current = {keys,offsets,top:el.scrollTop};
	}, [ref, keys, offsets, fixedHeight]);

	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || !virtual) return;
		if (bottom.current) {
			el.scrollTop = el.scrollHeight;
			bottom.current = false;
		}
		const update = () => {
			const top = el.scrollTop;
			const height = viewportHeight(el,tableLabel);
			setViewport(old => old.top === top && old.height === height ? old : {top, height});
		};
		update();
		const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
		observer?.observe(el);
		return () => observer?.disconnect();
	}, [ref, virtual, keys, version, tableLabel]);

	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || !virtual || fixedHeight || typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(entries => {
			let correction = 0;
			let changed = false;
			const anchor = locate(offsets, el.scrollTop);
			for (const entry of entries) {
				const index = Number((entry.target as HTMLElement).dataset.windowRow);
				const size = entry.target.getBoundingClientRect().height;
				if (!size || !keys[index]) continue;
				const delta = size - (heights.current.get(keys[index]) ?? ESTIMATE);
				if (Math.abs(delta) < 0.5) continue;
				heights.current.set(keys[index], size);
				if (index < anchor) correction += delta;
				changed = true;
			}
			if (changed) {
				bottom.current = el.clientHeight > 0 && el.scrollHeight - el.scrollTop - el.clientHeight <= 1;
				if (!bottom.current && correction) el.scrollTop += correction;
				invalidate(v => v + 1);
			}
		});
		el.querySelectorAll('[data-window-row]').forEach(row => observer.observe(row));
		return () => observer.disconnect();
	}, [ref, virtual, keys, first, end, focused, offsets, fixedHeight]);

	const labelId = useId();
	return <div className={className} data-windowed={virtual || undefined} ref={ref}
		role={tableLabel ? 'table' : undefined} aria-labelledby={tableLabel ? labelId : undefined} data-task-table={tableLabel ? true : undefined}
		aria-rowcount={tableLabel ? keys.length + 1 : undefined}
		onScroll={virtual || fixedHeight ? e => {
			const { scrollTop } = e.currentTarget;
			const height = viewportHeight(e.currentTarget,tableLabel);
			if (previous.current) previous.current.top = scrollTop;
			if (virtual) setViewport(old=>old.top === scrollTop && old.height === height
				? old : {top: scrollTop, height});
		} : undefined} style={{overflowY:'auto',minHeight:0,overflowAnchor:virtual || fixedHeight?'none':undefined}}>
		{tableLabel && <span hidden id={labelId}>{tableLabel}</span>}
		{header}
		{virtual || fixedHeight ? <div data-window-body style={{position:'relative', height: offsets[keys.length], flexShrink:0, width:'100%'}}>
			{indices.map(i => <div key={keys[i]} data-window-row={i}
				onFocus={() => pin(keys[i])} onBlur={() => pin(undefined)}
				style={{position:'absolute', top: offsets[i], width:'100%', display:'flow-root'}}>
				{renderItem(items[i],i)}
			</div>)}
		</div> : items.map((item, i) => <div key={keys[i]}>{renderItem(item,i)}</div>)}
	</div>;
}
