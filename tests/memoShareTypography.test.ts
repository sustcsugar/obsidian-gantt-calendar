import { graphemes, canBreakBetween, splitWords, layoutLines, layoutVertical } from '../src/memo/share/typography';

function mono(s:string){ return Array.from(s).length*10; }

describe('typography',()=>{
	test('graphemes split family emoji, combining marks and CJK as single units',()=>{
		expect(graphemes('a👨‍👩‍👧‍👦b')).toEqual(['a','👨‍👩‍👧‍👦','b']);
		expect(graphemes('e\u0301家')).toEqual(['e\u0301','家']);
		expect(graphemes('')).toEqual([]);
		expect(graphemes('风过竹林')).toEqual(['风','过','竹','林']);
	});
	test('kinsoku: closing punctuation cannot start a line, opening cannot end one',()=>{
		expect(canBreakBetween('风','林')).toBe(true);
		expect(canBreakBetween('风','，')).toBe(false);
		expect(canBreakBetween('「','风')).toBe(false);
		expect(canBreakBetween('a','.')).toBe(false);
		expect(canBreakBetween('（','x')).toBe(false);
		// 闭标点不可行首，所以 x 与 ）之间也不可断
		expect(canBreakBetween('x','）')).toBe(false);
		expect(canBreakBetween('x','y')).toBe(false);
		// 拉丁上下文里，. : 后面仍是拉丁时是 URL 或小数的内部，不粘住
		expect(canBreakBetween('com','.','com/x'.charAt(0))).toBe(true);
		expect(canBreakBetween('e','/')).toBe(true);
		expect(canBreakBetween('3','.','1')).toBe(true);
		expect(canBreakBetween('3','.',' ')).toBe(false);
		expect(canBreakBetween(' ','.')).toBe(false);
	});
	test('splitWords groups Latin/digit runs as words and CJK as single units',()=>{
		expect(splitWords('hello world')).toEqual(['hello',' ','world']);
		expect(splitWords('中文English混排')).toEqual(['中','文','English','混','排']);
		expect(splitWords('第 3 次')).toEqual(['第',' ','3',' ','次']);
	});
	test('layoutLines wraps English by word and never exceeds width',()=>{
		// 宽 60 = 6 个等宽字符；按词断行，词不会被拆开
		const lines=layoutLines('the quick brown fox jumps',60,mono);
		expect(lines.join(' ')).toBe('the quick brown fox jumps');
		for(const l of lines)expect(mono(l)).toBeLessThanOrEqual(60);
		expect(lines).toEqual(['the','quick','brown','fox','jumps']);
		// 宽度足够时多个词同行
		expect(layoutLines('aa bb cc',50,mono)).toEqual(['aa bb','cc']);
	});
	test('layoutLines breaks a long URL by grapheme without losing characters',()=>{
		const url='https://example.com/abcdefghijklmnopqrstuvwxyz';
		const lines=layoutLines(url,80,mono);
		expect(lines.length).toBeGreaterThan(2);
		expect(lines.join('')).toBe(url);
		for(const l of lines)expect(mono(l)).toBeLessThanOrEqual(80);
	});
	test('layoutLines preserves CJK text exactly and honours kinsoku',()=>{
		const text='风过竹林，纸上还留着午后的光。你好，「世界」！';
		const lines=layoutLines(text,70,mono);
		expect(lines.join('')).toBe(text);
		for(const l of lines)expect(mono(l)).toBeLessThanOrEqual(80);
		for(const l of lines.slice(1))expect('，。！？」'.includes(l[0])).toBe(false);
		for(const l of lines.slice(0,-1))expect('「（'.includes(l[l.length-1])).toBe(false);
	});
	test('layoutVertical builds columns for right-to-left flow and keeps Latin groups intact',()=>{
		const cols=layoutVertical('第3次 GPU 测量 OK',40,mono);
		expect(cols.length).toBeGreaterThan(2);
		// 传统竖排不显示空格，比较时忽略
		expect(cols.join('').replace(/ /g,'')).toBe('第3次GPU测量OK');
		// 拉丁与数字按组整体成列，不被拆散
		expect(cols.some(c=>c==='GPU')).toBe(true);
		expect(cols.some(c=>c==='OK')).toBe(true);
		for(const c of cols)expect(mono(c)).toBeLessThanOrEqual(40);
	});
	test('layoutVertical keeps a short sentence in one column when it fits',()=>{
		expect(layoutVertical('风过竹林',100,mono)).toEqual(['风过竹林']);
	});
});
