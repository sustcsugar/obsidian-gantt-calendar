import { bindSettingControls } from '../bindSettingControls';
import { DialogActions } from '../../ui/components/DialogActions';
import { type App } from 'obsidian';
import { createElement } from 'react';
import { Modal } from '../../ui/components/Modal';
import { openReactModal } from '../../ui/modals/modalHost';
import { isMobileWorkspace } from '../../ui/utils/platform';

/** Render the same field builders in the phone sheet or the desktop settings window. */
export abstract class StatusForm {
	private dismiss?: () => void;
	constructor(_app: App, private readonly title: string) {}

	protected abstract confirmText: string;
	protected abstract submit(): void;
	protected abstract render(contentEl: HTMLElement): void;

	open(ownerDocument?: Document) {
		this.dismiss = openReactModal(createElement(Modal, {
			open: true, ownerDocument, title: this.title, mobileSheet: isMobileWorkspace(), onClose: () => this.close(),
			children: [
				createElement('div', { key: 'fields',
					ref: (element: HTMLDivElement | null) => {
						if (element && !element.hasChildNodes()) {
							this.render(element);
							bindSettingControls(element);
						}
					},
				}),
				createElement(DialogActions, {
					key: 'actions', onCancel: () => this.close(), confirmText: this.confirmText, onConfirm: () => this.submit(),
				}),
			],
		}));
	}

	close() {
		this.dismiss?.();
		this.dismiss = undefined;
	}
}
