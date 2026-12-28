/**
 * Obsidian DOM 全局桩
 *
 * `svgGanttRenderer` 及同目录渲染器直接用 Obsidian 注入的全局与 HTMLElement 扩展
 * （`activeDocument` / `createDiv` / `createSvg` / `.empty()` / `.addClass()` 等）。
 * jest 的 jsdom 环境里没有这些，本文件把它们装到全局与原型上，让渲染器能在测试里跑。
 *
 * 只实现渲染路径真正用到的那一小撮 API，不追求与 Obsidian 完全一致。
 */

type DomOptions = string | { cls?: string; text?: string; attr?: Record<string, string> };

function applyOptions(el: Element, options?: DomOptions): void {
	if (!options) return;
	if (typeof options === 'string') {
		el.className = options;
		return;
	}
	if (options.cls) el.className = options.cls;
	if (options.text) el.textContent = options.text;
	if (options.attr) {
		for (const [k, v] of Object.entries(options.attr)) el.setAttribute(k, v);
	}
}

export function installObsidianDom(): void {
	const doc = document;

	const proto = HTMLElement.prototype as unknown as Record<string, unknown>;

	if (!proto.empty) {
		proto.empty = function empty(this: HTMLElement): void {
			while (this.firstChild) this.removeChild(this.firstChild);
		};
	}
	if (!proto.createDiv) {
		proto.createDiv = function createDiv(this: HTMLElement, options?: DomOptions): HTMLDivElement {
			const el = doc.createElement('div');
			applyOptions(el, options);
			this.appendChild(el);
			return el;
		};
	}
	if (!proto.createEl) {
		proto.createEl = function createEl(this: HTMLElement, tag: string, options?: DomOptions): HTMLElement {
			const el = doc.createElement(tag);
			applyOptions(el, options);
			this.appendChild(el);
			return el;
		};
	}
	if (!proto.createSpan) {
		proto.createSpan = function createSpan(this: HTMLElement, options?: DomOptions): HTMLSpanElement {
			const el = doc.createElement('span');
			applyOptions(el, options);
			this.appendChild(el);
			return el;
		};
	}
	if (!proto.addClass) {
		proto.addClass = function addClass(this: Element, ...classes: string[]): void {
			this.classList.add(...classes.filter(Boolean));
		};
	}
	if (!proto.removeClass) {
		proto.removeClass = function removeClass(this: Element, ...classes: string[]): void {
			this.classList.remove(...classes.filter(Boolean));
		};
	}
	if (!proto.toggleClass) {
		proto.toggleClass = function toggleClass(this: Element, cls: string, value: boolean): void {
			this.classList.toggle(cls, value);
		};
	}
	if (!proto.hasClass) {
		proto.hasClass = function hasClass(this: Element, cls: string): boolean {
			return this.classList.contains(cls);
		};
	}
	if (!proto.setText) {
		proto.setText = function setText(this: Element, text: string): void {
			this.textContent = text;
		};
	}

	// SVG 元素没有 HTMLElement 原型上的这些方法，单独补 createSvg
	const svgProto = SVGElement.prototype as unknown as Record<string, unknown>;
	if (!svgProto.createSvg) {
		svgProto.createSvg = function createSvg(this: SVGElement, tag: string, options?: DomOptions): SVGElement {
			const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
			applyOptions(el, options);
			this.appendChild(el);
			return el;
		};
	}
	if (!proto.createSvg) {
		proto.createSvg = function createSvg(this: HTMLElement, tag: string, options?: DomOptions): SVGElement {
			const el = doc.createElementNS('http://www.w3.org/2000/svg', tag);
			applyOptions(el, options);
			this.appendChild(el);
			return el;
		};
	}

	const g = globalThis as unknown as Record<string, unknown>;
	g.activeDocument = doc;
	g.createFragment = () => doc.createDocumentFragment();
	g.activeWindow = window;
	g.createDiv = (options?: DomOptions) => {
		const el = doc.createElement('div');
		applyOptions(el, options);
		return el;
	};
	g.createEl = (tag: string, options?: DomOptions) => {
		const el = doc.createElement(tag);
		applyOptions(el, options);
		return el;
	};
	g.createSpan = (options?: DomOptions) => {
		const el = doc.createElement('span');
		applyOptions(el, options);
		return el;
	};
}
