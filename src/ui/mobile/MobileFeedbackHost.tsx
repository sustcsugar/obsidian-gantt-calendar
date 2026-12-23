import { isMobileWorkspace } from '../utils/platform';
import { Button } from '../components/Controls';
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { bem, BLOCKS } from '../../utils/bem';
import { Icon } from '../components/Icon';
import { connectFeedback, type Feedback, type FeedbackSlot } from './feedback';

type Entry = Feedback & { slot: FeedbackSlot; hide: () => void };
function FeedbackRow({ item, slot }: { item: Entry; slot: FeedbackSlot }) {
	useEffect(() => {
		if (!item.timeout) return;
		const timer = window.setTimeout(item.hide, item.timeout);
		return () => window.clearTimeout(timer);
	}, [item]);
	const { action } = item;
	return <div data-feedback-slot={slot}>
		<span role="status" aria-live="polite" aria-atomic="true">{item.message}</span>
		{action && <Button intent={slot === 'undo' ? 'undo' : 'normal'} type="button" onClick={() => { item.hide(); action.run(); }}>
			<Icon icon={action.icon}/>{action.label}
		</Button>}
	</div>;
}

export function FeedbackHost() {
	const [entries, setEntries] = useState<Entry[]>([]);
	useLayoutEffect(() => connectFeedback((slot, feedback) => {
		const hide = () => setEntries(old => old.filter(item => item !== entry));
		const entry = { ...feedback, slot, hide };
		const capacity = slot === 'message' && !isMobileWorkspace() ? 3 : 1;
		setEntries(old => {
			const others = old.filter(item => item.slot !== slot);
			const recent = old.filter(item => item.slot === slot && item.message !== feedback.message);
			return [...others, ...[...recent, entry].slice(-capacity)];
		});
		return hide;
	}), []);
	if (!entries.length) return null;
	return createPortal(<div className={bem(BLOCKS.MOBILE,'feedback')} data-mobile-feedback>
		{entries.map(item => <FeedbackRow key={item.slot + item.message} item={item} slot={item.slot}/>)}
	</div>, activeDocument.body);
}
