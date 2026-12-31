import { attachHomePanel, type PanelPoint } from './homePanel';
import { useHomeDrag } from './useHomeDrag';
import { step, projectBoxes, gridPatch, pixel, wholeWidth, snapLayout, roundHeight } from './geometry';
import { ToolbarSlot } from '../../components/ToolbarSlot';
import { ToolbarClasses } from '../../../utils/bem';
import { Icon } from '../../components/Icon';
import { useLayoutEffect, useEffect, useRef, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { tr } from '../../../memo/model';
import { Button, TextInput } from '../../components/Controls';
import { showConfirmDialog } from '../../modals/ConfirmDialog';
import { usePlugin } from '../../pluginContext';
import { useCalendarStore } from '../../store/calendarStore';
import { CardQuery } from './cardQuery';
import { projectColumns, fitWidth, addCard, defaults, kinds, place, readLayout, type Kind, type Card } from './layout';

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
function Options({ card: c, mobile, change }: { card: Card; mobile: boolean; change: (patch: Partial<Card>) => void }) {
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
			{c.kind !== 'memo' && <CardQuery card={c} change={change} />}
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
					{mobile ? (
						<Button
							aria-pressed={!!c.list}
							onClick={() => change({ projectColumns: undefined, list: !c.list })}
						>
							{tr('列表排列', 'List layout')}
						</Button>
					) : (
						<div data-layout-options>
							{([undefined, 1, 2] as const).map((n: 1 | 2 | undefined, i) => (
								<Button
									key={i}
									data-columns={n ?? 'auto'}
									aria-pressed={projectColumns(c) === n}
									onClick={() => change({ projectColumns: n, list: n === 1 })}
								>
									{[tr('自动', 'Auto'), tr('单列', 'One column'), tr('双列', 'Two columns')][i]}
								</Button>
							))}
						</div>
					)}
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
type Props = {
	mobile: boolean;
	annualFirst: boolean;
	onSave: () => void;
	onEditing?: (editing: boolean) => void;
	children: (card: Card) => ReactNode;
};
export function Editor({ mobile, annualFirst, children, onSave, onEditing }: Props) {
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
	const [extent, resizeGrid] = useState(0);
	const [collapsed, collapse] = useState(false);
	const snapped = !mobile && (!!draft || layout.dotGrid) && extent >= step;
	const source = draft ?? layout.cards;
	const cards = snapped && !collapsed ? snapLayout(source, extent) : source;
	const width = snapped ? wholeWidth(extent) : extent;
	const visible = cards.filter((c) => !c.off);
	const pattern = useId();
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
					// Padding completes the last partial cell. Observe only content so
					// that padding never feeds back into the next measurement.
					const height = entry.contentRect.height;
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
	useLayoutEffect(() => {
		const grid = gridRef.current;
		if (!grid || mobile || typeof ResizeObserver === 'undefined') return;
		let width = 0;
		const observer = new ResizeObserver(([entry]) => {
			if (entry.contentRect.width === width) return;
			width = entry.contentRect.width;
			resizeGrid(width);
			collapse(grid.ownerDocument.defaultView?.getComputedStyle(grid).display === 'flex');
		});
		observer.observe(grid);
		return () => observer.disconnect();
	}, [mobile]);
	const rendered = visible.map((c) => (mobile || snapped ? c : fitWidth(c, extent)));
	const edge = (value: number) => pixel((value * width) / 12);
	const boxes = projectBoxes(
		rendered,
		snapped ? new Map([...heights].map(([id, h]) => [id, roundHeight(h)])) : heights,
	);
	const current = visible.find((c) => c.id === selected);
	const position = useRef<PanelPoint | undefined>(undefined);
	const panelRef = useRef<HTMLElement>(null);
	const toggleRef = useRef<HTMLButtonElement>(null);
	const opener = useRef<HTMLButtonElement | null>(null);
	const lastKind = useRef<Kind | null>(null);
	const editing = !!draft;
	const showLayoutBar = editing && !layout.invalid;
	useLayoutEffect(() => {
		if (!showLayoutBar || !onEditing) return;
		onEditing(true);
		return () => onEditing(false);
	}, [showLayoutBar, onEditing]);
	const error = failed && <span role="alert">{tr('保存失败，请重试', 'Save failed. Try again.')}</span>;
	useLayoutEffect(() => {
		const node = panelRef.current;
		if (!node) return;
		const detach = mobile ? undefined : attachHomePanel(node, position);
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
		return detach;
	}, [editing, panel, current?.id, mobile]);
	function closePanel() {
		openPanel(false);
		(opener.current?.isConnected ? opener.current : toggleRef.current)?.focus({ preventScroll: true });
	}
	function update(id: string, patch: Partial<Card>) {
		if (!mobile && 'projectColumns' in patch) {
			const card = { ...cards.find((c) => c.id === id)!, ...patch };
			set(place(cards, id, fitWidth(card, extent)));
		} else set(source.map((c) => (c.id === id ? { ...c, ...patch } : c)));
	}
	async function save() {
		busy(true);
		try {
			if (!plugin.saveHomeLayouts) throw Error();
			// Resizing a pane alone never rewrites a previously snapped layout.
			const saved = layout.save(layout.dotGrid ? source : cards);
			if (snapped && !collapsed) saved.dotGrid = true;
			await plugin.saveHomeLayouts(saved);
			onSave();
			set(undefined);
			fail(false);
		} catch {
			fail(true);
		} finally {
			busy(false);
		}
	}
	const drag = useHomeDrag(editing, mobile, cards, visible, rendered, set, extent, source);
	if (annualFirst && !draft) visible.sort((a, b) => Number(b.kind === 'annual') - Number(a.kind === 'annual'));
	const start = () => {
		position.current = undefined;
		lastKind.current = null;
		opener.current = null;
		set(source);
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
									<Options
										mobile={mobile}
										card={current}
										change={(patch) => update(current.id, patch)}
									/>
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
												const next = addCard(source, kind);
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
															if (ok) set(source.filter((row) => row.id !== c.id));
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
			{editing && !mobile && (
				<svg data-home-dots aria-hidden="true" focusable="false">
					<defs>
						<pattern id={pattern} patternUnits="userSpaceOnUse" width={step} height={step} x="-1" y="-1">
							<circle cx="1" cy="1" r="1" fill="currentColor" />
						</pattern>
					</defs>
					<rect width="100%" height="100%" fill={'url(#' + pattern + ')'} />
				</svg>
			)}
			<div ref={gridRef} data-layout-grid data-snapped={snapped} data-single={mobile || (annualFirst && !draft)}>
				{visible.map((c, index) => (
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
						data-project-columns={c.kind === 'projects' ? projectColumns(c) : undefined}
						data-no-progress={c.progress}
						style={
							{
								'--widget-x': c.x + 1,
								'--widget-w': c.w,
								'--widget-h': c.h,
								'--widget-pad': roundHeight(heights.get(c.id) ?? 0) - (heights.get(c.id) ?? 0) + 'px',
								'--widget-full': width + 'px',
								'--widget-y': c.y + 1,
								'--widget-top': boxes.get(c.id)!.top + 'px',
								'--widget-left': edge(rendered[index].x) + 'px',
								'--widget-width': extent
									? edge(rendered[index].x + rendered[index].w) - edge(rendered[index].x) + 'px'
									: '100%',
							} as CSSProperties
						}
					>
						{draft && (
							<div data-layout-controls>
								<Button
									data-move
									aria-label={tr('移动', 'Move')}
									onPointerDown={(e) => {
										if (e.pointerType === 'touch') e.currentTarget.focus({ preventScroll: true });
										drag(e, c);
									}}
								>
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
						{draft &&
							!mobile &&
							(['corner', 'right', 'bottom'] as const).map((side) => (
								<Button
									key={side}
									data-resize={side === 'corner' ? true : undefined}
									data-edge={side}
									aria-label={
										side === 'corner'
											? tr('调整大小', 'Resize')
											: side === 'right'
												? tr('调整宽度', 'Resize width')
												: tr('调整高度', 'Resize height')
									}
									onPointerDown={(e) => drag(e, c, side)}
									onKeyDown={(e) => {
										const dx =
											side === 'bottom'
												? 0
												: Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
										const dy =
											side === 'right'
												? 0
												: Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
										if (!dx && !dy) return;
										e.preventDefault();
										const patch = gridPatch(
											rendered,
											rendered.map((row) => boxes.get(row.id)!),
											index,
											dx * step,
											dy * step,
											extent,
											true,
										);
										if (Object.keys(patch).length) set(place(cards, c.id, patch));
									}}
								/>
							))}
						{c.title && !c.hideTitle && <h3>{c.title}</h3>}
						{children(c)}
					</div>
				))}
			</div>
		</div>
	);
}
