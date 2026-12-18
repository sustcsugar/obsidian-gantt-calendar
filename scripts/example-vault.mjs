import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'example-vault');
const output = join(root, 'artifacts');
const now = new Date();
const delta = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.parse('2026-12-19');
const shift = text => text.replace(/\d{4}-\d{2}-\d{2}/g, day =>
	new Date(Date.parse(day) + delta).toISOString().slice(0, 10));

// Only ship reviewed notes. Never clone host settings, plugin state or personal notes.
const notes = [
	'00 从这里开始', '项目/发布列车', '项目/任务工作台', '项目/里程碑',
	'实验/执行模型', '实验/分块矩阵乘', '实验/边界验证', '实验/访存预算', '实验/性能复盘',
	'DailyNotes/2026-12-18', 'DailyNotes/2026-12-19', 'DailyNotes/2026-12-20',
];
mkdirSync(output, { recursive: true });
const vault = mkdtempSync(join(output, 'GPGPU-' + shift('2026-12-19') + '-'));
for (const name of notes) {
	const dest = join(vault, shift(name) + '.md');
	mkdirSync(dirname(dest), { recursive: true });
	writeFileSync(dest, shift(readFileSync(join(source, name + '.md'), 'utf8')));
}
const config = join(vault, '.obsidian');
const plugin = join(config, 'plugins', 'gantt-calendar');
mkdirSync(plugin, { recursive: true });
for (const name of ['daily-notes.json', 'community-plugins.json']) {
	copyFileSync(join(source, '.obsidian', name), join(config, name));
}
for (const name of ['main.js', 'manifest.json', 'styles.css']) {
	copyFileSync(join(root, name), join(plugin, name));
}
writeFileSync(join(plugin, 'data.json'), JSON.stringify({
	globalTaskFilter: '🎯 ',
	enabledTaskFormats: ['tasks', 'dataview'],
	enableTaskHierarchy: true,
	dailyNotePath: 'DailyNotes',
	recurringTaskDisplayLimit: 5,
}, null, 2));
console.log(vault);
