/** @jest-environment jsdom */
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import type { GCTask } from '../src/types';
import { TooltipProvider, useTaskTooltip } from '../src/ui/components/TooltipProvider';
import { TooltipManager } from '../src/utils/tooltipManager';
import { useCalendarStore } from '../src/ui/store/calendarStore';
import { installObsidianDom } from './harness/obsidianDom';

installObsidianDom();

const note = { description: 'Synthetic', filePath: 'Fixture.md', fileName: 'Fixture', lineNumber: 1 } as GCTask;
const popup = (doc = document) => doc.querySelector('.gc-task-tooltip');
const tick = (ms = 400) => act(() => { jest.advanceTimersByTime(ms); });
let api: ReturnType<typeof useTaskTooltip>;
function Probe() {
	api = useTaskTooltip();
	return null;
}

let host: HTMLElement;
let card: HTMLElement;
let dispose: () => void;
beforeEach(() => {
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	jest.useFakeTimers();
	host = document.createElement('div');
	card = document.createElement('div');
	document.body.append(host, card);
	const root = createRoot(host);
	act(() => root.render(h(TooltipProvider, { children: h(Probe) })));
	dispose = () => root.unmount();
});
afterEach(() => {
	act(() => { dispose(); TooltipManager.reset(); });
	host.remove();
	card.remove();
	jest.useRealTimers();
});

it('invalidates visible details on view change even while the old card is mounted', () => {
	api.show(note, card);
	tick();
	expect(popup()?.textContent).toContain('Synthetic');
	act(() => useCalendarStore.getState().setViewType('week'));
	expect(popup()).toBeNull();
	tick();
	expect(popup()).toBeNull();
});

it('drops detached anchors without a mouseleave and cancels delayed work on blur', async () => {
	api.show(note, card);
	tick();
	await act(async () => { card.remove(); await Promise.resolve(); });
	expect(popup()).toBeNull();
	document.body.append(card);
	api.show(note, card);
	tick(399);
	window.dispatchEvent(new Event('blur'));
	tick();
	expect(popup()).toBeNull();
});

it('keeps one shell, ignores a superseded hide and releases it on provider disposal', () => {
	api.show(note, card);
	tick();
	const first = popup();
	expect(first).toBeTruthy();
	api.hide();
	api.hide();
	tick(50);
	api.show(note, card);
	tick(100);
	expect(popup()).toBe(first);
	api.hide();
	tick(100);
	expect(popup()).toBeNull();
	api.show({ ...note, description: 'Next' }, card);
	tick();
	expect(popup()).toBe(first);
	expect(popup()?.textContent).toContain('Next');
	act(dispose);
	dispose = () => {};
	expect(popup()).toBeNull();
});

it('cancels a fast pass, a pending switch and a late callback after reset', () => {
	const timer = jest.spyOn(window, 'setTimeout');
	try {
		api.show(note, card);
		api.hide();
		tick();
		expect(popup()).toBeNull();
		api.show(note, card);
		act(() => useCalendarStore.getState().setViewType('month'));
		tick();
		expect(popup()).toBeNull();
		api.show(note, card);
		const late = timer.mock.calls.slice().reverse().find(call => call[1] === 400)![0];
		act(() => { TooltipManager.reset(); late(); });
		expect(popup()).toBeNull();
	} finally {
		timer.mockRestore();
	}
});

it('isolates documents and ignores a previous owner after handoff', () => {
	const frame = document.createElement('iframe');
	document.body.append(frame);
	const other = frame.contentDocument!;
	const win = frame.contentWindow!;
	const createDiv = jest.fn((cls: string) => {
		const el = other.createElement('div');
		el.className = cls;
		other.body.append(el);
		return el;
	});
	Object.assign(other.body, {createDiv});
	const remote = other.createElement('div');
	other.body.append(remote);
	const next = new TooltipManager(null);
	const clock = jest.spyOn(win, 'setTimeout').mockImplementation(window.setTimeout);
	try {
		api.show(note, card);
		api.show(note, remote);
		tick();
		expect(popup(other)).toBeTruthy();
		expect(popup(other)).not.toBe(popup());
		act(() => next.show({ ...note, description: 'Gantt' }, card));
		api.hide(card);
		tick();
		expect(popup()?.textContent).toContain('Gantt');
		expect(popup(other)?.textContent).toContain('Synthetic');
		act(() => TooltipManager.changeLeaf(other));
		expect(popup(other)).toBeNull();
		expect(popup()).toBeTruthy();
		api.show(note, remote);
		tick();
		expect(popup(other)).toBeTruthy();
		expect(createDiv).toHaveBeenCalledTimes(1);
		expect(popup(other)).toBe(createDiv.mock.results[0].value);
		act(() => { win.dispatchEvent(new Event('pagehide')); });
		expect(popup(other)).toBeNull();
		expect(popup()).toBeTruthy();
	} finally {
		clock.mockRestore();
		frame.remove();
	}
});

it('clears recycled and hidden anchors and only reacts to ancestor scroll', async () => {
	card.dataset.taskId = 'a';
	api.show(note, card);
	tick();
	act(() => { host.dispatchEvent(new Event('scroll')); });
	expect(popup()).toBeTruthy();
	await act(async () => { card.dataset.taskId = 'b'; });
	expect(popup()).toBeNull();
	api.show(note, card);
	tick();
	await act(async () => { card.hidden = true; });
	expect(popup()).toBeNull();
	card.hidden = false;
	api.show(note, card);
	tick();
	act(() => { document.dispatchEvent(new Event('scroll')); });
	expect(popup()).toBeNull();
});

it('does no positioning for rapid passes and measures once per presentation', () => {
	const rect = jest.spyOn(card, 'getBoundingClientRect');
	for (let i = 0; i < 100; i++) {
		api.show(note, card);
		api.hide(card);
	}
	tick();
	expect(rect).not.toHaveBeenCalled();
	api.show(note, card);
	tick();
	for (let i = 0; i < 100; i++) api.show(note, card);
	tick();
	expect(rect).toHaveBeenCalledTimes(1);
	act(() => { window.dispatchEvent(new Event('blur')); });
	expect(popup()).toBeNull();
});

it('retires a fading pane before it detaches, ignoring pending and late hover requests', async () => {
	host.append(card);
	api.show(note,card);
	tick();
	expect(popup()).toBeTruthy();
	await act(async()=>{host.setAttribute('inert','');});
	expect(popup()).toBeNull();
	const next=document.body.appendChild(document.createElement('div'));
	try {
		api.show({...note,description:'Incoming'},next);
		api.show(note,card);
		tick();
		expect(popup()?.textContent).toContain('Incoming');
		host.removeAttribute('inert');
		api.show(note,card);
		tick(399);
		host.setAttribute('inert','');
		tick(2);
		expect(popup()).toBeNull();
	} finally { next.remove(); }
});
