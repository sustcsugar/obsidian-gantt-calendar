// Seed the plugin's own example vault with a fixed, reproducible memo dataset.
//   node scripts/seed-example-memos.mjs --anchor 2026-12-24 --dry-run
//   node scripts/seed-example-memos.mjs --anchor 2026-12-24 --apply
//   node scripts/seed-example-memos.mjs --revert
// Only ./example-vault/DailyNotes is ever written. A manifest under
// artifacts/memo-seed records every generated record so reruns add nothing,
// edited records are reported instead of overwritten, and revert removes only
// the blocks that still match exactly.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
	anchor: { type: 'string' }, 'dry-run': { type: 'boolean' }, apply: { type: 'boolean' }, revert: { type: 'boolean' },
} });
const fail = (message) => { console.error(message); process.exit(1); };
const applying = values.apply === true || values.revert === true;
if (values.revert ? !!values.anchor || values.apply === true || values['dry-run'] === true
	: !(values.anchor && (values['dry-run'] || values.apply) && !(values['dry-run'] && values.apply)))
	fail('Use --anchor YYYY-MM-DD with --dry-run or --apply, or --revert.');
const root = realpathSync(process.cwd());
const daily = join(root, 'example-vault', 'DailyNotes');
const manifestDir = join(root, 'artifacts', 'memo-seed');
const manifestPath = join(manifestDir, 'manifest.json');
if (!existsSync(join(root, 'manifest.json')) || !existsSync(daily) || realpathSync(daily) !== daily)
	fail('Run from the plugin repository root; example-vault/DailyNotes is required.');
const anchor = values.revert ? '' : values.anchor;
if (anchor && !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) fail('Anchor must be YYYY-MM-DD.');

const heading = '## memos';
const digest = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const eolOf = (text) => (text.includes('\r\n') ? '\r\n' : '\n');
const split = (text) => text.split(/\r?\n/);
const isHeading = (row) => /^#{1,6}[ \t]+\S/.test(row);
const isMemoLine = (row) => /^[-*+] +(?:\[[^\]]\] +)?(?:(?:\d{4}-\d\d-\d\d) +)?(?:<time>)?(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:<\/time>)? +\S/.test(row);
const timeOf = (row) => row.match(/(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?/)?.[0].padStart(5, '0');

// Locate the "## memos" section as [start, end) line indexes. A missing
// heading is [-1, -1]; a duplicate heading is [-2, -2] and blocks the file.
function section(rows) {
	let start = -1, end = rows.length;
	for (let i = 0; i < rows.length; i++) {
		const name = rows[i].trimEnd();
		if (!isHeading(name)) continue;
		if (name === heading) {
			if (start !== -1) return [-2, -2];
			start = i + 1;
		} else if (start !== -1 && end === rows.length && name.match(/^#+/)[0].length <= 2) end = i;
	}
	return start === -1 ? [-1, -1] : [start, end];
}

function rng(initial) {
	let a = initial >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

// 150 synthetic records tied to the GPGPU course. Same anchor, same dataset.
export function generate(anchorDay) {
	const random = rng(20261224);
	const shift = (days) => new Date(Date.UTC(+anchorDay.slice(0, 4), +anchorDay.slice(5, 7) - 1, +anchorDay.slice(8, 10) - days)).toISOString().slice(0, 10);
	const dates = Array.from({ length: 120 }, (_, i) => shift(119 - i));
	// 72 active days. The anchor (3), a 7-day run, an 8-record day and a 5-day
	// gap are fixed offsets so the acceptance counts hold for every anchor.
	const fixed = new Set([119, 118, 117, 116, 115, 114, 113, 112, 105, 44]);
	for (const n of [86, 85, 84, 83, 82]) fixed.add(n);
	const active = new Set([119, 118, 117, 116, 115, 114, 113, 112, 105]);
	while (active.size < 72) {
		const n = Math.floor(random() * 120);
		if (!fixed.has(n)) active.add(n);
	}
	const counts = new Map([...active].map((n) => [n, n === 119 ? 3 : n === 112 ? 8 : 1]));
	// Fixed roles: the anchor holds 3 singles, D-7 holds 8, one mid-window day
	// crosses midnight (exactly 3) and five other days hold a session (3 each).
	const days = [...active].sort((a, b) => b - a);
	const others = days.filter((n) => n !== 119 && n !== 112);
	const shuffle = (list) => {
		for (let i = list.length - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[list[i], list[j]] = [list[j], list[i]];
		}
		return list;
	};
	const midnightOffset = others[0];
	const sessionOffsets = others.slice(1, 6);
	counts.set(midnightOffset, 3);
	for (const n of sessionOffsets) counts.set(n, 3);
	// Spread the remaining records over the sparse days only.
	let assigned = [...counts.values()].reduce((a, b) => a + b, 0);
	for (const n of shuffle(others.slice(6))) {
		if (assigned >= 150) break;
		const extra = Math.min(3, 150 - assigned);
		counts.set(n, counts.get(n) + extra);
		assigned += extra;
	}
	if (assigned !== 150) fail('Dataset size is not 150.');

	const tech = [
		'The queue drained 12% faster once the idle cycles were grouped.',
		'Hypothesis: the tail block is what keeps the queue busy.',
		'Verified on the second run: the idle share dropped from 31% to 12%.',
		'Question: does the read burst disappear with a wider tile?',
		'Evidence: the timeline showed three bursts, all before the first sync.',
		'Conclusion: the tail block explains the gap; nothing else moved.',
		'The read requests arrived in bursts, not uniformly.',
		'What changed after the second run? Only the tile width.',
		'A shorter queue exposed the idle cycles.',
		'Next: record the idle share with the tail block removed.',
		'Coalescing held for the contiguous case, as [[Memory Budget]] predicted.',
		'Checked [[Boundary Validation]] sizes 1, T-1, T, T+1: the last one failed.',
		'Fixed by clamping the tail; sizes now agree with the CPU reference.',
		'Kernel time halved, end-to-end time only dropped 1.25x. Transfer dominates.',
		'Reread [[Measurement Protocol]]; the device clock was not fixed between runs.',
		'Second pass with a fixed clock: the spread collapsed to 1%.',
		'Inference: attention reads dominated; weight reads were negligible.',
		'Tiled matmul: 128x128 tiles, 8x8 threads, 3.1x over the naive version.',
		'Register spills showed up only at the 16x16 tile size.',
		'Occupancy 50% at 8x8, 75% at 16x16; the larger tile was still slower.',
		'Warp divergence: the branch-free version saved 11% of the cycles.',
		'The branch-free version is now the reference for the divergence lesson.',
		'Smaller batches lowered latency but left throughput unchanged.',
		'Next week: measure with [[Performance Retrospective]] open and record p50 and p95.',
		'Result: 0.083 FLOP/B matches the hand estimate from [[Memory Budget]].',
		'The strided address cost about 2.4x the transactions; see [[Memory Budget]].',
		'Warmed up 10 iterations, timed 50, alternated A and B. The spread stayed under 4%.',
		'Compare against the library baseline before trusting any speed-up.',
		'p95 moved from 8.2 ms to 6.9 ms; the minimum did not move at all.',
		'The library baseline beat the naive kernel by 1.8x; the tiled version by 3.1x.',
		'Pinned for the lesson: a baseline is a measurement, not an opinion. [pinned:: true]',
	];
	const reading = [
		'Read 30 pages of "The Design of Everyday Things". Affordances beat labels.',
		'A short note: constraints are a form of kindness.',
		'Started "Thinking in Systems". The stock-and-flow vocabulary is already useful for queueing.',
		'"The Mythical Man-Month": adding people to a late project makes it later. Still true.',
		'Reading "Code Complete" on defensive programming. Most of it is about naming things.',
		'"Structure and Interpretation" chapter 1: abstraction as a way to delay decisions.',
		'Long passage on citation practice in "How to Read a Book". Inspect before you read.',
		'Finished "Thinking in Systems". Leverage points are rarely where the diagram is prettiest.',
		'"The Design of Everyday Things" again: feedback within 100 ms feels instant.',
		'"Thinking, Fast and Slow": the planning fallacy explains most schedule slips.',
		'Notes on "Gödel, Escher, Bach": self-reference needs a level distinction.',
		'"The Art of Doing Science and Engineering" by Hamming: the important problems keep coming back.',
		'Read a chapter on error-correcting codes; redundancy is not waste.',
		'"Deep Work": schedule the hard thinking like a meeting. It works for the lab notebook too.',
		'A multi-paragraph note on reading slower.<br>The point is not coverage.<br>It is noticing which claim would change your mind.',
		'"How to Solve It" by Polya: understand, plan, carry out, look back. Same shape as a measurement.',
		'Quote worth keeping: "The best is the enemy of the good." Applied to kernels: stop optimizing past the roofline.',
		'"The Pragmatic Programmer": tracer bullets beat big design up front. The lab notebook agrees.',
		'Reading on a train: 40 pages without a notebook, so this record is written from memory.',
		'"Thinking in Systems" again, the chapter on delays. Most oscillations are a delay problem.',
		'Three short notes on one essay.<br>1. The author confuses throughput with latency.<br>2. The fix is a queue, not a faster server.<br>3. The essay is still worth finishing.',
		'"Designing Data-Intensive Applications": logs are the simpler abstraction. Yes.',
		'"The Visual Display of Quantitative Information": the chart lie factor, reread after a year.',
		'A chapter on note-taking that mostly describes what a daily memo already does.',
		'Closed the book at page 210. A rest is part of reading too.',
	];
	const daily = [
		'Rain all morning. The desk by the window is the best place to work.',
		'Coffee at 07:40, first queue experiment at 09:00.',
		'Walked to the lab. The park detour adds 12 minutes and is worth it.',
		'Lunch with a colleague who also keeps a lab notebook. We compared formats.',
		'Groceries, then two hours on the divergence chapter.',
		'The kettle broke. Tea is now a scheduled task.',
		'Sunset at 16:52. Closed the laptop and went out.',
		'Call with parents, then a slow evening with no screens.',
		'Short day. Read, walked, slept early.',
		'Made bread for the first time. The second loaf will be better.',
		'Dentist at 14:00, no cavities. Rewarded with a long walk.',
		'Tidied the desk and found the missing notebook page.',
		'Took the long way home to finish the chapter on delays.',
		'A quiet Sunday: market, soup, and an early night.',
		'First frost. The park detour is now slippery and still worth it.',
		'Weekly review moved to Sunday evening. Three lines is enough.',
		'Replaced the desk lamp. The old one had been flickering for months.',
		'Met a friend for noodles; the queue outside was longer than the one in the GPU.',
		'Rain again. Stayed in and reread the roofline notes.',
		'Long call with my sister. Mostly about gardens.',
		'Made soup with the last of the market vegetables.',
		'Wrote four postcards. Slower than a message, better than a message.',
		'Evening run, 5 km, no watch. Felt faster.',
		'Watered the plants and cleaned the keyboard. Small wins.',
		'Closed the week with a clean desk and an empty inbox.',
	];
	const ideas = [
		'Wind through the bamboo; the paper still holds the afternoon light.',
		'A shorter queue is a shorter wait.',
		'Measure twice, tile once.',
		'Slow is smooth, smooth is fast.',
		'Every diagram is a claim about what can be ignored.',
		'The tail block is small, late, and expensive.',
		'Name the thing and the thing is yours.',
		'Latency is a queue you did not notice.',
		'Paper first, pixels second.',
		'A good baseline is half the result.',
		'Write the refutation before the conclusion.',
		'The notebook remembers what the mind drops.',
		'Bamboo bends; the record stays.',
		'Draw the queue before you draw the chip.',
		'Every measurement is a comparison.',
		'Sunlight on paper is a kind of cache.',
		'Keep the question longer than the answer.',
		'Small batches, short waits.',
		'The idle cycle is the one you forgot to measure.',
		'Quiet afternoon, loud hypothesis.',
	];
	const thinking = [
		['Question: why does the queue idle between bursts?', 'Evidence: the profiler shows a 4 ms gap after every eighth read.', 'Conclusion: the tail block runs alone; merging it into the last full block removes the gap.'],
		['Question: does a wider tile reduce read traffic or just move it?', 'Evidence: transactions fell 38% while the L2 hit rate stayed flat.', 'Conclusion: the wider tile saves reads without changing reuse; keep it.'],
		['Question: is the 1.25x end-to-end gain real or noise?', 'Evidence: 50 alternated runs, p50 20 ms to 16 ms, spread under 2%.', 'Conclusion: the gain is real and bounded by the fixed 12 ms transfer.'],
		['Question: why did occupancy drop when the tile grew?', 'Evidence: registers per thread went from 24 to 48 at 16x16.', 'Conclusion: the larger tile trades occupancy for reuse; it lost that trade.'],
		['Question: can the branch-free version replace the reference?', 'Evidence: identical outputs on all boundary sizes, 11% fewer cycles.', 'Conclusion: yes, once the lesson notes are updated.'],
	];
	const work = [
		'Weekly review: the queue experiment is done, the divergence chapter is half written.',
		'Retrospective: the tail block fix took two days, not two hours. Estimates need a baseline.',
		'Shipped the second measurement pass and archived the first run.',
		'Weekly review: three results, two open questions, one stale note to rewrite.',
		'Retrospective: alternating A and B runs caught a clock drift that a single run hid.',
		'Planned next week: finish the divergence chapter, start the attention workload map.',
		'Weekly review: the reading notes are more useful than expected; keep them short.',
		'Retrospective: the first speed-up was fake because the baseline was wrong. Baselines first.',
		'Closed three open questions; two were answered by rereading old records.',
		'Weekly review: slower week, steadier notes.',
		'Retrospective: the shared notebook format saved an hour of merging.',
		'Planned next week: one experiment, one chapter, fewer meetings.',
		'Weekly review: the 8-record day was the day the tail block finally made sense.',
		'Retrospective: writing the refutation first killed two bad ideas early.',
		'Weekly review: three weeks of notes now read as one story.',
	];
	const picture = [
		'The five observation scales from [[00 Start Here]]. ![[Compute Map.svg]]',
		'Stride versus effective bandwidth, drawn by hand. ![[Memory Comparison.svg]]',
		'Where the money goes at data-center scale. ![[Data Center Revenue.svg]]',
		'Address sectors as drawn in the course. ![[Address Sectors.svg]]',
		'The compute map again, with the tail block marked in the margin. ![[Compute Map.svg]]',
		'Memory comparison pinned above the desk. ![[Memory Comparison.svg]]',
		'The revenue chart pairs with the market ledger. ![[Data Center Revenue.svg]]',
		'Address sectors sketched from memory. ![[Address Sectors.svg]]',
		'The observation scales, annotated with today\'s queue numbers. ![[Compute Map.svg]]',
		'Bandwidth figure for the retrospective. ![[Memory Comparison.svg]]',
	];
	const special = [
		'A list inside a memo:<br>  - first<br>  - second<br>  - third',
		'Inline `code` and a [link](https://example.invalid/a).',
		'An escaped symbol: \\# not a tag, and a #real one.',
		'Emoji check: done ✅, next 🔺, aim 🎯.',
		'One line<br>and another with a [[2026-12-19|yesterday\'s note]].',
		'Bold **text**, *italics* and ==highlight==.',
		'A blockquote:<br>> quoted line',
		'Numbered steps:<br>  1. read<br>  2. write<br>  3. verify',
		'Supercalifragilisticexpialidociousandevenlongerstillwithoutanyspacesatall',
		'Underscores_in_words and a #tag/with/depth and another #tag.',
	];
	const pools = [
		['tech', tech, 30, '#research/gpu'], ['reading', reading, 25, '#reading'], ['daily', daily, 25, '#life'],
		['ideas', ideas, 20, '#idea'], ['work', work, 15, '#work'], ['picture', picture, 10, '#lab/figure'], ['special', special, 10, '#lab/format'],
	];
	// Draw without replacement; short pools recycle with a suffix so counts stay exact.
	const draw = (pool, count, label) => {
		const chosen = [];
		let bag = [];
		while (chosen.length < count) {
			if (!bag.length) bag = pool.map((_, i) => i);
			const index = bag.splice(Math.floor(random() * bag.length), 1)[0];
			chosen.push(chosen.length >= pool.length ? pool[index] + ' (' + label + ' note ' + (chosen.length + 1) + ')' : pool[index]);
		}
		return chosen;
	};
	const items = [];
	for (const [name, pool, count, tag] of pools) {
		if (name === 'thinking') continue;
		for (const text of draw(pool, count, name)) items.push({ text, tag, topic: name });
	}
	// Some lab records get a parent tag so the tag tree has depth.
	for (const item of items) if (item.topic === 'tech' && /#research\/gpu$/.test(item.tag) && random() < 0.5) item.tag = '#lab/gpu';
	const sessions = thinking.map((group) => group.map((text) => ({ text, tag: '#think', topic: 'thinking' })));
	for (let i = items.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[items[i], items[j]] = [items[j], items[i]];
	}
	const roles = new Map([[119, 'anchor'], [112, 'eight'], [midnightOffset, 'midnight'], ...sessionOffsets.map((n) => [n, 'session'])]);
	let cursor = 0;
	const perDay = new Map();
	for (const n of days) {
		const list = [];
		for (let i = 0; i < counts.get(n); i++) {
			if (roles.get(n) === 'session' && i < 3) list.push(sessions[sessionOffsets.indexOf(n)][i]);
			else list.push(items[cursor++]);
		}
		perDay.set(n, list);
	}
	if (cursor !== items.length) fail('Dataset size is not 150.');
	// Times: the anchor keeps 08:32/10:15/10:24; the midnight day runs 23:46, 23:58, 00:07.
	const anchorTimes = ['08:32', '10:15', '10:24'];
	const midnightTimes = ['23:46', '23:58', '00:07'];
	const hours = ['06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22'];
	const records = [];
	for (const [n, list] of perDay) {
		const day = dates[n];
		let times;
		if (n === 119) times = anchorTimes.slice();
		else if (n === midnightOffset) times = midnightTimes.slice();
		else {
			times = [];
			while (times.length < list.length) {
				const t = hours[Math.floor(random() * hours.length)] + ':' + String(Math.floor(random() * 60)).padStart(2, '0');
				if (!times.includes(t)) times.push(t);
			}
			times.sort();
		}
		list.forEach((item, i) => records.push({ ...item, day, time: times[i] }));
	}
	records.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
	return records.map((record, i) => {
		const body = record.text.includes('#') ? record.text : record.text + ' ' + record.tag;
		return { id: 'gc-memo-' + String(i + 1).padStart(3, '0'), topic: record.topic, day: record.day, time: record.time, body, line: '- ' + record.time + ' ' + body };
	});
}

function readManifest() {
	if (!existsSync(manifestPath)) return { version: 1, anchor: '', created: [], entries: [] };
	try {
		const data = JSON.parse(readFileSync(manifestPath, 'utf8'));
		return data && Array.isArray(data.entries) ? { version: 1, anchor: '', created: [], ...data } : { version: 1, anchor: '', created: [], entries: [] };
	} catch {
		return { version: 1, anchor: '', created: [], entries: [] };
	}
}
function saveManifest(manifest) {
	mkdirSync(manifestDir, { recursive: true });
	const temp = manifestPath + '.tmp';
	writeFileSync(temp, JSON.stringify(manifest, null, 2) + '\n');
	renameSync(temp, manifestPath);
}
function write(day, text) {
	const target = join(daily, day + '.md');
	if (lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Refusing a symbolic link: ' + day);
	const temp = target + '.seed-tmp';
	writeFileSync(temp, text);
	renameSync(temp, target);
}
const read = (day) => readFileSync(join(daily, day + '.md'), 'utf8');

if (values.revert) {
	const manifest = readManifest();
	let removed = 0, kept = 0;
	const byDay = new Map();
	for (const entry of manifest.entries) {
		if (entry.status !== 'applied') continue;
		byDay.set(entry.day, [...byDay.get(entry.day) ?? [], entry]);
	}
	for (const [day, entries] of byDay) {
		if (!existsSync(join(daily, day + '.md'))) { kept += entries.length; continue; }
		const current = read(day);
		const rows = split(current);
		// Only lines that still match the recorded digest are removed.
		for (const entry of entries) {
			const index = rows.findIndex((row) => row === entry.line && digest(row) === entry.digest);
			if (index < 0) { kept++; continue; }
			rows.splice(index, 1);
			removed++;
		}
		const rest = rows.join(eolOf(current));
		const body = split(rest);
		const [start, end] = section(body);
		// Drop the heading when the seed created this note and the section is now empty;
		// a note the user extended keeps its other sections.
		const text = manifest.created.includes(day) && start >= 0 && !body.slice(start, end).join('').trim()
			? [...body.slice(0, start - 1), ...body.slice(end)].join(eolOf(current)).replace(/^\s+/, '') : rest;
		write(day, text);
	}
	// Delete notes the seed created that are now empty; keep anything a user added.
	for (const day of manifest.created) {
		const path = join(daily, day + '.md');
		if (existsSync(path) && !readFileSync(path, 'utf8').trim()) unlinkSync(path);
	}
	saveManifest({ version: 1, anchor: '', created: [], entries: [] });
	console.log('Reverted ' + removed + ' record(s); ' + kept + ' edited or missing record(s) kept.');
	process.exit(0);
}

const manifest = readManifest();
if (manifest.anchor && manifest.anchor !== anchor)
	fail('Anchor changed from ' + manifest.anchor + ' to ' + anchor + '. Run --revert first so a second dataset is not seeded.');
const dataset = generate(anchor);
// Course notes that already hold their own content keep their dates; records
// that would land there move to the nearest earlier free day instead.
const course = new Set(readdirSync(daily).filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name) && name !== anchor + '.md' && !manifest.entries.some((e) => e.day === name.slice(0, -3))).map((name) => name.slice(0, -3)));
const shift = (day, n) => new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10) + n)).toISOString().slice(0, 10);
const taken = new Set([anchor, shift(anchor, -7)]);
// A record that would land on a course note moves to the nearest earlier day
// that is neither a course note, the anchor nor already taken.
const free = (day) => {
	let candidate = day;
	while (course.has(candidate) || taken.has(candidate)) candidate = shift(candidate, -1);
	taken.add(candidate);
	return candidate;
};
const byDay = new Map();
for (const record of dataset) {
	const day = course.has(record.day) ? free(record.day) : record.day;
	byDay.set(day, [...byDay.get(day) ?? [], record]);
}
const summary = { added: 0, reused: 0, conflicts: [], skipped: [] };
const previous = new Map(manifest.entries.map((entry) => [entry.id, entry]));
for (const day of [...byDay.keys()].sort()) {
	const records = byDay.get(day);
	const path = join(daily, day + '.md');
	const text = existsSync(path) ? read(day) : '';
	const rows = split(text);
	const [start, end] = text.trim() ? section(rows) : [-1, -1];
	if (start === -2) { summary.skipped.push(day + ': duplicate "## memos" heading'); continue; }
	const present = new Set(start >= 0 ? rows.slice(start, end) : rows);
	const usedTimes = new Set((start >= 0 ? rows.slice(start, end) : []).map(timeOf).filter(Boolean));
	const additions = [];
	for (const record of records) {
		const known = previous.get(record.id);
		if (present.has(record.line)) { summary.reused++; if (known && known.status === 'conflict') known.status = 'applied'; continue; }
		// The same record was written before but no longer matches: a user edit, never overwritten.
		if (known && (known.status === 'applied' || known.status === 'conflict')) {
			if (known.status === 'applied') summary.conflicts.push(day + ': ' + record.id + ' was edited');
			known.status = 'conflict';
			continue;
		}
		if (usedTimes.has(record.time)) { summary.conflicts.push(day + ': ' + record.id + ' time ' + record.time + ' already used'); continue; }
		additions.push(record);
	}
	if (!additions.length) continue;
	let next;
	if (start >= 0) {
		const at = end > start && !rows[end - 1].trim() ? end - 1 : end;
		rows.splice(at, 0, ...additions.map((r) => r.line));
		next = rows.join(eolOf(text));
	} else if (!text.trim()) next = [heading, ...additions.map((r) => r.line), ''].join('\n');
	else {
		const eol = eolOf(text);
		next = (text.replace(/\s+$/, '') + eol + eol + [heading, ...additions.map((r) => r.line)].join(eol) + eol);
	}
	if (applying) {
		// Record intent, re-read and compare, then write through a temp file.
		const entries = additions.map((r) => ({ id: r.id, day, time: r.time, status: 'pending', digest: digest(r.line), line: r.line }));
		manifest.entries.push(...entries);
		saveManifest(manifest);
		if (existsSync(path) && read(day) !== text) throw new Error(day + ' changed while seeding. Rerun the script.');
		write(day, next);
		if (!text.trim()) manifest.created.push(day);
		for (const entry of entries) entry.status = 'applied';
	}
	summary.added += additions.length;
}
if (applying) saveManifest({ ...manifest, anchor, created: [...new Set(manifest.created)] });
console.log((applying ? 'Applied' : 'Dry run') + ': new ' + summary.added + ', reused ' + summary.reused + ', conflicts ' + summary.conflicts.length + ', skipped ' + summary.skipped.length);
for (const line of summary.conflicts) console.log('  conflict  ' + line);
for (const line of summary.skipped) console.log('  skip      ' + line);
if (!applying) console.log('Preview only. Re-run with --apply to write ' + summary.added + ' record(s).');
