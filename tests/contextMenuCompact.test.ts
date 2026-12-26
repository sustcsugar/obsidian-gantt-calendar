import { readFileSync } from 'fs';
import { join } from 'path';

const css = readFileSync(join(__dirname, '../src/styles/components/react-base.css'), 'utf8');
const rule = (re: RegExp) => css.match(re)?.[0] ?? '';

describe('TSK-229 desktop context menu compact, touch hit area unchanged', () => {
	it('desktop rows are 28px with tighter group spacing', () => {
		expect(rule(/body:not\(\.is-mobile\) \.gc-context-menu button\[role\^=menuitem\]\s*\{[^}]*\}/)).toMatch(/min-height:\s*28px/);
		expect(rule(/body:not\(\.is-mobile\) \.gc-context-menu \.gc-context-menu__section \+ \.gc-context-menu__section\s*\{[^}]*\}/)).toMatch(/margin-top:\s*2px/);
	});
	it('coarse pointer keeps the 34px hit area', () => {
		const coarse = rule(/@media \(pointer: coarse\)\s*\{[^@]*\.gc-context-menu button\[role\^=menuitem\]\s*\{[^}]*\}/);
		expect(coarse).toMatch(/min-height:\s*34px/);
		expect(coarse).toMatch(/padding:\s*6px 10px/);
	});
	it('dropdown menu desktop rule still 34px', () => {
		expect(rule(/body:not\(\.is-mobile\) \.gc-dropdown-menu button\[role\^=menuitem\]\s*\{[^}]*\}/)).toMatch(/min-height:\s*34px/);
	});
});
