/** Obsidian owns Setting fields and their search hooks. Adopt the same control contract in place. */
export function bindSettingControls(root: HTMLElement) {
	for (const el of root.querySelectorAll<HTMLElement>('button, input, textarea')) {
		if (el.dataset.gcControl) continue;
		if (el.tagName === 'BUTTON') {
			el.dataset.gcControl = 'button';
			el.dataset.intent = el.classList.contains('mod-cta') ? 'primary' : el.classList.contains('mod-warning') ? 'danger' : 'normal';
			if (!el.hasAttribute('type')) el.setAttribute('type', 'button');
		} else {
			el.dataset.gcControl = el.tagName === 'TEXTAREA' ? 'textarea' : el.getAttribute('type') || 'text';
			const label = el.parentElement?.querySelector('label')?.textContent ?? el.closest('.setting-item')?.querySelector('.setting-item-name')?.textContent;
			if (label && !el.hasAttribute('aria-label')) el.setAttribute('aria-label', label);
		}
	}
}
