import { Tooltip } from '../ui/components/Tooltip';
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
		if (!item.deleted && item.day.startsWith(year + '-')) {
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
	rail?: boolean;
}

function RecentActivity({items, day, goal, onSelect, monday}: Props & {monday:boolean}) {
	const [preview, setPreview] = useState('');
	const today = formatDate(new Date());
	const labels = i18n.t('common.monthsAbbr') as unknown as string[];
	const cells = useMemo(() => {
		const counts = new Map<string, number>();
		for (const row of items) {
			if (!row.deleted) counts.set(row.day, (counts.get(row.day) ?? 0) + 1);
		}
		const date = new Date(today + 'T00:00:00');
		const offset = (date.getDay() + (monday ? 6 : 0)) % 7;
		date.setDate(date.getDate() - offset - 15 * 7);
		return Array.from({length: 16 * 7}, (_, index) => {
			const key = formatDate(date);
			const month = index % 7 === 0 && date.getDate() <= 7 ? labels[date.getMonth()] : '';
			date.setDate(date.getDate() + 1);
			return {key, month, count: counts.get(key) ?? 0};
		});
	}, [items, monday, today, labels]);
	const active = cells.find(cell => cell.key === (preview || day)) ?? cells.find(cell => cell.key === today)!;
	const cursor = day <= today && cells.some(cell => cell.key === day) ? day : today;
	const recorded = cells.filter(cell => cell.count > 0 && cell.key <= today);
	return <div data-memo-recent onMouseLeave={() => setPreview('')}>
		<div data-memo-period>
			<span><strong>{recorded.reduce((sum,cell) => sum + cell.count, 0)}</strong>{tr('近 16 周记录','Entries · 16 weeks')}</span>
			<span><strong>{recorded.length}</strong>{tr('活跃天数','Active days')}</span>
		</div>
		<div data-memo-axis aria-hidden="true">
			{cells.map(({month,key}, index) => month && index < cells.length - 7 &&
				<span key={key} style={{gridColumnStart:index / 7 + 1}}>{month}</span>)}
		</div>
		<div data-memo-weeks>
			{cells.map(({key,count}, index) => key > today ? <span key={key}/> :
				<Button key={key} data-memo-date={key} data-memo-level={Math.min(4, Math.ceil(4 * count / goal))}
					data-today={key === today} aria-pressed={key === day} aria-label={key + ' · ' + count}
					tabIndex={key === cursor ? 0 : -1}
					onMouseEnter={() => setPreview(key)} onFocus={() => setPreview(key)} onBlur={() => setPreview('')}
					onKeyDown={event => {
						const delta: Record<string,number> = {ArrowUp:-1, ArrowDown:1, ArrowLeft:-7, ArrowRight:7};
						if (!delta[event.key]) return;
						event.preventDefault();
						const grid = event.currentTarget.parentElement;
						const next = grid?.children[index + delta[event.key]] as HTMLButtonElement | undefined;
						if (next?.hasAttribute('data-memo-date')) next.focus();
					}}
					onClick={() => onSelect(key === day ? '' : key)}/>)}
		</div>
		<footer>
			<span>{active.key} · {active.count} / {goal}</span>
			<span data-memo-scale aria-hidden="true">{[0,1,2,3,4].map(level => <i key={level} data-memo-level={level}/>)}</span>
		</footer>
	</div>;
}

export function MemoActivity({items, day, goal, onSelect, rail}: Props) {
	const preferences=useOptionalPlugin()?.settings;
	const start=preferences?.memo?.weekStart;
	const monday=start==='sunday'?false:start==='monday'?true:preferences?.startOnMonday??true;
	const selected = day || formatDate(new Date());
	const selectedYear = Number(selected.slice(0,4));
	const [chosen, setYear] = useState<number>();
	const [month, setMonth] = useState<number | undefined>();
	const [annual, setAnnual] = useState(false);
	const year = chosen ?? selectedYear;
	const target = Number.isSafeInteger(goal) && goal > 0 ? goal : defaults.goal;
	const expanded = !rail || annual;
	const data = useMemo(() => expanded ? memoYear(items, year, target) : undefined, [items, year, target, expanded]);
	const labels = i18n.t('common.monthsAbbr') as unknown as string[];
	const weekdays = i18n.t(monday ? 'views.yearView.weekdaysShortMon' : 'views.yearView.weekdaysShort') as unknown as string[];
	const lead = (weekday:number) => ((weekday + (monday ? 6 : 0)) % 7) + 1;
	const switchYear = (value?:number) => {
		setYear(value);
		setMonth(undefined);
	};
	const detail = month === undefined ? undefined : data?.months[month];
	return <section data-memo-activity data-ink={preferences?.memo?.heatColor} aria-label={tr('随想热力图','Memo activity')}>
		<header>
			<strong>{tr('随想热力图','Memo activity')}</strong>
			{rail && <Button data-memo-year-toggle aria-expanded={annual} onClick={() => setAnnual(!annual)}>
				{annual ? tr('近期','Recent') : tr('全年','Year')}
				<Icon icon={annual ? 'chevron-up' : 'chevron-down'}/>
			</Button>}
			{expanded && <div>
				<Button disabled={year <= 1000} aria-label={tr('上一年','Previous year')} onClick={()=>switchYear(year - 1)}>
					<Icon icon="chevron-left"/>
				</Button>
				<Button aria-label={String(year)} tooltip={tr('返回所选年份','Return to selected year')} onClick={()=>switchYear()}>{year}</Button>
				<Button disabled={year >= 9999} aria-label={tr('下一年','Next year')} onClick={()=>switchYear(year + 1)}>
					<Icon icon="chevron-right"/>
				</Button>
			</div>}
		</header>
		{!data ? <RecentActivity items={items} day={day} goal={target} onSelect={onSelect} monday={monday}/> : <>
		<div data-memo-totals>
			<span>{tr('记录','Entries')}<strong>{data.total}</strong></span>
			<span>{tr('活跃天数','Active days')}<strong>{data.active}</strong></span>
			<span>{tr('最长连续','Longest streak')}<strong>{data.longest}</strong></span>
			<span>{tr('达标天数','Goal days')}<strong>{data.achieved}</strong></span>
		</div>
		{rail && detail && <Button data-memo-back-months onClick={() => setMonth(undefined)}>
			<Icon icon="chevron-left"/>{labels[month!]} · {tr('选择月份','Choose month')}
		</Button>}
		{(!rail || !detail) && <div data-memo-months>
			{data.months.map(({sum, days, weekday}, index) =>
				<Button key={index} data-memo-month={index + 1} aria-expanded={month === index}
					onClick={()=>setMonth(month === index ? undefined : index)}>
					<span>{labels[index]}<b>{sum}</b></span>
					<span data-memo-cells aria-hidden="true">
						{days.map(({date,count,day,level}) => <Tooltip key={date} text={date + ' · ' + count}><i data-memo-level={level}
							style={day === 1 ? {gridColumnStart:lead(weekday)} : undefined}/></Tooltip>)}
					</span>
				</Button>)}
		</div>}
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
		</>}
	</section>;
}
