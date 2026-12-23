import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { bem, BLOCKS } from '../../utils/bem';
import { Icon } from '../components/Icon';
import { connectFeedback, type Feedback, type FeedbackSlot } from './feedback';

type Entry = Feedback & { hide: () => void };
function FeedbackRow({ item, slot }: { item: Entry; slot: FeedbackSlot }) {
	useEffect(() => {
		if (!item.timeout) return;
		const timer = window.setTimeout(item.hide, item.timeout);
		return () => window.clearTimeout(timer);
	}, [item]);
	const { action } = item;
	return <div data-feedback-slot={slot}>
		<span role="status" aria-live="polite" aria-atomic="true">{item.message}</span>
		{action && <button type="button" onClick={() => { item.hide(); action.run(); }}>
			<Icon icon={action.icon}/>{action.label}
		</button>}
	</div>;
}

export function MobileFeedbackHost() {
	const [slots, setSlots] = useState<Partial<Record<FeedbackSlot, Entry>>>({});
	useLayoutEffect(() => connectFeedback((slot, feedback) => {
		const hide = () => setSlots(old => old[slot] === entry ? { ...old, [slot]: undefined } : old);
		const entry = { ...feedback, hide };
		setSlots(old => ({ ...old, [slot]: entry }));
		return hide;
	}), []);
	if (!slots.undo && !slots.message && !slots.sync) return null;
	return createPortal(<div className={bem(BLOCKS.MOBILE,'feedback')} data-mobile-feedback>
		{(['undo','sync','message'] as const).map(slot => slots[slot] && <FeedbackRow key={slot} item={slots[slot]} slot={slot}/>)}
	</div>, activeDocument.body);
}
