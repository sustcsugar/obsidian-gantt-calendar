export * from '../__mocks__/obsidian';

window.createEl = tag => document.createElement(tag);
window.createFragment = () => document.createDocumentFragment();

export class Menu {
	el = document.createElement('menu');
	addItem(build) {
		const button = document.createElement('button');
		this.el.append(button);
		const item = {
			setTitle(text) {
				button.textContent = text;
				return item;
			},
			setIcon() {
				return item;
			},
			setDisabled(value) {
				button.disabled = value;
				return item;
			},
			onClick(handler) {
				button.onclick = handler;
				return item;
			},
		};
		build(item);
	}
	addSeparator() {}
	onHide() {}
	showAtPosition({ x, y }) {
		this.el.style.cssText = `position:fixed;top:${y}px;left:${x}px;background:var(--background-primary);z-index:20`;
		document.body.append(this.el);
	}
}
export class TFolder {}

export const normalizePath = path => path;
export class Setting {}
export class WorkspaceSplit {}
export class WorkspaceTabs {}
export class WorkspaceContainer {}
export class WorkspaceItem {}
export class Component {}
export function requestUrl() {
	throw new Error('Network requests are disabled in browser fixtures');
}
export const getAllTags = cache => cache?.tags?.map(entry => entry.tag) ?? null;
