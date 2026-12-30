import { ESLint } from 'eslint';
import assert from 'node:assert/strict';
const lint = new ESLint();
for (const [path, code, expected] of [
	['src/ui/views/DayView.tsx', 'const x = <div title="hint"/>, y = <Button title="hint"/>', ['tooltip','tooltip']],
	['src/ui/views/DayView.tsx', 'const attrs = { title:"hint" }; const x = <span {...attrs}/>', ['tooltip']],
	['src/ui/views/DayView.tsx', 'const x = <Modal title="New"/>, y = <Button tooltip="Save"/>', []],
	['src/TaskStore.ts', `const el = document.createElement('span'); const key = 'title';
		el.title = 'hint'; el[key] = 'hint'; el.setAttr('title','a'); el.setAttribute(key,'b');
		el.setAttrs({title:'hint'}); el.createEl('a',{attr:{title:'hint'}});`, Array(6).fill('tooltip')],
	['src/TaskStore.ts', "const note = {title:'a'}; note.title = 'b'; modal.setTitle(note.title)", []],
	['src/ui/views/DayView.tsx', 'const x = <div className="gc-example__item" />', ['bem']],
	[
		'src/ui/views/DayView.tsx',
		"const x='gc-example__item'; const y=<div className={classes.root} onClick={fn} />",
		[],
	],
	[
		'src/TaskStore.ts',
		"el.addClass('gc-example__item'); const r=/bad/; new RegExp('bad')",
		['bem', 'regex', 'regex'],
	],
	[
		'src/ui/views/DayView.tsx',
		"el.createDiv(); el.addEventListener('click', fn); el.innerHTML = ''",
		['dom', 'dom', 'dom'],
	],
	['src/ui/components/Icon.tsx', 'el.createDiv()', []],
	['src/gantt/wrappers/drawBar.ts', "doc.createElementNS(ns,'rect')", []],
	['src/utils/RegularExpressions.ts', 'const r=/allowed/', []],
	['tests/calendarHierarchy.test.ts', "el.createDiv('gc-example__item'); const r=/allowed/", []],
]) {
	const [result] = await lint.lintText(code, { filePath: path });
	assert(!result.fatalErrorCount && !result.messages.some((m) => m.ruleId === null), path);
	assert.deepEqual(
		result.messages.filter((m) => m.ruleId === 'project/conventions').map((m) => m.messageId),
		expected,
		path,
	);
}
console.log('ESLint TS/TSX fixtures passed');
