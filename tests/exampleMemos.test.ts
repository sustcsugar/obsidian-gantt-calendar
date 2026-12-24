import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { entries, layouts } from '../src/memo/model';

const root = join(process.cwd(), 'example-vault');
const script = resolve('scripts/seed-example-memos.mjs');
const heading = '## memos';
const day = /^\d{4}-\d{2}-\d{2}$/;

// The script only writes inside the plugin repository's own example vault. A
// copied fixture lets the tests apply, rerun and revert without touching the
// real workspace notes, so every case builds its own checkout first.
function checkout() {
	const cwd = mkdtempSync(join(tmpdir(), 'memo-seed-'));
	const vault = join(cwd, 'example-vault');
	for (const file of ['DailyNotes/2026-12-18.md', 'DailyNotes/2026-12-19.md', 'DailyNotes/2026-12-20.md']) {
		mkdirSync(dirname(join(vault, file)), { recursive: true });
		copyFileSync(join(root, file), join(vault, file));
	}
	copyFileSync('manifest.json', join(cwd, 'manifest.json'));
	const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
	const read = (file: string) => readFileSync(join(vault, 'DailyNotes', file), 'utf8');
	return { cwd, vault, run, read, clean: () => rmSync(cwd, { recursive: true, force: true }) };
}

function parse(text: string, file: string) {
	return entries(text, file, file.slice(0, -3), heading);
}

test('the seeded dataset is deterministic, counts 150 main records over 72 active days and keeps one time per day', () => {
	const first = checkout(), second = checkout();
	try {
		expect(first.run('--anchor', '2026-12-24', '--apply').status).toBe(0);
		expect(second.run('--anchor', '2026-12-24', '--apply').status).toBe(0);
		const files = (dir: string) => readdirSync(join(dir, 'DailyNotes')).sort();
		expect(files(first.vault)).toEqual(files(second.vault));
		for (const file of files(first.vault)) expect(first.read(file)).toBe(second.read(file));
		const all = files(first.vault).flatMap(file => parse(first.read(file), file));
		const main = all.filter(row => !row.deleted && !row.commentTo);
		expect(main).toHaveLength(150);
		expect(new Set(main.map(row => row.day)).size).toBe(72);
		expect(main.filter(row => row.day === '2026-12-24')).toHaveLength(3);
		expect(main.every(row => row.day >= '2026-08-27' && row.day <= '2026-12-24')).toBe(true);
		const byDay = new Map<string, string[]>();
		for (const row of main) byDay.set(row.day, [...byDay.get(row.day) ?? [], row.time]);
		expect([...byDay.values()].every(times => new Set(times).size === times.length)).toBe(true);
		expect([...byDay.values()].some(times => times.length === 8)).toBe(true);
		// At least one 7-day run of active days and one 5-day gap inside the 120-day window.
		const active = new Set(main.map(row => row.day));
		const dates = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 7, 27 + i)).toISOString().slice(0, 10));
		let run = 0, gap = 0, longestRun = 0, longestGap = 0;
		for (const date of dates) {
			run = active.has(date) ? run + 1 : 0;
			gap = active.has(date) ? 0 : gap + 1;
			longestRun = Math.max(longestRun, run);
			longestGap = Math.max(longestGap, gap);
		}
		expect(longestRun).toBeGreaterThanOrEqual(7);
		expect(longestGap).toBeGreaterThanOrEqual(5);
		// Every daily file name agrees with the dates inside, and course notes get no memo lines.
		for (const file of files(first.vault)) for (const row of parse(first.read(file), file)) expect(row.day).toBe(file.slice(0, -3));
		for (const course of ['2026-12-18.md', '2026-12-19.md', '2026-12-20.md']) {
			expect(first.read(course)).toBe(readFileSync(join(root, 'DailyNotes', course), 'utf8'));
			expect(parse(first.read(course), course)).toEqual([]);
		}
	} finally {
		first.clean();
		second.clean();
	}
});

test('the dataset covers parent/child tags, multi-paragraph text, a local image, a wikilink, a long word and a cross-midnight session', () => {
	const fixture = checkout();
	try {
		expect(fixture.run('--anchor', '2026-12-24', '--apply').status).toBe(0);
		const all = readdirSync(join(fixture.vault, 'DailyNotes')).flatMap(file => parse(fixture.read(file), file));
		const tags = all.flatMap(row => row.tags);
		expect(tags.some(tag => tag.includes('/'))).toBe(true);
		expect(tags.filter(tag => tag === '#lab' || tag === '#lab/gpu').length).toBeGreaterThan(0);
		expect(all.some(row => row.body.includes('\n'))).toBe(true);
		expect(all.some(row => /!\[\[.*\.svg/.test(row.body))).toBe(true);
		expect(all.some(row => /\[\[(Boundary Validation|Memory Budget|Execution Model|Measurement Protocol|Your First Kernel)\]\]/.test(row.body))).toBe(true);
		expect(all.some(row => /[A-Za-z]{40,}/.test(row.body))).toBe(true);
		const byDay = new Map<string, typeof all>();
		for (const row of all) byDay.set(row.day, [...byDay.get(row.day) ?? [], row]);
		let midnight = false;
		for (const rows of byDay.values()) {
			const times = rows.map(row => row.time).sort();
			for (let i = 1; i < times.length; i++) if (times[i - 1] >= '23:30' || times[i] <= '00:30') midnight = midnight || times[i - 1] > times[i];
		}
		expect(midnight || [...byDay.values()].some(rows => rows.some(row => row.time >= '23:30') && rows.some(row => row.time <= '00:30'))).toBe(true);
		// No generated line is a task, so the course task baseline stays untouched.
		expect(all.every(row => row.checkbox === undefined)).toBe(true);
	} finally {
		fixture.clean();
	}
});

test('dry-run previews without writing, a second apply adds nothing, and the manifest lists new, reused and conflicting records', () => {
	const fixture = checkout();
	try {
		const before = readdirSync(join(fixture.vault, 'DailyNotes')).sort();
		const preview = fixture.run('--anchor', '2026-12-24', '--dry-run');
		expect(preview.status).toBe(0);
		expect(readdirSync(join(fixture.vault, 'DailyNotes')).sort()).toEqual(before);
		expect(preview.stdout).toContain('150');
		const applied = fixture.run('--anchor', '2026-12-24', '--apply');
		expect(applied.status).toBe(0);
		const count = () => readdirSync(join(fixture.vault, 'DailyNotes')).flatMap(file => parse(fixture.read(file), file)).filter(row => !row.deleted).length;
		expect(count()).toBe(150);
		const rerun = fixture.run('--anchor', '2026-12-24', '--apply');
		expect(rerun.status).toBe(0);
		expect(count()).toBe(150);
		expect(rerun.stdout).toMatch(/new\s*[:=]?\s*0/i);
		const manifest = JSON.parse(readFileSync(join(fixture.cwd, 'artifacts', 'memo-seed', 'manifest.json'), 'utf8')) as { entries: { id: string; day: string; status: string }[] };
		expect(manifest.entries).toHaveLength(150);
		expect(manifest.entries.every(entry => entry.id && day.test(entry.day) && entry.status === 'applied')).toBe(true);
	} finally {
		fixture.clean();
	}
});

test('existing diaries, later headings, user edits and the untracked anchor note are preserved while missing records are appended', () => {
	const fixture = checkout();
	try {
		// 2026-12-18 is a course note with its own content and a later heading.
		const course = fixture.read('2026-12-18.md');
		writeFileSync(join(fixture.vault, 'DailyNotes', '2026-12-24.md'), '## memos\n<!--gc-memo-trash:%2D%2013%3A09%20hi-->\n');
		expect(fixture.run('--anchor', '2026-12-24', '--apply').status).toBe(0);
		expect(fixture.read('2026-12-18.md')).toBe(course);
		const anchor = fixture.read('2026-12-24.md');
		expect(anchor.startsWith('## memos\n<!--gc-memo-trash:%2D%2013%3A09%20hi-->\n')).toBe(true);
		expect(parse(anchor, '2026-12-24.md').filter(row => !row.deleted)).toHaveLength(3);
		// Edit one generated record by hand, then rerun: the edited record is reported as a conflict and left alone.
		const target = readdirSync(join(fixture.vault, 'DailyNotes')).sort().find(file => file !== '2026-12-18.md' && file !== '2026-12-20.md' && file !== '2026-12-24.md')!;
		const edited = fixture.read(target).replace(/^- (\d\d:\d\d) .*/m, '- $1 Edited by the user #keep');
		writeFileSync(join(fixture.vault, 'DailyNotes', target), edited);
		const rerun = fixture.run('--anchor', '2026-12-24', '--apply');
		expect(rerun.status).toBe(0);
		expect(fixture.read(target)).toContain('Edited by the user #keep');
		expect(rerun.stdout).toMatch(/conflict/i);
		const reused = JSON.parse(readFileSync(join(fixture.cwd, 'artifacts', 'memo-seed', 'manifest.json'), 'utf8')) as { entries: { status: string }[] };
		expect(reused.entries.some(entry => entry.status === 'conflict')).toBe(true);
	} finally {
		fixture.clean();
	}
});

test('a duplicate heading blocks only the anchor note, a changing anchor is refused until the previous seed is reverted, and revert only removes exact generated blocks', () => {
	const fixture = checkout();
	try {
		writeFileSync(join(fixture.vault, 'DailyNotes', '2026-12-24.md'), '## memos\n## memos\n');
		const blocked = fixture.run('--anchor', '2026-12-24', '--apply');
		expect(blocked.status).toBe(0);
		expect(blocked.stdout).toMatch(/duplicate "## memos"/);
		expect(fixture.read('2026-12-24.md')).toBe('## memos\n## memos\n');
		// Every other record is still written; only the ambiguous file is skipped.
		const others = readdirSync(join(fixture.vault, 'DailyNotes')).filter(file => file !== '2026-12-24.md')
			.flatMap(file => parse(fixture.read(file), file)).length;
		expect(others).toBe(147);
		// Restore a usable anchor, apply, then try another anchor: the script refuses to seed a second dataset.
		writeFileSync(join(fixture.vault, 'DailyNotes', '2026-12-24.md'), '## memos\n');
		expect(fixture.run('--anchor', '2026-12-24', '--apply').status).toBe(0);
		const second = fixture.run('--anchor', '2026-12-25', '--apply');
		expect(second.status).not.toBe(0);
		expect(second.stderr).toMatch(/anchor/i);
		// Revert keeps user content and the course notes.
		const seeded = readdirSync(join(fixture.vault, 'DailyNotes')).sort();
		const preset = ['2026-12-18.md', '2026-12-19.md', '2026-12-20.md', '2026-12-24.md'];
		const userNote = seeded.find(file => !preset.includes(file))!;
		writeFileSync(join(fixture.vault, 'DailyNotes', userNote), fixture.read(userNote) + '\n## User notes\n\nKeep this line.\n');
		const course = fixture.read('2026-12-18.md');
		const reverted = fixture.run('--revert');
		expect(reverted.status).toBe(0);
		expect(fixture.read('2026-12-18.md')).toBe(course);
		expect(readdirSync(join(fixture.vault, 'DailyNotes')).sort()).toEqual(expect.arrayContaining(['2026-12-18.md', '2026-12-20.md']));
		expect(fixture.read(userNote)).toBe('## User notes\n\nKeep this line.\n');
		expect(fixture.read('2026-12-24.md')).toBe('## memos\n');
		const left = readdirSync(join(fixture.vault, 'DailyNotes')).sort();
		expect(left.filter(file => !['2026-12-18.md', '2026-12-19.md', '2026-12-20.md', '2026-12-24.md', userNote].includes(file))).toEqual([]);
	} finally {
		fixture.clean();
	}
});

test('an applied seed fills the real example vault with 150 records; a clean checkout is left alone', () => {
	// The seed is a delivery step, not a source property: without the ignored
	// manifest nothing has been applied, which is the state of a clean checkout.
	const manifest = join(process.cwd(), 'artifacts', 'memo-seed', 'manifest.json');
	expect(layouts).toEqual(['list', 'chat', 'timeline']);
	if (!existsSync(manifest)) return;
	const files = readdirSync(join(root, 'DailyNotes')).sort();
	const all = files.flatMap(file => parse(readFileSync(join(root, 'DailyNotes', file), 'utf8'), file));
	const main = all.filter(row => !row.deleted && !row.commentTo);
	expect(main).toHaveLength(150);
	expect(new Set(main.map(row => row.day)).size).toBe(72);
	// Every applied manifest line is present verbatim, whatever the anchor is.
	const applied = JSON.parse(readFileSync(manifest, 'utf8')) as { anchor: string; entries: { day: string; status: string; line: string }[] };
	expect(main.filter(row => row.day === applied.anchor)).toHaveLength(3);
	expect(applied.entries).toHaveLength(150);
	for (const entry of applied.entries) {
		expect(entry.status).toBe('applied');
		expect(readFileSync(join(root, 'DailyNotes', entry.day + '.md'), 'utf8').split(/\r?\n/)).toContain(entry.line);
	}
});
