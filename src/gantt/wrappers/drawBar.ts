import { GanttClasses, setCssProps } from '../../utils/bem';
import type { GanttChartTask } from '../types';

const ns = 'http://www.w3.org/2000/svg';

function barColor(task: GanttChartTask): string {
	if (task.progress === 100) return 'var(--gc-task-completed, var(--color-green))';
	if (task.cancelled) return 'var(--text-muted)';
	switch (task.priority) {
		case 'highest': return 'var(--priority-highest-color, var(--color-red))';
		case 'high': return 'var(--priority-high-color, var(--color-orange))';
		case 'medium': return 'var(--priority-medium-color, var(--color-yellow))';
		case 'low': return 'var(--priority-low-color, var(--color-green))';
		case 'lowest': return 'var(--priority-lowest-color, var(--color-blue))';
	}
	return 'var(--interactive-accent)';
}

/** 共用一条绘制路径，确保摘要/普通条互换、进度归零和端点来源变化时不残留旧图形。 */
export function drawBar(group: SVGGElement, task: GanttChartTask, x: number, center: number, width: number, leadX: number) {
	const doc = group.ownerDocument;
	const classes = GanttClasses.elements;
	group.replaceChildren();
	group.setAttribute('class', classes.barGroup);
	if (task.isAggregate) group.classList.add(GanttClasses.modifiers.aggregateBar);
	const height = task.isAggregate ? 8 : 24;
	const radius = task.isAggregate ? 1 : 4;
	const y = center - height / 2;
	const color = barColor(task);
	const rect = (left: number, top: number, w: number, h: number, fill: string, rx: number) => {
		const shape = doc.createElementNS(ns, 'rect');
		shape.setAttribute('x', String(left));
		shape.setAttribute('y', String(top));
		shape.setAttribute('width', String(w));
		shape.setAttribute('height', String(h));
		shape.setAttribute('rx', String(rx));
		shape.setAttribute('fill', fill);
		group.appendChild(shape);
		return shape;
	};

	if (leadX < x && !task.isAggregate) rect(leadX, y, x - leadX, height, color, radius).classList.add(classes.leadBar);
	const bar = rect(x, y, width, height, color, radius);
	bar.classList.add(classes.taskBar);
	bar.setAttribute('opacity', '0.35');
	if (task.progress > 0) {
		const progress = rect(x, y, width * task.progress / 100, height, color, radius);
		progress.classList.add(classes.taskProgress, classes.barProgress);
		progress.setAttribute('pointer-events', 'none');
		progress.setAttribute('opacity', '0.95');
	}
	if (task.timeLabel) {
		const badge = doc.createElementNS(ns, 'text');
		badge.setAttribute('x', String(x + width + 6));
		badge.setAttribute('y', String(center + 4));
		badge.setAttribute('font-size', '9');
		badge.setAttribute('fill', 'var(--text-muted)');
		badge.classList.add(classes.barTime);
		badge.textContent = task.timeLabel;
		group.appendChild(badge);
	}
	if (task.isAggregate) {
		for (const end of [false, true]) {
			const derived = end ? task.endDerived : task.startDerived;
			const cap = rect(end ? x + width - 6 : x + 1, y + height, 5, 6, derived ? 'none' : color, 1);
			cap.setAttribute('data-endpoint', end ? 'end' : 'start');
			cap.setAttribute('stroke', color);
			cap.setAttribute('stroke-width', '1.5');
		}
		// 摘要细条的透明命中面与行中心对齐。
		rect(x, center - 16, width, 32, 'transparent', 0);
		return;
	}
	if (task.isVirtual) return;
	const handleWidth = Math.min(window.matchMedia?.('(pointer: coarse)').matches ? 22 : 12, (width - 8) / 2);
	const handle = (end: boolean) => {
		const hit = rect(end ? x + width - handleWidth : x, y, handleWidth, height, 'transparent', 0);
		hit.classList.add(end ? classes.handleRight : classes.handleLeft);
		const mark = rect(end ? x + width - 6 : x + 2, y + 8, 4, 8, 'white', 1);
		mark.setAttribute('opacity', '0.65');
		setCssProps(mark as unknown as HTMLElement, { pointerEvents: 'none' });
		return hit;
	};
	return { bar, left: handle(false), right: handle(true) };
}
