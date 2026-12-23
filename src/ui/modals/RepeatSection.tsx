import { DayPicker } from '../components/DateTimePicker';
import { MobileChoice } from '../mobile/MobileChoice';
import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { isMobileWorkspace } from '../utils/platform';
import { parseRepeatRule, getNextOccurrence, withinLimit } from '../../tasks/recurrenceCalculator';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { i18n } from '../../i18n/i18n';
import { EditTaskModalClasses } from '../../utils/bem';
import { Icon } from '../components/Icon';
import { buildRepeatRule, parseRepeatToConfig, validateRepeatRule, type RepeatConfig } from '../../utils/repeatRules';

export interface RepeatSectionProps {
	/** 当前 repeat 规则（null 表示无周期） */
	value: string | null;
	/** 规则变化回调 */
	onChange: (rule: string | null, invalid: boolean) => void;
	base?: Date | null;
	/** i18n 前缀：创建表单或编辑表单（weekdays/placeholder 等 key 不同） */
	prefix: 'createTask' | 'editTask';
}

interface RepeatUiState {
	freq: '' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';
	interval: number;
	days: number[];
	monthDay: string;
	whenDone: boolean;
	manualRule: string;
}

/** 从 repeat 规则初始化 UI 状态 */
function initUiState(rule: string | null): RepeatUiState {
	if (!rule) {
		return { freq: '', interval: 1, days: [], monthDay: '', whenDone: false, manualRule: '' };
	}
	const config = parseRepeatToConfig(rule);
	if (!config) {
		return {
			freq: 'custom',
			interval: 1,
			days: [],
			monthDay: '',
			whenDone: rule.toLowerCase().includes('when done'),
			manualRule: rule,
		};
	}
	const isStandardRule = buildRepeatRule(config).toLowerCase() === rule.trim().toLowerCase();
	if (isStandardRule) {
		return {
			freq: config.frequency,
			interval: config.interval,
			days: config.days ?? [],
			monthDay: typeof config.monthDay === 'number' ? String(config.monthDay) : (config.monthDay === 'last' ? 'last' : ''),
			whenDone: config.whenDone,
			manualRule: rule,
		};
	}
	return {
		freq: 'custom',
		interval: config.interval,
		days: config.days ?? [],
		monthDay: typeof config.monthDay === 'number' ? String(config.monthDay) : (config.monthDay === 'last' ? 'last' : ''),
		whenDone: config.whenDone,
		manualRule: rule,
	};
}

/** 从 UI 状态计算规则字符串，返回 { rule, error } */
function computeRule(ui: RepeatUiState, prefix: 'createTask' | 'editTask'): { rule: string | null; error: string | null } {
	if (!ui.freq) return { rule: null, error: null };

	if (ui.freq === 'custom') {
		const manualRule = ui.manualRule.trim();
		if (!manualRule) return { rule: null, error: null };
		if (!validateRepeatRule(manualRule)) {
			return { rule: null, error: i18n.t(`modals.${prefix}.repeat.validationError`) };
		}
		return { rule: manualRule, error: null };
	}

	let monthDayValue: number | string | undefined;
	if (ui.freq === 'monthly' && ui.monthDay) {
		if (ui.monthDay === 'last') {
			monthDayValue = 'last';
		} else {
			const dayNum = parseInt(ui.monthDay);
			if (!isNaN(dayNum) && dayNum >= 1 && dayNum <= 31) {
				monthDayValue = dayNum;
			}
		}
	}

	const config: RepeatConfig = {
		frequency: ui.freq,
		interval: ui.interval,
		days: ui.days.length > 0 ? ui.days : undefined,
		monthDay: monthDayValue,
		whenDone: ui.whenDone,
	};

	return { rule: buildRepeatRule(config), error: null };
}

/**
 * 周期设置板块（React）
 *
 * 折叠式 UI：频率选择 + 间隔 + 星期/月日 + when done + 预览 + 规则说明 + 错误提示
 */
export function RepeatSection({ value, onChange, prefix, base }: RepeatSectionProps): JSX.Element {
	const mobile = isMobileWorkspace();
	const [expanded, setExpanded] = useState(true);
	const initial = useMemo(() => value ? parseRepeatRule(value)?.limit : undefined, [value]);
	const [ui, setUi] = useState<RepeatUiState>(() => initUiState(initial?.base ?? value));
	const [end, setEnd] = useState(initial?.total ? 'count' : initial?.until ? 'until' : 'never');
	const [until, setUntil] = useState(initial?.until ?? '');
	const [total, setTotal] = useState(String(initial?.total ?? 10));
	const current = initial?.current ?? 1;

	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;

	const { rule: pattern, error } = useMemo(() => computeRule(ui, prefix), [ui, prefix]);
	const suffix = end === 'until' ? ' until ' + until : end === 'count' ? ` for ${total} times (${current}/${total})` : '';
	const rule = pattern ? pattern + suffix : null;
	const parsed = rule ? parseRepeatRule(rule) : null;
	const invalid = !!error || (!!ui.freq && (!parsed || parsed.interval < 1 || !Number.isSafeInteger(parsed.interval)));
	const preview: string[] = [];
	if (parsed && !invalid && (parsed.whenDone || base)) {
		let date = parsed.whenDone ? new Date() : base!;
		for (let i = 1; i <= 3; i++) {
			const next = getNextOccurrence(parsed, date);
			if (!(next > date) || !withinLimit(parsed, next, i)) break;
			preview.push(formatDate(next, 'yyyy-MM-dd'));
			date = next;
		}
	}
	useEffect(() => {
		onChangeRef.current(rule, invalid);
	}, [rule, invalid]);

	const freqLabels: Record<string, string> = {
		daily: i18n.t(`modals.${prefix}.repeat.frequencies.daily`),
		weekly: i18n.t(`modals.${prefix}.repeat.frequencies.weekly`),
		monthly: i18n.t(`modals.${prefix}.repeat.frequencies.monthly`),
		yearly: i18n.t(`modals.${prefix}.repeat.frequencies.yearly`),
		custom: i18n.t(`modals.${prefix}.repeat.frequencies.custom`),
	};

	const freqOptions = [
		{ value: '', label: i18n.t('common.recurrence.none') },
		{ value: 'daily', label: i18n.t('common.recurrence.day') },
		{ value: 'weekly', label: i18n.t('common.recurrence.week') },
		{ value: 'monthly', label: i18n.t('common.recurrence.month') },
		{ value: 'yearly', label: i18n.t('common.recurrence.year') },
		{ value: 'custom', label: i18n.t('common.recurrence.custom') },
	];

	const dayNames = i18n.t(`modals.${prefix}.repeat.weekdays`) as unknown as string[];

	const summary = ui.freq
		? ui.interval > 1
			? i18n.t(`modals.${prefix}.repeat.intervalTemplate`, { interval: String(ui.interval), label: freqLabels[ui.freq] })
			: freqLabels[ui.freq]
		: i18n.t('common.recurrence.none');

	const selectFreq = (freq: RepeatUiState['freq']) => {
		setUi((prev) => ({
			...prev,
			freq,
			days: [],
			monthDay: '',
			manualRule: freq === 'custom' ? (prev.interval === 1 ? 'every week' : `every ${prev.interval} weeks`) + (prev.whenDone ? ' when done' : '') : '',
		}));
	};

	const clearAll = () => {
		setEnd('never');
		setUi({ freq: '', interval: 1, days: [], monthDay: '', whenDone: false, manualRule: '' });
	};

	return (
		<div className={EditTaskModalClasses.elements.repeatSection}>
			{/* 可点击的折叠标题行 */}
			<div
				className="gc-u-flex-between gc-u-pointer gc-u-p-sm"
				style={{ marginBottom: expanded ? '12px' : '0' }}
			>
				<button type="button" data-repeat-toggle aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
					className="gc-u-flex-center gc-u-gap-sm">
					<span className="gc-u-transition" style={{ transform: expanded ? 'rotate(90deg)' : undefined }}>
						<Icon icon="chevron-right" />
					</span>
					<span className={EditTaskModalClasses.elements.sectionLabel} style={{ marginBottom: '0' }}>
						{i18n.t('modals.editTask.recurrenceLabel')}
					</span>
					<span className="gc-u-text-sm gc-u-text-muted">{summary}</span>
				</button>
				<button
					className={[EditTaskModalClasses.elements.repeatClearBtn, 'gc-u-p-xs', 'gc-u-text-sm', 'gc-u-text-muted'].join(' ')}
					style={{ display: ui.freq ? undefined : 'none' }}
					onClick={clearAll}
				>
					{i18n.t('common.clear')}
				</button>
			</div>

			{expanded ? (
				<div className={EditTaskModalClasses.elements.repeatGrid}>
					{mobile && <div data-presets>
						{freqOptions.slice(0,5).map(option=><button key={option.value} aria-pressed={ui.freq===option.value}
							onClick={()=>selectFreq(option.value as RepeatUiState['freq'])}>{option.label}</button>)}
						<button onClick={()=>setUi({...ui,freq:'weekly',interval:1,days:[1,2,3,4,5]})}>{dayNames[1]} – {dayNames[5]}</button>
					</div>}
					<div className={`${EditTaskModalClasses.elements.repeatRow} gc-u-flex-center gc-u-flex-wrap`} style={{ gap: '8px', marginBottom: '12px' }}>
						<span>{i18n.t('common.recurrence.every')}</span>
						{mobile&&<button disabled={ui.interval<=1} onClick={()=>setUi({...ui,interval:ui.interval-1})}><Icon icon="minus" aria-label="−"/></button>}
						<input
							type="number"
							min="1"
							className={EditTaskModalClasses.elements.repeatIntervalInput}
							style={{ width: '60px', padding: '4px 8px' }}
							value={String(ui.interval)}
							onChange={(e) => setUi({ ...ui, interval: parseInt(e.target.value) || 1 })}
						/>
						{mobile&&<button onClick={()=>setUi({...ui,interval:ui.interval+1})}><Icon icon="plus" aria-label="+"/></button>}
						{mobile ? <MobileChoice kind="frequency" label={i18n.t('common.recurrence.every')}
							value={ui.freq} options={freqOptions} onSelect={v => selectFreq(v as RepeatUiState['freq'])}/> : <select
							className={EditTaskModalClasses.elements.repeatFreqSelect}
							style={{ padding: '4px 8px' }}
							value={ui.freq}
							onChange={(e) => selectFreq(e.target.value as RepeatUiState['freq'])}
						>
							{freqOptions.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</select>}

						{/* 自定义规则输入 */}
						{ui.freq === 'custom' ? (
							<input
								type="text"
								className={EditTaskModalClasses.elements.repeatManualInput}
								style={{ flex: '1', minWidth: '200px', padding: '4px 8px' }}
								placeholder={i18n.t(`modals.${prefix}.repeat.customPlaceholder`)}
								value={ui.manualRule}
								onChange={(e) => setUi({ ...ui, manualRule: e.target.value })}
							/>
						) : null}

						{/* 每周模式：星期选择 */}
						{ui.freq === 'weekly' ? (
							<span className={`${EditTaskModalClasses.elements.repeatDaysContainer} gc-u-items-center gc-u-gap-xs`} style={mobile ? undefined : { display: 'flex' }}>
								{!mobile && <span>{'  '}</span>}
								{dayNames.map((dayName, idx) => {
									const active = ui.days.includes(idx);
									return (
										<button
											key={idx}
											aria-pressed={active}
											type="button"
											className={[EditTaskModalClasses.elements.repeatDayCheckbox, 'gc-u-pointer', 'gc-u-text-sm'].join(' ')}
											style={mobile ? undefined : {
												padding: '4px 6px',
												minWidth: '28px',
												border: '1px solid var(--background-modifier-border)',
												borderRadius: '4px',
												backgroundColor: active ? 'var(--interactive-accent)' : 'var(--background-secondary)',
												color: active ? 'var(--text-on-accent)' : 'var(--text-normal)',
												borderColor: active ? 'var(--interactive-accent)' : 'var(--background-modifier-border)',
											}}
											onClick={() => {
												const next = active ? ui.days.filter(d => d !== idx) : [...ui.days, idx];
												setUi({ ...ui, days: next });
											}}
										>
											{dayName}
										</button>
									);
								})}
							</span>
						) : null}

						{/* 每月模式：日期选择 */}
						{ui.freq === 'monthly' ? (
							<span className={`${EditTaskModalClasses.elements.repeatMonthContainer} gc-u-items-center gc-u-gap-xs`} style={{ display: 'flex' }}>
								{!mobile && <span>{'  '}</span>}
								<input
									type="number"
									min="1"
									max="31"
									className={EditTaskModalClasses.elements.repeatMonthSelect}
									style={{ width: '60px', padding: '4px 6px', fontSize: 'var(--font-ui-small)' }}
									placeholder={i18n.t(`modals.${prefix}.repeat.monthlyDayPlaceholder`)}
									value={ui.monthDay === 'last' ? '' : ui.monthDay}
									onChange={(e) => setUi({ ...ui, monthDay: e.target.value })}
								/>
							</span>
						) : null}
					</div>

					{/* 重复方式选择 */}
					<div
						className={`${EditTaskModalClasses.elements.repeatWhenDoneContainer} gc-u-flex-center gc-u-gap-sm`}
						style={{ marginBottom: '12px', fontSize: 'var(--font-ui-small)', color: 'var(--text-muted)' }}
					>
						<span>{i18n.t('modals.createTask.repeat.modeLabel')}</span>
						{mobile ? <MobileChoice kind="anchor" label={i18n.t('modals.createTask.repeat.modeLabel')}
							value={ui.whenDone ? 'done' : 'fixed'} options={[
								{value:'fixed',label:i18n.t('modals.createTask.repeat.fixedDate'),icon:'calendar'},
								{value:'done',label:i18n.t('modals.createTask.repeat.whenDone'),icon:'check-circle'},
							]} onSelect={v => setUi({...ui,whenDone:v==='done'})}/> : <><input
							type="radio"
							className={EditTaskModalClasses.elements.repeatWhenDoneToggle}
							name="repeat-type"
							id="repeat-fixed"
							checked={!ui.whenDone}
							onChange={() => setUi({ ...ui, whenDone: false })}
						/>
						<label htmlFor="repeat-fixed" style={{ fontSize: 'var(--font-ui-small)' }}>
							{i18n.t('modals.createTask.repeat.fixedDate')}
						</label>
						<input
							type="radio"
							className={EditTaskModalClasses.elements.repeatWhenDoneToggle}
							name="repeat-type"
							id="repeat-when-done"
							checked={ui.whenDone}
							onChange={() => setUi({ ...ui, whenDone: true })}
						/>
						<label
							htmlFor="repeat-when-done"
							style={{ fontSize: 'var(--font-ui-small)' }}
							title={i18n.t('modals.createTask.repeat.whenDoneTooltip')}
						>
							{i18n.t('modals.createTask.repeat.whenDone')}
						</label></>}
					</div>

					{/* 预览摘要 */}
					<div
						className={`${EditTaskModalClasses.elements.repeatPreview} gc-u-flex-center`}
						style={{
							padding: '8px 12px',
							backgroundColor: 'var(--background-modifier-hover)',
							borderRadius: '4px',
							fontSize: 'var(--font-ui-small)',
							color: 'var(--text-muted)',
							marginBottom: '12px',
							minHeight: '36px',
						}}
					>
						<span className={EditTaskModalClasses.elements.repeatPreviewText}>{rule ?? i18n.t('common.recurrence.none')}</span>
					</div>

					{/* 规则说明 */}
					{mobile ? <details>
						<summary>{i18n.t('modals.createTask.repeat.rulesHintTitle')}</summary>
						<div style={{whiteSpace:'pre-line'}}>{i18n.t('modals.createTask.repeat.rulesHintList')}</div>
					</details> : <div
						className={EditTaskModalClasses.elements.repeatRulesHint}
						style={{
							marginTop: '8px',
							padding: '8px',
							backgroundColor: 'var(--background-modifier-hover)',
							borderRadius: '4px',
							fontSize: 'var(--font-ui-smaller)',
						}}
					>
						<div
							className={`${EditTaskModalClasses.elements.repeatRulesHintTitle} gc-u-font-medium`}
							style={{ marginBottom: '4px' }}
						>
							{i18n.t('modals.createTask.repeat.rulesHintTitle')}
						</div>
						<div className={`${EditTaskModalClasses.elements.repeatRulesHintList} gc-u-text-muted`} style={{ whiteSpace: 'pre-line' }}>
							{i18n.t('modals.createTask.repeat.rulesHintList')}
						</div>
					</div>}

					{ui.freq && <div className={EditTaskModalClasses.elements.limit}>
						{mobile ? <MobileChoice kind="end" label={i18n.t('taskForm.end')} value={end} onSelect={setEnd} options={[
							{value:'never',label:i18n.t('taskForm.never'),icon:'infinity'},
							{value:'until',label:i18n.t('taskForm.until'),icon:'calendar'},
							{value:'count',label:i18n.t('taskForm.count'),icon:'hash'},
						]}/> : <select aria-label={i18n.t('taskForm.end')} value={end} onChange={e => setEnd(e.target.value)}>
							<option value="never">{i18n.t('taskForm.never')}</option>
							<option value="until">{i18n.t('taskForm.until')}</option>
							<option value="count">{i18n.t('taskForm.count')}</option>
						</select>}
						{end === 'until' && (mobile ? <div data-repeat-until>
							<DayPicker label={i18n.t('taskForm.until')} value={until ? new Date(until+'T00:00:00') : null}
								onPick={date=>setUntil(formatDate(date,'yyyy-MM-dd'))}/>
						</div> : <input type="date" value={until} onChange={e => setUntil(e.target.value)} />)}
						{end === 'count' && <label>{current} / <input type="number" min={current} value={total} onChange={e => setTotal(e.target.value)} /></label>}
						{mobile && !invalid ? <details><summary>{i18n.t('mobile.preview')}</summary>{preview.join(' · ') || i18n.t('taskForm.noNext')}</details>
							: <small role="status">{invalid ? i18n.t('taskForm.invalidRule') : preview.join(' · ') || i18n.t('taskForm.noNext')}</small>}
					</div>}
					{error ? (
						<div className={`${EditTaskModalClasses.elements.repeatErrorMsg} gc-u-text-sm`} style={{ color: 'var(--text-error)', marginTop: '4px' }}>
							{error}
						</div>
					) : null}
				</div>
			) : null}
		</div>
	);
}
