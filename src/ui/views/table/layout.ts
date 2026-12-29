import type { GCTask, TaskTableField } from '../../../types';
import type { TaskCardConfig } from '../../../components/TaskCard/TaskCardConfig';
import { isChineseLanguage } from '../../../i18n/i18n';
import { isCustomKey } from '../taskTable/query/preferences';

export const copy = (zh: string, en: string) => isChineseLanguage() ? zh : en;

export interface Field {
	id: TaskTableField;
	label: string;
	width: number;
	hiddenBySetting?: boolean;
}
export interface Column {
	id: TaskTableField;
	width: number;
	visible: boolean;
}
export interface Layout {
	density: 32 | 40 | 48;
	columns: Column[];
}
export interface TablePreferences {
	version: 1;
	mode: 'table' | 'cards';
	layout: Layout;
	active?: string;
	saved: { name: string; layout: Layout }[];
}

const definitions: [TaskTableField, number, string, string][] = [
	['description', 300, '任务名称', 'Task'],
	['priority', 88, '优先级', 'Priority'],
	['dueDate', 144, '截止', 'Due'],
	['project', 128, '项目', 'Project'],
	['tags', 160, '标签', 'Tags'],
	['status', 108, '状态', 'Status'],
	['progress', 108, '进度', 'Progress'],
	['parent', 180, '父任务', 'Parent'],
	['repeat', 152, '重复', 'Repeat'],
	['startDate', 144, '开始', 'Start'],
	['scheduledDate', 144, '计划', 'Scheduled'],
	['createdDate', 144, '创建', 'Created'],
	['completionDate', 144, '完成', 'Completed'],
	['cancelledDate', 144, '取消', 'Cancelled'],
	['fileName', 168, '来源文件', 'Source file'],
	['filePath', 240, '路径', 'Path'],
	['lineNumber', 88, '行号', 'Line'],
	['format', 110, '格式', 'Format'],
	['warning', 200, '警告', 'Warning'],
];

export function fieldsFor(tasks: readonly GCTask[], display?: Pick<TaskCardConfig,'showPriority'|'showTags'>): Field[] {
	const fields: Field[] = definitions.map(([id,width,zh,en]) => ({
		id, width, label:copy(zh,en),
		hiddenBySetting:(id === 'priority' && display?.showPriority === false) || (id === 'tags' && display?.showTags === false),
	}));
	const keys = new Set<string>();
	for (const task of tasks) {
		for (const {key} of task.metadataFields ?? []) {
			if (isCustomKey(key)) keys.add(key);
		}
	}
	for (const key of keys) fields.push({id:`meta:${key}`, label:key, width:144});
	return fields;
}

const presets = {
	daily: ['priority','dueDate','project','tags'],
	projects: ['project','status','progress','parent','priority','dueDate'],
	time: ['startDate','scheduledDate','dueDate','repeat','priority'],
	review: ['completionDate','status','project','createdDate','cancelledDate'],
	vault: ['fileName','filePath','lineNumber','format','tags','warning'],
} satisfies Record<string, TaskTableField[]>;

export type Preset = keyof typeof presets;

export function preset(id: Preset, fields: Field[]): Layout {
	const visible: TaskTableField[] = ['description', ...presets[id]];
	const order = new Set([...visible, ...fields.map(f=>f.id)]);
	const map = new Map(fields.map(f=>[f.id,f]));
	return {
		density:40,
		columns:Array.from(order, key => ({id:key, width:map.get(key)!.width, visible:visible.includes(key)})),
	};
}

/** Display settings temporarily mask columns without changing the user's layout. */
export function visibleColumns(layout: Layout, fields: Field[] = []) {
	const hidden = fields.filter(f=>f.hiddenBySetting);
	return layout.columns.filter(c=>c.visible && !hidden.some(f=>f.id === c.id));
}
export const minWidth = (id: TaskTableField) => id === 'description' ? 180 : 72;
export const clampWidth = (id: TaskTableField, width: number) => Math.min(720, Math.max(minWidth(id), Math.round(width)));

function readLayout(raw: unknown, fallback: Layout): Layout {
	const value = raw as Partial<Layout> | null;
	if (!Array.isArray(value?.columns)) return fallback;
	const remaining = new Map(fallback.columns.map(c=>[c.id,c]));
	const columns: Column[] = [];
	for (const item of value.columns) {
		const field = remaining.get(item?.id);
		if (!field) continue;
		remaining.delete(field.id);
		columns.push({
			id:field.id, width:Number.isFinite(item.width) ? clampWidth(field.id,item.width) : field.width,
			visible:field.id === 'description' || (typeof item.visible === 'boolean' ? item.visible : field.visible),
		});
	}
	columns.push(...remaining.values());
	const title = columns.findIndex(c=>c.id === 'description');
	columns.unshift(...columns.splice(title,1));
	return {density:value.density === 32 || value.density === 48 ? value.density : 40, columns};
}

export function readTable(raw: unknown, fields: Field[]): TablePreferences {
	const input = raw as Partial<TablePreferences> | null;
	const fallback = preset('daily', fields);
	const saved: TablePreferences['saved'] = [];
	const names = new Set<string>();
	if (Array.isArray(input?.saved)) {
		for (const item of input.saved) {
			if (typeof item?.name !== 'string' || !item.name.trim() || names.has(item.name.trim())) continue;
			const name = item.name.trim();
			names.add(name);
			saved.push({name,layout:readLayout(item.layout,fallback)});
		}
	}
	return {
		version:1, mode:input?.mode === 'cards' ? 'cards' : 'table',
		active:saved.some(s=>s.name === input?.active) ? input?.active : undefined,
		layout:readLayout(input?.layout,fallback), saved,
	};
}

export function saveLayout(table: TablePreferences, input: string): TablePreferences {
	const name = input.trim();
	if (!name) return table;
	return {...table, active:name, saved:[...table.saved.filter(item=>item.name !== name), {name,layout:table.layout}]};
}

export function patchColumn(layout: Layout, id: TaskTableField, patch: Partial<Omit<Column,'id'>>): Layout {
	const columns = layout.columns.map(c => c.id !== id ? c : {
		id, width:patch.width === undefined ? c.width : clampWidth(id,patch.width),
		visible:id === 'description' || (patch.visible ?? c.visible),
	});
	return {...layout,columns};
}

/** Insert before an identity, or at the end. Hidden columns keep their position in the full sequence. */
export function moveColumn(layout: Layout, id: TaskTableField, before?: TaskTableField): Layout {
	if (id === 'description' || before === 'description' || id === before) return layout;
	const item = layout.columns.find(c=>c.id === id);
	if (!item) return layout;
	const columns = layout.columns.filter(c=>c !== item);
	const at = before ? columns.findIndex(c=>c.id === before) : columns.length;
	if (at < 0) return layout;
	columns.splice(at,0,item);
	return {...layout,columns};
}
