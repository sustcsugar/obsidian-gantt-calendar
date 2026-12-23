import { useState } from 'react';
import { ToolbarTarget } from './components/ToolbarSlot';
import { usePlugin } from './pluginContext';
import { resolveView } from '../settings/views';
import { MemoView } from '../memo';
import { type JSX } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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

	const {settings} = usePlugin();
	const [target, setTarget] = useState<HTMLDivElement | null>(null);
	const viewTypeRaw = useCalendarStore((s) => s.viewType);
	const settingsVersion = useCalendarStore((s) => s.settingsVersion);
	const tasksReady = useCalendarStore((s) => s.tasksReady);

	const viewType = resolveView(settings, viewTypeRaw);
	useEffect(() => {
		if (viewType !== viewTypeRaw) useCalendarStore.getState().setViewType(viewType);
	}, [viewType, viewTypeRaw]);

	if (isMobileWorkspace()) return <ModalProvider><TooltipProvider>
		<div data-calendar-host className="gantt-calendar-app" style={{ height: '100%' }}>
			{tasksReady ? <MobileWorkspace /> : <CalendarSkeleton />}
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
					<AnimatePresence mode="wait" initial={false}>
						{!isGantt ? (
							<motion.div
								key={`${viewType}-${settingsVersion}`}
								className={`calendar-content${isGantt ? ' gantt-mode' : ''}`}
								style={{ overflow: isWaterfall ? 'visible' : undefined }}
								initial={{ opacity: 0 }}
								animate={{ opacity: 1 }}
								exit={{ opacity: 0 }}
								transition={easeOutTransition(MOTION.dur.normal)}
							>
								{tasksReady ? renderView(viewType) : <CalendarSkeleton />}
							</motion.div>
						) : (
							<div
								key={`gantt-${settingsVersion}`}
								className="calendar-content gantt-mode"
							>
								{tasksReady ? <GanttView /> : <CalendarSkeleton />}
							</div>
						)}
					</AnimatePresence>
					</ToolbarTarget.Provider>
				</div>
			</TooltipProvider>
		</ModalProvider>
	);
}
