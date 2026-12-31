import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useHomeDrag } from '../../src/ui/views/home/useHomeDrag';
import { TooltipManager } from '../../src/utils/tooltipManager';
import { installObsidianDom } from '../harness/obsidianDom';

installObsidianDom();
const cards = ['A','B'].map((id,y)=>({id,y,kind:'tasks',x:0,w:12,h:4}));
const tooltip = new TooltipManager(null);
function Grid() {
	const [rows,set] = useState(cards);
	const drag = useHomeDrag(true,true,rows,rows,rows,set);
	return <div data-layout-grid>{rows.map(row=>
		<div key={row.id} style={{height:100}}>
			<button onPointerDown={event=>drag(event,row)}>{row.id}</button>
		</div>)}</div>;
}

// Both documents share the opener's plugin instance, React runtime and hooks.
window.mountGrid = win => {
	const doc = win.document;
	const host = doc.body.appendChild(doc.createElement('main'));
	const root = createRoot(host);
	root.render(<Grid/>);
	const anchor = doc.body.appendChild(doc.createElement('div'));
	anchor.textContent = 'Anchor';
	const task = { description:'Synthetic',filePath:'Fixture.md',lineNumber:1 };
	win.showTip = () => tooltip.show(task,anchor);
	win.hideTip = () => tooltip.hide(anchor);
	win.leave = () => { TooltipManager.changeLeaf(doc); root.unmount(); };
};
window.mountGrid(window);
