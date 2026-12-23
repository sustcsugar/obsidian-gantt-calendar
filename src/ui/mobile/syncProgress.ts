import { Notice } from 'obsidian';
import { i18n } from '../../i18n/i18n';
import { setCssProps } from '../../utils/bem';
import { presentFeedback } from './feedback';

export function showSyncProgress(controller: AbortController) {
	const initial = i18n.t('commands.sync.syncingFeishu');
	const label = i18n.t('commands.sync.stopSync');
	const stop = () => {
		controller.abort();
		hide = presentFeedback('sync', { message: i18n.t('commands.sync.stopped'), timeout: 3000 });
	};
	const present = (message: string) => presentFeedback('sync', {
		message, timeout: 0, action: { label, icon: 'square', run: stop },
	});
	let hide = present(initial);
	if (hide) return {
		update(message: string) { if (!controller.signal.aborted) hide = present(message); },
		hide() { hide?.(); },
	};

	const notice = new Notice(initial, 0);
	const addStopButton = () => {
		const button = notice.messageEl.createEl('button', { text: label });
		setCssProps(button, { marginLeft: '12px', padding: '2px 10px', cursor: 'pointer' });
		button.onclick = () => {
			controller.abort();
			button.disabled = true;
			button.textContent = i18n.t('commands.sync.stopped');
		};
	};
	addStopButton();
	return {
		update(message: string) {
			if (controller.signal.aborted) return;
			notice.messageEl.empty();
			notice.messageEl.createSpan({ text: message });
			addStopButton();
		},
		hide() { notice.hide(); },
	};
}
