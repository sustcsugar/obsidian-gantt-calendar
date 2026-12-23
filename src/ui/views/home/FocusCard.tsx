import { Button, TextInput } from '../../components/Controls';
import { membership, type ProjectIndex } from '../../../projects/model';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { GCTask } from '../../../types';
import { label as projectText } from '../../../projects/model';
import type { Pomodoro, Mode } from '../../../tasks/pomodoro';
import { isVirtualTask } from '../../../tasks/virtualTaskGenerator';
import { taskKey } from '../../utils/taskKey';
import { Icon } from '../../components/Icon';
import { home, label } from './shared';

function Countdown({ clock }: { clock: Pomodoro }) {
	const { active, mode } = useSyncExternalStore(clock.subscribe, clock.snapshot);
	const [, tick] = useState(0);
	useEffect(() => {
		if (active?.until == null) return;
		const id = window.setInterval(() => tick(n => n + 1), 1000);
		return () => window.clearInterval(id);
	}, [active]);
	const seconds = Math.ceil(clock.remaining() / 1000);
	const pad = (n: number) => String(n).padStart(2, '0');
	const progress = 1 - seconds / (clock.minutes(mode) * 60);
	return <div className={home('clock')} role="timer" aria-label={label(mode)}>
		<svg viewBox="0 0 120 120" aria-hidden="true">
			<circle cx="60" cy="60" r="56" />
			<circle cx="60" cy="60" r="56" pathLength="1" strokeDasharray={String(progress) + ' 1'}/>
		</svg>
		<strong>{pad(Math.floor(seconds / 60))}:{pad(seconds % 60)}</strong>
	</div>;
}

export function FocusCard({ clock, today, tasks, scope='',projects }: { scope?:string; projects?:ProjectIndex; clock: Pomodoro; today: string; tasks: GCTask[] }) {
	const { active, mode, sessions:all } = useSyncExternalStore(clock.subscribe, clock.snapshot);
	const sessions=scope?all.filter(s=>(s.projectId??'none')===scope):all;
	const [selected,select]=useState<GCTask>();
	const [topic, setTopic] = useState('');
	const [suggest, setSuggest] = useState(false);
	const matches = useMemo(() => {
		const result: GCTask[] = [];
		if (!suggest || active || mode !== 'focus' || !topic.trim()) return result;
		const query = topic.trim().toLowerCase();
		for (const t of tasks) {
			if (!t.completed && !t.cancelled && !isVirtualTask(t) && t.description.toLowerCase().includes(query)) result.push(t);
			if (result.length === 4) break;
		}
		return result;
	}, [suggest, active, mode, tasks, topic]);
	const rounds = sessions.filter(s => s.day === today);
	const action = !active ? 'start' : active.until === null ? 'resume' : 'pause';
	return <section data-timer className={home('card')}>
		<header><h3><Icon icon="timer"/>{label('timer')}</h3>
			<small>{label('rounds', { count: rounds.length, minutes: rounds.reduce((n,s) => n+s.minutes, 0) })}</small>
		</header>
		<div className={home('segments')}>
			{(['focus','break','longBreak'] as Mode[]).map(value =>
				<Button key={value} data-mode-choice={value} disabled={!!active && mode !== value}
					aria-pressed={mode === value} onClick={() => clock.select(value)}>{label(value)}</Button>)}
		</div>
		<Countdown clock={clock}/>
		{!active&&<label data-clock-length>{projectText('duration')}
			<TextInput type="number" min="1" max="180" step="1" key={mode} defaultValue={clock.minutes(mode)}
				onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}
				onBlur={e=>{clock.configure(mode,e.target.valueAsNumber);e.target.value=String(clock.minutes(mode));}}/>
		</label>}
		{mode === 'focus' && <div className={home('topic')} onBlur={e => {
			if (!e.currentTarget.contains(e.relatedTarget)) setSuggest(false);
		}}>
			<TextInput aria-label={label('label')} placeholder={label('label')} value={active?.label ?? topic}
				disabled={!!active} maxLength={200} onChange={e => { select(undefined); setTopic(e.target.value); setSuggest(true); }}
				onKeyDown={e => { if (e.key === 'Escape') setSuggest(false); }}/>
			{matches.length > 0 && <div className={home('suggest')}>
				{matches.map(t => <Button key={taskKey(t)} onMouseDown={e => e.preventDefault()}
					onClick={() => { select(t); setTopic(t.description.slice(0,200)); setSuggest(false); }}>
					<span>{t.description}</span><small>{t.filePath}</small>
				</Button>)}
			</div>}
		</div>}
		<div className={home('actions')}>
			<Button className={home('primary')} data-clock-action={action} onClick={() => {
				if (action === 'start') {
					const id=selected&&projects?membership(selected,projects):scope;
					clock.start(mode === 'focus' ? topic : '',projects?.byId.get(id)?.id);
				}
				else if (action === 'resume') clock.resume();
				else clock.pause();
			}}><Icon icon={action === 'pause' ? 'pause' : 'play'}/>{label(action)}</Button>
			{active && <Button aria-label={label('resetHint')} onClick={() => clock.reset()}><Icon icon="rotate-ccw"/>{label('reset')}</Button>}
		</div>
		{sessions.length > 0 && <details>
			<summary>{label('recent')}</summary>
			{sessions.slice(-5).reverse().map(s => <div className={home('session')} key={s.end}>
				<span>{s.label || label('focus')}</span><small>{s.day} · {label('minutes', { value:s.minutes })}</small>
			</div>)}
		</details>}
	</section>;
}
