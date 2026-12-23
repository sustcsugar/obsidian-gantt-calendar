import { DialogActions } from '../components/DialogActions';
import { Button } from '../components/Controls';
import { isMobileWorkspace } from '../utils/platform';
import { useRef, useState } from 'react';
import type { GCTask, IPluginContext } from '../../types';
import { i18n } from '../../i18n/i18n';
import { Modal } from '../components/Modal';
import { openReactModal } from './modalHost';
import { ParentTaskSelector } from './ParentTaskSelector';
import { openCreateTaskModal } from './TaskFormModal';
import { getTaskKey, buildTaskHierarchy } from '../../tasks/hierarchy/taskHierarchy';
import { assignParent, isHierarchyEligible, listParentCandidates, notifyHierarchyError } from '../../tasks/taskHierarchyUpdater';
import { clearTaskParent } from '../../contextMenu/commands/clearTaskParent';
import { taskUndo } from '../../tasks/taskUndo';
import { refreshTaskView } from '../../tasks/taskUpdater';
import { useCalendarStore } from '../store/calendarStore';

interface ActionOptions {
	plugin: IPluginContext;
	task: GCTask;
	refresh: () => void;
	targetDate?: Date;
	onCreated?: (task: GCTask) => void;
}

function ParentPicker({ options, close }: { options: ActionOptions; close: () => void }) {
	const { plugin, task, refresh } = options;
	const { app, taskCache, settings } = plugin;
	const [parent, select] = useState<GCTask | null>(null);
	const pending = useRef(false);
	const [busy, setBusy] = useState(false);
	const [candidates] = useState(() => {
		const tasks = taskCache.getAllTasks('HierarchyActions.ParentPicker.init');
		const state = useCalendarStore.getState();
		const index = state.tasks === tasks && state.hierarchy ? state.hierarchy : buildTaskHierarchy(tasks);
		return listParentCandidates(tasks, task, index);
	});
	const save = async () => {
		if (pending.current || !parent) return;
		pending.current = true;
		setBusy(true);
		try {
			const enabledFormats = settings.enabledTaskFormats;
			const result = await assignParent(app, task, parent, taskCache.getAllTasks('HierarchyActions.ParentPicker.save'), enabledFormats);
			if (result.changed) {
				await refreshTaskView(app, task.filePath, taskCache);
				taskUndo.registerRelationship({
					app, task: result.task ?? task, previous: task.parentTid, current: result.tid, enabledFormats, onRefresh: refresh,
				}, i18n.t('taskForm.changed'));
				refresh();
			}
			close();
		} catch (error) {
			notifyHierarchyError(error);
		} finally {
			if (!parent.tid) await refreshTaskView(app, parent.filePath, taskCache);
			pending.current = false;
			setBusy(false);
		}
	};
	return (
		<Modal mobileSheet={isMobileWorkspace()} open onClose={() => { if (!pending.current) close(); }} title={i18n.t('gantt.quick')} width={440}>
			<p>{task.description}</p>
			<ParentTaskSelector candidates={candidates} selectedTaskKey={parent && getTaskKey(parent)} focusOnOpen
				onSelect={choice => { if (!busy) select(choice); }} />
			<DialogActions busy={busy} disabled={!parent} confirmText={i18n.t('common.save')}
				onCancel={close} onConfirm={() => void save()}/>
		</Modal>
	);
}

/** 卡片菜单与甘特菜单使用同一套操作。候选只在打开选择器时枚举。 */
export function hierarchyActions(options: ActionOptions) {
	const { plugin, task, targetDate, onCreated, refresh } = options;
	const { app, settings } = plugin;
	if (!settings.enableTaskHierarchy || !isHierarchyEligible(task)) return [];
	const actions = [];
	if (!task.repeat && !(task.tid && useCalendarStore.getState().hierarchy?.duplicateTids.has(task.tid))) {
		actions.push({ key: 'addChild', icon: 'plus', title: i18n.t('taskHierarchy.addChild'),
			onClick: () => openCreateTaskModal({ app, plugin, initialParent: task, targetDate, onCreated, onSuccess: refresh }) });
	}
	actions.push({ key: 'chooseParent', icon: 'list-tree', title: i18n.t(task.parentTid ? 'taskHierarchy.changeParent' : 'taskHierarchy.setParent'),
		onClick: () => {
			const close = openReactModal(<ParentPicker options={options} close={() => close()} />);
		} });
	if (task.parentTid) actions.push({ key: 'clearParent', icon: 'unlink', title: i18n.t('contextMenu.clearParent'),
		onClick: () => { void clearTaskParent(app, task, settings.enabledTaskFormats, refresh); } });
	return actions;
}

export function showSchedule(lines: string[]) {
	const close = openReactModal(
		<Modal mobileSheet={isMobileWorkspace()} open title={i18n.t('gantt.schedule')} onClose={() => close()} width={420}>
			<section data-schedule-details>{lines.map((line, index) => <p key={index}>{line}</p>)}</section>
			<Button onClick={() => close()}>{i18n.t('common.close')}</Button>
		</Modal>
	);
}

export function searchGantt(tasks: GCTask[], locate: (task: GCTask) => void) {
	const label = i18n.t('gantt.search');
	const close = openReactModal(
		<Modal mobileSheet={isMobileWorkspace()} open title={label} onClose={() => close()} width={480}>
			<ParentTaskSelector candidates={tasks} searchLabel={label} focusOnOpen onSelect={task => {
				close();
				if (task) locate(task);
			}} />
		</Modal>
	);
}
