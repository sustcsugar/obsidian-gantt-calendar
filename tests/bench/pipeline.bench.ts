/**
 * 端到端数据 Pipeline 基准（非 jest 用例，node 直跑）
 *
 * 覆盖：文件内容 → 任务解析 → 仓库摄入/增量 diff → 视图取数 → 排序 → 时间线模型。
 * 目标：给"首扫 / 打开视图 / 编辑一条任务后刷新"三条真实路径一个可复现的基线，
 * 而不是只看单一纯函数。
 *
 * 运行：npm run bench:pipeline
 * 输出：表格 + JSON（/tmp/gc-bench-pipeline.json），便于前后对比。
 */

import { parseTasksFromListItems } from '../../src/tasks/taskParser/main';
import { writeFileSync } from 'node:fs';
import { TaskRepository } from '../../src/data-layer/TaskRepository';
import { EventBus } from '../../src/data-layer/EventBus';
import { sortTasks } from '../../src/tasks/taskSorter';
import {
	buildWeekTimelineModel,
	buildDayTimelineModel,
	taskTouchesRange,
} from '../../src/ui/views/week/timelineModel';
import type { GCTask } from '../../src/types';
import type { ListItemCache } from 'obsidian';

const FILES = Number(process.argv[2] ?? 200);
const TASKS_PER_FILE = Number(process.argv[3] ?? 20);

/** 每行形态：任务行 / 普通列表 / 段落 / 代码块内假任务 */
function makeFileContent(fileIndex: number): { text: string; taskLines: number[] } {
	const lines: string[] = [];
	const taskLines: number[] = [];
	lines.push('---', `title: 文件 ${fileIndex}`, '---', '');
	for (let i = 0; i < TASKS_PER_FILE; i++) {
		const kind = i % 5;
		let line: string;
		if (kind === 0) {
			line = `- [ ] 🎯 修复第 ${i} 项缺陷 #工作 #前端 📅 2026-12-${String((i % 28) + 1).padStart(2, '0')} ⏫`;
		} else if (kind === 1) {
			line = `	- [x] 评审设计稿 ${i} ✅ 2026-12-10 #设计`;
		} else if (kind === 2) {
			line = `- [ ] 联调接口 [due:: 2026-12-21] [priority:: high] #后端`;
		} else if (kind === 3) {
			line = `- [ ] 每周例会 🔁 every week 📅 2026-12-18`;
		} else {
			line = `- [ ] 无日期想法 ${i}`;
		}
		taskLines.push(lines.length);
		lines.push(line);
		lines.push(`  说明文字 ${i}：这是一段普通正文，不参与解析。`);
		if (i % 7 === 6) lines.push('', '```', '- [ ] 代码块里的假任务', '```', '');
	}
	return { text: lines.join('\n'), taskLines };
}

const files = Array.from({ length: FILES }, (_, i) => makeFileContent(i));
const linesByFile = files.map((f) => f.text.split('\n'));
const listItemsByFile: ListItemCache[][] = files.map((f) =>
	f.taskLines.map((line) => ({ position: { start: { line }, end: { line } } }) as unknown as ListItemCache),
);
const fileRefs = files.map((_, i) => ({ path: `folder/file-${i}.md`, basename: `file-${i}` }));

function parseAll(): GCTask[] {
	const out: GCTask[] = [];
	for (let i = 0; i < files.length; i++) {
		out.push(
			...parseTasksFromListItems(fileRefs[i], linesByFile[i], listItemsByFile[i], ['tasks', 'dataview']),
		);
	}
	return out;
}

/** 与 MarkdownDataSource.fingerprintTask 同口径（用于估算 diff 成本） */
function fingerprint(task: GCTask): string {
	return [
		task.description,
		task.completed ? 1 : 0,
		task.status ?? '',
		task.priority ?? '',
		task.tags?.join(',') ?? '',
		task.createdDate?.getTime() ?? '',
		task.startDate?.getTime() ?? '',
		task.scheduledDate?.getTime() ?? '',
		task.dueDate?.getTime() ?? '',
		task.cancelledDate?.getTime() ?? '',
		task.completionDate?.getTime() ?? '',
		task.datePrecision ? JSON.stringify(task.datePrecision) : '',
		task.metadataFields ? JSON.stringify(task.metadataFields) : '',
	].join('|');
}

interface Sample { name: string; ms: number }

function bench(name: string, iterations: number, fn: () => unknown): Sample {
	fn();
	const t0 = process.hrtime.bigint();
	for (let i = 0; i < iterations; i++) fn();
	const total = Number(process.hrtime.bigint() - t0) / 1e6;
	return { name, ms: total / iterations };
}

async function main(): Promise<void> {
	const samples: Sample[] = [];

	const parsed = bench('parse.cold.all', 3, () => parseAll());
	samples.push(parsed);
	const tasks = parseAll();
	const n = tasks.length;

	samples.push(bench('diff.fingerprint.all', 5, () => tasks.map(fingerprint)));

	const bus = new EventBus();
	const repo = new TaskRepository(bus);
	const repoAny = repo as unknown as {
		handleSourceChanges: (id: string, changes: unknown) => Promise<void>;
	};
	const changes = {
		sourceId: 'markdown',
		created: tasks,
		updated: [] as Array<{ id: string; changes: unknown }>,
		deleted: [] as GCTask[],
	};
	const t0 = process.hrtime.bigint();
	await repoAny.handleSourceChanges('markdown', changes);
	const ingestMs = Number(process.hrtime.bigint() - t0) / 1e6;
	samples.push({ name: 'repo.ingest.all(cold)', ms: ingestMs });

	samples.push(bench('repo.getAllTasks', 20, () => repo.getAllTasks()));

	const weekStart = new Date(2026, 11, 14);
	samples.push(bench('view.weekModel', 10, () => buildWeekTimelineModel(tasks, weekStart, 'startDate', 'dueDate')));
	samples.push(bench('view.dayModel', 10, () => buildDayTimelineModel(tasks, weekStart, 'startDate', 'dueDate')));

	const sortState = { field: 'description', order: 'asc' } as never;
	samples.push(bench('view.sort.description', 10, () => sortTasks(tasks, sortState)));

	// ===== 视图投影：真实库分布（任务摊在一年里，一周只含约 2%）=====
	// 旧的视图路径把全库排序后交给模型；新路径先按可见窗口裁剪再排序。
	const spread: GCTask[] = tasks.map((t, i) => ({ ...t, dueDate: new Date(2026, 0, 1 + (i % 365)) }));
	const weekEndExclusive = new Date(weekStart);
	weekEndExclusive.setDate(weekEndExclusive.getDate() + 7);

	samples.push(
		bench('view.week.all(sort+model)', 10, () => {
			const sorted = sortTasks(spread, sortState);
			return buildWeekTimelineModel(sorted, weekStart, 'startDate', 'dueDate');
		}),
	);
	samples.push(
		bench('view.week.windowed(sort+model)', 10, () => {
			const candidates = spread.filter((t) =>
				taskTouchesRange(t, weekStart, weekEndExclusive, 'startDate', 'dueDate'),
			);
			const sorted = sortTasks(candidates, sortState);
			return buildWeekTimelineModel(sorted, weekStart, 'startDate', 'dueDate');
		}),
	);
	{
		const all = buildWeekTimelineModel(sortTasks(spread, sortState), weekStart, 'startDate', 'dueDate');
		const candidates = spread.filter((t) =>
			taskTouchesRange(t, weekStart, weekEndExclusive, 'startDate', 'dueDate'),
		);
		const pruned = buildWeekTimelineModel(sortTasks(candidates, sortState), weekStart, 'startDate', 'dueDate');
		const same =
			all.blocks.length === pruned.blocks.length &&
			all.allday.length === pruned.allday.length &&
			all.days.every((d, i) => d.length === pruned.days[i].length);
		if (!same) {
			throw new Error('windowed week model diverged from full model');
		}
	}

	// 单文件增量：改一条任务的日期（真实编辑路径：重解析一个文件 + diff + 仓库更新 + 视图重算）
	const editedLines = linesByFile[0].slice();
	editedLines[files[0].taskLines[0]] = '- [ ] 🎯 修复第 0 项缺陷 #工作 #前端 📅 2026-12-25 ⏫';
	const t1 = process.hrtime.bigint();
	const reParsed = parseTasksFromListItems(fileRefs[0], editedLines, listItemsByFile[0], ['tasks', 'dataview']);
	const incrementalChanges = {
		sourceId: 'markdown',
		created: [] as GCTask[],
		updated: reParsed.map((t) => ({ id: `${t.filePath}:${t.lineNumber}`, changes: t, task: t })),
		deleted: [] as GCTask[],
	};
	await repoAny.handleSourceChanges('markdown', incrementalChanges);
	const incMs = Number(process.hrtime.bigint() - t1) / 1e6;
	samples.push({ name: 'edit.one(reparse+diff+ingest)', ms: incMs });

	const total = samples.reduce((a, s) => a + s.ms, 0);
	console.log(`\n# pipeline bench  files=${FILES} tasks=${n} (${TASKS_PER_FILE}/file)`);
	for (const s of samples) {
		console.log(`${s.name.padEnd(34)} ${s.ms.toFixed(2).padStart(10)} ms`);
	}
	console.log(`${'TOTAL'.padEnd(34)} ${total.toFixed(2).padStart(10)} ms\n`);

	writeFileSync('/tmp/gc-bench-pipeline.json', JSON.stringify({ files: FILES, tasks: n, samples }, null, 2));
}

void main();
