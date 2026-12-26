/**
 * TSK-223 · 独立样式的契约测试。
 *
 * 样式必须是独立文件且完全作用域化：不得触碰 DayView、随想主视图或任何共享选择器；
 * 不得引入硬编码色值（只允许主题变量与 color-mix），深浅主题才能自动适配。
 */
import { readFileSync } from 'fs';

const css = readFileSync('src/styles/day-execution-journal.css', 'utf8');
// 去掉注释，避免注释里提到的词被当成规则
const source = css.replace(/\/\*[^]*?\*\//g, '');

/**
 * 拆成一条条 `selector { body }`。
 * 选择器可能跨多行，所以从上一个 `}`（或开头）到 `{` 之间整体取一段，再按空白折叠。
 * 逐字符扫描而不是用 `[^{}]+` 正则，后者会在换行处截断多行选择器。
 */
function parse(source: string): { selector: string; body: string }[] {
	const out: { selector: string; body: string }[] = [];
	// stack 记录每层 `{` 对应的条目下标；at-rule 头部不入栈（用 -1 占位）
	const stack: number[] = [];
	let start = 0;
	for (let i = 0; i < source.length; i++) {
		const char = source[i];
		if (char === '{') {
			const selector = source.slice(start, i).replace(/\s+/g, ' ').trim();
			// at-rule 的头部（@media / @container）不是选择器，不入表
			if (selector.startsWith('@')) stack.push(-1);
			else stack.push(out.push({ selector, body: '' }) - 1);
			start = i + 1;
		} else if (char === '}') {
			const index = stack.pop();
			// 直接把 `{...}` 之间的内容当作该规则的 body；嵌套时外层 at-rule 不记 body
			if (index !== undefined && index >= 0) out[index].body = source.slice(start, i);
			start = i + 1;
		}
	}
	return out;
}
const parsed = parse(source);
const selectors = parsed.map((rule) => rule.selector);
const bodies = parsed.map((rule) => rule.body);

test('every selector is scoped under the journal slot or panel', () => {
	// 作用域前缀是统一的 data-day-journal-* 属性族（slot / panel / actions / count …），
	// 每个逗号分段都必须以它开头，才算完全不外泄。
	const unscoped = selectors.filter((selector) =>
		!selector.split(',').every((part) => /\[data-day-journal-[a-z-]+/.test(part)));
	expect(unscoped).toEqual([]);
});

test('no selector reaches into shared day-view, memo-view or sidebar structures', () => {
	const forbidden = selectors.filter((selector) =>
		/data-day-side\b|data-day-workspace|data-day-scroll|data-memo\b|data-memo-feed|data-memo-rail|gc-day-view|gc-sidebar|gc-mobile/.test(selector));
	expect(forbidden).toEqual([]);
});

test('colours come only from theme variables, never hardcoded hex or rgb', () => {
	const colorProps = bodies.flatMap((body) =>
		(body.match(/(?:^|;)\s*(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|outline(?:-color)?|fill|stroke)\s*:[^;]+/g) ?? []));
	expect(colorProps.length).toBeGreaterThan(0);
	const hardcoded = colorProps.filter((declaration) =>
		/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(declaration));
	expect(hardcoded).toEqual([]);
});

test('touch targets and narrow drawers are both handled', () => {
	// 触屏：主要操作至少 40px 可触达
	expect(source).toMatch(/@media \(pointer: coarse\)[^]*?\[data-day-journal-actions\][^]*?min-height:\s*40px/);
	// 窄抽屉：按容器宽度而非浏览器窗口收紧
	expect(source).toMatch(/@container \(max-width: 360px\)/);
});

test('focus styling never adds a glow on focus-within, keeping the quiet Memo focus language', () => {
	const glowing = selectors.filter((selector, index) =>
		/focus-within/.test(selector) && /box-shadow/.test(bodies[index]));
	expect(glowing).toEqual([]);
	// 单个细边框作为键盘焦点提示
	expect(source).toMatch(/textarea:focus-visible\s*\{[^}]*border-color:\s*var\(--text-muted\)/);
});
