import { Modal as HostModal, type App } from 'obsidian';
import { createElement } from 'react';
import { Modal } from '../../ui/components/Modal';
import { openReactModal } from '../../ui/modals/modalHost';
import { isMobileWorkspace } from '../../ui/utils/platform';

/** Render the same field builders in the phone sheet or the desktop settings window. */
export abstract class StatusForm {
	private dismiss?: () => void;
	constructor(private readonly app: App, private readonly title: string) {}

	protected abstract render(contentEl: HTMLElement): void;

	open() {
		if (!isMobileWorkspace()) {
			const modal = new HostModal(this.app);
			modal.onOpen = () => {
				modal.contentEl.createEl('h2', {text: this.title});
				this.render(modal.contentEl);
			};
			modal.onClose = () => { modal.contentEl.empty(); this.dismiss = undefined; };
			this.dismiss = () => modal.close();
			modal.open();
			return;
		}
		this.dismiss = openReactModal(createElement(Modal, {
			open: true, title: this.title, mobileSheet: true, onClose: () => this.close(),
			children: createElement('div', {
				ref: (element: HTMLDivElement | null) => {
					if (element && !element.hasChildNodes()) this.render(element);
				},
			}),
		}));
	}

	close() {
		this.dismiss?.();
		this.dismiss = undefined;
	}
}
