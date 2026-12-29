import type { App } from 'obsidian';
import type { GCTask } from '../../../../types';
import { RegularExpressions } from '../../../../utils/RegularExpressions';
import type { TaskUpdates } from '../../../../tasks/taskSerializer';
import { TASKS_FORMAT_CONFIG } from '../../../../tasks/taskSerializerSymbols';
import { checkFormEdits, getGlobalTaskFilter, getPluginTaskCache } from '../../../../tasks/taskUpdater';
import { indentationColumn } from '../../../../tasks/taskParser/step1';
import { parseSingleTaskLine } from '../../../../tasks/taskParser/main';
import { extractTicktick } from '../../../../tasks/taskParser/utils';
import { TableEditError } from './actions';

const fields = ['createdDate','startDate','scheduledDate','dueDate','completionDate','cancelledDate'] as const;
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Rendering keys never authorize a write. Unidentified rows must also be at their original source position. */
export function verifySource(app: App, task: GCTask, latest: GCTask, lines: readonly string[]) {
	if (task.content !== latest.content || task.checkboxSymbol !== latest.checkboxSymbol ||
		task.tid !== latest.tid || task.feishuGuid !== latest.feishuGuid || task.status !== latest.status)
		throw new TableEditError('conflict');
	if (task.tid || task.feishuGuid) return;
	if (latest.lineNumber !== task.lineNumber) throw new TableEditError('conflict');
	// locateTaskLine handles multiple current candidates. Also check the opposite race:
	// a same-title sibling disappeared and the only survivor now occupies the selected line.
	const cache = getPluginTaskCache(app);
	const peers = cache?.getTasksByFilePath?.(task.filePath) ?? cache?.getAllTasks('table.verifySource') ?? [];
	for (const old of peers) {
		if (old.filePath !== task.filePath || old.description !== task.description) continue;
		if (old.lineNumber === task.lineNumber) {
			if (old.stableId && task.stableId && old.stableId !== task.stableId) throw new TableEditError('conflict');
		} else {
			const other = parseSingleTaskLine(lines[old.lineNumber-1] ?? '', task.filePath, task.fileName,
				old.lineNumber, ['tasks','dataview'], getGlobalTaskFilter(app));
			if (other?.description !== old.description) throw new TableEditError('conflict');
		}
	}
}

export function protectChildren(lines: readonly string[], task: GCTask) {
	const next = lines[task.lineNumber];
	if (next?.trim() && indentationColumn(next) > indentationColumn(lines[task.lineNumber - 1])) {
		throw new TableEditError('children');
	}
}

function comments(task: GCTask) {
	return [...task.content.matchAll(RegularExpressions.DescriptionExtraction.matchTicktick)]
		.map(match => match[0]).filter(text => !extractTicktick(text).metadataFields.length);
}

function opaqueFields(description: string) {
	return description.split('[').slice(1).flatMap(fragment => {
		const end = fragment.indexOf(']');
		const key = fragment.indexOf('::');
		return key > 0 && end > key ? [fragment.slice(0,end)] : [];
	});
}

/** Unlike the parsed task, the note can contain more than one value for a field. */
function verifyFields(task: GCTask) {
	const {contentWithoutTicktick: text} = extractTicktick(task.content);
	const fail = () => { throw new TableEditError('format'); };
	const seen = new Set<string>();
	for (const match of text.matchAll(RegularExpressions.Dataview.anyFieldRegex)) {
		const name = match[1].toLowerCase();
		if (seen.has(name)) fail();
		seen.add(name);
		const date = fields.find(key => key === name + 'Date');
		if (date && !task[date]) fail();
		if (name === 'priority' && match[2].trim().toLowerCase() !== task.priority) fail();
		if (name === 'repeat' && !task.repeat) fail();
		if (task.warning && !task.dataviewDateFields?.some(field => field === date)) fail();
	}
	const {priority,dates,repeat} = TASKS_FORMAT_CONFIG.regex;
	if ((text.match(priority)?.length ?? 0) > 1 || (repeat && (text.match(repeat)?.length ?? 0) > 1)) fail();
	for (const field of fields) {
		const count = text.match(dates[field])?.length ?? 0;
		if (count > 1 || (count && !task[field])) fail();
	}
}

/** The common serializer rebuilds a line. Fail closed if a token would vanish or a patch changes another field. */
export function verifyRoundTrip(before: GCTask, patch: TaskUpdates, saved: GCTask) {
	const reject = () => { throw new TableEditError('format'); };
	if (saved.status !== (patch.status ?? before.status) ||
		(patch.status === undefined && saved.checkboxSymbol !== (before.checkboxSymbol === 'X' ? 'x' : before.checkboxSymbol)) ||
		saved.priority !== (patch.priority ?? before.priority) ||
		(saved.repeat ?? null) !== (patch.repeat === undefined ? before.repeat ?? null : patch.repeat) ||
		!equal(saved.tags ?? [], patch.tags ?? before.tags ?? []) ||
		!equal(saved.metadataFields, before.metadataFields) || !equal(comments(before), comments(saved))) reject();
	if (patch.content === undefined ? before.description !== saved.description : !saved.description.startsWith(patch.content)) reject();
	if (!equal(opaqueFields(before.description),opaqueFields(saved.description))) reject();
	const block = before.content.trimEnd().match(RegularExpressions.memoBlock);
	if (block && !saved.content.trimEnd().endsWith(block[0])) reject();
	for (const field of fields) {
		const expected = patch[field] === undefined ? before[field] : patch[field];
		const precision = patch.datePrecision?.[field] ?? before.datePrecision?.[field] ?? 'day';
		const actual = saved[field];
		if (!expected || !actual) {
			if (!!expected !== !!actual) reject();
		} else if (expected.toDateString() !== actual.toDateString() || saved.datePrecision?.[field] !== precision ||
			(precision === 'time' && (actual.getHours() !== expected.getHours() || actual.getMinutes() !== expected.getMinutes()))) reject();
	}
}

export function verifyPatch(app: App, task: GCTask, latest: GCTask, lines: readonly string[], updates: TaskUpdates) {
	checkFormEdits(task, latest, updates);
	verifySource(app, task, latest, lines);
	verifyFields(latest);
}
