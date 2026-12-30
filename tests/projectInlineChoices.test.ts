/** @jest-environment jsdom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { projectIndex } from '../src/projects/model';
import { ProjectChoices } from '../src/ui/modals/ProjectChoices';

test('choose an active or paused project directly, distinguish same names and skip unavailable projects', async () => {
	Object.assign(window, { IS_REACT_ACT_ENVIRONMENT: true });
	const host = document.createElement('div');
	const root = createRoot(host);
	const active = { id: 'a', path: 'A/Launch.md', status: 'active' };
	const paused = { id: 'b', path: 'B/Launch.md', status: 'paused' };
	const archived = { id: 'c', path: 'Archive/Other.md', status: 'archived' };
	const pick = jest.fn();
	try {
		await act(async () => root.render(createElement(ProjectChoices, {
			index: projectIndex([active, paused, archived]), value: 'a', inherited: false,
			disabled: false, pick, search: jest.fn(),
		})));
		expect(host.textContent).not.toContain('.md');
		expect(host.querySelector('[data-project-id=a]')?.getAttribute('aria-pressed')).toBe('true');
		expect(host.querySelector('[data-project-id=c]')).toBeNull();
		const button = host.querySelector<HTMLButtonElement>('[data-project-id=b]')!;
		expect(button.textContent).toBe('Launch');
		expect(button.hasAttribute('title')).toBe(false);
		expect(button.getAttribute('aria-label')).toContain('B/Launch.md');
		button.click();
		expect(pick).toHaveBeenCalledWith(paused);
		host.querySelector<HTMLButtonElement>('[data-project-id=none]')!.click();
		expect(pick).toHaveBeenCalledWith('none');
	} finally { act(() => root.unmount()); }
});
