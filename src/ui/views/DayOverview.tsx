import { Tooltip } from '../components/Tooltip';
import { useEffect, useMemo, useState } from 'react';
import { getTodayInTimezone } from '../../dateUtils/timezone';
import { i18n, isChineseLanguage } from '../../i18n/i18n';
import { Button } from '../components/Controls';
import { Icon } from '../components/Icon';
import { openCreateTaskModal } from '../modals/TaskFormModal';
import { usePlugin } from '../pluginContext';
import { dayPlan } from './dayPlan';
import { formatMinutes, type DayTimelineModel } from './week/timelineModel';
import { dayMinuteOf } from './DayExecutionSelection';

interface OverviewProps {
	day: Date;
	model: DayTimelineModel;
	availability: DayTimelineModel;
	jump: (minute: number) => void;
	refresh: () => void;
}

export function DayOverview({ day, model, availability, jump, refresh }: OverviewProps) {
	const plugin = usePlugin();
	const zh = isChineseLanguage();
	const [duration, setDuration] = useState(30);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 30000);
		return () => window.clearInterval(timer);
	}, []);
	const today = getTodayInTimezone();
	// 「今天」按配置时区；「现在几点」相对选中日、按系统本地时分——与时间线画布现在线、
	// 执行面板同一基准（任务时间由 createDate 解析成系统本地 Date，D-R07-2 残余）
	const minute = dayMinuteOf(day, new Date(now));
	const isToday = +day === +today;
	const after = isToday ? minute : 0;
	const plan = useMemo(() => dayPlan(model, after, duration), [model, after, duration]);
	const slot = availability === model ? plan.free : dayPlan(availability, after, duration).free;
	const next = model.blocks.find(({ block, seg }) => !block.task.completed && seg.endMin > after);
	const total = model.blocks.length + model.allday.length;
	const done = model.blocks.filter(item => item.block.task.completed).length +
		model.allday.filter(item => item.task.completed).length;
	const load = zh ? { free: '空闲', busy: '已安排', overlap: '时段重叠' }
		: { free: 'Free', busy: 'Scheduled', overlap: 'Overlap' };
	const date = day.toLocaleDateString(zh ? 'zh-CN' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' });
	const create = (startMin?: number) => {
		const time = (minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
		openCreateTaskModal({
			app: plugin.app, plugin, targetDate: day, onSuccess: refresh,
			targetRange: startMin === undefined ? undefined : { start: time(startMin), end: time(startMin + duration) },
		});
	};
	const overlap = plan.clash;
	return <section data-day-overview aria-label={date}>
		<div data-day-summary>
			<strong>{date}</strong>
			<span><Icon icon="circle-check"/>{done}/{total} {i18n.t('home.done')}</span>
			<span><Icon icon="clock"/>{load.busy} {Math.floor(plan.occupied / 60)}h {plan.occupied % 60}m</span>
			{overlap !== null && <Button data-overlap onClick={() => jump(overlap)}>
				<Icon icon="triangle-alert"/>{load.overlap} · {formatMinutes(overlap)}
			</Button>}
			<Button data-day-add onClick={() => create()}><Icon icon="plus"/>{i18n.t('project.create')}</Button>
		</div>
		<nav data-day-hours aria-label={i18n.t('mobile.timeline')}>
			{plan.hours.map((state, hour) => {
				const label = formatMinutes(hour * 60) + ' · ' + load[state];
				return <Button key={hour} data-plan-hour={hour} data-load={state} aria-label={label}
					aria-current={isToday && Math.floor(minute / 60) === hour ? 'time' : undefined}
					onClick={() => jump(hour * 60)}>{hour % 3 === 0 ? String(hour).padStart(2, '0') : ''}</Button>;
			})}
		</nav>
		<div data-day-next>
			{next && <Button data-next-block onClick={() => jump(next.seg.startMin)}>
				<Icon icon="circle-play"/><b>{formatMinutes(next.seg.startMin)}</b>
				<span>{next.block.task.description}</span>
			</Button>}
			{day >= today && <div data-day-gap>
				<Tooltip text={zh ? '在 08:00–20:00 内查找空档' : 'Find a slot between 08:00 and 20:00'}><span>
					{zh ? '空档' : 'Free slot'}
				</span></Tooltip>
				{[30, 60].map(length => <Button key={length} aria-pressed={length === duration}
					onClick={() => setDuration(length)}>{length}m</Button>)}
				{slot === null ? <small>{zh ? '20:00 前无空档' : 'Full until 20:00'}</small> :
					<Button data-book-slot aria-label={formatMinutes(slot)+'–'+formatMinutes(slot+duration)} tooltip={i18n.t('project.create')} onClick={() => create(slot)}>
						<Icon icon="plus"/>{formatMinutes(slot)}–{formatMinutes(slot + duration)}
					</Button>}
			</div>}
		</div>
	</section>;
}
