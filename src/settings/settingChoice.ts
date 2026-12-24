import { Button } from '../ui/components/Controls';
import { Icon } from '../ui/components/Icon';
import { DayPicker } from '../ui/components/DateTimePicker';
import { formatDate } from '../dateUtils/dateUtilsIndex';
import type { Setting } from 'obsidian';
import { createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MobileChoice, type Choice } from '../ui/mobile/MobileChoice';
import { isMobileWorkspace } from '../ui/utils/platform';

interface ChoiceBuilder {
	addOption(value: string, label: string): this;
	addOptions(options: Record<string, string>): this;
	addChoices(choices: readonly Choice[]): this;
	setValue(value: string): this;
	onChange(change: (value: string) => void): this;
}

const pages = new WeakMap<HTMLElement, Root[]>();

export function releaseSettingChoices(page: HTMLElement) {
	for (const root of pages.get(page) ?? []) root.unmount();
	pages.delete(page);
}

function SettingChoice({ label, initial, options, change }: {
	label: string;
	initial: string;
	options: Choice[];
	change: (value: string) => void;
}) {
	const [value, setValue] = useState(initial);
	return createElement(MobileChoice, {
		kind: 'setting', compact: !isMobileWorkspace(), label, value, options,
		onSelect(next) {
			if (value === next) return;
			setValue(next);
			change(next);
		},
	});
}

export function addSettingChoice(page: HTMLElement, setting: Setting, configure: (choice: ChoiceBuilder) => void) {
	const options: Choice[] = [];
	let value: string | undefined;
	let change: (value: string) => void = () => {};
	configure({
		addOption(value, label) { options.push({ value, label }); return this; },
		addChoices(items) { options.push(...items); return this; },
		addOptions(items) {
			for (const [key, label] of Object.entries(items)) this.addOption(key, label);
			return this;
		},
		setValue(next) { value = next; return this; },
		onChange(callback) { change = callback; return this; },
	});
	controlRoot(page, setting).render(createElement(SettingChoice, {
		label: setting.nameEl.textContent ?? '', initial: value ?? options[0]?.value ?? '', options, change,
	}));
}

function controlRoot(page: HTMLElement, setting: Setting) {
	const root = createRoot(setting.controlEl.createDiv());
	const roots = pages.get(page) ?? [];
	roots.push(root);
	pages.set(page, roots);
	return root;
}

function SettingTile({label, icon, initial, change}: {label:string; icon:string; initial:boolean; change:(value:boolean)=>void}) {
 const [checked,setChecked]=useState(initial);
 return createElement(Button, {
  role:'switch', 'aria-checked':checked,
  onClick(){setChecked(!checked);change(!checked);},
 },createElement(Icon,{icon}),createElement('span',null,label),createElement(Icon,{icon:'check'}));
}

export function addSettingTile(page:HTMLElement,setting:Setting,icon:string,initial:boolean,change:(value:boolean)=>void){
 setting.settingEl.dataset.gcTile='';
 controlRoot(page,setting).render(createElement(SettingTile,{label:setting.nameEl.textContent??'',icon,initial,change}));
}

function SettingSwitch({label, initial, change}: {label: string; initial: boolean; change: (value: boolean) => void}) {
	const [checked, setChecked] = useState(initial);
	return createElement('button', {
		type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': checked,
		'data-gc-setting-switch': true,
		onClick() { setChecked(!checked); change(!checked); },
	});
}

export function addSettingSwitch(page: HTMLElement, setting: Setting, initial: boolean, change: (value: boolean) => void) {
	if (setting.settingEl) setting.settingEl.dataset.gcSwitchRow = '';
	controlRoot(page, setting).render(createElement(SettingSwitch, {
		label: setting.nameEl.textContent ?? '', initial, change,
	}));
}

export function addSettingRange(page: HTMLElement, setting: Setting, min: number, max: number, step: number,
	initial: number, change: (value: number) => void) {
	addSettingChoice(page, setting, choice => {
		for (let n = min; n <= max; n += step) choice.addOption(String(n), String(n));
		choice.setValue(String(initial)).onChange(value => change(Number(value)));
	});
}

export function addSettingDay(page: HTMLElement, setting: Setting, initial: string, change: (day: string) => void) {
	const root = controlRoot(page, setting);
	const render = (day: string) => root.render(createElement(DayPicker, {
		label: setting.nameEl.textContent ?? '', value: day ? new Date(day + 'T00:00:00') : null,
		onPick(date) {
			const next = formatDate(date, 'yyyy-MM-dd');
			render(next);
			change(next);
		},
	}));
	render(initial);
	return render;
}

// Preserve the original Setting nodes, labels and React roots when grouping a flat page.
export function groupSwitchRows(page: HTMLElement) {
	let grid: HTMLElement | undefined;
	for (const item of Array.from(page.children)) {
		if (!item.hasAttribute('data-gc-switch-row')) {
			grid = undefined;
			continue;
		}
		if (!grid) {
			if (!item.nextElementSibling?.hasAttribute('data-gc-switch-row')) continue;
			grid = page.createDiv();
			grid.dataset.gcGrid = 'paired';
			item.before(grid);
		}
		grid.appendChild(item);
	}
}
