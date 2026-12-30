import { useState, useSyncExternalStore } from 'react';
import { isChineseLanguage } from '../i18n/i18n';
import { ToolbarTarget } from './components/ToolbarSlot';
import { usePlugin } from './pluginContext';
import { resolveView } from '../settings/views';
import { MemoView } from '../memo';
import { type ComponentProps, type JSX } from 'react';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { useCalendarStore } from './store/calendarStore';
import { ToolbarBar } from './components/Toolbar';
import { MobileWorkspace } from './mobile/MobileWorkspace';
import { isMobileWorkspace } from './utils/platform';
import { TooltipProvider } from './components/TooltipProvider';
import { ModalProvider } from './components/ModalProvider';
import { HomeView } from './views/home/HomeView';
import { MonthView } from './views/MonthView';
import { WeekView } from './views/WeekView';
import { DayView } from './views/DayView';
import { TaskView } from './views/TaskView';
import { GanttView } from './views/GanttView';
import { CalendarSkeleton } from './components/CalendarSkeleton';
import type { CalendarViewType } from '../types';
import { MOTION, easeOutTransition } from './motion';
import { useEffect } from 'react';
import { isPhoneNow } from './utils/platform';

function renderView(viewType: CalendarViewType): JSX.Element {
	switch (viewType) {
		case 'memo': return <MemoView />;
		case 'home':
			return <HomeView />;
		case 'year':
			return <HomeView annualFirst />;
		case 'month':
			return <MonthView />;
		case 'week':
			return <WeekView />;
		case 'day':
			return <DayView />;
		case 'task':
			return <TaskView />;
		case 'gantt':
			return <GanttView />;
	}
}

// Forward Motion's layout ref (React 19) and retire keyboard and pointer targets together.
function ViewPane(props: ComponentProps<typeof motion.div>) {
	const present = useIsPresent();
	return <motion.div {...props} inert={!present} />;
}

/**
 * React 应用根组件
 * 结构：.gantt-calendar-app > (.calendar-toolbar + .calendar-content)
 */
export function App(): JSX.Element {
	// 视图形态类手机样式信号（CSS 用 body.gc-is-phone 作用域，桌面窄窗口不触发）
	useEffect(() => {
		document.body.classList.toggle('gc-is-phone', isPhoneNow());
		return () => document.body.classList.remove('gc-is-phone');
	}, []);

	const {settings, taskCache} = usePlugin();
	const preview = useSyncExternalStore(taskCache?.subscribePreview ?? (() => () => {}), taskCache?.getPreview ?? (() => null));
	const [target, setTarget] = useState<HTMLDivElement | null>(null);
	const viewTypeRaw = useCalendarStore((s) => s.viewType);
	const settingsVersion = useCalendarStore((s) => s.settingsVersion);
	const tasksReady = useCalendarStore((s) => s.tasksReady);

	const viewType = resolveView(settings, viewTypeRaw);
	useEffect(() => {
		if (viewType !== viewTypeRaw) useCalendarStore.getState().setViewType(viewType);
	}, [viewType, viewTypeRaw]);

	if (preview === 'failed') return <div role="alert">{isChineseLanguage() ? '任务索引失败，数据不完整' : 'Task indexing failed. Data is incomplete.'}</div>;

	if (isMobileWorkspace()) return <ModalProvider><TooltipProvider>
		<div data-calendar-host className="gantt-calendar-app" style={{ height: '100%' }}>
			{tasksReady || viewType==='home' ? <MobileWorkspace /> : <CalendarSkeleton />}
		</div>
	</TooltipProvider></ModalProvider>;


	const isGantt = viewType === 'gantt';
	const isWaterfall = viewType === 'day' || viewType === 'week' || viewType === 'task';

	return (
		<ModalProvider>
			<TooltipProvider>
				<div
					data-calendar-host
					className={`gantt-calendar-app${isGantt ? ' gantt-root' : ''}`}
					style={{ overflow: isWaterfall ? 'auto' : undefined, height: '100%' }}
				>
					<ToolbarBar targetRef={setTarget} />
					<ToolbarTarget.Provider value={target}>
						{/* Commit incoming tools with navigation while the old pane finishes fading. */}
						<AnimatePresence mode="popLayout" root={target?.ownerDocument.head} initial={false}>
							<ViewPane
								/*
								 * 桌面日视图不随 settingsVersion 换 key（R07 · D5）：宿主切换明暗主题会经
								 * ThemeManager → refreshAllViews → bumpSettings 改变该版本，换 key 会把整个日视图
								 * 子树重挂载——草稿与会话虽存于模块级状态不丢，但抽屉打开态、列表 / 时间线模式、
								 * 缩放、暂停跟随、焦点与正在输入的内容全部丢失。日视图自行订阅 settingsVersion
								 * 重渲染以读取新设置（见 DayView）。月视图保留 +N 浮层及滚动位置，任务表格保留草稿、搜索和选区。
								 */
								key={viewType === 'day' || viewType === 'month' || viewType === 'task' ? viewType : `${viewType}-${settingsVersion}`}
								className={`calendar-content${isGantt ? ' gantt-mode' : ''}`}
								style={{ overflow: isWaterfall ? 'visible' : undefined }}
								initial={isGantt ? false : { opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={easeOutTransition(MOTION.dur.normal)}
							>
								{tasksReady || viewType === 'home'
								? renderView(viewType)
								: preview && viewType === 'month' ? <>
									<div role="status">{isChineseLanguage() ? '正在索引，仅显示部分任务' : 'Indexing… Showing partial results'}</div>
									<MonthView preview={preview} />
								</> : <CalendarSkeleton />}
							</ViewPane>
						</AnimatePresence>
					</ToolbarTarget.Provider>
				</div>
			</TooltipProvider>
		</ModalProvider>
	);
}
