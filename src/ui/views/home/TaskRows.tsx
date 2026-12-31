import { useLayoutEffect, useRef, useState } from 'react';
import { buildSidebarConfig } from '../../../components/TaskCard';
import { tr } from '../../../memo/model';
import type { GCTask } from '../../../types';
import { Button } from '../../components/Controls';
import { Icon } from '../../components/Icon';
import { WindowList } from '../../components/WindowList';
import { TaskCard } from '../../components/TaskCard';
import { usePlugin } from '../../pluginContext';
import { home } from './shared';
import { taskKey } from '../../utils/taskKey';

type Bounds = { width: number; height: number };
type Fit = { tasks: GCTask[]; bounds: Bounds; start: number; count: number; minimum: number };

function homeTaskConfig(settings: Parameters<typeof buildSidebarConfig>[0]) {
	return { ...buildSidebarConfig(settings), enableDrag: false, showCheckbox: true };
}

// The modal scrolls independently of the paginated dashboard widget.
export function ReviewTaskRows({ tasks, close }: { tasks: GCTask[]; close: () => void }) {
	const { settings } = usePlugin();
	const config = homeTaskConfig(settings);
	return (
		<WindowList
			items={tasks}
			itemKey={taskKey}
			className={home('records')}
			renderItem={(task) => (
				<div data-task-row>
					<TaskCard task={task} config={config} onClick={close} />
				</div>
			)}
		/>
	);
}

// The row box is sized independently of its children. Only mount enough candidates
// to fill it even at the minimum row height, then remove partial rows before paint.
export function TaskRows({ tasks }: { tasks: GCTask[] }) {
	const { settings } = usePlugin();
	const config = homeTaskConfig(settings);
	const ref = useRef<HTMLDivElement>(null);
	const [bounds, resize] = useState<Bounds>({ width: 0, height: 0 });
	const [page, go] = useState({ tasks, starts: [0] });
	const [fit, setFit] = useState<Fit>();
	const starts = page.tasks === tasks ? page.starts : [0];
	const start = starts[starts.length - 1];
	const current = fit?.tasks === tasks && fit.bounds === bounds && fit.start === start ? fit : undefined;
	const end = Math.min(tasks.length, start + (current?.count ?? Math.max(1, Math.ceil(bounds.height / 32))));
	useLayoutEffect(() => {
		const el = ref.current!;
		let last: Bounds | undefined;
		const update = () => {
			const { width, height } = el.getBoundingClientRect();
			if (last?.width === width && last.height === height) return;
			if (
				last &&
				(last.width !== width || Math.min(height, last.height) > parseFloat(el.style.minHeight || '0') + 1)
			)
				go((old) => (old.starts.length === 1 ? old : { ...old, starts: [0] }));
			last = { width, height };
			resize(last);
		};
		update();
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	useLayoutEffect(() => {
		if (current || !bounds.height) return;
		const el = ref.current!;
		const rows = Array.from(el.querySelectorAll<HTMLElement>('[data-task-row]'));
		const top = el.getBoundingClientRect().top;
		const edges = rows.map((row) => row.getBoundingClientRect().bottom - top);
		const allFit = !start && end === tasks.length && edges[edges.length - 1] <= bounds.height;
		const reserve = allFit ? 0 : (el.querySelector('[data-task-pages]')?.getBoundingClientRect().height ?? 0);
		const count = Math.max(1, edges.filter((bottom) => bottom + reserve <= bounds.height).length);
		setFit({ tasks, bounds, start, count, minimum: Math.ceil(edges[0] + reserve) });
	}, [tasks, bounds, start, end, current]);
	const previous = tr('上一页', 'Previous page'),
		next = tr('下一页', 'Next page');
	return (
		<div ref={ref} data-task-rows style={{ minHeight: fit?.tasks === tasks ? fit.minimum : undefined }}>
			{tasks.slice(start, end).map((task) => (
				<div key={taskKey(task)} data-task-row>
					<TaskCard task={task} config={config} />
				</div>
			))}
			{(!current || start > 0 || end < tasks.length) && (
				<div data-task-pages>
					<Button
						aria-label={previous}
						disabled={!start}
						onClick={() => go({ tasks, starts: starts.slice(0, -1) })}
					>
						<Icon icon="chevron-left" />
					</Button>
					<small aria-live="polite">
						{start + 1}–{end} / {tasks.length}
					</small>
					<Button
						aria-label={next}
						disabled={end === tasks.length}
						onClick={() => go({ tasks, starts: [...starts, end] })}
					>
						<Icon icon="chevron-right" />
					</Button>
				</div>
			)}
		</div>
	);
}
