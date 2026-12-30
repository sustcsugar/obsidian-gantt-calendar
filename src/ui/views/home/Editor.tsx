import { useHomeDrag } from './useHomeDrag';
import { columns, gap, step, projectBoxes, resizePatch } from './geometry';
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
import {
	projectColumns,
	fitWidth,
	subdivisions,
	addCard,
	defaults,
	kinds,
	place,
	readLayout,
	type Kind,
	type Card,
} from './layout';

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
	const [extent, resizeGrid] = useState(0);
	useLayoutEffect(() => {
		const grid = gridRef.current;
		if (!grid || mobile || typeof ResizeObserver === 'undefined') return;
		let width = 0;
		const observer = new ResizeObserver(([entry]) => {
			if (entry.contentRect.width === width) return;
			width = entry.contentRect.width;
			resizeGrid(width);
		});
		observer.observe(grid);
		return () => observer.disconnect();
	}, [mobile]);
	const rendered = visible.map((c) => (mobile ? c : fitWidth(c, extent)));
	const boxes = projectBoxes(rendered, heights);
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
		let owner = node.ownerDocument;
		const anchor = node.parentElement!;
		const dashboard = anchor.parentElement!;
		// Keep the panel in this leaf's React tree but escape clipping and container transforms.
		const dock = viewport && typeof node.showPopover === 'function';
		if (dock) node.popover = 'manual';
		let observer: ResizeObserver | undefined;
		let reserved = 0;
		const fit = () => {
			if (!dock || !node.isConnected) return;
			// Obsidian can adopt the existing leaf into a popout without remounting React.
			if (owner !== node.ownerDocument) {
				observer?.unobserve(owner.body);
				owner = node.ownerDocument;
				observer?.observe(owner.body);
			}
			const win = owner.defaultView;
			if (!win) return;
			const bounds = dashboard.getBoundingClientRect();
			if (!bounds.width) {
				if (node.matches(':popover-open')) node.hidePopover();
				return;
			}
			if (!node.matches(':popover-open')) node.showPopover();
			const width = Math.min(current ? 288 : 248, win.innerWidth - 24);
			const overlap = Math.max(0, bounds.right + width + 24 - win.innerWidth);
			const stack = bounds.width - overlap < Math.min(bounds.width, 400);
			const rect = viewport.getBoundingClientRect();
			const top = rect.top - reserved + 10;
			const room = Math.max(76, rect.bottom - top - 10);
			reserved = stack ? Math.min(240, Math.floor(room * 0.44)) + 16 : 0;
			viewport.toggleAttribute('data-home-reserved', reserved > 0);
			viewport.setCssProps({ '--home-reserved': reserved + 'px' });
			dashboard.setCssProps({ '--home-inset': (stack ? 0 : overlap) + 'px' });
			node.toggleAttribute('data-short-panel', room < 116);
			node.setCssProps({
				'--home-panel-top': top + 'px',
				'--home-panel-room': (stack ? reserved - 16 : room) + 'px',
			});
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
		if (!dock || typeof ResizeObserver === 'undefined') return;
		observer = new ResizeObserver(fit);
		observer.observe(viewport);
		observer.observe(viewport.parentElement!);
		observer.observe(owner.body);
		return () => {
			observer?.disconnect();
			viewport.toggleAttribute('data-home-reserved', false);
			viewport.style.removeProperty('--home-reserved');
			dashboard.style.removeProperty('--home-inset');
		};
	}, [editing, panel, current?.id, mobile]);
	function closePanel() {
		openPanel(false);
		(opener.current?.isConnected ? opener.current : toggleRef.current)?.focus({ preventScroll: true });
	}
	function update(id: string, patch: Partial<Card>) {
		if (!mobile && 'projectColumns' in patch) {
			const card = { ...cards.find((c) => c.id === id)!, ...patch };
			set(place(cards, id, fitWidth(card, extent)));
		} else set(cards.map((c) => (c.id === id ? { ...c, ...patch } : c)));
	}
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
	const drag = useHomeDrag(editing, mobile, cards, visible, rendered, set);
	if (annualFirst && !draft) visible.sort((a, b) => Number(b.kind === 'annual') - Number(a.kind === 'annual'));
	const start = () => {
		lastKind.current = null;
		opener.current = null;
		set(cards);
		openPanel(true);
		select('');
	};
	return (
		<div
			data-dashboard
			style={{ '--grid-columns': columns, '--grid-gap': gap + 'px' } as CSSProperties}
			data-editing={!!draft}
			aria-busy={saving}
		>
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
			{editing && !mobile && (
				<svg data-home-dots aria-hidden="true" focusable="false">
					<defs>
						<pattern
							id={pattern}
							patternUnits="userSpaceOnUse"
							width={100 / columns + '%'}
							height={step}
							x="-1"
							y="-1"
						>
							<circle cx="1" cy="1" r="0.82" fill="currentColor" />
						</pattern>
					</defs>
					<rect width="100%" height="100%" fill={'url(#' + pattern + ')'} />
				</svg>
			)}
			<div ref={gridRef} data-layout-grid data-single={mobile || (annualFirst && !draft)}>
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
								'--widget-y': c.y + 1,
								'--widget-offset': boxes.get(c.id)!.top + 1,
								'--widget-span': boxes.get(c.id)!.height,
								'--widget-column': rendered[index].x * subdivisions + 1,
								'--widget-columns': rendered[index].w * subdivisions,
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
												rendered[index],
												e.currentTarget.parentElement!.getBoundingClientRect().height,
												dx,
												dy,
												extent,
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
