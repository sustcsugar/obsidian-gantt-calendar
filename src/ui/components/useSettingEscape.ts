import type { Keymap, Scope } from 'obsidian';
import { useLayoutEffect, useRef } from 'react';

// The host handles Escape before DOM listeners in the separate settings window.
type SettingKeys = { keymap: Keymap; createScope: () => Scope };
// Obsidian can adopt the page into the settings window after display() returns.
const pages = new WeakMap<Element, SettingKeys>();

export function bindSettingKeys(page: HTMLElement, keys: SettingKeys) {
	pages.set(page, keys);
	return () => {
		if (pages.get(page) === keys) pages.delete(page);
	};
}

export function useSettingEscape(doc: Document | undefined, dismiss: () => void) {
	const latest = useRef(dismiss);
	latest.current = dismiss;
	useLayoutEffect(() => {
		const page = doc?.querySelector('[data-gc-settings]');
		const keys = page && pages.get(page);
		if (!doc || !keys) return;
		const scope = keys.createScope();
		scope.register([], 'Escape', event => {
			if (event.isComposing || (event.view && event.view.document !== doc)) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			latest.current();
			return false;
		});
		keys.keymap.pushScope(scope);
		return () => keys.keymap.popScope(scope);
	}, [doc]);
}
