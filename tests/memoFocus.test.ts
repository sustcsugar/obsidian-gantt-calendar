import { readFileSync } from 'fs';

// MEM-203: quiet input focus inside the Memo area. Resting, pointer and touch
// focus share one low-contrast boundary; a thin keyboard marker appears at one
// level only when the user arrives with the keyboard.
const read = (name: string) => readFileSync('src/styles/' + name, 'utf8');
const navigation = read('memo-navigation.css');
const base = read('memo.css');
const editor = read('memo-editor.css');
const memo = [navigation, base, editor].join('\n');

// Strip comments so a rule mentioned only in prose does not count.
const rules = (css: string) => css.replace(/\/\*[^]*?\*\//g, '').match(/[^{}]+\{[^{}]*\}/g) ?? [];
const selectorsOf = (css: string, property: RegExp) =>
	rules(css).filter(rule => property.test(rule.slice(rule.indexOf('{')))).map(rule => rule.slice(0, rule.indexOf('{')).trim());

test('search box and composer never add an accent border or glow on any focus state', () => {
	// The old double ring: accent border on focus-within plus an outer tint shadow.
	for (const css of [navigation, base]) {
		const focused = selectorsOf(css, /border-color|box-shadow/).filter(selector => /focus/.test(selector));
		expect(focused.filter(selector => /data-memo-find|data-memo-compose/.test(selector))).toEqual([]);
	}
	// The compose and find surfaces keep one static boundary in both host themes.
	expect(navigation).toMatch(/\[data-memo-find\]\s*\{[^}]*border:1px solid var\(--memo-rule\)/);
	expect(base).toMatch(/\[data-memo\] \[data-memo-compose\]\s*\{[^}]*border:1px solid var\(--background-modifier-border\)/);
	// No glow follows focus anywhere in the Memo area.
	expect(selectorsOf(memo, /box-shadow/).filter(selector => /focus-within/.test(selector))).toEqual([]);
});

test('the accent ring is reserved for keyboard entry and overridden at one level inside Memo', () => {
	// Text inputs and the rich editor opt out of the shared control ring...
	expect(navigation).toMatch(/\[data-memo\] :is\(input\[data-memo-search\],\[data-memo-compose\] input\[type=text\],[^)]*\[data-rich\][^)]*\):focus-visible\s*\{[^}]*outline:\s*none/);
	// ...and get a single thin marker when Memo last saw a keyboard event. A
	// Memo host without modality tracking (the quick memo dialog) keeps the same
	// single marker so keyboard users never lose the focus cue entirely.
	expect(navigation).toMatch(/\[data-memo\]:is\(\[data-memo-input=keyboard\],:not\(\[data-memo-input\]\)\)[^{]*:focus-visible\s*\{[^}]*outline:\s*1px solid/);
	// The marker is a neutral hairline, not the accent colour.
	expect(navigation).toMatch(/:is\(\[data-memo-input=keyboard\][^{]*\{[^}]*outline:\s*1px solid var\(--text-muted\)/);
	// Pointer and touch entry never show the marker.
	expect(navigation).toMatch(/\[data-memo\]\[data-memo-input=(pointer|touch)\][^{]*:focus-visible\s*\{[^}]*outline:\s*none/);
	// The time field blends into the tool row instead of carrying its own ring.
	expect(navigation).not.toMatch(/input\[type=text\]:focus-visible\s*\{[^}]*outline:\s*1px solid var\(--interactive-accent\)/);
});

test('caret, selection, drag target, error and limit cues are preserved', () => {
	// The insertion caret and text selection are never hidden.
	expect(memo).not.toMatch(/caret-color:\s*transparent/);
	expect(memo).not.toMatch(/::selection\s*\{[^}]*background:\s*transparent/);
	// Drop highlight, errors and the word-count limit keep their signals.
	expect(editor).toMatch(/\[data-dropping=true\]\s*\{[^}]*outline:2px dashed/);
	expect(base).toMatch(/\[role=alert\]\s*\{[^}]*color:var\(--text-error\)/);
	expect(editor).toMatch(/\[data-over=true\]\s*\{[^}]*color:var\(--text-error\)/);
});

test('the Memo root tracks the latest keyboard or pointer input for the focus rules', () => {
	const view = readFileSync('src/memo/View.tsx', 'utf8');
	expect(view).toMatch(/data-memo-input=/);
	// Keyboard, pointer and touch each update the modality; IME composition is keyboard use.
	expect(view).toMatch(/onKeyDown=/);
	expect(view).toMatch(/onPointerDown=/);
});
