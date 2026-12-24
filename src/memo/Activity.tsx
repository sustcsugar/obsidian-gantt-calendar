import { useMemo, useState } from 'react';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import { i18n } from '../i18n/i18n';
import { Button } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { useOptionalPlugin } from '../ui/pluginContext';
import { defaults, tr, type Entry } from './model';

export function memoYear(items: readonly Entry[], year: number, goal: number) {
	const counts = new Map<string, number>();
	for (const item of items) {
		if (!item.deleted && !item.commentTo && item.day.startsWith(year + '-')) {
			counts.set(item.day, (counts.get(item.day) ?? 0) + 1);
		}
	}
	let total = 0;
	let active = 0;
	let achieved = 0;
	let longest = 0;
	let run = 0;
	const months = Array.from({length:12}, (_, month) => {
		const first = new Date(year, month, 1);
		const length = new Date(year, month + 1, 0).getDate();
		let sum = 0;
		const days = Array.from({length}, (_, index) => {
			const day = index + 1;
			const date = formatDate(new Date(year, month, day));
			const count = counts.get(date) ?? 0;
			sum += count;
			run = count ? run + 1 : 0;
			longest = Math.max(longest, run);
			if (count) active++;
			if (count >= goal) achieved++;
			const level = Math.min(4, Math.ceil(4 * count / goal));
			return {date, day, count, level};
		});
		total += sum;
		return {sum, days, weekday:first.getDay()};
	});
	return {months, total, active, achieved, longest, counts};
}

interface Props {
	items: readonly Entry[];
	day: string;
	goal: number;
	onSelect: (day:string) => void;
}

export function MemoActivity({items, day, goal, onSelect}: Props) {
	const preferences=useOptionalPlugin()?.settings;
	const start=preferences?.memo?.weekStart;
	const monday=start==='sunday'?false:start==='monday'?true:preferences?.startOnMonday??true;
	const selected = day || formatDate(new Date());
	const selectedYear = Number(selected.slice(0,4));
	const [chosen, setYear] = useState<number>();
	const [month, setMonth] = useState<number>();
	const year = chosen ?? selectedYear;
	const target = Number.isSafeInteger(goal) && goal > 0 ? goal : defaults.goal;
	const data = useMemo(() => memoYear(items, year, target), [items, year, target]);
	const labels = i18n.t('common.monthsAbbr') as unknown as string[];
	const weekdays = i18n.t(monday ? 'views.yearView.weekdaysShortMon' : 'views.yearView.weekdaysShort') as unknown as string[];
	const lead = (weekday:number) => ((weekday + (monday ? 6 : 0)) % 7) + 1;
	const switchYear = (value?:number) => {
		setYear(value);
		setMonth(undefined);
	};
	const detail = month === undefined ? undefined : data.months[month];
	return <section data-memo-activity data-ink={preferences?.memo?.heatColor} aria-label={tr('随想热力图','Memo activity')}>
		<header>
			<strong>{tr('随想热力图','Memo activity')}</strong>
			<div>
				<Button disabled={year <= 1000} aria-label={tr('上一年','Previous year')} onClick={()=>switchYear(year - 1)}>
					<Icon icon="chevron-left"/>
				</Button>
				<Button title={tr('返回所选年份','Return to selected year')} onClick={()=>switchYear()}>{year}</Button>
				<Button disabled={year >= 9999} aria-label={tr('下一年','Next year')} onClick={()=>switchYear(year + 1)}>
					<Icon icon="chevron-right"/>
				</Button>
			</div>
		</header>
		<div data-memo-totals>
			<span>{tr('记录','Entries')}<strong>{data.total}</strong></span>
			<span>{tr('活跃天数','Active days')}<strong>{data.active}</strong></span>
			<span>{tr('最长连续','Longest streak')}<strong>{data.longest}</strong></span>
			<span>{tr('达标天数','Goal days')}<strong>{data.achieved}</strong></span>
		</div>
		<div data-memo-months>
			{data.months.map(({sum, days, weekday}, index) =>
				<Button key={index} data-memo-month={index + 1} aria-expanded={month === index}
					onClick={()=>setMonth(month === index ? undefined : index)}>
					<span>{labels[index]}<b>{sum}</b></span>
					<span data-memo-cells aria-hidden="true">
						{days.map(({date,count,day,level}) => <i key={date} data-memo-level={level} title={date + ' · ' + count}
							style={day === 1 ? {gridColumnStart:lead(weekday)} : undefined}/>)}
					</span>
				</Button>)}
		</div>
		<footer>
			<span>{tr('每日目标','Daily goal')} · {target}</span>
			{selectedYear === year && <span>{selected} · {data.counts.get(selected) ?? 0} / {target}</span>}
		</footer>
		{detail && <div data-memo-days>
			{weekdays.map((name,i)=><small key={i}>{name}</small>)}
			{detail.days.map(({date,count,day,level}) =>
				<Button key={date} data-memo-date={date} data-memo-level={level}
					aria-pressed={date===selected} aria-label={date+' · '+count}
					style={day===1 ? {gridColumnStart:lead(detail.weekday)} : undefined}
					onClick={()=>onSelect(date)}>
					{day}<small>{count || ''}</small>
				</Button>)}
		</div>}
	</section>;
}
