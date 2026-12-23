import { Notice } from 'obsidian';

export type FeedbackSlot = 'undo' | 'message' | 'sync';
export interface Feedback {
	message: string;
	timeout: number;
	action?: { label: string; icon: string; run: () => void };
}

type Presenter = (slot: FeedbackSlot, item: Feedback) => () => void;
let presenter: Presenter | undefined;

export function connectFeedback(host: Presenter) {
	presenter = host;
	return () => { if (presenter === host) presenter = undefined; };
}

// The plugin owns one host across the sidebar, commands and all workspace leaves.
export function presentFeedback(slot: FeedbackSlot, item: Feedback) {
	return presenter?.(slot, item);
}

export function notifyTask(message: string, timeout?: number) {
	if (presentFeedback('message', { message, timeout: timeout ?? 4000 })) return;
	if (timeout === undefined) new Notice(message);
	else new Notice(message, timeout);
}
