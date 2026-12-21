import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';

test('示例库全部为英文，双格式、跨文件三级关系和今日时间块可解析', () => {
	const root = join(process.cwd(), 'example-vault');
	const allFiles = readdirSync(root, { recursive: true }).map(String);
	const files = allFiles.filter(f => f.endsWith('.md'));
	const svgs = allFiles.filter(f => f.endsWith('.svg'));
	expect(files).toHaveLength(46);
	expect(svgs).toHaveLength(4);
	expect([...files, ...svgs].filter(f => /\p{Script=Han}/u.test(f))).toEqual([]);
	expect([...files, ...svgs].filter(f => /\p{Script=Han}/u.test(readFileSync(join(root, f), 'utf8')))).toEqual([]);

	const names = files.map(f => f.split(/[\\/]/).pop()!.slice(0, -3));
	let mermaid = 0;
	const tasks = files.flatMap(file => {
		const note = readFileSync(join(root, file), 'utf8');
		mermaid += note.split(/\r?\n/).filter(line => line.trim() === '```mermaid').length;
		for (const [, target] of note.replace(/^```[^]*?^```/gm, '').matchAll(/\[\[([^\]|#]+)/g)) {
			if (target.endsWith('.svg')) {
				expect(readFileSync(join(root, 'Diagrams', target), 'utf8')).toContain('<svg');
			} else expect(names).toContain(target);
		}
		return note.split(/\r?\n/).filter(l => l.startsWith('- [') && l.includes('] 🎯 ')).map(line => {
			const task = parseSingleTaskLine(line)!;
			expect(task.warning).toBeUndefined();
			return { file, task, parent: line.match(/parent:: (\w+)/)?.[1] };
		});
	});
	expect(tasks).toHaveLength(88);
	expect(mermaid).toBe(10);
	expect(new Set(tasks.map(t => t.task.format))).toEqual(new Set(['tasks', 'dataview', undefined]));
	expect(tasks.some(t => !t.task.startDate && !t.task.dueDate && !t.task.scheduledDate)).toBe(true);
	const ids = tasks.filter(t => t.task.tid);
	const byId = new Map(ids.map(t => [t.task.tid, t]));
	expect(byId.size).toBe(ids.length);
	let depth = 0;
	for (const row of tasks) {
		const chain = new Set([row.file]);
		let next = row.parent;
		while (next) {
			const parent = byId.get(next)!;
			expect(parent).toBeDefined();
			expect(chain.has(parent.file)).toBe(false);
			chain.add(parent.file);
			next = parent.parent;
		}
		depth = Math.max(depth, chain.size);
	}
	expect(depth).toBeGreaterThanOrEqual(3);
	expect(tasks.filter(t => t.file.includes('2026-12-19') && t.task.datePrecision?.dueDate === 'time').length).toBeGreaterThanOrEqual(3);
});
