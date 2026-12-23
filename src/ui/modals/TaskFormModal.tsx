import { choiceAlignment } from '../mobile/useChoicePosition';
import { MobileChoice } from '../mobile/MobileChoice';
import { mobileDateFields, statusIcon } from '../mobile/choiceIcons';
import { notifyTask } from '../mobile/feedback';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type JSX, type MouseEvent } from 'react';
import { isMobileWorkspace } from '../utils/platform';
import { inlineTags } from '../mobile/model';
import { openFileInExistingLeaf } from '../../utils/fileOpener';
import { AttributeDialog } from './AttributeDialog';
import { PriorityMenu } from './PriorityMenu';
import { Icon } from '../components/Icon';
import { ALL_BUILTIN_STATUSES } from '../../tasks/taskStatus';
import { RegularExpressions } from '../../utils/RegularExpressions';
import { completeRecurringTask } from '../../tasks/recurringTaskCompleter';
import { getNextOccurrence, parseRepeatRule, withinLimit } from '../../tasks/recurrenceCalculator';
import { formatDate } from '../../dateUtils/dateUtilsIndex';
import { checkFormEdits, TaskConflictError, TaskEditConflict } from '../../tasks/taskUpdater';
import type { App } from 'obsidian';
import type { GCTask, IPluginContext } from '../../types';
import type { CreateTaskData, CreationReceipt } from '../../utils/dailyNoteHelper';
import { label as projectLabel, membership, projectName, type Project } from '../../projects/model';
import { approveAssignment, beginMove } from '../../projects/actions';
import { useProjectIndex } from '../../projects/Scope';
import { approveRoute, dailyPath, saveRoutedTask, type Location, type Assignment } from '../../projects/routing';
import { Picker, LocationPicker } from '../../projects/Picker';
import { showConfirmDialog } from './ConfirmDialog';
import { createTaskInDailyNote } from '../../utils/dailyNoteHelper';
import type { TaskUpdates } from '../../tasks/taskSerializer';
import { getPluginTaskCache, refreshTaskView, updateTaskProperties } from '../../tasks/taskUpdater';
import { Logger } from '../../utils/logger';
import { i18n } from '../../i18n/i18n';
import { EditTaskModalClasses } from '../../utils/bem';
import { Modal } from '../components/Modal';
import { TagSelector } from './TagSelector';
import { RepeatSection } from './RepeatSection';
import { ParentTaskSelector } from './ParentTaskSelector';
import { DateTimePicker } from '../components/DateTimePicker';
import { openReactModal } from './modalHost';
import { useCalendarStore } from '../store/calendarStore';
import { getTaskKey } from '../../tasks/hierarchy/taskHierarchy';
import {
	assignParent,
	clearParent,
	isHierarchyEligible,
	listParentCandidates,
	notifyHierarchyError,
	resolveTaskTid,
} from '../../tasks/taskHierarchyUpdater';
import { taskUndo } from '../../tasks/taskUndo';

/**
 * 优先级选项
 */
export interface PriorityOption {
	value: 'highest' | 'high' | 'medium' | 'normal' | 'low' | 'lowest';
	label: string;
	icon: string;
}

type QuickField = 'priority' | 'tags' | 'dueDate';
type AttributeName = 'priority' | 'tags' | 'repeat' | 'parent';
type PanelName = Exclude<AttributeName, 'priority'>;
export interface TaskFormModalProps {
	location?: Location;
	project?: Project;
	quickField?: QuickField;
	onScheduled?: (date:Date)=>void;
	unscheduled?: boolean;
	copyFrom?: GCTask;
	/** 创建或编辑模式 */
	mode: 'create' | 'edit';
	app: App;
	/** 创建模式需要：插件上下文 */
	plugin?: IPluginContext;
	initialParent?: GCTask;
	onCreated?: (task: GCTask) => void;
	focusParent?: boolean;
	/** 创建模式：目标日期/小时/分钟（预填 dueDate 时刻） */
	targetDate?: Date;
	targetHour?: number;
	targetMinute?: number;
	/** 创建模式：目标起止区间（预填 startDate+dueDate，均带时刻） */
	targetRange?: { start: Date; end: Date };
	/** 编辑模式需要：任务对象 */
	task?: GCTask;
	enabledFormats?: string[];
	allowEditContent?: boolean;
	onSuccess: () => void;
	/** 宿主关闭函数（真正卸载元素） */
	onClose: () => void;
}

// 模块级常量会在 import 时固化 i18n 文案，语言切换后不生效——
// 改为组件内按当前语言求值
function getPriorityOptions(): PriorityOption[] {
	return [
		{ value: 'highest', label: i18n.t('common.priority.highest'), icon: '🔺' },
		{ value: 'high', label: i18n.t('common.priority.high'), icon: '⏫' },
		{ value: 'medium', label: i18n.t('common.priority.medium'), icon: '🔼' },
		{ value: 'normal', label: i18n.t('common.priority.normal'), icon: '◽' },
		{ value: 'low', label: i18n.t('common.priority.low'), icon: '🔽' },
		{ value: 'lowest', label: i18n.t('common.priority.lowest'), icon: '⏬' },
	];
}

function getDateFields(mobile: boolean): DateFieldDef[] {
	const field = (key: keyof typeof mobileDateFields, desktopLabel: string) => ({
		key, label: mobile ? mobileDateFields[key].label() : desktopLabel,
	});
	return [
		field('createdDate', i18n.t('modals.createTask.dateFields.created')),
		field('startDate', i18n.t('modals.createTask.dateFields.start')),
		field('scheduledDate', i18n.t('modals.createTask.dateFields.scheduled')),
		field('dueDate', i18n.t('modals.createTask.dateFields.due')),
		field('completionDate', i18n.t('modals.createTask.dateFields.completion')),
		field('cancelledDate', i18n.t('modals.createTask.dateFields.cancelled')),
	];
}

interface DateFieldDef {
	key: keyof typeof mobileDateFields;
	label: string;
}

/**
 * 截止早于开始判定（保存前保护）：双端均带时刻才按时刻比较，
 * 否则按日粒度比较（day 精度端点不含时刻语义，同日不算倒置）
 */
function isDueBeforeStart(
	start: Date,
	due: Date,
	precision: Record<string, 'day' | 'time'>,
): boolean {
	if (precision.startDate === 'time' && precision.dueDate === 'time') {
		return due.getTime() < start.getTime();
	}
	const dayMs = (d: Date) => {
		const x = new Date(d);
		x.setHours(0, 0, 0, 0);
		return x.getTime();
	};
	return dayMs(due) < dayMs(start);
}

/** 弹窗内联样式（原 BaseTaskModal.addStyles 的内容） */

/**
 * 任务创建/编辑弹窗（React，合并原 BaseTaskModal/CreateTaskModal/EditTaskModal）
 */
/**
 * 任务创建/编辑弹窗（React，合并原 BaseTaskModal/CreateTaskModal/EditTaskModal）
 */
export function TaskFormModal({
	mode,
	app,
	plugin,
	initialParent,
	project: initialProject, location: initialLocation,
	onCreated,
	focusParent,
	quickField,
	onScheduled,
	unscheduled,
	copyFrom,
	targetDate,
	targetHour,
	targetMinute,
	targetRange,
	task: originalTask,
	enabledFormats,
	allowEditContent,
	onSuccess,
	onClose,
}: TaskFormModalProps): JSX.Element {
	const mobile = isMobileWorkspace();
	const [project,setProject]=useState<Assignment>(initialProject);
	const [assignmentChanged,setAssignmentChanged]=useState(false);
	const [location,setLocation]=useState<Location>(initialLocation);
	const [choosing,setChoosing]=useState<'assignment'|'location'>();
	const sheetStart = useRef<number | null>(null);
	const [multiline, setMultiline] = useState(false);
	const [continueMode, setContinueMode] = useState(false);
	const [createdCount,setCreatedCount]=useState(0);
	const [open, setOpen] = useState(true);
	const [task, setTask] = useState(originalTask);
	const [conflict, setConflict] = useState<TaskEditConflict | null>(null);
	const saving = useRef(false);
	const creationReceipt = useRef<CreationReceipt>({});
	const [busy, setBusy] = useState(false);
	const context = plugin ?? (app as App & { plugins?: { getPlugin?: (id: string) => IPluginContext } }).plugins?.getPlugin?.('gantt-calendar');
	const projects=useProjectIndex(context?.projects);
	const picked=typeof project==='object'?project:undefined;
	const current=picked&&projects.byId.get(picked.id);
	const owner=current?.status===picked?.status?current:picked;
	const choice=owner??project;
	const target=useMemo(()=>{
		if(mode==='edit'||!context?.projects)return task?.filePath;
		if(location && location!=='daily')return location.path;
		return (!location&&owner?.path)||dailyPath(context);
	},[mode,context,task,location,owner]);
	const previewFile=useMemo(()=>mode==='create'&&target?app.vault.getFileByPath?.(target):null,[app,mode,target]);
	const daily=mode==='create'&&(location==='daily'||(!location&&!owner));
	const inherited=target&&!daily?projects.byPath.get(target):undefined;
	const moved=!!(owner&&picked&&owner.path!==picked.path);
	const approveRename=async()=>{
		if(!moved)return true;
		if(!await showConfirmDialog(app,projectLabel('assign'),projectLabel('shift',{before:picked.path,after:owner.path})))return false;
		setProject(owner);
		return true;
	};
	const assignment=task&&!assignmentChanged?membership(task,projects):project==='none'?'none':owner?.id??inherited?.id??'none';
	const section=mode==='edit'?'':daily?context?.settings.newTaskHeading:inherited?(context?.settings.projectHeading||projectLabel('tasks')):undefined;
	const cache = context?.taskCache ?? getPluginTaskCache(app);
	const hierarchyEnabled = context?.settings?.enableTaskHierarchy !== false && (!task || isHierarchyEligible(task));
	const priorityOptions = useMemo(getPriorityOptions, []);
	const dateFields = useMemo(() => getDateFields(mobile), [mobile]);

	// ========== 表单状态 ==========
	const [priority, setPriority] = useState<PriorityOption['value']>(
		mode === 'edit'
			? ((task?.priority as PriorityOption['value']) || 'normal')
			: ((copyFrom?.priority as PriorityOption['value']) || plugin?.settings.defaultTaskPriority || 'normal')
	);
	const [repeat, setRepeat] = useState<string | null>(mode === 'edit' ? (task?.repeat || null) : null);

	// 日期状态：{ key: Date | null }
	const initialDates = useMemo(() => {
		const d: Record<string, Date | null> = {};
		if (mode === 'edit' && task) {
			d.createdDate = task.createdDate || null;
			d.startDate = task.startDate || null;
			d.scheduledDate = task.scheduledDate || null;
			d.dueDate = task.dueDate || null;
			d.completionDate = task.completionDate || null;
			d.cancelledDate = task.cancelledDate || null;
		} else {
			const base = targetDate || new Date();
			const dayStart = new Date(base);
			dayStart.setHours(0, 0, 0, 0);
			d.createdDate = mobile ? new Date(new Date().setHours(0,0,0,0)) : new Date(dayStart);
			d.dueDate = unscheduled ? null : new Date(dayStart);
			d.startDate = null;
			d.scheduledDate = null;
			d.cancelledDate = null;
			d.completionDate = null;
			if (copyFrom) {
				d.dueDate = copyFrom.dueDate ?? null;
				d.startDate = copyFrom.startDate ?? null;
				d.scheduledDate = copyFrom.scheduledDate ?? null;
			} else if (targetRange) {
				// 时间线拖拽选区：直接建成区间任务
				d.startDate = new Date(targetRange.start);
				d.dueDate = new Date(targetRange.end);
			} else if (targetHour !== undefined) {
				d.dueDate = new Date(dayStart);
				d.dueDate.setHours(targetHour, targetMinute ?? 0, 0, 0);
			}
		}
		return d;
	}, [mode, task, targetDate, targetHour, targetMinute, targetRange, copyFrom, unscheduled, mobile]);

	const [dates, setDates] = useState<Record<string, Date | null>>(initialDates);
	const [datePrecision, setDatePrecision] = useState<Record<string, 'day' | 'time'>>(
		mode === 'edit'
			? (task?.datePrecision ? { ...task.datePrecision } : {})
			: copyFrom ? { ...copyFrom.datePrecision } : (targetRange ? { startDate: 'time', dueDate: 'time' } : (targetHour !== undefined ? { dueDate: 'time' } : {}))
	);
	const [selectedTags, setSelectedTags] = useState<string[]>(mode === 'edit' ? (task?.tags || []) : copyFrom?.tags ?? []);
	const [description, setDescription] = useState(mode === 'edit' ? (task?.description || '') : copyFrom?.description ?? '');
	// 父任务：选中后保存时才落盘（父任务可能还没有 tid，需要懒写入）
	// undefined = 用户没动过；null = 用户显式清除；GCTask = 用户选择了新父任务
	const [parentSelection, setParentSelection] = useState<GCTask | null | undefined>(initialParent);
	const parentChanged = parentSelection !== undefined;
	const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
	// 旧版 WebKit 忽略 field-sizing:content，单行框换行后会裁掉第二行。
	// 只补齐内容高度，仍由样式限制最长高度，批量输入保留原来的五行。
	useLayoutEffect(() => {
		const field = descriptionRef.current;
		if (!mobile || multiline || !field || field.ownerDocument.defaultView?.CSS?.supports('field-sizing', 'content')) return;
		const fit = () => {
			field.style.removeProperty('height');
			const overflow = field.scrollHeight - field.clientHeight;
			if (overflow > 0) field.style.height = `${field.offsetHeight + overflow}px`;
		};
		fit();
		let width = field.clientWidth;
		const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
			if (field.clientWidth === width) return;
			width = field.clientWidth;
			fit();
		});
		observer?.observe(field);
		return () => {
			observer?.disconnect();
			field.style.removeProperty('height');
		};
	}, [mobile, multiline, description, allowEditContent]);
	const openDates = useRef<() => void>(null);
	const [batch, setBatch] = useState<string[]>([]);
	const [composing, setComposing] = useState(false);

	// 编辑模式：变更跟踪
	const [priorityChanged, setPriorityChanged] = useState(false);
	const [repeatChanged, setRepeatChanged] = useState(false);
	const [implicitDue, setImplicitDue] = useState(mode === 'create' && !targetRange && targetHour === undefined);
	const [durationLocked, setDurationLocked] = useState(!!targetRange);
	const [datesChanged, setDatesChanged] = useState(false);
	const [contentChanged, setContentChanged] = useState(false);
	const [tagsChanged, setTagsChanged] = useState(false);

	// 创建模式自动聚焦描述框
	// rAF 等一帧让弹窗先进入 DOM 并开始进场动画，随后立即聚焦
	// （原 100ms 定时器造成“弹出后还要等一下才能打字”的感知延迟）
	useEffect(() => {
		if (mode === 'create' && !mobile) {
			const raf = window.requestAnimationFrame(() => descriptionRef.current?.focus());
			return () => window.cancelAnimationFrame(raf);
		}
	}, [mode,mobile]);

	const isEdit = mode === 'edit';
	const ui = EditTaskModalClasses.elements;
	const [expanded, setExpanded] = useState(isEdit && !mobile);
	const [more, setMore] = useState(false);
	const [panel, setPanel] = useState<PanelName | null>(focusParent && hierarchyEnabled ? 'parent' : quickField === 'tags' ? 'tags' : null);
	const [priorityMenu, setPriorityMenu] = useState<{ anchor: DOMRect; alignment?: number; fromShortcut?: boolean } | null>(null);
	const priorityTrigger = useRef<HTMLButtonElement | null>(null);
	const [quickSave,setQuickSave] = useState(false);
	const [pendingTags, setPendingTags] = useState(selectedTags);
	const [pendingRule, setPendingRule] = useState(repeat);
	const [invalidRule, setInvalidRule] = useState(false);
	const [discard, setDiscard] = useState(false);
	const [failure, setFailure] = useState('');
	const statuses = context?.settings.taskStatuses ?? ALL_BUILTIN_STATUSES;
	const initialStatus = task?.status ?? (task?.completed ? 'done' : 'todo');
	const [status, setStatus] = useState(initialStatus);
	const statusChanged = status !== initialStatus;
	const completionPreview = useMemo(() => {
		if (!isEdit || !statusChanged || status !== 'done' || !repeat) return '';
		const rule = parseRepeatRule(repeat);
		const base = rule?.whenDone ? new Date() : dates.dueDate ?? dates.scheduledDate ?? dates.startDate;
		if (!rule || !base) return i18n.t('taskForm.noNext');
		const next = getNextOccurrence(rule, base);
		return next > base && withinLimit(rule, next)
			? i18n.t('taskForm.next', { date: formatDate(next, 'yyyy-MM-dd') })
			: i18n.t('taskForm.noNext');
	}, [isEdit, statusChanged, status, repeat, dates]);
	const resolveConflict = (useNote: boolean) => {
		if (!task || !conflict) return;
		const { field, latest } = conflict;
		const next = { ...task, [field]: latest[field] };
		// Only acknowledge the reviewed field. A second external change must still conflict.
		switch (field) {
			case 'priority':
				if (useNote) setPriority((latest.priority as PriorityOption['value']) ?? 'normal');
				break;
			case 'repeat':
				if (useNote) setRepeat(latest.repeat ?? null);
				setRepeatChanged(!useNote);
				break;
			case 'tags':
				if (useNote) setSelectedTags(latest.tags ?? []);
				setTagsChanged(!useNote);
				break;
			case 'description':
				if (useNote) setDescription(latest.description);
				break;
			case 'status':
				if (useNote) {
					setStatus(latest.status ?? 'todo');
					setDates(prev => ({ ...prev, completionDate: latest.completionDate ?? null, cancelledDate: latest.cancelledDate ?? null }));
				}
				break;
			default:
				next.datePrecision = { ...task.datePrecision, [field]: latest.datePrecision?.[field] };
				if (useNote) {
					setDates(prev => ({ ...prev, [field]: latest[field] ?? null }));
					setDatePrecision(prev => {
						const result = { ...prev };
						const precision = latest.datePrecision?.[field];
						if (precision) result[field] = precision;
						else delete result[field];
						return result;
					});
				}
		}
		setTask(next);
		setConflict(null);
	};
	const [baseline, setBaseline] = useState(() => JSON.stringify([description, priority, repeat, selectedTags, dates, datePrecision, status, parentSelection?.filePath, parentSelection?.lineNumber]));
	const dirty = (isEdit && assignmentChanged) || batch.length > 0 || baseline !== JSON.stringify([description, priority, repeat, selectedTags, dates, datePrecision, status, parentSelection?.filePath, parentSelection?.lineNumber]);
	const closeState = useRef({ panel, discard, dirty });
	closeState.current = { panel, discard, dirty };
	const handleClose = useCallback(() => {
		if (saving.current) return;
		const { panel, discard, dirty } = closeState.current;
		if (panel && quickField && !dirty) setOpen(false);
		else if (panel) setPanel(null);
		else if (discard) setDiscard(false);
		else if (dirty) setDiscard(true);
		else setOpen(false);
	}, []);
	const changeStatus = (next: string) => {
		setStatus(next);
		const now = new Date();
		setDates(prev => ({
			...prev,
			completionDate: next === 'done' ? prev.completionDate ?? initialDates.completionDate ?? now : null,
			cancelledDate: next === 'canceled' ? prev.cancelledDate ?? initialDates.cancelledDate ?? now : null,
		}));
		setDatesChanged(true);
	};
	const title = isEdit ? i18n.t('modals.editTask.title') : i18n.t(mobile ? 'mobile.new' : 'modals.createTask.title');
	const parsed = mobile && !multiline && !batch.length && (!isEdit || contentChanged) ? inlineTags(description) : {text:description,tags:[]};
	const displayTags = [...new Set([...selectedTags,...parsed.tags])];
	const lines=description.split(RegularExpressions.taskTitleBreaks).map(s=>s.trim()).filter(Boolean);
	const saveText = isEdit ? i18n.t('common.save') : i18n.t('common.add');
	// ========== 保存逻辑 ==========
	const confirmDeadline=async()=>{
		const due=projects.byId.get(assignment)?.due;
		if(!due||!dates.dueDate||formatDate(dates.dueDate)<=due||isEdit&&!assignmentChanged&&!datesChanged)return true;
		return showConfirmDialog(app,projectLabel('dueDay'),projectLabel('overrun',{due}));
	};
	const confirmParent=async()=>{
		if(!context?.projects||!hierarchyEnabled||!parentSelection||isEdit&&!parentChanged&&!assignmentChanged)return true;
		const parent=membership(parentSelection,projects);
		if(parent===assignment)return true;
		return showConfirmDialog(app,projectLabel('assign'),projectLabel('crossParent',{
			parent:projectName(projects,parent),child:projectName(projects,assignment)
		}));
	};
	const submit = async (again: boolean) => {
		if (mode === 'create') {
			if (!plugin) return;
			const desc = description.trim().replace(/[\r\n]+/g, ' ');
			if (!desc) {
				notifyTask(i18n.t('modals.createTask.errorEmptyDescription'));
				descriptionRef.current?.focus();
				return;
			}
			if (!mobile && dates.createdDate && dates.dueDate && dates.createdDate > dates.dueDate) {
				notifyTask(i18n.t('modals.createTask.errorDateOrder'));
				return;
			}
			if (dates.startDate && dates.dueDate && isDueBeforeStart(dates.startDate, dates.dueDate, datePrecision)) {
				notifyTask(i18n.t('modals.createTask.errorStartDueOrder'));
				return;
			}
			try {
				const taskData: CreateTaskData = {
					status,
					parent: hierarchyEnabled ? parentSelection ?? undefined : undefined,
					description: desc,
					priority: priority === 'normal' ? undefined : priority,
					repeat: repeat || undefined,
					createdDate: dates.createdDate!,
					startDate: dates.startDate,
					scheduledDate: dates.scheduledDate,
					dueDate: dates.dueDate,
					completionDate: dates.completionDate,
					cancelledDate: dates.cancelledDate,
					tags: selectedTags.length > 0 ? selectedTags : undefined,
					datePrecision: Object.keys(datePrecision).length > 0 ? datePrecision : undefined,
				};
				const titles = multiline ? lines : [desc, ...batch];
				if (mobile && titles.some(s=>!inlineTags(s).text)) {
					notifyTask(i18n.t('modals.createTask.errorEmptyDescription'));
					return;
				}
				const reserved=titles.findIndex(t=>RegularExpressions.projectReserved.test(t));
				if(reserved>=0)return notifyTask(projectLabel('reserved',{line:reserved+1}));
				let expected=target;
				if(plugin.projects){
					if(daily)expected=dailyPath(plugin);
					if(expected&&expected===target&&previewFile&&app.vault.getFileByPath(expected)!==previewFile)
						throw new TaskConflictError(projectLabel('changed'));
					if(expected!==target&&!await showConfirmDialog(app,projectLabel('saveIn'),projectLabel('shift',{before:target,after:expected})))return;
					if(!await approveRename()||!await approveRoute(plugin,choice,location)||!await confirmDeadline()||!await confirmParent())return;
				}
				const saved: GCTask[] = [];
				try {
					for (const text of titles) {
						const line = mobile ? inlineTags(text) : {text,tags:[]};
						const tags = [...new Set([...selectedTags,...line.tags])];
						const data={...taskData,description:line.text,tags:tags.length?tags:undefined,receipt:creationReceipt.current};
						const created = plugin.projects ? await saveRoutedTask(plugin,choice,location,data,expected)
							: await createTaskInDailyNote(app,data,plugin.settings,plugin.dailyNoteIndex);
						if (!created) return;
						saved.push(created);
						creationReceipt.current = {};
					}
				} finally {
					if (saved.length > 0 && saved.length < titles.length) {
						setMultiline(false);
						setDescription(titles[saved.length]);
						setBatch(titles.slice(saved.length + 1));
						await refreshTaskView(app, saved[0].filePath, plugin.taskCache);
						saved.forEach(item => onCreated?.(item));
						onSuccess();
					}
				}
				const created = saved[0];
				setBatch([]);
				if (again) {
					setDescription('');
					setStatus('todo');
					setRepeat(null);
					if(mobile)setCreatedCount(n=>n+saved.length);
					const keepTags = mobile ? displayTags : selectedTags;
					if (mobile) { setSelectedTags(keepTags); setParentSelection(undefined); }
					const retained = { ...dates, completionDate: null, cancelledDate: null };
					setDates(retained);
					setBaseline(JSON.stringify(['', priority, null, keepTags, retained, datePrecision, 'todo', mobile?undefined:parentSelection?.filePath, mobile?undefined:parentSelection?.lineNumber]));
					if (!mobile) window.requestAnimationFrame(() => descriptionRef.current?.focus());
				} else setOpen(false);
				await refreshTaskView(app, created.filePath, plugin.taskCache);
				if (created.parentTid && saved.length === 1) {
					taskUndo.registerRelationship({
						app, task: created, current: created.parentTid, enabledFormats: plugin.settings.enabledTaskFormats,
					}, i18n.t('modals.createTask.success'));
				} else {
					notifyTask(i18n.t('modals.createTask.success'));
				}
				saved.forEach(item => onCreated?.(item));
				onSuccess();
			} catch (error) {
				Logger.error('CreateTaskModal', 'Error creating task:', error);
				if (error instanceof TaskConflictError) notifyTask(error.message);
				else if (parentSelection) notifyHierarchyError(error);
				else notifyTask(i18n.t('modals.createTask.error', { error: (error as Error).message }));
			}
			return;
		}

		// 编辑模式
		if (!task) return;
		if (dates.startDate && dates.dueDate && isDueBeforeStart(dates.startDate, dates.dueDate, datePrecision)) {
			notifyTask(i18n.t('modals.editTask.errorStartDueOrder'));
			return;
		}
		try {
			const updates: TaskUpdates = {};
			if(contentChanged&&RegularExpressions.projectReserved.test(parsed.text))return notifyTask(projectLabel('reserved',{line:1}));
			if(!await confirmDeadline()||!await confirmParent())return;
			if(assignmentChanged&&context?.projects){
				if(!await approveRename()||!await approveAssignment(context,choice??inherited))return;
				updates.projectLink=project==='none'?'none':owner?.id??null;
			}
			if (statusChanged) {
				updates.status = status;
				updates.completed = status === 'done';
				updates.cancelled = status === 'canceled';
			}
			if (priorityChanged && priority !== (task.priority ?? 'normal')) updates.priority = priority;
			if (repeatChanged && repeat !== (task.repeat ?? null)) updates.repeat = repeat;
			if (datesChanged) {
				for (const field of ['createdDate', 'startDate', 'scheduledDate', 'dueDate', 'completionDate', 'cancelledDate'] as const) {
					if (dates[field]?.getTime() === initialDates[field]?.getTime()
						&& datePrecision[field] === task.datePrecision?.[field]) continue;
					updates[field] = dates[field];
					updates.datePrecision = { ...updates.datePrecision, [field]: datePrecision[field] };
				}
			}
			if (contentChanged && parsed.text !== task.description) updates.content = parsed.text.trim();
			if (tagsChanged || parsed.tags.length) updates.tags = displayTags;

			const formats = enabledFormats ?? context?.settings.enabledTaskFormats ?? [];
			let relationship;
			const recurring = statusChanged && status === 'done' && !!repeat;
			if (parentChanged && hierarchyEnabled) {
				const all = cache?.getAllTasks('TaskFormModal.saveTask') ?? useCalendarStore.getState().tasks;
				try {
					relationship = parentSelection
						? await assignParent(app, task, parentSelection, all, formats, updates)
						: await clearParent(app, task, formats, updates);
				} finally {
					if (parentSelection && !parentSelection.tid) await refreshTaskView(app, parentSelection.filePath, cache);
				}
			} else if (recurring) {
				const anchor = dates.dueDate ? 'dueDate' : dates.scheduledDate ? 'scheduledDate' : 'startDate';
				await completeRecurringTask(app, task, formats, anchor, updates);
			} else if (Object.keys(updates).length) {
				await updateTaskProperties(app, task, updates, formats, latest => {
					checkFormEdits(task, latest, updates);
					return { updates };
				});
			}
			setOpen(false);
			if (!relationship?.changed && !Object.keys(updates).length) return;
			await refreshTaskView(app, task.filePath, cache);
			if (relationship?.changed) {
				taskUndo.registerRelationship({
					app, task: relationship.task ?? task, previous: task.parentTid, current: relationship.tid,
					enabledFormats: formats, onRefresh: onSuccess,
				}, i18n.t('taskForm.changed'));
			} else if (!recurring && !parentChanged) {
				taskUndo.registerProperty({ app, oldTask: task, updates, enabledFormats: formats, onRefresh: onSuccess }, i18n.t('modals.editTask.success'));
			} else {
				notifyTask(i18n.t('modals.editTask.success'));
			}
			onSuccess();
			const scheduled=dates.dueDate??dates.scheduledDate??dates.startDate;
			if (scheduled && datesChanged) onScheduled?.(scheduled);
		} catch (err) {
			if (err instanceof TaskEditConflict) {
				setConflict(err);
				return;
			}
			if(err instanceof TaskConflictError&&err.message===projectLabel('closedRepeat')){
				setFailure(err.message);
				notifyTask(err.message);
				return;
			}
			setFailure(err instanceof TaskConflictError ? i18n.t('taskHierarchy.conflict') : i18n.t('modals.editTask.error'));
			if (parentChanged) notifyHierarchyError(err);
			else {
				Logger.error('editTask', 'Failed to update task', err);
				notifyTask(i18n.t('modals.editTask.error'));
			}
		}
	};

	const saveTask = async (again = false) => {
		if (choosing || saving.current || conflict || discard || panel || (!parsed.text.trim() && (!isEdit || allowEditContent))) return;
		saving.current = true;
		setBusy(true);
		try {
			setFailure('');
			await submit(again);
		} finally {
			saving.current = false;
			setBusy(false);
		}
	};

	useEffect(() => {
		if (quickField === 'dueDate') openDates.current?.();
	}, [quickField]);
	useEffect(() => {
		if (quickField !== 'priority') return;
		const button = priorityTrigger.current;
		if (!button) return;
		setPriorityMenu({ anchor: button.getBoundingClientRect() });
	}, [quickField]);
	useEffect(() => {
		if (!quickSave) return;
		setQuickSave(false);
		if (dirty) void saveTask();
		else setOpen(false);
	}, [quickSave]);
	const tasks = useCalendarStore(s => s.tasks);
	// 仅在任务集真正变化时读取缓存；输入描述等本地状态重渲染不得重复调用 getAllTasks
	const allTasksForTags = useMemo(() => cache?.getAllTasks('TaskFormModal.tags') ?? tasks, [cache, tasks]);

	// ========== 父任务候选 ==========
	const hierarchy = useCalendarStore((s) => s.hierarchy);

	/** 当前父任务：本次有选择则用选择值（null=已清除），否则回落到任务自带的 parentTid */
	const currentParent = useMemo<GCTask | null>(() => {
		if (parentSelection !== undefined) return parentSelection;
		if (mode !== 'edit' || !task?.parentTid) return null;
		return allTasksForTags.find((candidate) => resolveTaskTid(candidate) === task.parentTid) ?? null;
	}, [parentSelection, mode, task, allTasksForTags]);

	// 排除自身与全部子孙（防环）；祖先可以当父。规则只有一份，见 listParentCandidates
	const parentCandidates = useMemo(
		() => listParentCandidates(allTasksForTags, task, hierarchy),
		[allTasksForTags, task, hierarchy]
	);

	const selectedParentKey = currentParent ? getTaskKey(currentParent) : null;

	const eligibleChildren = useMemo(
		() => task?.tid ? allTasksForTags.filter(t => t.parentTid === task.tid) : [],
		[task?.tid, allTasksForTags],
	);
	const dateId = useId();
	const dateControl = (field: DateFieldDef) => (
		<div key={field.key} className={ui.dateItem}>
			<label className={ui.dateLabel} htmlFor={dateId + field.key}>{mobile && <Icon icon={mobileDateFields[field.key].icon}/>}{field.label}</label>
			<div className={ui.dateInputContainer}>
				<DateTimePicker fieldLabel={field.label} inputId={dateId + field.key} value={dates[field.key]} placeholder={i18n.t('modals.editTask.datePlaceholder')}
					openRef={field.key === 'dueDate' ? openDates : undefined}
					onDismiss={quickField==='dueDate'&&!dirty ? handleClose : undefined}
					selection={{ field: field.key, dates, precision: datePrecision, implicit: implicitDue, phase: 'first', locked: durationLocked }}
					onChange={next => {
						setDates(next.dates);
						setDatePrecision(next.precision);
						setImplicitDue(next.implicit);
						setDurationLocked(next.locked);
						if (quickField === 'dueDate') setQuickSave(true);
						setDatesChanged(true);
					}} />
			</div>
		</div>
	);
	const mobileDates = ['startDate','dueDate','scheduledDate'].flatMap(f=>{
		const d=dates[f];
		return d?[formatDate(d,datePrecision[f]==='time'?'MM/dd HH:mm':'MM/dd')]:[];
	}).join(' · ');
	const selectedPriority = priorityOptions.find(option => option.value === priority);
	const token = !composing && (!isEdit || allowEditContent) ? RegularExpressions.taskTitleToken.exec(description) : null;
	const tag = token?.[1] === '#' ? token[2] : '';
	const suggestions = useMemo(() => {
		if (!tag) return [];
		const found = new Set([tag]);
		for (const item of allTasksForTags) {
			for (const name of item.tags ?? []) {
				if (name.toLowerCase().includes(tag.toLowerCase())) found.add(name);
				if (found.size === 5) return [...found];
			}
		}
		return [...found];
	}, [tag, allTasksForTags]);
	const consumeToken = (name?: string) => {
		if (!token) return;
		setDescription(description.slice(0, token.index).trimEnd());
		setContentChanged(true);
		if (name) {
			setSelectedTags([...new Set([...selectedTags, name])]);
			setTagsChanged(true);
			if (!mobile) descriptionRef.current?.focus();
		}
	};
	const tagsLabel = i18n.t('taskForm.tags');
	const labels = {
		priority: i18n.t('modals.editTask.priorityLabel'), tags: tagsLabel,
		repeat: i18n.t('modals.editTask.recurrenceLabel'), parent: i18n.t('taskForm.parentTask'),
	};
	const anchor = useRef<DOMRect | null>(null);
	const openAttribute = (next: AttributeName, event: MouseEvent<HTMLButtonElement>) => {
		const button = event.currentTarget;
		if (next === 'priority') {
			const rect = button.getBoundingClientRect();
			setPriorityMenu(priorityMenu ? null : {
				anchor: rect, alignment: choiceAlignment(event, rect), fromShortcut: button !== priorityTrigger.current,
			});
			return;
		}
		anchor.current = button.getBoundingClientRect();
		setPendingTags(displayTags);
		setPendingRule(repeat);
		setInvalidRule(false);
		setPanel(next);
	};
	const attribute = (name: keyof typeof labels, value: string, icon: string) => (
		<button
			ref={name === 'priority' ? priorityTrigger : undefined}
			type="button" data-action={name} className={ui.attribute} onClick={e => openAttribute(name, e)}
			aria-haspopup={name === 'priority' ? 'menu' : undefined}
			aria-expanded={name === 'priority' ? !!priorityMenu : undefined}
			title={labels[name]} aria-label={labels[name] + (value ? ' ' + value : '')}>
			<Icon icon={icon} />
			{expanded && <span>{labels[name]}</span>}
			<strong>{value || (expanded ? '—' : labels[name])}</strong>
			{expanded && <Icon icon="chevron-right" />}
		</button>
	);
	const applyAttribute = () => {
		if (panel === 'tags') {
			if(parsed.tags.length){setDescription(parsed.text);setContentChanged(true);}
			setSelectedTags(pendingTags);
			if (quickField === 'tags') setQuickSave(true);
			setTagsChanged(true);
		} else if (panel === 'repeat') {
			setRepeat(pendingRule);
			setRepeatChanged(true);
		}
		setPanel(null);
	};
	const statusChoice = <MobileChoice kind="status" compact={!mobile} label={i18n.t('taskForm.state')} value={status}
		options={(statuses.some(s => s.key === status) ? statuses : [{key: status, name: status}, ...statuses])
			.map(s => ({ value:s.key, label:s.name, icon:statusIcon(s.key) }))}
		onSelect={changeStatus}/>;
	const expandButton = <button type="button" data-action="expand" className={ui.secondary} disabled={busy}
		aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
		<Icon icon={(mobile ? !expanded : expanded) ? 'chevrons-up' : 'chevrons-down'} />{expanded ? i18n.t('taskForm.collapse') : i18n.t('taskForm.expand')}
	</button>;
	const showContinue = !isEdit && (!mobile || (expanded && !multiline && !batch.length));
	const cancelButton = <button data-action="cancel" disabled={busy} onClick={handleClose}>{i18n.t('common.cancel')}</button>;
	const saveButton = <button data-action="save" disabled={busy || !!conflict || (isEdit && !dirty) || ((!isEdit || allowEditContent) && !parsed.text.trim())}
		className="mod-cta" onClick={() => void saveTask(continueMode)}>{busy ? '…' : multiline ? i18n.t('taskForm.batch',{count:lines.length}) : batch.length ? i18n.t('taskForm.batch', { count: batch.length + 1 }) : saveText}</button>;
	const discardActions = <>
		<button data-action="discard" onClick={() => setOpen(false)}>{i18n.t('taskForm.discard')}</button>
		<button data-action="resume" className="mod-cta" onClick={() => setDiscard(false)}>{i18n.t('taskForm.resume')}</button>
	</>;
	return (
		<Modal open={open} closeOnEsc={!choosing&&!busy} onClose={handleClose} onExited={onClose} width={expanded ? 540 : 480} mobileSheet={mobile}
			title={mobile && discard ? <span role="alert">{i18n.t('taskForm.unsaved')}</span> : title}
			headerActions={mobile ? (discard ? discardActions : <>{expandButton}{cancelButton}{saveButton}</>) : undefined}>
			<div className={EditTaskModalClasses.block} data-expanded={expanded} data-mobile={mobile} aria-busy={busy}>
				{mobile && <button data-sheet-grip onClick={e=>{if(e.detail===0)setExpanded(!expanded);}} aria-label={i18n.t('mobile.menu')} onPointerDown={e=>{
					sheetStart.current=e.clientY;
					e.currentTarget.setPointerCapture(e.pointerId);
				}} onPointerCancel={()=>{sheetStart.current=null;}} onPointerUp={e=>{
					if(sheetStart.current===null)return;
					const dy=e.clientY-sheetStart.current;sheetStart.current=null;
					if(dy < -34)setExpanded(true);
					else if(dy > 34){if(expanded)setExpanded(false);else handleClose();}
				}}/>}
				<div className={ui.scrollContainer} inert={busy || discard || !!panel}>
					{mobile && expanded && <div data-editor-meta>
						{task && <button className={ui.source} disabled={dirty} onClick={()=>{setOpen(false);void openFileInExistingLeaf(app,task.filePath,task.lineNumber);}}><Icon icon="file-text"/><span>{task.filePath}</span> · {task.lineNumber}</button>}
						{statusChoice}
					</div>}
					{context?.projects&&<div data-project-fields>
						<button type="button" className={ui.source} data-project-target disabled={busy}
							title={projectLabel('assign')} onClick={()=>setChoosing('assignment')}>
							<Icon icon="folder"/><span>{inherited&&!owner&&assignment!=='none'&&(!isEdit||assignmentChanged||!task?.metadataFields?.some(f=>f.key==='gc-project'))?projectLabel('inherit')+' · ':''}{projectName(projects,assignment)}</span><Icon icon="chevron-down"/>
						</button>
						{!isEdit?<button type="button" className={ui.source} data-project-target disabled={busy}
							title={projectLabel('saveIn')+' · '+target} onClick={()=>setChoosing('location')}>
							<Icon icon={location==='daily'||(!location&&!owner)?'calendar':'file-text'}/>
							<span>{!location?projectLabel('automatic')+' · ':''}{target}</span><Icon icon="chevron-down"/>
						</button>:task&&<button type="button" className={ui.source} data-project-target disabled={busy||dirty}
							title={projectLabel(dirty?'saveFirst':'move')} onClick={()=>beginMove(context,task,()=>{setOpen(false);onSuccess();})}>
							<Icon icon="folder-input"/><span>{projectLabel('move')}</span>
						</button>}
					</div>}
					{context?.projects&&!isEdit&&(owner||location||inherited)&&<small data-project-preview>
						{target} · {section||projectLabel('end')}
					</small>}
					{task && !mobile && <small className={ui.source} title={task.filePath}><Icon icon="file-text" />{task.filePath} · {task.lineNumber}</small>}
					<div className={ui.headline}>
						{!mobile && statusChoice}
						{!isEdit || allowEditContent ? <textarea ref={descriptionRef} rows={multiline?5:1}
							onCompositionStart={() => setComposing(true)}
							onCompositionEnd={() => setComposing(false)}
							onPaste={e => {
								if (multiline || continueMode || isEdit || description || batch.length) return;
								const lines = e.clipboardData.getData('text/plain').split(RegularExpressions.taskTitleBreaks).map(s => s.trim()).filter(Boolean);
								if (lines.length < 2) return;
								e.preventDefault();
								setDescription(lines[0]);
								setBatch(lines.slice(1));
							}}
							className={ui.descTextarea} value={description}
							aria-label={i18n.t('modals.createTask.descriptionLabel')}
							placeholder={i18n.t('modals.createTask.descriptionPlaceholder')}
							onChange={e => {
								setDescription(multiline ? e.target.value : e.target.value.replace(RegularExpressions.taskTitleBreaks, ' '));
								setContentChanged(true);
							}}
							onKeyDown={e => {
								if (multiline || e.nativeEvent.isComposing) return;
								if (e.key === 'Enter') {
									e.preventDefault();
									if (tag) { consumeToken(tag); return; }
									if (batch.length) return;
									void saveTask(!isEdit && (continueMode || e.ctrlKey || e.metaKey));
								}
								if (e.altKey && e.key >= '1' && e.key <= '6') {
									e.preventDefault();
									setPriority(priorityOptions[Number(e.key) - 1].value);
									setPriorityChanged(true);
								}
							}} /> : <strong>{description}</strong>}
					</div>
					{token && !multiline && <div className={ui.attributes}>
						{suggestions.map(name => <button data-action="tag-token" key={name} onClick={() => consumeToken(name)}>#{name}</button>)}
						{['@','/'].includes(token[1]) && <button onClick={() => { consumeToken(); openDates.current?.(); }}>{i18n.t('modals.dateTimePicker.title')}</button>}
						{(['priority','repeat','parent','tags'] as const).filter(k => (token[1] === '/' && (k !== 'parent' || hierarchyEnabled))
							|| (k === 'priority' && token[1] === '!') || (k === 'tags' && token[1] === '#' && !tag)).map(k =>
							<button key={k} onClick={e => { consumeToken(); openAttribute(k, e); }}>{labels[k]}</button>)}
					</div>}
					{batch.length > 0 && <details open>
						<summary>{i18n.t('taskForm.batch', { count: batch.length + 1 })}</summary>
						{batch.map((line, index) => <div key={index}>{line} <button aria-label={i18n.t('common.clear')} onClick={() => setBatch(batch.filter((_, i) => index !== i))}>{mobile ? <Icon icon="x"/> : "×"}</button></div>)}
						<button onClick={() => { setDescription([description, ...batch].join(' ')); setBatch([]); }}>{i18n.t('taskForm.join')}</button>
					</details>}
					{mobile && continueMode && <small role="status">{i18n.t('taskForm.continue')} · {createdCount}</small>}
					{completionPreview && <p role="status">{completionPreview}</p>}
					<div className={ui.schedule} hidden={mobile&&!expanded}>
						{dateFields.filter(f => f.key === 'dueDate' || (f.key === 'startDate' || f.key === 'scheduledDate') && (expanded || dates[f.key])).map(dateControl)}
					</div>
					<div className={ui.attributes}>
						{mobile&&!expanded&&<button type="button" className={ui.attribute} data-action="mobile-date" onClick={()=>openDates.current?.()}><Icon icon="calendar"/><strong>{mobileDates||i18n.t('mobile.dates')}</strong></button>}
						{attribute('priority', selectedPriority?.label ?? priority, 'flag')}
						{attribute('tags', displayTags.map(t => '#' + t).join(' '), 'tag')}
						{(!mobile||expanded)&&attribute('repeat', repeat ?? '', 'repeat')}
						{hierarchyEnabled && (expanded || (!mobile&&currentParent)) && attribute('parent', currentParent?.description ?? task?.parentTid ?? '', 'corner-left-up')}
					</div>
					{expanded && <>
						{mobile&&!isEdit&&!batch.length&&<button disabled={multiline&&lines.length>1} onClick={()=>{setMultiline(!multiline);setContinueMode(false);}}>{i18n.t(multiline?'mobile.single':'mobile.batch')}</button>}
						{hierarchyEnabled && eligibleChildren.length > 0 && <details>
							<summary>{i18n.t('taskForm.children')} · {eligibleChildren.filter(t => t.completed).length}/{eligibleChildren.length}</summary>
							{eligibleChildren.map(t => <div key={getTaskKey(t)}>{mobile ? <Icon icon={t.completed ? 'check-square' : 'square'}/> : t.completed ? '✓' : '○'} {t.description}</div>)}
						</details>}
						<button className={ui.secondary} aria-expanded={more} onClick={() => setMore(!more)}>
							<Icon icon={more ? 'chevron-down' : 'chevron-right'} />{i18n.t('taskForm.lifecycle')}
						</button>
						{more && dateFields.filter(f => ['createdDate','completionDate','cancelledDate'].includes(f.key)).map(dateControl)}
					</>}
				</div>
				{choosing==='assignment' && context?.projects && <Picker plugin={context} mode={isEdit?'bind':'choose'} current={projects.byId.get(assignment)}
					clear close={()=>setChoosing(undefined)} pick={next=>{setProject(next);setAssignmentChanged(true);}}/>}
				{choosing==='location' && context?.projects && <LocationPicker plugin={context} pick={setLocation} close={()=>setChoosing(undefined)}/>}
				{panel && <AttributeDialog title={labels[panel]} anchor={anchor.current} onClose={handleClose}
					actions={<>
						<button onClick={handleClose}>{i18n.t('common.cancel')}</button>
						{(panel === 'repeat' || panel === 'tags') && <button className="mod-cta" disabled={invalidRule} onClick={applyAttribute}>{i18n.t('modals.dateTimePicker.ok')}</button>}
					</>}>
					{panel === 'tags' && <TagSelector allTasks={allTasksForTags} initialTags={displayTags} onChange={setPendingTags} />}
					{panel === 'repeat' && <RepeatSection value={repeat} prefix={isEdit ? 'editTask' : 'createTask'}
						base={dates.dueDate ?? dates.scheduledDate ?? dates.startDate}
						onChange={(rule, invalid) => { setPendingRule(rule); setInvalidRule(invalid); }} />}
					{panel === 'parent' && <>
						{currentParent && <button onClick={() => { setParentSelection(null); setPanel(null); }}>{i18n.t('taskForm.clearParent')}</button>}
						<ParentTaskSelector focusOnOpen={!mobile} candidates={parentCandidates} selectedTaskKey={selectedParentKey}
							onSelect={parent => { setParentSelection(parent); setPanel(null); }} />
					</>}
				</AttributeDialog>}
			{priorityMenu && <PriorityMenu
				{...priorityMenu} options={priorityOptions} value={priority} label={labels.priority}
				mobile={mobile} trigger={priorityTrigger}
				onSelect={next => {
					setPriority(next as PriorityOption['value']);
					setPriorityChanged(true);
					if (quickField === 'priority') setQuickSave(true);
				}}
				onClose={() => setPriorityMenu(null)}
			/>}
				{conflict && <div role="alert">
					<p>{i18n.t('taskForm.external')} · {dateFields.find(f => f.key === conflict.field)?.label ?? conflict.field}</p>
					<p>{String(conflict.latest[conflict.field] ?? '—')}</p>
					<button onClick={() => resolveConflict(true)}>{i18n.t('taskForm.useNote')}</button>
					<button onClick={() => resolveConflict(false)}>{i18n.t('taskForm.useDraft')}</button>
				</div>}
				{failure && <div role="alert">{failure}</div>}
				{!mobile && discard && <div role="alert">{i18n.t('taskForm.unsaved')}</div>}
				{(!mobile || (showContinue && !discard)) && <div className={ui.buttons}>
					{discard ? discardActions : <>
						{!mobile && !isEdit && expandButton}
						{!mobile && cancelButton}
						{showContinue && <button data-action="continue" title="Ctrl / ⌘ + Enter" aria-pressed={continueMode} disabled={busy || (!mobile&&!description.trim())} onClick={() => mobile?setContinueMode(!continueMode):void saveTask(true)}>
							{i18n.t('taskForm.continue')}
						</button>}
						{!mobile && saveButton}
					</>}
				</div>}
			</div>
		</Modal>
	);
}

// ==================== 命令式 API（兼容旧调用方） ====================

/**
 * 打开创建任务弹窗（命令式，兼容旧 new CreateTaskModal().open()）
 */
export function openCreateTaskModal(options: {
	location?: Location;
	project?: Project;
	unscheduled?: boolean;
	copyFrom?: GCTask;
	app: App;
	plugin: IPluginContext;
	initialParent?: GCTask;
	onCreated?: (task: GCTask) => void;
	targetDate?: Date;
	targetHour?: number;
	targetMinute?: number;
	targetRange?: { start: Date; end: Date };
	onSuccess: () => void;
}): void {
	const close = openReactModal(
		<TaskFormModal
			mode="create"
			project={options.project} location={options.location}
			unscheduled={options.unscheduled}
			copyFrom={options.copyFrom}
			app={options.app}
			plugin={options.plugin}
			initialParent={options.initialParent}
			onCreated={options.onCreated}
			targetDate={options.targetDate}
			targetHour={options.targetHour}
			targetMinute={options.targetMinute}
			targetRange={options.targetRange}
			onSuccess={options.onSuccess}
			onClose={() => close()}
		/>
	);
}

/**
 * 打开编辑任务弹窗（命令式，兼容旧 openEditTaskModal()）
 */
export function openEditTaskModal(
	app: App,
	task: GCTask,
	enabledFormats: string[],
	onSuccess: () => void,
	allowEditContent?: boolean,
	plugin?: IPluginContext,
	focusParent?: boolean,
	quickField?: QuickField,
	onScheduled?: (date:Date)=>void
): void {
	const close = openReactModal(
		<TaskFormModal
			mode="edit"
			plugin={plugin}
			focusParent={focusParent}
			quickField={quickField}
			onScheduled={onScheduled}
			app={app}
			task={task}
			enabledFormats={enabledFormats}
			allowEditContent={allowEditContent}
			onSuccess={onSuccess}
			onClose={() => close()}
		/>
	);
}

/** 导出类型（兼容旧 re-export） */
export type { RepeatConfig } from '../../utils/repeatRules';
