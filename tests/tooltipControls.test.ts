/** @jest-environment jsdom */
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, TextArea, TextInput } from '../src/ui/components/Controls';
import { Icon } from '../src/ui/components/Icon';
import { NoTooltips } from '../src/ui/components/Tooltip';

it('routes dynamic hints once and keeps independent names in quiet regions', () => {
	Object.assign(window,{IS_REACT_ACT_ENVIRONMENT:true});
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	const render = (hint: string) => {
		const forwarded = {['ti'+'tle']:hint, 'aria-label':'Edit'};
		act(()=>root.render(h('div',null,h(Button,forwarded),
			h(NoTooltips,null,h(Button,forwarded),h(TextInput,forwarded),h(TextArea,forwarded),
				h(Icon,{...forwarded,icon:'pencil'})))));
	};
	try {
		for (const hint of ['First','Next']) {
			render(hint);
			expect(host.querySelector('[title]')).toBeNull();
			expect(host.querySelectorAll('[aria-label]')).toHaveLength(1);
			expect(host.querySelector('button')?.getAttribute('aria-label')).toBe(hint);
			const targets = Array.from(host.querySelectorAll('[aria-labelledby]'));
			expect(targets).toHaveLength(5);
			const ids = targets.map(el=>el.getAttribute('aria-labelledby')!);
			expect(new Set(ids).size).toBe(ids.length);
			for (const id of ids) expect(document.getElementById(id)?.textContent).toBe('Edit');
		}
	} finally {
		act(()=>root.unmount());
		expect(host.childNodes).toHaveLength(0);
		host.remove();
	}
});
