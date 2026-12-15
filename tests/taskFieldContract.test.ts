import { parseSingleTaskLine, parseTasksFromLines } from '../src/tasks/taskParser/main';
import type { ListItemCache } from 'obsidian';

it.each([
	'- [ ] #发布 编写说明 %%[desc:: #不应显示 📅 2040-12-31]%% %%[tid:: a]%% [due:: 2026-12-15 00:00]',
	'- [a] #发布 编写说明 %%[parent:: a]%% ⌛ 2026-12-15',
])('首扫与增量使用同一字段解释，隐藏值不污染日期或标签 %s', line => {
	const task = parseSingleTaskLine(line, 'a.md', 'a', 1)!;
	const [scanned] = parseTasksFromLines('a.md', 'a', [line], [
		{ position: { start: { line: 0 } } } as ListItemCache,
	], ['tasks', 'dataview']);
	expect(scanned).toEqual(task);
	expect(task.tags).toEqual(['发布']);
	expect(task.description).toBe('编写说明');
	expect(task.warning).toBeUndefined();
	if (task.tid) {
		expect(task.format).toBe('dataview');
		expect(task.dueDate?.getFullYear()).toBe(2026);
		expect(task.datePrecision?.dueDate).toBe('time');
	} else {
		expect(task.scheduledDate?.getDate()).toBe(15);
		expect(task.checkboxSymbol).toBe('a');
	}
});

it.each(['📆', '🗓', '🗓️'])('截止别名 %s 单独出现和紧跟周期时识别一致', symbol => {
	for (const prefix of ['', '🔁 every day ']) {
		const task = parseSingleTaskLine('- [ ] 发布 ' + prefix + symbol + ' 2026-12-17')!;
		expect(task.format).toBe('tasks');
		expect(task.description).toBe('发布');
		expect(task.dueDate?.getDate()).toBe(17);
		expect(task.repeat).toBe(prefix ? 'every day' : undefined);
	}
});
