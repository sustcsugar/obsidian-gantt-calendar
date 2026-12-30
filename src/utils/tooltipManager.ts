import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { IPluginContext, GCTask } from '../types';
import { TooltipClasses, setCssProps } from './bem';
import { TooltipContent } from '../ui/components/TooltipContent';
import { useCalendarStore } from '../ui/store/calendarStore';
import { computeTooltipPosition } from '../components/tooltip/tooltipPosition';

export interface MousePosition {
	x: number;
	y: number;
}

interface Request {
	source: TooltipManager;
	anchor: HTMLElement;
	task: GCTask;
	mouse?: MousePosition;
	warning?: string;
	id: string | undefined;
}

const documents = new Map<Document, DocumentTooltip>();

/** A lightweight request owner per provider or SVG renderer, never per card. */
export class TooltipManager {
	constructor(readonly plugin: IPluginContext | null, readonly preferMouse = false) {}

	show(task: GCTask, anchor: HTMLElement, mouse?: MousePosition, warning?: string): void {
		const doc = anchor.ownerDocument;
		if (!anchor.isConnected || anchor.closest('[inert]') || doc.hidden || !doc.defaultView) return;
		let host = documents.get(doc);
		if (!host) {
			host = new DocumentTooltip(doc, doc.defaultView);
			documents.set(doc, host);
		}
		host.show({ source: this, task, anchor, mouse, warning, id: anchor.dataset.taskId });
	}

	hide(anchor?: Element): void {
		if (anchor) documents.get(anchor.ownerDocument)?.hide(this, anchor);
		else for (const host of documents.values()) host.hide(this);
	}

	cancel(): void {
		for (const host of documents.values()) host.cancelSource(this);
	}

	static changeLeaf(doc?: Document): void {
		if (doc) return documents.get(doc)?.cancel();
		for (const host of documents.values()) host.cancel();
	}

	static release(doc: Document): void {
		documents.get(doc)?.destroy();
		documents.delete(doc);
	}

	static reset(): void {
		for (const doc of documents.keys()) TooltipManager.release(doc);
	}
}

class DocumentTooltip {
	private active?: Request;
	private timer?: number;
	private shell?: HTMLElement;
	private root?: Root;
	private mounted = false;
	private observer?: MutationObserver;
	private readonly unsubscribe: () => void;

	constructor(private doc: Document, private win: Window & typeof globalThis) {
		win.addEventListener('pagehide', this.release);
		win.addEventListener('blur', this.cancel);
		win.addEventListener('resize', this.cancel);
		doc.addEventListener('visibilitychange', this.cancel);
		doc.addEventListener('pointerdown', this.outside, true);
		doc.addEventListener('scroll', this.scroll, true);
		this.unsubscribe = useCalendarStore.subscribe((next, prev) => {
			if (next.viewType !== prev.viewType || next.currentDate !== prev.currentDate) this.cancel();
		});
	}

	private release = () => TooltipManager.release(this.doc);

	private outside = (event: Event) => {
		if (this.active && (!this.shell || !event.composedPath().includes(this.shell))) this.cancel();
	};

	private scroll = (event: Event) => {
		if (this.active && event.target instanceof this.win.Node && event.target.contains(this.active.anchor)) {
			this.cancel();
		}
	};

	private clearTimer(): void {
		if (this.timer !== undefined) this.win.clearTimeout(this.timer);
		this.timer = undefined;
	}

	show(request: Request): void {
		const current = this.active;
		if (current && current.source === request.source && current.anchor === request.anchor &&
			current.task === request.task && current.warning === request.warning && current.id === request.id) {
			if (this.shell?.isConnected) this.clearTimer();
			return;
		}
		this.cancel();
		this.active = request;
		this.timer = this.win.setTimeout(() => {
			if (this.active !== request) return;
			this.timer = undefined;
			if (!this.valid(request)) return this.cancel();
			this.present(request);
		}, 400);
	}

	private valid({ anchor, id }: Request): boolean {
		return anchor.isConnected && anchor.ownerDocument === this.doc && anchor.dataset.taskId === id &&
			!this.doc.hidden && !anchor.closest('[inert], [hidden], [aria-hidden="true"]') &&
			(!anchor.checkVisibility || anchor.checkVisibility({ visibilityProperty: true }));
	}

	private present(request: Request): void {
		const { anchor, source, task, mouse, warning } = request;
		// Watch only the active path. Removal need not dispatch mouseleave.
		this.observer = new this.win.MutationObserver(records => {
			if (this.active !== request) return;
			// Ignore sibling insertions (including our own mount) without reading layout.
			if (records.some(record => record.type === 'attributes' || record.removedNodes.length) &&
				(!this.shell?.isConnected || !this.valid(request))) this.cancel();
		});
		for (let node: HTMLElement | null = anchor; node; node = node.parentElement) {
			this.observer.observe(node, {
				childList: true,
				attributeFilter: ['inert', 'hidden', 'aria-hidden', 'data-task-id', 'class', 'style'],
			});
		}
		if (!this.shell) {
			this.shell = this.doc.createElement('div');
			this.shell.className = TooltipClasses.block;
			this.root = createRoot(this.shell);
		}
		const shell = this.shell;
		this.doc.body.append(shell);
		this.mounted = true;
		const position = () => {
			if (this.active !== request) return;
			const { left, top } = computeTooltipPosition({
				anchorRect: anchor.getBoundingClientRect(),
				viewportWidth: this.win.innerWidth,
				viewportHeight: this.win.innerHeight,
				mouse, preferMouse: source.preferMouse && !!mouse,
				width: shell.offsetWidth || 300,
				height: shell.offsetHeight || 160,
			});
			setCssProps(shell, { left: left + 'px', top: top + 'px' });
			shell.classList.add(TooltipClasses.modifiers.visible);
		};
		// Commit once from the delay callback, before measuring in the layout effect.
		flushSync(() => this.root?.render(createElement(TooltipContent, {
			task, warning, plugin: source.plugin, position,
		})));
	}

	hide(source: TooltipManager, anchor?: Element): void {
		const current = this.active;
		if (current?.source !== source || (anchor && anchor !== current.anchor)) return;
		if (!this.shell?.isConnected) return this.cancel();
		if (this.timer !== undefined) return;
		const timer = this.win.setTimeout(() => {
			if (this.active === current && this.timer === timer) this.cancel();
		}, 100);
		this.timer = timer;
	}

	cancelSource(source: TooltipManager): void {
		if (this.active?.source === source) this.cancel();
	}

	cancel = () => {
		if (!this.active) return;
		this.active = undefined;
		this.clearTimer();
		this.observer?.disconnect();
		this.observer = undefined;
		if (this.shell && this.mounted) {
			this.mounted = false;
			this.shell.remove();
			this.shell.classList.remove(TooltipClasses.modifiers.visible);
			this.root?.render(null);
		}
	};

	destroy(): void {
		this.cancel();
		this.win.removeEventListener('pagehide', this.release);
		this.win.removeEventListener('blur', this.cancel);
		this.win.removeEventListener('resize', this.cancel);
		this.doc.removeEventListener('visibilitychange', this.cancel);
		this.doc.removeEventListener('pointerdown', this.outside, true);
		this.doc.removeEventListener('scroll', this.scroll, true);
		this.unsubscribe();
		this.root?.unmount();
		this.shell = undefined;
		this.root = undefined;
	}
}
