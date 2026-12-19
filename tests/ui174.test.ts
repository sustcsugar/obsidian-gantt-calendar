/** @jest-environment jsdom */
import { bindTaskPalette, refreshTaskPalette, taskPaletteStyle } from '../src/ui/taskPalette';
import { DEFAULT_TASK_STATUSES } from '../src/tasks/taskStatus';
import { windowRange } from '../src/ui/components/WindowList';

test('live colors follow in-place status edits and theme changes without remount', async () => {
 const status = {...DEFAULT_TASK_STATUSES[0], key:'custom 🔧',lightColors:{backgroundColor:'#ffffff',textColor:'#333333'},darkColors:{backgroundColor:'#121212',textColor:'#ffffff'}};
 const settings = {taskStatuses:[status]};
 const release=bindTaskPalette(document,settings);
 const style=taskPaletteStyle(status.key) as Record<string,string>;
 const variable=style['--task-bg-color'].slice(4,-1);
 const read=()=>document.body.style.getPropertyValue(variable);
 expect(read()).toBe('#ffffff');
 status.lightColors.backgroundColor='#888888';
 refreshTaskPalette(settings);
 expect(read()).toBe('#888888');
 document.body.classList.add('theme-dark');
 await Promise.resolve();
 expect(read()).toBe('#121212');
 release();
 expect(read()).toBe('');
});
test('variable-height rows remain bounded at both ends and allow small lists',()=>{
 const offsets=Array.from({length:10001},(_,i)=>i*60);
 expect(windowRange(offsets,0,600)[1]).toBeLessThan(40);
 const [first,end]=windowRange(offsets,599400,600);
 expect(first).toBeGreaterThan(9900);
 expect(end).toBe(10000);
 expect(windowRange([0,24,124],50,10)).toEqual([0,2]);
});
