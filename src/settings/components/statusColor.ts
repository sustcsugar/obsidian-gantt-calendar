import { i18n } from '../../i18n/i18n';
import { SettingsStatusModalClasses } from '../../utils/bem';
import { isMobileWorkspace } from '../../ui/utils/platform';
import { rgbToHex } from '../utils/color';
import { MacaronColorPicker } from './MacaronColorPicker';

export function createStatusColor(parent: HTMLElement, label: string, current: string) {
	const cls = SettingsStatusModalClasses.elements;
	const wrapper = parent.createDiv(cls.swatchWrapper);
	const mobile = isMobileWorkspace();
	const input = wrapper.createEl('input', { attr: {type: mobile ? 'hidden' : 'color'}, cls: cls.hiddenInput });
	input.value = rgbToHex(current);
	const swatch = wrapper.createDiv(cls.swatch);
	swatch.style.backgroundColor = current;
	if (!mobile) {
		swatch.addEventListener('click', () => input.click());
		input.addEventListener('input', () => { swatch.style.backgroundColor = input.value; });
		return {input, swatch};
	}

	// Keep partial edits separate from the saved value.
	wrapper.dataset.statusColor = '';
	const hex = wrapper.createEl('input', {attr: {type: 'text', 'aria-label': label, autocapitalize: 'off', autocomplete:'off'}});
	hex.value = input.value;
	const apply = (value: string) => {
		hex.value = input.value = value;
		swatch.style.backgroundColor = value;
		input.dispatchEvent(new Event('input'));
	};
	hex.addEventListener('change', () => {
		const text = hex.value.trim();
		const digits = text.startsWith('#') ? text.slice(1) : text;
		if (digits.length === 6 && Array.from(digits).every(c => '0123456789abcdefABCDEF'.includes(c))) {
			apply('#' + digits);
		} else hex.value = input.value;
	});
	swatch.addEventListener('click', () => hex.focus());
	const palette = parent.createEl('details');
	palette.createEl('summary', {text: i18n.t('mobile.palette')});
	new MacaronColorPicker({ container: palette, currentColor: input.value, columns: 5, onColorChange: apply }).render();
	return {input, swatch};
}
