import { Button, TextInput } from './Controls';
import { usePickerPortal, usePickerDismiss } from './usePickerPortal';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useImperativeHandle, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { endpoint, ordinal, parseClock, pickDate, replaceDate, timed, type Selection } from './taskDateRange';
import { isMobileWorkspace } from '../utils/platform';
import { TimeWheel } from './TimeWheel';
import { DateTimePickerClasses } from '../../utils/bem';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { i18n } from '../../i18n/i18n';
import { Icon } from './Icon';

export interface DateTimePickerProps {
	/** 当前值（null = 未设置） */
	value: Date | null;
	openRef?: Ref<() => void>;
	onDismiss?: () => void;
	inputId?: string;
	fieldLabel?: string;
	dayTrigger?: { label: string; text: string; className?: string; navigation?: boolean };
	selection: Selection;
	onChange: (draft: Selection) => void;
	/** 未设置时的占位文本 */
	placeholder?: string;
}

const WEEKDAY_OFFSET = 6; // 周一为每周第一天：getDay() 周日(0) → 列 6

function isSameDay(a: Date | null, b: Date): boolean {
	return !!a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function startOfDay(d: Date): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** 以周一为首日，构建覆盖显示月份的 6×7 日期网格 */
function buildMonthGrid(year: number, month: number): Date[] {
	const first = new Date(year, month - 1, 1);
	const offset = (first.getDay() + WEEKDAY_OFFSET) % 7;
	const start = new Date(year, month - 1, 1 - offset);
	return Array.from({ length: 42 }, (_, i) =>
		new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
	);
}

/** 容错日期文本解析：2026-09-03 / 2026/9/3 / 2026.9.3、当年 9-3、自然词 今天/明天/后天 */
function parseDateText(text: string, now: Date): Date | null {
	const t = text.trim();
	if (!t) return null;
	if (t === i18n.t('modals.dateTimePicker.relToday')) return startOfDay(now);
	if (t === i18n.t('modals.dateTimePicker.relTomorrow')) return startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
	if (t === i18n.t('modals.dateTimePicker.relDayAfterTomorrow')) return startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2));
	let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
	if (m) {
		const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
		return isNaN(d.getTime()) ? null : startOfDay(d);
	}
	m = /^(\d{1,2})[-/.](\d{1,2})$/.exec(t);
	if (m) {
		const d = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]));
		return isNaN(d.getTime()) || d.getMonth() !== Number(m[1]) - 1 ? null : startOfDay(d);
	}
	return null;
}

/** 相对日期标签：今天/明天/后天，其余返回 null */
function relativeLabel(d: Date, now: Date): string | null {
	const days = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86400000);
	if (days === 0) return i18n.t('modals.dateTimePicker.relToday');
	if (days === 1) return i18n.t('modals.dateTimePicker.relTomorrow');
	if (days === 2) return i18n.t('modals.dateTimePicker.relDayAfterTomorrow');
	return null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function DateTimePicker({ selection, value, onChange, placeholder, openRef, inputId, fieldLabel, onDismiss, dayTrigger }: DateTimePickerProps): JSX.Element {
	const rootRef = useRef<HTMLDivElement | null>(null);
	const popoverRef = useRef<HTMLDivElement | null>(null);
	const containerEl = usePickerPortal(rootRef);
	const [open, setOpen] = useState(false);
	const close = () => {
		setOpen(false);
		rootRef.current?.querySelector<HTMLElement>('button[aria-haspopup=dialog],input')?.focus({preventScroll:true});
	};
	const dismiss = () => { close(); onDismiss?.(); };
	const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
	const [viewMonth, setViewMonth] = useState(() => new Date().getMonth() + 1);
	const [inputText, setInputText] = useState<string | null>(null);
	const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

	const now = useMemo(() => new Date(), []);

	usePickerDismiss(open, containerEl, rootRef, popoverRef, dismiss, setOpen);

	// 面板定位（portal 到 body 后用 fixed 坐标）：下方空间不足翻转到上方，
	// 右侧溢出改为右对齐；弹窗/页面滚动与窗口缩放时跟随重算
	const updatePos = useCallback(() => {
		const trigger = rootRef.current?.getBoundingClientRect();
		const panel = popoverRef.current;
		if (!trigger || !panel) return;
		const pw = panel.offsetWidth;
		const ph = panel.offsetHeight;
		let top = trigger.bottom + 4;
		if (top + ph > window.innerHeight - 8 && trigger.top - ph > 8) top = trigger.top - ph - 4;
		let left = trigger.left;
		if (left + pw > window.innerWidth - 8) left = trigger.right - pw;
		setPos({ top: Math.max(8, Math.min(top, window.innerHeight - ph - 8)), left: Math.max(8, left) });
	}, []);

	useLayoutEffect(() => {
		if (!open) return;
		updatePos();
	}, [open, viewMonth, viewYear, updatePos]);

	useEffect(() => {
		if (!open) return;
		// capture 捕获弹窗内部滚动容器的滚动事件
		window.addEventListener('scroll', updatePos, true);
		window.addEventListener('resize', updatePos);
		return () => {
			window.removeEventListener('scroll', updatePos, true);
			window.removeEventListener('resize', updatePos);
		};
	}, [open, updatePos]);

	const [draft, setDraft] = useState(selection);
	const [hover, setHover] = useState<Date | null>(null);
	const [clock, setClock] = useState<string | null>(null);
	const { field, dates } = draft;
	const current = dates[field];
	const shared = endpoint(field) || field === 'scheduledDate';
	const preview = hover && endpoint(field) && draft.phase !== 'first' ? pickDate(draft, hover) : draft;
	const { startDate: start, dueDate: due } = preview.dates;
	const invalid = clock !== null && parseClock(clock) === null;
	const reversed = dates.startDate && dates.dueDate && (timed(draft, 'startDate') && timed(draft, 'dueDate')
		? dates.startDate > dates.dueDate : ordinal(dates.startDate) > ordinal(dates.dueDate));
	const goTo = (date: Date) => {
		setViewYear(date.getFullYear());
		setViewMonth(date.getMonth() + 1);
	};
	const show = (next: Selection) => {
		setHover(null);
		setClock(null);
		setDraft(next);
	};
	const selectDay = (date: Date) => {
		if (invalid) return;
		if (dayTrigger) {
			onChange(replaceDate(draft, startOfDay(date), false));
			close();
			return;
		}
		show(pickDate(draft, date));
		goTo(date);
	};
	const atTime = (minutes: number) => {
		const d = new Date(current ?? new Date());
		d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
		return replaceDate(draft, d, true);
	};
	const openPanel = () => {
		show(selection);
		goTo(value ?? new Date());
		setOpen(true);
	};
	useImperativeHandle(openRef, () => openPanel);
	const confirm = () => {
		if (invalid || reversed) return;
		onChange(draft);
		close();
	};
	const applyDateText = () => {
		if (inputText === null) return;
		const parsed = parseDateText(inputText, new Date());
		if (parsed) {
			const next = pickDate(selection, parsed);
			onChange(next);
			show(next);
			goTo(parsed);
		}
		setInputText(null);
	};
	const dateLabel = (s: Selection, key: string, short = false) => {
		const date = s.dates[key];
		if (!date) return short ? '—' : '';
		const label = short ? formatDate(date, 'MM/dd') : relativeLabel(date, now) ?? formatDate(date, 'yyyy-MM-dd');
		return timed(s, key) ? label + ' ' + formatDate(date, 'HH:mm') : label;
	};
	const mobile = isMobileWorkspace();
	const displayDate = dateLabel(selection, selection.field);
	const initialTime = () => {
		const now = new Date();
		return mobile && (!current || isSameDay(current, now)) ? Math.min(1435,Math.ceil((now.getHours()*60+now.getMinutes())/5)*5) : 540;
	};
	const controls = DateTimePickerClasses.elements;
	const pickerTitle = <strong>{dayTrigger?.label ?? i18n.t('modals.dateTimePicker.title')}</strong>;
	const quick = [i18n.t('modals.dateTimePicker.relToday'), i18n.t('modals.dateTimePicker.relTomorrow'),
		i18n.t('modals.dateTimePicker.relDayAfterTomorrow'), '+7'];
	const tabs = [
		['startDate', i18n.t('modals.dateTimePicker.start')],
		['dueDate', i18n.t('modals.dateTimePicker.due')],
		['scheduledDate', i18n.t('modals.dateTimePicker.plan')],
	] as const;
	const days = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
	const today = useMemo(() => new Date(), []);
	const weekdayNames = i18n.t('sidebar.dailyTimeline.weekdays') as unknown as string[];
	// 周一为首日：i18n 数组为周日索引，取一~六 + 周日；去掉"周"前缀只留汉字
	const weekdays = useMemo(
		() => [1, 2, 3, 4, 5, 6, 0].map(i => weekdayNames[i].replace(/^周/, '')),
		[weekdayNames]
	);
	const monthLabel = i18n.t('modals.dateTimePicker.monthFormat', { year: viewYear, month: viewMonth });
	return (
		<div className={dayTrigger ? dayTrigger.className : DateTimePickerClasses.block} ref={rootRef}
			data-title-action={dayTrigger?.navigation ? 'date' : undefined}>
			{dayTrigger ? <Button type="button" data-day-trigger aria-label={[dayTrigger.label, value && dayTrigger.text].filter(Boolean).join(' ')}
				aria-haspopup="dialog" aria-expanded={open} value={value ? formatDate(value,'yyyy-MM-dd') : ''}
				onClick={openPanel}>{dayTrigger.text}</Button> : (
			<div className={DateTimePickerClasses.elements.trigger}>
				{mobile ? <Button type="button" id={inputId} className={DateTimePickerClasses.elements.input}
					aria-label={[fieldLabel, displayDate].filter(Boolean).join(' ')}
					aria-haspopup="dialog" aria-expanded={open} data-empty={!value || undefined}
					onClick={openPanel}>
					<span>{displayDate || i18n.t('mobile.dates')}</span>
					{!value && <Icon icon="calendar"/>}
				</Button> : <TextInput
						className={DateTimePickerClasses.elements.input}
						id={inputId}
						aria-haspopup="dialog" aria-expanded={open}
						type="text"
						value={inputText ?? displayDate}
						placeholder={placeholder ?? ''}
						spellCheck={false}
						onChange={(e) => setInputText(e.target.value)}
						onClick={() => { if (!open) openPanel(); }}
						onBlur={() => applyDateText()}
						onKeyDown={(e) => {
							if (e.key === 'Enter') {
								applyDateText();
								(e.target as HTMLInputElement).blur();
							}
						}}
					/>}
				{value ? (
					<Button
						intent="icon" className={DateTimePickerClasses.elements.triggerClear}
						aria-label={[i18n.t('common.clear'), fieldLabel].filter(Boolean).join(' ')}
						onClick={(e) => {
							e.stopPropagation();
							onChange(replaceDate(selection, null, false));
							setOpen(false);
						}}
					>
						<Icon icon="x" />
					</Button>
				) : null}
				{!mobile && <Button
						className={[DateTimePickerClasses.elements.triggerIcon, open ? 'is-open' : ''].join(' ')}
						aria-expanded={open}
						aria-label={i18n.t('modals.dateTimePicker.title')}
						tabIndex={-1}
						onClick={() => open ? setOpen(false) : openPanel()}
					>
						<Icon icon="calendar" />
					</Button>}
			</div>)}

			{open && mobile && createPortal(<div data-date-mask onClick={dismiss}/>,containerEl)}
			{open ? createPortal(
				<div
					className={DateTimePickerClasses.elements.popover} data-mobile={mobile}
					data-gc-date-popup role="dialog" aria-label={dayTrigger?.label ?? i18n.t('modals.dateTimePicker.title')} data-day-only={!!dayTrigger || undefined}
					ref={popoverRef}
					style={{
						position: 'fixed',
						/* Mobile sheet mode is anchored by CSS (inset:0 0 auto); inline top/left would win and force !important. */
						...(mobile ? {} : { top: pos?.top ?? -9999, left: pos?.left ?? -9999 }),
						visibility: pos ? 'visible' : 'hidden',
						zIndex: mobile ? 1101 : 1000,
					}}
				>
					<div className={controls.footer}>
						{mobile && pickerTitle}
						<Button intent="cancel" className={controls.nowButton} onClick={dismiss}>{i18n.t('common.cancel')}</Button>
						{!mobile && pickerTitle}
						{!dayTrigger && <Button intent="primary" className={controls.okButton} disabled={!!reversed || invalid} onClick={confirm}>{i18n.t('modals.dateTimePicker.ok')}</Button>}
					</div>
					{shared && <div className={controls.tabs}>
						{tabs.map(([key, label]) => <Button key={key} aria-pressed={field === key} disabled={invalid}
							onClick={() => {
								show({ ...draft, field: key, phase: 'first' });
								goTo(dates[key] ?? current ?? today);
							}}>
							{label}<small>{dateLabel(draft, key, true)}</small>
						</Button>)}
					</div>}
					<div className={controls.shortcuts}>
						{quick.map((name, i) => {
							const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + [0,1,2,7][i]);
							return <Button key={name} onClick={() => selectDay(date)}
								onPointerMove={e => { if (e.pointerType === 'mouse') setHover(date); }}
								onPointerLeave={() => setHover(null)}>{name}</Button>;
						})}
					</div>
					<div className={DateTimePickerClasses.elements.body}>
						{/* 左侧：日历 */}
						<div className={DateTimePickerClasses.elements.calendar}>
							<div className={DateTimePickerClasses.elements.header}>
								<Button className={DateTimePickerClasses.elements.navButton} aria-label={i18n.t('mobile.previousYear')} tabIndex={mobile ? 0 : -1}
									onClick={() => setViewYear(viewYear - 1)}>
									<Icon icon="chevrons-left" />
								</Button>
								<Button className={DateTimePickerClasses.elements.navButton} aria-label={i18n.t('mobile.previousMonth')} tabIndex={mobile ? 0 : -1}
									onClick={() => { if (viewMonth === 1) { setViewYear(viewYear - 1); setViewMonth(12); } else setViewMonth(viewMonth - 1); }}>
									<Icon icon="chevron-left" />
								</Button>
								<span className={DateTimePickerClasses.elements.monthLabel}>{monthLabel}</span>
								<Button className={DateTimePickerClasses.elements.navButton} aria-label={i18n.t('mobile.nextMonth')} tabIndex={mobile ? 0 : -1}
									onClick={() => { if (viewMonth === 12) { setViewYear(viewYear + 1); setViewMonth(1); } else setViewMonth(viewMonth + 1); }}>
									<Icon icon="chevron-right" />
								</Button>
								<Button className={DateTimePickerClasses.elements.navButton} aria-label={i18n.t('mobile.nextYear')} tabIndex={mobile ? 0 : -1}
									onClick={() => setViewYear(viewYear + 1)}>
									<Icon icon="chevrons-right" />
								</Button>
							</div>

							<div className={DateTimePickerClasses.elements.weekdays}>
								{weekdays.map((name, i) => (
									<span key={i} className={DateTimePickerClasses.elements.weekday}>{name}</span>
								))}
							</div>

							<div className={DateTimePickerClasses.elements.dayGrid}>
								{days.map((day) => {
									const otherMonth = day.getMonth() + 1 !== viewMonth;
									const classes = [
										DateTimePickerClasses.elements.dayCell,
										...(otherMonth ? [DateTimePickerClasses.modifiers.dayOtherMonth] : []),
										...(isSameDay(day, today) ? [DateTimePickerClasses.modifiers.dayToday] : []),
										...((endpoint(field) ? isSameDay(start, day) || isSameDay(due, day) : isSameDay(current, day)) ? [DateTimePickerClasses.modifiers.daySelected] : []),
									].filter(Boolean).join(' ');
									return (
										<Button
											key={day.getTime()}
											className={classes}
											tabIndex={mobile ? 0 : -1}
											aria-label={formatDate(day, 'yyyy-MM-dd')}
											aria-pressed={isSameDay(current, day)}
											data-between={endpoint(field) && start && due && ordinal(start) < ordinal(day) && ordinal(day) < ordinal(due) || undefined}
											onPointerMove={e => { if (e.pointerType === 'mouse') setHover(day); }}
											onPointerLeave={() => setHover(null)}
											onClick={() => selectDay(day)}
										>
											{day.getDate()}
										</Button>
									);
								})}
							</div>
							<div className={controls.shortcuts}>
								<small>{current ? formatDate(current, 'yyyy-MM-dd') : '—'}</small>
								{!dayTrigger && <Button onClick={() => show({ ...replaceDate(draft, null, false), phase: 'first' })}>{i18n.t('modals.dateTimePicker.clearDate')}</Button>}
							</div>
						</div>
						{!dayTrigger && <div className={controls.dial}>
							<TextInput readOnly={mobile} aria-label={i18n.t('modals.dateTimePicker.timePlaceholder')} inputMode="numeric"
								placeholder={i18n.t('modals.dateTimePicker.allDay')} aria-invalid={invalid}
								value={clock ?? (current && timed(draft) ? formatDate(current, 'HH:mm') : '')}
								onFocus={e => e.currentTarget.select()}
								onChange={e => {
									const text = e.target.value;
									setClock(text);
									const mins = parseClock(text);
									if (mins !== null) setDraft(atTime(mins));
								}}
								onKeyDown={e => { if (e.key === 'Enter' && !invalid) setClock(null); }}
								onBlur={() => { if (!invalid) setClock(null); }} />
							{mobile && current && timed(draft) && <div className={controls.quickTimes}>
								{[9,12,14,18].map(h=><Button key={h} onClick={()=>show(atTime(h*60))}>{pad2(h)}:00</Button>)}
							</div>}
							{current && timed(draft) ? <div key={field} className={controls.timePanel}>
								<TimeWheel unit="h" value={current.getHours()} onPick={h => show(atTime(h * 60 + current.getMinutes()))} />
								<TimeWheel unit="m" value={current.getMinutes()} onPick={m => show(atTime(current.getHours() * 60 + m))} />
							</div> : mobile ? null : <div className={controls.quickTimes}>
								{[9,12,14,18,20].map(h => <Button key={h} onClick={() => show(atTime(h * 60))}>{pad2(h)}:00</Button>)}
								<Button onClick={() => show(atTime(540))}>{i18n.t('modals.dateTimePicker.custom')}</Button>
							</div>}
							<Button onClick={() => show(current && timed(draft) ? replaceDate(draft, startOfDay(current), false) : atTime(initialTime()))}>
								{timed(draft) ? i18n.t('modals.dateTimePicker.clearTime') : i18n.t('modals.dateTimePicker.addTime')}
							</Button>
						</div>}
					</div>
					{!dayTrigger && <><div role="status">
						{invalid ? i18n.t('modals.dateTimePicker.invalid') : reversed ? i18n.t('modals.editTask.errorStartDueOrder')
							: endpoint(field) && (start && due && ordinal(start) <= ordinal(due)
								? i18n.t('modals.dateTimePicker.range', { start: formatDate(start, 'MM/dd'), end: formatDate(due, 'MM/dd'), count: ordinal(due) - ordinal(start) + 1 })
								: i18n.t('modals.dateTimePicker.hint'))}
					</div>
					<div className={controls.shortcuts}>
						<Button onClick={() => show(replaceDate(draft, new Date(), true))}>{i18n.t('modals.dateTimePicker.now')}</Button>
						{endpoint(field) && dates.startDate && timed(draft, 'startDate') && <>
							<Button aria-pressed={draft.locked} onClick={() => setDraft({ ...draft, locked: !draft.locked })}>{i18n.t('modals.dateTimePicker.lock')}</Button>
							{[30,60,90].map(n => <Button key={n} onClick={() => {
								const end = new Date(+dates.startDate! + n * 60000);
								show(replaceDate({ ...draft, field: 'dueDate', phase: 'adjust' }, end, true));
								goTo(end);
							}}>+{n}m</Button>)}
						</>}
					</div></>}
				</div>,
				containerEl
			) : null}
		</div>
	);
}


export function DayPicker({ value, label, navigation, className, onPick }: {
	value: Date | null;
	label: string;
	navigation?: boolean;
	className?: string;
	onPick: (date: Date) => void;
}) {
	return <DateTimePicker value={value} dayTrigger={{
		label, navigation, className, text: value ? formatDate(value, navigation ? 'yyyy-MM' : 'yyyy-MM-dd') : label,
	}} selection={{field:'day', dates:{day:value}, precision:{day:'day'}, phase:'first', implicit:false, locked:false}}
		onChange={next => { if (next.dates.day) onPick(next.dates.day); }}/>;
}
