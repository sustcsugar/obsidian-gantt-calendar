/** @jest-environment jsdom */
import { readFileSync } from 'fs';
import { join } from 'path';

const css = readFileSync(join(__dirname, '../src/styles/components/react-base.css'), 'utf8');
const rule = (re: RegExp) => css.match(re)?.[0] ?? '';

describe('TSK-229 desktop context menu compact, touch hit area unchanged', () => {
	it('desktop rows are 28px with tighter group spacing', () => {
		expect(rule(/body:not\(\.is-mobile\) \.gc-context-menu button\[role\^=menuitem\]\s*\{[^}]*\}/)).toMatch(/min-height:\s*28px/);
		expect(rule(/body:not\(\.is-mobile\) \.gc-context-menu \.gc-context-menu__section \+ \.gc-context-menu__section\s*\{[^}]*\}/)).toMatch(/margin-top:\s*2px/);
	});
	it('coarse pointer keeps the 34px hit area on desktops and tablets without shrinking phone sheets', () => {
		const coarse = css.match(/@media \(pointer: coarse\)\s*\{\s*([^{}]*\.gc-context-menu[^{}]*)\{([^}]*)\}/);
		expect(coarse?.[2]).toMatch(/min-height:\s*34px/);
		expect(coarse?.[2]).toMatch(/padding:\s*6px 10px/);
		const doc = document.implementation.createHTMLDocument();
		doc.body.innerHTML = '<div class="gc-context-menu"><button role="menuitem"></button><div class="gc-context-menu"><button role="menuitem"></button></div></div>';
		const matches = () => doc.querySelectorAll(coarse![1]).length;
		expect(matches()).toBe(2);
		doc.body.classList.add('is-mobile');
		expect(matches()).toBe(2);
		doc.body.firstElementChild!.classList.add('gc-context-menu__sheet');
		expect(matches()).toBe(0);
		expect(rule(/\.gc-context-menu__sheet \.gc-context-menu__item\s*\{[^}]*\}/)).toMatch(/min-height:\s*46px/);
	});
	it('dropdown menu desktop rule still 34px', () => {
		expect(rule(/body:not\(\.is-mobile\) \.gc-dropdown-menu button\[role\^=menuitem\]\s*\{[^}]*\}/)).toMatch(/min-height:\s*34px/);
	});
});
