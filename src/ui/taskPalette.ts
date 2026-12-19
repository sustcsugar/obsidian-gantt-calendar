import type { CSSProperties } from 'react';
import { DEFAULT_TASK_STATUSES, getStatusColor, type TaskStatus } from '../tasks/taskStatus';

type Palette = { taskStatuses?: TaskStatus[] };
type Binding = { count: number; apply: () => void; dispose: () => void };
const documents = new WeakMap<Palette, Map<Document, Binding>>();

// Encode arbitrary custom keys without interpolating them into CSS syntax.
function token(key: string): string {
	return '--gc-status-' + Array.from(key, ch => ch.codePointAt(0)?.toString(16)).join('-');
}

export function taskPaletteStyle(status?: string): CSSProperties | undefined {
	if (!status) return undefined;
	const name = token(status);
	return {
		'--task-bg-color': 'var(' + name + '-bg)',
		'--task-text-color': 'var(' + name + '-text)',
	} as CSSProperties;
}

// Portals inherit from the same document as the view. Pop-out windows own
// separate bodies and theme observers. Remove the variables with the last view.
export function bindTaskPalette(doc: Document | undefined, settings: Palette): () => void {
	if (!doc?.body) return () => {};
	const bindings = documents.get(settings) ?? new Map<Document, Binding>();
	documents.set(settings, bindings);
	let entry = bindings.get(doc);
	if (!entry) {
		const body = doc.body;
		let names = new Set<string>();
		const apply = () => {
			const mode = body.classList.contains('theme-dark') ? 'dark' : 'light';
			const next = new Set<string>();
			const statuses = settings.taskStatuses ?? DEFAULT_TASK_STATUSES;
			for (const { key } of statuses) {
				const colors = getStatusColor(key, statuses, mode);
				if (!colors) continue;
				for (const part of ['bg', 'text'] as const) {
					const name = token(key) + '-' + part;
					next.add(name);
					if (body.style.getPropertyValue(name) !== colors[part]) body.style.setProperty(name, colors[part]);
				}
			}
			for (const name of names) if (!next.has(name)) body.style.removeProperty(name);
			names = next;
		};
		const observer = new MutationObserver(apply);
		observer.observe(body, { attributes: true, attributeFilter: ['class'] });
		apply();
		entry = { count: 0, apply, dispose() {
			observer.disconnect();
			for (const name of names) body.style.removeProperty(name);
		} };
		bindings.set(doc, entry);
	}
	entry.count++;
	return () => {
		if (--entry.count === 0) {
			entry.dispose();
			bindings.delete(doc);
		}
	};
}

export function refreshTaskPalette(settings: Palette): void {
	documents.get(settings)?.forEach(binding => binding.apply());
}
