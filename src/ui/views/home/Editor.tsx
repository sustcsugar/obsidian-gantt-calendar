import { columns, gap, step, projectBoxes, resizePatch, movePatch } from './geometry';
import { ToolbarSlot } from '../../components/ToolbarSlot';
import { ToolbarClasses } from '../../../utils/bem';
import { Icon } from '../../components/Icon';
import {
	useLayoutEffect,
	useEffect,
	useRef,
	useState,
	type CSSProperties,
	type PointerEvent,
	type ReactNode,
} from 'react';
import { tr } from '../../../memo/model';
import { Button, TextInput } from '../../components/Controls';
import { showConfirmDialog } from '../../modals/ConfirmDialog';
import { usePlugin } from '../../pluginContext';
import { useCalendarStore } from '../../store/calendarStore';
import { ProjectScope, useProjectIndex } from '../../../projects/Scope';
import { addCard, defaults, kinds, place, readLayout, type Kind, type Card } from './layout';

const moduleIcons: Record<Kind, string> = {
	tasks: 'list-checks',
	focus: 'timer',
	review: 'chart-no-axes-column',
	projects: 'folders',
	annual: 'calendar-range',
	history: 'history',
	memo: 'notebook-pen',
};

export function name(kind: Kind) {
	return {
		tasks: tr('任务列表', 'Tasks'),
		review: tr('任务复盘', 'Review'),
		projects: tr('项目看板', 'Project board'),
		focus: tr('番茄时钟与统计', 'Pomodoro and stats'),
		annual: tr('年度任务画像', 'Annual activity'),
		history: tr('完成记录', 'Completion history'),
		memo: tr('随想活动', 'Memo activity'),
	}[kind];
}
function Options({ card: c, change }: { card: Card; change: (patch: Partial<Card>) => void }) {
	const plugin = usePlugin(),
		index = useProjectIndex(plugin.projects);
	const toggle = (key: keyof Card, title: string) => (
		<Button aria-pressed={!!c[key]} onClick={() => change({ [key]: !c[key] })}>
			{title}
		</Button>
	);
	function choices(key: keyof Card, values: string[], labels: string[]) {
		return (
			<div data-layout-options>
				{values.map((value, i) => (
					<Button
						key={value}
						aria-pressed={(c[key] ?? values[0]) === value}
						onClick={() => change({ [key]: value })}
					>
						{labels[i]}
					</Button>
				))}
			</div>
		);
	}
	const number = (key: 'year' | 'limit', title: string, max: number) => (
		<label>
			{title}
			<TextInput
				type="number"
				min={1}
				max={max}
				value={c[key] ?? ''}
				onChange={(e) =>
					change({ [key]: Math.min(max, Math.max(0, Math.floor(+e.target.value))) || undefined })
				}
			/>
		</label>
	);
	return (
		<>
			<label>
				{tr('标题', 'Title')}
				<TextInput
					value={c.title ?? ''}
					placeholder={name(c.kind)}
					onChange={(e) => change({ title: e.target.value })}
				/>
			</label>
			{toggle('hideTitle', tr('隐藏标题', 'Hide title'))}
			{toggle('follow', tr('跟随首页', 'Follow Home'))}
			{c.kind !== 'memo' && (
				<>
					<ProjectScope
						plugin={plugin}
						index={index}
						scope={c.project ?? ''}
						change={(project) => change({ project })}
					/>
				</>
			)}
			{c.kind === 'tasks' && (
				<>
					{choices(
						'day',
						['all', 'today', 'week', 'month'],
						[
							tr('全部日期', 'Any date'),
							tr('今天', 'Today'),
							tr('本周', 'This week'),
							tr('本月', 'This month'),
						],
					)}
					{choices(
						'status',
						['all', 'open', 'done'],
						[tr('全部状态', 'Any status'), tr('未完成', 'Open'), tr('已完成', 'Done')],
					)}
					<label>
						{tr('标签', 'Tag')}
						<TextInput value={c.tag ?? ''} onChange={(e) => change({ tag: e.target.value })} />
					</label>
					{choices(
						'sort',
						['source', 'due', 'priority'],
						[tr('原顺序', 'Source'), tr('截止日', 'Due'), tr('优先级', 'Priority')],
					)}
				</>
			)}
			{['review', 'history', 'memo'].includes(c.kind) &&
				choices('period', c.kind === 'review' ? ['week', 'month'] : ['week', 'month', 'all'], [
					tr('周', 'Week'),
					tr('月', 'Month'),
					tr('全部', 'All'),
				])}
			{c.kind === 'review' &&
				choices(
					'metrics',
					['all', 'tasks', 'focus'],
					[tr('全部指标', 'All metrics'), tr('任务', 'Tasks'), tr('专注', 'Focus')],
				)}
			{c.kind === 'focus' && (
				<>
					{toggle('compact', tr('精简', 'Compact'))}
					{toggle('stats', tr('默认统计', 'Start with stats'))}
				</>
			)}
			{c.kind === 'projects' && (
				<>
					{toggle('progress', tr('隐藏进度', 'Hide progress'))}
					{toggle('list', tr('列表排列', 'List layout'))}
				</>
			)}
			{c.kind === 'annual' && (
				<>
					{number('year', tr('年份', 'Year'), 9999)}
					{choices(
						'palette',
						['', 'blue', 'green', 'red', 'purple', 'orange', 'cyan', 'pink', 'yellow'],
						['◯', '🔵', '🟢', '🔴', '🟣', '🟠', '🩵', '🩷', '🟡'],
					)}
					{toggle('flat', tr('平面', 'Flat'))}
				</>
			)}
			{['tasks', 'history', 'memo'].includes(c.kind) && number('limit', tr('数量上限', 'Limit'), 10000)}
			{c.kind === 'memo' && toggle('latest', tr('最新随想', 'Latest memos'))}
		</>
	);
}
type Props = { mobile: boolean; annualFirst: boolean; onSave: () => void; children: (card: Card) => ReactNode };
export function Editor({ mobile, annualFirst, children, onSave }: Props) {
	const plugin = usePlugin();
	useCalendarStore((s) => s.settingsVersion);
	const layout = readLayout(plugin.settings, mobile);
	const seeded = useRef(false);
	useEffect(() => {
		if (
			!mobile ||
			layout.invalid ||
			seeded.current ||
			!plugin.saveHomeLayouts ||
			(plugin.settings.homeLayouts as { mobile?: unknown })?.mobile
		)
			return;
		seeded.current = true;
		void plugin.saveHomeLayouts(layout.save(layout.cards)).catch(() => {
			seeded.current = false;
		});
	}, [mobile, plugin, layout]);
	const [panel, openPanel] = useState(true);
	const [draft, set] = useState<Card[]>(),
		[selected, select] = useState(''),
		[saving, busy] = useState(false),
		[failed, fail] = useState(false);
	const cards = draft ?? layout.cards;
	const visible = cards.filter((c) => !c.off);
	const gridRef = useRef<HTMLDivElement>(null);
	const [heights, measure] = useState(new Map<string, number>());
	const ids = JSON.stringify(visible.map((c) => c.id));
	useLayoutEffect(() => {
		const grid = gridRef.current;
		if (!grid || mobile || typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver((entries) => {
			measure((old) => {
				let next = old;
				for (const entry of entries) {
					const id = (entry.target as HTMLElement).dataset.instance!;
					const height = Math.ceil(
						entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height,
					);
					if (old.get(id) === height) continue;
					if (next === old) next = new Map(old);
					next.set(id, height);
				}
				return next;
			});
		});
		for (const child of Array.from(grid.children)) observer.observe(child);
		return () => observer.disconnect();
	}, [ids, mobile]);
	const boxes = projectBoxes(visible, heights);
	const current = visible.find((c) => c.id === selected);
	const panelRef = useRef<HTMLElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);
	const opener = useRef<HTMLButtonElement | null>(null);
	const lastKind = useRef<Kind | null>(null);
	const editing = !!draft;
	const error = failed && <span role="alert">{tr('保存失败，请重试', 'Save failed. Try again.')}</span>;
	useLayoutEffect(() => {
		const node = panelRef.current;
		if (!node) return;
		const viewport = mobile ? null : node.closest<HTMLElement>('.calendar-content');
		// Toolbars wrap in split panes. Limit only the panel, never the grid.
		const fit = () => {
			if (!viewport) return;
			const room = viewport.getBoundingClientRect().bottom - node.parentElement!.getBoundingClientRect().top;
			const compact = room < 116;
			node.toggleAttribute('data-short-panel', compact);
			node.setCssProps({ '--home-panel-room': Math.floor(room + (compact ? 8 : -10)) + 'px' });
		};
		fit();
		const target = current
			? '[data-panel-back]'
			: lastKind.current
				? '[data-add-card="' + lastKind.current + '"]'
				: '[data-add-card]';
		const button = node.querySelector<HTMLButtonElement>(target);
		button?.focus({ preventScroll: true });
		if (button && !current) {
			const list = button.parentElement!;
			const bottom = button.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
			if (bottom > 0) list.scrollTop += bottom + 6;
		}
		if (!viewport || typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(fit);
		observer.observe(viewport);
		return () => observer.disconnect();
	}, [editing, panel, current?.id, mobile]);
	function closePanel() {
		openPanel(false);
		(opener.current?.isConnected ? opener.current : toggleRef.current)?.focus({ preventScroll: true });
	}
	const update = (id: string, patch: Partial<Card>) => set(cards.map((c) => (c.id === id ? { ...c, ...patch } : c)));
	async function save() {
		busy(true);
		try {
			if (!plugin.saveHomeLayouts) throw Error();
			await plugin.saveHomeLayouts(layout.save(cards));
			onSave();
			set(undefined);
			fail(false);
		} catch {
			fail(true);
		} finally {
			busy(false);
		}
	}
	function drag(e: PointerEvent<HTMLButtonElement>, card: Card, resize = false) {
		const handle = e.currentTarget,
			grid = handle.closest<HTMLElement>('[data-layout-grid]')!;
		const x = e.clientX,
			y = e.clientY,
			unit = (grid.clientWidth + gap) / columns;
		const single = mobile || grid.ownerDocument.defaultView?.getComputedStyle(grid).display === 'flex';
		// A handle sits at the top. Use the moving edge so even a task list
		// taller than the viewport can swap with the next card in one gesture.
		const index = visible.indexOf(card);
		const origin = grid.getBoundingClientRect();
		const bounds = Array.from(grid.children, (el) => el.getBoundingClientRect());
		const positions = bounds.map((b) => ({ top: b.top - origin.top, height: b.height }));
		const thresholds = bounds.map((rect, i) => {
			const inset = Math.min(rect.height / 2, 180);
			return i < index ? rect.bottom - inset - bounds[index].top : rect.top + inset - bounds[index].bottom;
		});
		// Grid identity survives sorting. Moving the handle itself can lose pointer capture.
		const pointer = e.pointerId;
		grid.setPointerCapture(pointer);
		const win = grid.ownerDocument.defaultView ?? window;
		let frame = 0,
			last = single ? String(index) : '0/0';
		grid.onpointermove = (ev) => {
			if (ev.pointerId !== pointer) return;
			// Ignore pointer jitter within the same snapped cell before scheduling work.
			const dx = Math.round((ev.clientX - x) / unit);
			const dy = Math.round((ev.clientY - y) / step);
			const target = single ? thresholds.filter((offset, i) => i !== index && offset < ev.clientY - y).length : 0;
			const slot = single ? String(target) : dx + '/' + dy;
			if (last === slot) return;
			last = slot;
			win.cancelAnimationFrame(frame);
			frame = win.requestAnimationFrame(() => {
				if (single) {
					const rows = visible.filter((c) => c !== card);
					rows.splice(target, 0, card);
					if (mobile) set([...rows, ...cards.filter((c) => c.off)]);
					else {
						// Keep the desktop slots when reordering a collapsed preview.
						set([
							...rows.map((row, i) => ({
								...row,
								x: visible[i].x,
								y: visible[i].y,
								w: visible[i].w,
								h: visible[i].h,
							})),
							...cards.filter((c) => c.off),
						]);
					}
				} else {
					set(
						place(
							cards,
							card.id,
							resize
								? resizePatch(card, positions[index].height, dx, dy)
								: movePatch(visible, positions, index, dx, dy),
						),
					);
				}
			});
		};
		grid.onlostpointercapture = (event) => {
			if (event.pointerId !== pointer) return;
			grid.onpointermove = null;
			grid.onlostpointercapture = null;
		};
	}
	if (annualFirst && !draft) visible.sort((a, b) => Number(b.kind === 'annual') - Number(a.kind === 'annual'));
	const start = () => {
		lastKind.current = null;
		opener.current = null;
		set(cards);
		openPanel(true);
		select('');
	};
	return (
		<div data-dashboard data-editing={!!draft} aria-busy={saving}>
			{layout.invalid ? (
				<p role="alert">
					{tr(
						'布局损坏，临时显示默认布局。原配置已保留。',
						'Invalid layout. Showing defaults without replacing saved data.',
					)}
				</p>
			) : !draft ? (
				<ToolbarSlot>
					<Button
						data-home-edit
						className={ToolbarClasses.components.navButtons.btn}
						intent="icon"
						aria-label={visible.length ? tr('编辑布局', 'Edit layout') : tr('添加模块', 'Add module')}
						onClick={start}
					>
						{visible.length ? <Icon icon="layout-dashboard" /> : tr('添加模块', 'Add module')}
					</Button>
				</ToolbarSlot>
			) : (
				<ToolbarSlot>
					<div data-layout-bar role="group" aria-label={tr('编辑布局', 'Edit layout')}>
						<Button
							data-panel-toggle
							ref={toggleRef}
							aria-expanded={panel}
							aria-label={tr('模块面板', 'Module panel')}
							onClick={() => {
								opener.current = null;
								openPanel(!panel);
							}}
						>
							<Icon icon={mobile ? 'panel-bottom' : 'panel-right'} />
						</Button>
						<Button
							disabled={saving}
							data-layout-reset
							aria-label={tr('恢复默认', 'Reset layout')}
							onClick={() => {
								set(defaults(null));
								select('');
							}}
						>
							<Icon icon="rotate-ccw" />
						</Button>
						<Button
							disabled={saving}
							data-layout-cancel
							onClick={() => {
								set(undefined);
								fail(false);
							}}
						>
							{tr('取消', 'Cancel')}
						</Button>
						<Button disabled={saving} data-layout-save intent="primary" onClick={() => void save()}>
							{tr('完成', 'Done')}
						</Button>
					</div>
				</ToolbarSlot>
			)}
			{!(draft && panel) && error}
			{draft && panel && (
				<div data-panel-anchor>
					<aside
						ref={panelRef}
						key={current?.id}
						data-layout-panel
						data-picker={!current}
						aria-label={current ? name(current.kind) : tr('添加模块', 'Add module')}
						onKeyDown={(e) => {
							if (e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing) return;
							e.preventDefault();
							e.stopPropagation();
							closePanel();
						}}
					>
						<div data-panel-actions>
							{current ? (
								<Button
									data-panel-back
									aria-label={tr('返回模块', 'Back to modules')}
									onClick={() => select('')}
								>
									<Icon icon="arrow-left" />
								</Button>
							) : (
								<strong>{tr('添加模块', 'Add module')}</strong>
							)}
							<Button data-panel-close aria-label={tr('关闭面板', 'Close panel')} onClick={closePanel}>
								<Icon icon="x" />
							</Button>
						</div>
						<div data-panel-body inert={saving}>
							{error}
							{current ? (
								<>
									<Options card={current} change={(patch) => update(current.id, patch)} />
								</>
							) : (
								<>
									{kinds.map((kind) => (
										<Button
											key={kind}
											data-add-card={kind}
											disabled={saving}
											onClick={() => {
												lastKind.current = kind;
												const next = addCard(cards, kind);
												set(next);
												select(next[next.length - 1].id);
											}}
										>
											<Icon icon={moduleIcons[kind]} />
											<span>{name(kind)}</span>
											<Icon icon="plus" />
										</Button>
									))}
									{cards.some((c) => c.off) && (
										<strong data-panel-disabled>{tr('已停用', 'Disabled')}</strong>
									)}
									{cards
										.filter((c) => c.off)
										.map((c) => (
											<div data-panel-restore key={c.id}>
												<span>{c.title || name(c.kind)}</span>
												<Button
													onClick={() =>
														set(
															mobile
																? cards.map((row) =>
																		row === c ? { ...row, off: false } : row,
																	)
																: place(cards, c.id, { off: false }),
														)
													}
												>
													{tr('恢复', 'Restore')}
												</Button>
												<Button
													onClick={() =>
														void showConfirmDialog(
															plugin.app,
															name(c.kind),
															tr(
																'永久删除此配置？保留原始数据。',
																'Delete this configuration? Source data will remain.',
															),
														).then((ok) => {
															if (ok) set(cards.filter((row) => row !== c));
														})
													}
												>
													{tr('永久删除', 'Delete permanently')}
												</Button>
											</div>
										))}
								</>
							)}
						</div>
					</aside>
				</div>
			)}
			<div ref={gridRef} data-layout-grid data-single={mobile || (annualFirst && !draft)}>
				{visible.map((c) => (
					<div
						key={c.id}
						data-widget={c.kind}
						data-instance={c.id}
						data-sized={c.sized}
						data-selected={!!draft && panel && selected === c.id}
						data-follow={c.follow}
						data-custom={!!c.title || c.hideTitle}
						data-compact={c.compact}
						data-list={c.list}
						data-no-progress={c.progress}
						style={
							{
								'--widget-x': c.x + 1,
								'--widget-w': c.w,
								'--widget-h': c.h,
								'--widget-y': c.y + 1,
								'--widget-offset': boxes.get(c.id)!.top + 1,
								'--widget-span': boxes.get(c.id)!.height,
								'--widget-column': c.x * 4 + 1,
								'--widget-columns': c.w * 4,
							} as CSSProperties
						}
					>
						{draft && (
							<div data-layout-controls>
								<Button data-move aria-label={tr('移动', 'Move')} onPointerDown={(e) => drag(e, c)}>
									<Icon icon="grip-vertical" />
								</Button>
								<Button
									aria-label={tr('设置', 'Configure') + ' · ' + (c.title || name(c.kind))}
									onClick={(e) => {
										opener.current = e.currentTarget;
										lastKind.current = c.kind;
										select(c.id);
										openPanel(true);
									}}
								>
									<Icon icon="settings-2" />
								</Button>
								<Button
									aria-label={tr('停用', 'Disable') + ' · ' + (c.title || name(c.kind))}
									onClick={() => {
										update(c.id, { off: true });
										openPanel(true);
										select('');
									}}
								>
									<Icon icon="eye-off" />
								</Button>
							</div>
						)}
						{draft && !mobile && (
							<Button
								data-resize
								aria-label={tr('调整大小', 'Resize')}
								onPointerDown={(e) => drag(e, c, true)}
								onKeyDown={(e) => {
									const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
									const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
									if (!dx && !dy) return;
									e.preventDefault();
									set(
										place(
											cards,
											c.id,
											resizePatch(
												c,
												e.currentTarget.parentElement!.getBoundingClientRect().height,
												dx,
												dy,
											),
										),
									);
								}}
							/>
						)}
						{c.title && !c.hideTitle && <h3>{c.title}</h3>}
						{children(c)}
					</div>
				))}
			</div>
		</div>
	);
}
