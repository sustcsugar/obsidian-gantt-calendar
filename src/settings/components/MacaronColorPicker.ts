import { SettingsStatusCardClasses, setCssProps } from '../../utils/bem';
import { rgbToHex } from '../utils/color';
import { MACARON_COLORS } from '../../tasks/taskStatus';

export interface MacaronColorPickerConfig {
	container: HTMLElement;
	currentColor: string;
	onColorChange: (color: string) => Promise<void> | void;
	colors?: string[];
	limit?: number;
	rows?: number;
	columns?: number;
}

export class MacaronColorPicker {
	private config: MacaronColorPickerConfig;

	constructor(config: MacaronColorPickerConfig) {
		this.config = config;
	}

	render(): void {
		const cls = SettingsStatusCardClasses.elements;
		const grid = this.config.container.createDiv(cls.macaron);

		const sourceColors = this.config.colors || MACARON_COLORS;
		const colors = this.config.limit
			? sourceColors.slice(0, this.config.limit)
			: sourceColors;

		const currentColor = rgbToHex(this.config.currentColor).toLowerCase();
		const rows = this.config.rows || 1;
		const columns = this.config.columns || Math.ceil(colors.length / rows);

		setCssProps(grid, { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` });

		colors.forEach(color => {
			const selected = color.toLowerCase() === currentColor;
			const swatch = grid.createEl('button', { cls: cls.macaronSwatch, attr: {
				type: 'button', 'aria-label': color, 'aria-pressed': String(selected),
			}});
			setCssProps(swatch, { backgroundColor: color });
			if (selected) {
				setCssProps(swatch, { outline: '2px solid var(--interactive-accent)', outlineOffset: '1px' });
			}
			swatch.addEventListener('click', () => {
				this.updateDisplay(color);
				void this.config.onColorChange(color);
			});
		});
	}

	updateDisplay(selectedColor: string): void {
		const swatches = this.config.container.querySelectorAll(`.${SettingsStatusCardClasses.elements.macaronSwatch}`);
		swatches.forEach(swatchEl => {
			const swatch = swatchEl as HTMLElement;
			const bgColor = swatch.style.backgroundColor;
			const isSelected = rgbToHex(bgColor).toLowerCase() === selectedColor.toLowerCase();

			swatch.setAttribute('aria-pressed', String(isSelected));
			if (isSelected) {
				setCssProps(swatch, { outline: '2px solid var(--interactive-accent)', outlineOffset: '1px' });
			} else {
				setCssProps(swatch, { outline: 'none' });
			}
		});
	}
}
