import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { parseSingleTaskLine } from '../src/tasks/taskParser/main';
import { entries } from '../src/memo/model';

// The memo seed (scripts/seed-example-memos.mjs) adds dated diaries under
// DailyNotes. This reviewed course list is part of the test, not Git metadata or
// a generated artifacts manifest. A clean checkout, source archive and a vault
// with personal notes therefore all exercise the same immutable baseline.
const memoHeading = '## memos';
const courseManifest = [
	'00 Start Here.md',
	'01 Research/Evidence and Recalculation.md',
	'01 Research/GPGPU Survey.md',
	'01 Research/Hardware Atlas.md',
	'01 Research/Market Ledger.md',
	'01 Research/Reading Benchmarks.md',
	'01 Research/Timeline.md',
	'01 Research/Vendors and Supply Chain.md',
	'02 Foundations/From Pixels to Parallelism.md',
	'02 Foundations/Memory Hierarchy.md',
	'02 Foundations/Numerical Precision.md',
	'02 Foundations/Reduction and Scan.md',
	'02 Foundations/Roofline by Hand.md',
	'02 Foundations/Scheduling and Branching.md',
	'02 Foundations/Synchronization and Correctness.md',
	'03 Engineering/Choosing a Programming Path.md',
	'03 Engineering/Experiments Without a GPU.md',
	'03 Engineering/Library Baselines and Layouts.md',
	'03 Engineering/Measurement Protocol.md',
	'03 Engineering/Open Source Reading Map.md',
	'03 Engineering/Toolchain and Troubleshooting.md',
	'03 Engineering/Your First Kernel.md',
	'04 Frontiers/Application Workload Map.md',
	'04 Frontiers/End-to-End Selection.md',
	'04 Frontiers/Inference Capacity Planning.md',
	'04 Frontiers/Multi-GPU and Communication.md',
	'04 Frontiers/Online Attention.md',
	'05 Study/Books and Courses.md',
	'05 Study/Capstone.md',
	'05 Study/Experiment Log Template.md',
	'05 Study/Reading Papers Closely.md',
	'05 Study/Review Cards.md',
	'DailyNotes/2026-12-18.md',
	'DailyNotes/2026-12-19.md',
	'DailyNotes/2026-12-20.md',
	'Experiments/Boundary Validation.md',
	'Experiments/Execution Model.md',
	'Experiments/Memory Budget.md',
	'Experiments/Performance Retrospective.md',
	'Experiments/Tiled Matrix Multiplication.md',
	'Glossary.md',
	'Learning Map.md',
	'Plugin Tour.md',
	'Projects/Milestones.md',
	'Projects/Release Train.md',
	'Projects/Task Workbench.md',
];
const courseDiagrams = [
	'Diagrams/Address Sectors.svg', 'Diagrams/Compute Map.svg',
	'Diagrams/Data Center Revenue.svg', 'Diagrams/Memory Comparison.svg',
];
const name = (f: string) => f.slice(Math.max(f.lastIndexOf('/'), f.lastIndexOf('\\')) + 1);
const memoLine = /^[-*+] +(?:\d{4}-\d\d-\d\d +)?(?:<time>)?(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:<\/time>)? +\S/;
const isDiary = (f: string) => f.includes('DailyNotes') && /^\d{4}-\d{2}-\d{2}\.md$/.test(name(f));

interface Diary { file: string; day: string; text: string }
function readDiaries(root: string, all: string[]): Diary[] {
	return all.filter(isDiary).map(file => {
		const day = name(file).slice(0, -3);
		return { file, day, text: readFileSync(join(root, file), 'utf8') };
	});
}
// A seed diary starts with the memo heading and holds only timestamped records.
// Anything else under DailyNotes is user or course content and is left alone.
const isSeedDiary = (diary: Diary) => diary.text.startsWith(memoHeading) &&
	diary.text.split(/\r?\n/).slice(1).every(line => !line.trim() || memoLine.test(line));
function readVault() {
	const root = join(process.cwd(), 'example-vault');
	// readdir uses the platform separator; the reviewed manifest always uses '/'.
	const all = readdirSync(root, { recursive: true }).map(String).map(file => file.split('\\').join('/'));
	const diaries = readDiaries(root, all);
	const seeded = diaries.filter(isSeedDiary).map(diary => diary.file);
	const seedDays = new Set(seeded.map(name));
	return {
		root, all, diaries, seeded, seedDays,
		course: courseManifest,
	};
}

test('课程基线：示例库课程笔记全部为英文，双格式、跨文件三级关系和今日时间块可解析', () => {
	const { root, all, seeded, course } = readVault();
	// 43 knowledge notes plus the three course diaries. Seeded diaries and any
	// personal note sit outside this baseline and never change the count.
	expect(course).toHaveLength(46);
	// Course notes and generated memo diaries have separate baselines.
	for (const file of seeded) expect(course).not.toContain(file);
	for (const file of course) expect(all).toContain(file);
	const svgs = courseDiagrams;
	for (const file of svgs) expect(all).toContain(file);
	expect(svgs).toHaveLength(4);
	expect([...course, ...svgs].filter(f => /\p{Script=Han}/u.test(f))).toEqual([]);
	expect([...course, ...svgs].filter(f => /\p{Script=Han}/u.test(readFileSync(join(root, f), 'utf8')))).toEqual([]);

	const names = course.map(f => name(f).slice(0, -3));
	let mermaid = 0;
	const tasks = course.flatMap(file => {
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
	expect(tasks.filter(t => name(t.file).startsWith('2026-12-19') && t.task.datePrecision?.dueDate === 'time').length).toBeGreaterThanOrEqual(3);
});

test('随想样例：种子日记只含随想，不引入课程任务或失效链接，且与文件名日期一致', () => {
	const { all, seeded, diaries, seedDays } = readVault();
	// The final sample day can also contain local entries outside the seed.
	const anchor = '2026-12-24';
	expect(diaries.some(d => d.day === anchor)).toBe(true);
	const noteNames = all.filter(f => f.endsWith('.md')).map(f => name(f).slice(0, -3));
	const svgNames = all.filter(f => f.endsWith('.svg')).map(name);
	let total = 0;
	for (const diary of diaries.filter(d => seeded.includes(d.file) || d.day === anchor)) {
		if (diary.day === anchor && !seeded.includes(diary.file)) {
			const rows = entries(diary.text, diary.file, diary.day, memoHeading);
			for (const time of ['08:32', '10:15', '10:24']) {
				expect(rows.some(row => !row.deleted && row.time === time)).toBe(true);
				total++;
			}
			continue;
		}
		const lines = diary.text.split(/\r?\n/);
		// Generated diaries hold the memo heading and timestamped records only.
		expect(lines[0]).toBe(memoHeading);
		expect(lines.filter(l => l.startsWith('- [') && l.includes('] 🎯 '))).toEqual([]);
		expect(diary.text).not.toMatch(/```mermaid/);
		for (const [, target] of diary.text.matchAll(/\[\[([^\]|#]+)/g)) {
			if (target.endsWith('.svg')) expect(svgNames).toContain(target);
			else expect(noteNames).toContain(target);
		}
		const rows = entries(diary.text, diary.file, diary.day, memoHeading);
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.every(row => row.day === diary.day && row.checkbox === undefined)).toBe(true);
		expect(new Set(rows.map(row => row.time)).size).toBe(rows.length);
		total += rows.length;
	}
	expect(total).toBe(150);
	// Course diaries with their own headings are never treated as seed diaries.
	for (const day of ['2026-12-18', '2026-12-19', '2026-12-20']) expect(seedDays.has(day + '.md')).toBe(false);
});
