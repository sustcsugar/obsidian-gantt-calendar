import { buildTaskMenuSections, type TaskMenuActions } from '../src/ui/components/taskMenuSections';
import { i18n } from '../src/i18n/i18n';

function makeActions() {
	const calls: string[] = [];
	const rec = (name: string, ...args: unknown[]) => () => { calls.push([name, ...args].join(':')); };
	const actions: TaskMenuActions = {
		edit: rec('edit'), createNote: (a) => rec('createNote', a)(), setPriority: (v) => rec('priority', v)(),
		setStatus: (s) => rec('status', s)(), postpone: (d, fromDue) => rec('postpone', d, fromDue)(),
		cancel: rec('cancel'), restore: rec('restore'), remove: rec('delete'),
	};
	return { actions, calls };
}
const priorities = ['highest', 'high', 'normal'].map(v => ({ value: v as 'normal', label: v, icon: 'flag' }));
const find = (sections: ReturnType<typeof buildTaskMenuSections>, key: string) => {
	for (const s of sections) for (const it of s.items) {
		if (it.key === key) return it;
		if (it.children) for (const c of it.children) if (c.key === key) return c;
	}
	return undefined;
};

describe('TSK-230 task context menu regrouping', () => {
	it('first level is edit, schedule, priority, project, hierarchy | notes, mark | cancel/restore, delete — no complete item', () => {
		const { actions } = makeActions();
		const s = buildTaskMenuSections({ isCancelled: false, priorities, project: [{ key: 'move', title: 'Move' }], hierarchy: [{ key: 'addChild', title: 'Add child' }], actions });
		expect(s.map(g => g.items.map(i => i.key))).toEqual([
			['edit', 'schedule', 'priority', 'project', 'hierarchy'],
			['createNote', 'mark'],
			['cancelRestore', 'delete'],
		]);
		expect(JSON.stringify(s.map(g => g.items.map(i => i.key)))).not.toMatch(/complete|done/i);
		expect(find(s, 'cancelRestore')!.title).toBe(i18n.t('contextMenu.cancelTask'));
	});
	it('omits project and hierarchy groups when empty and shows restore when cancelled', () => {
		const { actions } = makeActions();
		const s = buildTaskMenuSections({ isCancelled: true, priorities, project: [], hierarchy: [], actions });
		expect(s[0].items.map(i => i.key)).toEqual(['edit', 'schedule', 'priority']);
		expect(find(s, 'cancelRestore')!.title).toBe(i18n.t('contextMenu.restoreTask'));
	});
	it('keeps postpone (from due) and set-due (from today) semantics with 1/3/7 days and labels', () => {
		const { actions, calls } = makeActions();
		const s = buildTaskMenuSections({ isCancelled: false, priorities, project: [], hierarchy: [], actions });
		const schedule = s[0].items[1].children!;
		expect(schedule.filter(c => c.header !== undefined).map(c => c.header)).toEqual([i18n.t('contextMenu.postponeGroup'), i18n.t('contextMenu.setDueGroup')]);
		for (const d of [1, 3, 7]) { find(s, `postpone-${d}`)!.onClick!(); find(s, `due-${d}`)!.onClick!(); }
		expect(calls).toEqual(['postpone:1:true', 'postpone:1:false', 'postpone:3:true', 'postpone:3:false', 'postpone:7:true', 'postpone:7:false']);
		expect(find(s, 'due-1')!.title).toBe(i18n.t('contextMenu.setDueDate.tomorrow'));
	});
	it('priority, note and mark sub-items call the original commands once', () => {
		const { actions, calls } = makeActions();
		const s = buildTaskMenuSections({ isCancelled: false, priorities, project: [], hierarchy: [], actions });
		find(s, 'priority-high')!.onClick!();
		find(s, 'createNoteAlias')!.onClick!();
		find(s, 'statusQuestion')!.onClick!();
		expect(calls).toEqual(['priority:high', 'createNote:true', 'status:question']);
	});
});
