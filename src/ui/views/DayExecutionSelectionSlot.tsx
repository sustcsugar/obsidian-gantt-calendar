import type { ReactNode } from 'react';
import type { GCTask } from '../../types';
import type { DateFieldType } from '../../settings/types';
import { Button } from '../components/Controls';
import { Icon } from '../components/Icon';
import { isChineseLanguage } from '../../i18n/i18n';
import { formatMinutes } from './week/timelineModel';
import {
	DAY_EXECUTION_SELECTION_SLOT_ID,
	dayKeyOf,
	todayOf,
	type DayExecutionCurrent,
	type DayExecutionItem,
	type DayExecutionProgress,
} from './DayExecutionSelection';
import {
	useDayExecutionSelection,
	type DayExecutionFocusLink,
	type DayExecutionSelectionApi,
} from './useDayExecutionSelection';
import { useDayExecutionFocusLink } from './DayExecutionFocusHook';
import type { DayExecutionFocusController } from './DayExecutionFocus';
import { registerDayExecutionSlot, type DayExecutionContext, type DayExecutionSlot } from './dayExecutionSlots';

/**
 * 执行面板区块：当前事项 / 重叠提示 / 下一项（TSK-220 · R07-02）。
 *
 * 本文件是独立组件：不改 DayView、共享样式、注册表、语言包或共享服务。
 * 接入由集成方调用 registerDayExecutionSelectionSlot()（见同目录 README 片段）。
 *
 * 样式钩子全部使用 data-* 属性（DayExecutionSelection.css 以属性选择器书写），
 * 不引入新的 BEM block，避免触碰共享 bem.ts。
 */

/** 双语文案（集成方可平移进语言包；此处与 DayView 的内联双语范式一致） */
export interface DayExecutionSelectionCopy {
	/** 区块标题 */
	title: string;
	/** 来源：专注 */
	kindFocus: string;
	/** 来源：手动固定 */
	kindPinned: string;
	/** 来源：自动 */
	kindAuto: string;
	/** 当前无事项 */
	emptyCurrent: string;
	/** 下一项标题 */
	nextTitle: string;
	/** 下一项空态 */
	emptyNext: string;
	/** 「N 分钟后」 */
	inMinutes: (minutes: number) => string;
	/** 重叠提示前缀 */
	overlapPrefix: string;
	/** 计划时段进度标签 */
	progressLabel: string;
	/** 进度读法：「已过 / 总长 分」 */
	progressValue: (elapsedMin: number, totalMin: number) => string;
	/** 固定按钮 */
	pin: string;
	/** 解除固定 */
	unpin: string;
	/** 打开详情 */
	openItem: string;
	/** 在时间线定位 */
	jumpTo: string;
	/** 时段读法「HH:mm–HH:mm」 */
	span: (startMin: number, endMin: number) => string;
	/** 进度条无障碍读法 */
	progressAria: (ratio: number) => string;
}

export const DAY_EXECUTION_SELECTION_COPY_ZH: DayExecutionSelectionCopy = {
	title: '当前与下一项',
	kindFocus: '专注关联',
	kindPinned: '手动固定',
	kindAuto: '按计划识别',
	emptyCurrent: '当前没有进行中的事项。可从日程中选择任务。',
	nextTitle: '下一项',
	emptyNext: '今日后续暂无安排。',
	inMinutes: (m) => `${m} 分钟后`,
	overlapPrefix: '时段重叠',
	progressLabel: '计划时段进度',
	progressValue: (e, t) => `${e} / ${t} 分`,
	pin: '固定为当前',
	unpin: '解除固定',
	openItem: '打开详情',
	jumpTo: '在时间线定位',
	span: (s, e) => `${formatMinutes(s)}–${formatMinutes(e)}`,
	progressAria: (r) => `计划时段进度 ${Math.round(r * 100)}%`,
};

export const DAY_EXECUTION_SELECTION_COPY_EN: DayExecutionSelectionCopy = {
	title: 'Current & up next',
	kindFocus: 'Focus session',
	kindPinned: 'Pinned',
	kindAuto: 'By schedule',
	emptyCurrent: 'Nothing in progress. Choose a task from the schedule.',
	nextTitle: 'Up next',
	emptyNext: 'Nothing else scheduled today.',
	inMinutes: (m) => `in ${m} min`,
	overlapPrefix: 'Overlapping',
	progressLabel: 'Scheduled progress',
	progressValue: (e, t) => `${e} / ${t} min`,
	pin: 'Pin as current',
	unpin: 'Unpin',
	openItem: 'Open details',
	jumpTo: 'Locate on timeline',
	span: (s, e) => `${formatMinutes(s)}–${formatMinutes(e)}`,
	progressAria: (r) => `Scheduled progress ${Math.round(r * 100)}%`,
};

/** 按宿主语言取文案；集成方可改为 i18n 键 */
export function dayExecutionSelectionCopy(): DayExecutionSelectionCopy {
	return isChineseLanguage() ? DAY_EXECUTION_SELECTION_COPY_ZH : DAY_EXECUTION_SELECTION_COPY_EN;
}

export interface DayExecutionSelectionSlotOverrides {
	/** 覆盖 openItem（缺省用 DayExecutionContext.openItem） */
	openItem?: (task: GCTask) => void;
	/** 覆盖 jumpTo（缺省用 DayExecutionContext.jumpTo） */
	jumpTo?: (minute: number) => void;
	/** 覆盖专注关联来源：TSK-222 把专注服务快照映射为 focus 后传入 */
	focus?: (context: DayExecutionContext) => DayExecutionFocusLink | undefined;
	/** 覆盖起止字段来源（缺省 startDate/dueDate，与 DayView 默认一致） */
	fields?: (context: DayExecutionContext) => { startField: DateFieldType; endField: DateFieldType };
	/**
	 * TSK-222 专注控制器（生产接线由 dayExecutionWiring 传入）。
	 * 传入后本区块订阅控制器：开始/暂停/继续/结束专注会在下一帧立即反映到当前事项，
	 * 而不必等宿主因其他原因重渲染。
	 */
	controller?: DayExecutionFocusController;
}

/** 单条时段行：点击打开详情，并提供定位与固定入口 */
function ItemRow(props: {
	item: DayExecutionItem;
	copy: DayExecutionSelectionCopy;
	onOpen: (task: GCTask) => void;
	onJump: (minute: number) => void;
	onPin?: (task: GCTask) => void;
	onUnpin?: () => void;
	pinned: boolean;
	role: 'current' | 'overlap' | 'next';
}): ReactNode {
	const { item, copy, role } = props;
	const isNext = role === 'next';
	return (
		<div data-des-row data-des-role={role}>
			<Button data-des-open onClick={() => props.onOpen(item.task)} tooltip={copy.openItem}
				aria-label={item.task.description+' · '+copy.span(item.startMin, item.endMin)}>
				<span data-des-name>{item.task.description}</span>
				<small data-des-span>{copy.span(item.startMin, item.endMin)}</small>
			</Button>
			{isNext && <Button data-des-next-jump onClick={() => props.onJump(item.startMin)} tooltip={copy.jumpTo}>
				<Icon icon="target"/>
			</Button>}
		{role === 'overlap' && props.onPin && !props.pinned && (
			<Button data-des-pin={item.key} onClick={() => props.onPin?.(item.task)} tooltip={copy.pin}>
				<Icon icon="pin"/>
			</Button>
		)}
		{role === 'overlap' && props.pinned && props.onUnpin && (
			<Button data-des-unpin onClick={() => props.onUnpin?.()} tooltip={copy.unpin}>
				<Icon icon="pin-off"/>
			</Button>
		)}
		{role === 'current' && props.pinned && props.onUnpin && (
			<Button data-des-unpin onClick={() => props.onUnpin?.()} tooltip={copy.unpin}>
				<Icon icon="pin-off"/>
			</Button>
		)}
		</div>
	);
}

/** 当前事项卡片：标题、来源、进度条、重叠提示 */
function CurrentCard(props: {
	current: DayExecutionCurrent;
	progress?: DayExecutionProgress;
	copy: DayExecutionSelectionCopy;
	onOpen: (task: GCTask) => void;
	onPin: (task: GCTask) => void;
	onUnpin: () => void;
	/** 当前固定项的稳定键；用于在重叠行上呈现「已固定」并提供解除入口 */
	pinnedKey?: string;
}): ReactNode {
	const { current, progress, copy } = props;
	const kindLabel = current.kind === 'focus' ? copy.kindFocus
		: current.kind === 'pinned' ? copy.kindPinned
		: current.kind === 'auto' ? copy.kindAuto : '';
	if (!current.item) {
		return <p data-des-empty>{copy.emptyCurrent}</p>;
	}
	const item = current.item;
	const ratio = progress?.ratio ?? 0;
	return (
		<div data-des-card>
			<div data-des-head>
				<h4 data-des-current>{item.task.description}</h4>
				<span data-des-kind={current.kind}>{kindLabel}</span>
			</div>
			<small data-des-span>{copy.span(item.startMin, item.endMin)}</small>
			{progress && (
				<div data-des-progress-wrap>
					<div data-des-progress-row>
						<span>{copy.progressLabel}</span>
						<span data-des-progress-value>{copy.progressValue(progress.elapsedMin, progress.totalMin)}</span>
					</div>
					<div data-des-progress role="progressbar"
						aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}
						aria-label={copy.progressAria(ratio)}>
						<b data-des-progress-bar style={{ width: `${ratio * 100}%` }}/>
					</div>
				</div>
			)}
			<div data-des-actions>
				<Button data-des-open onClick={() => props.onOpen(item.task)} tooltip={copy.openItem}>
					<Icon icon="square-pen"/>{copy.openItem}
				</Button>
				{current.kind === 'pinned'
					? <Button data-des-unpin onClick={props.onUnpin} tooltip={copy.unpin}><Icon icon="pin-off"/>{copy.unpin}</Button>
					: current.kind !== 'focus' && (
						<Button data-des-pin={item.key} onClick={() => props.onPin(item.task)} tooltip={copy.pin}>
							<Icon icon="pin"/>{copy.pin}
						</Button>
					)}
			</div>
			{current.overlaps.length > 0 && (
				<div data-des-overlap role="status">
					<strong>{copy.overlapPrefix}</strong>
					{current.overlaps.map((o) => (
						<ItemRow key={o.key} item={o} copy={copy} role="overlap" pinned={props.pinnedKey === o.key}
							onOpen={props.onOpen} onJump={() => {}} onPin={props.onPin} onUnpin={props.onUnpin}/>
					))}
				</div>
			)}
		</div>
	);
}

/** 面板区块的内容（DayView 通过 slot.render 调用；测试可直接渲染） */
export function DayExecutionSelectionSlot(props: {
	context: DayExecutionContext;
	overrides?: DayExecutionSelectionSlotOverrides;
}): ReactNode {
	const { context, overrides } = props;
	const copy = dayExecutionSelectionCopy();
	const fields = overrides?.fields?.(context) ?? { startField: 'startDate' as DateFieldType, endField: 'dueDate' as DateFieldType };
	// 订阅专注控制器：控制器在开始/暂停/继续/结束时通知，选择器随即重算当前项。
	// 未接控制器（未接线或测试直接挂区块）时退回 overrides.focus 的一次性取值，行为不变。
	const link = useDayExecutionFocusLink(overrides?.controller, context);
	const focus = link ?? overrides?.focus?.(context);
	const api: DayExecutionSelectionApi = useDayExecutionSelection({
		day: context.day,
		tasks: context.tasks,
		model: context.model,
		focus,
		startField: fields.startField,
		endField: fields.endField,
		// D2-R：随视图当前所属文档重绑计时器与休眠监听；初始 null 时不启动
		doc: context.doc,
	});
	const openItem = overrides?.openItem ?? context.openItem;
	const jumpTo = overrides?.jumpTo ?? context.jumpTo;

	if (!api.active) return null;
	return (
		<div data-des-root data-des-active="true">
			<CurrentCard current={api.current} progress={api.progress} copy={copy}
				onOpen={openItem} onPin={api.pin} onUnpin={api.unpin} pinnedKey={api.state.pin?.key}/>
			<section data-des-next-section>
				<h4 data-des-next-title>
					<Icon icon="arrow-right"/>{copy.nextTitle}
					{api.next && api.minutesUntilNext !== null && (
						<small data-des-next-in>{copy.inMinutes(api.minutesUntilNext)}</small>
					)}
				</h4>
				{api.next
					? <div data-des-next><ItemRow item={api.next} copy={copy} role="next" pinned={false}
						onOpen={openItem} onJump={jumpTo}/></div>
					: <p data-des-next-empty>{copy.emptyNext}</p>}
			</section>
		</div>
	);
}

/** 构造可注册到 dayExecutionSlots 的区块对象（不立即注册，便于测试注入） */
export function createDayExecutionSelectionSlot(overrides?: DayExecutionSelectionSlotOverrides): DayExecutionSlot {
	return {
		id: DAY_EXECUTION_SELECTION_SLOT_ID,
		title: dayExecutionSelectionCopy().title,
		order: 10,
		// R07-08：过去与未来不随浏览日期推导新的当前执行项
		when: (context) => context.mode === 'execution',
		render: (context) => <DayExecutionSelectionSlot context={context} overrides={overrides}/>,
	};
}

/**
 * 注册区块（幂等：同 id 重复注册会替换旧区块）。返回取消注册函数。
 * 集成方在插件加载 / 视图初始化时调用一次即可。
 */
export function registerDayExecutionSelectionSlot(overrides?: DayExecutionSelectionSlotOverrides): () => void {
	return registerDayExecutionSlot(createDayExecutionSelectionSlot(overrides));
}

/**
 * 供集成方在不渲染组件时读取「今天」的日键（与选择器 / 固定有效期同口径：配置时区）。
 * 固定的 dayKey 必须由同一函数生成，否则固定永远因「不是今天」而失效。
 */
export function dayExecutionTodayKey(now: Date = new Date()): string {
	return dayKeyOf(todayOf(now));
}
