import { Tooltip } from './Tooltip';
import { Button } from './Controls';
import { useLayoutEffect, useRef, type JSX } from 'react';
import { DateTimePickerClasses as css } from '../../utils/bem';
import { i18n } from '../../i18n/i18n';

interface Props {
	unit: 'h' | 'm';
	value: number;
	onPick: (value: number) => void;
}

export function TimeWheel({ unit, value, onPick }: Props): JSX.Element {
	const ref = useRef<HTMLDivElement>(null);
	const scrolling = useRef(false);
	const lastScroll = useRef<number | null>(null);
	const step = unit === 'h' ? 1 : 5;
	const count = unit === 'h' ? 24 : 12;
	const index = Math.floor(value / step);
	useLayoutEffect(() => {
		const el = ref.current;
		if (el && lastScroll.current !== value) {
			scrolling.current = false;
			el.scrollTop = (count * 4 + index) * (el.firstElementChild as HTMLElement).offsetHeight;
		}
		lastScroll.current = null;
	}, [index, count, value]);
	return <Tooltip><div className={css.elements.timeColumn} ref={ref} role="spinbutton" tabIndex={0}
		aria-label={unit === 'h' ? i18n.t('modals.dateTimePicker.hour') : i18n.t('modals.dateTimePicker.minute')}
		aria-valuenow={value} aria-valuemin={0} aria-valuemax={unit === 'h' ? 23 : 59}
		onWheel={() => { scrolling.current = true; }}
		onPointerDown={() => { scrolling.current = true; }}
		onScroll={event => {
			if (!scrolling.current) return;
			const el = event.currentTarget;
			const size = (el.firstElementChild as HTMLElement).offsetHeight;
			if (!size) return;
			const row = Math.round(el.scrollTop / size);
			const next = row % count;
			if (next !== index) {
				lastScroll.current = next * step;
				onPick(next * step);
			}
			if (row < count || row >= count * 8) el.scrollTop = (count * 4 + next) * size;
		}}
		onKeyDown={event => {
			if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
			event.preventDefault();
			scrolling.current = false;
			if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
				const other = event.key === 'ArrowLeft' ? event.currentTarget.previousElementSibling : event.currentTarget.nextElementSibling;
				(other as HTMLElement | null)?.focus();
			} else {
				const delta = event.key === 'ArrowUp' ? (value % step ? 0 : -1) : 1;
				onPick(((index + delta + count) % count) * step);
			}
		}}>
		{Array.from({ length: count * 9 }, (_, row) => {
			const n = row % count * step;
			return <Button key={row} tabIndex={-1}
				className={n === value ? css.elements.timeCell + ' ' + css.modifiers.timeCellSelected : css.elements.timeCell}
				onClick={() => { scrolling.current = false; onPick(n); }}>{String(n).padStart(2, '0')}</Button>;
		})}
	</div></Tooltip>;
}
