import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
	DEFAULT_HOUR_PX,
	FOLLOW_INTERVAL_MS,
	PROGRAMMATIC_SCROLL_TOLERANCE_PX,
	clampZoom,
	followTop,
	isSameDay,
	isScrollKey,
	minutesOfDay,
	stepZoom,
	zoomAnchorMinute,
	zoomedTop,
} from './dayFollowZoom';

/** useDayFollowZoom 对外暴露的状态与操作 */
export interface DayFollowZoomApi {
	/** 当前每小时像素（64–160，步长 16，默认 96） */
	hourPx: number;
	/** 是否正在跟随现在（仅今天可为 true） */
	following: boolean;
	/** 放大一级 */
	zoomIn: () => void;
	/** 缩小一级 */
	zoomOut: () => void;
	/** 恢复跟随并立即重新定位到现在 */
	resume: () => void;
	/** 定位到指定分钟并暂停跟随（供日程列表跳转、忙闲条等入口使用） */
	jumpTo: (minute: number) => void;
	/** 设定任意缩放值（会被钳到范围与步长网格） */
	setZoom: (hourPx: number) => void;
}

export interface DayFollowZoomOptions {
	/** 画布呈现的日期（应为 00:00；仅与本地年月日比较） */
	day: Date;
	/** 滚动容器；尚未挂载时传 null，挂载后会自动定位 */
	scroller: HTMLElement | null;
	/**
	 * 滚动容器当前所属的文档；缺省回退到 `scroller.ownerDocument`。
	 * Obsidian 把 leaf 移入分离窗口（popout）时只搬运 DOM、不重建 React 树，scroller 引用不变，
	 * effect 不会重跑，闭包里的 window / document 仍是主窗口——窗口级监听与计时器因此滞留。
	 * 调用方在渲染期传入视图根的 ownerDocument（每次渲染读取），`doc` 变化即重新绑定（D4）。
	 */
	doc?: Document | null;
	/** 现在时刻，默认 new Date()；测试注入模拟时钟 */
	now?: Date;
	/** 初始缩放，默认 96 px/小时 */
	initialHourPx?: number;
}

/**
 * 日视图时间线的跟随与缩放状态（TSK-219 · R07-06）。
 *
 * - 今天：默认跟随，把「现在」定位到可视高度约 35% 处；每 30s 跟随时钟推进。
 * - 用户滚轮 / 触控 / 滚动键 主动滚动 → 暂停跟随，时钟推进时保持浏览位置。
 * - 程序定位（跟随、恢复、缩放、jumpTo）产生的 scroll 事件不视为主动行为。
 * - 缩放保持当前浏览锚点：跟随中以「现在」为锚，暂停中以滚动位置 35% 处的时刻为锚。
 * - 过去与未来不跟随，切到这些日期时不自动滚到现在。
 *
 * 本 hook 不渲染任何 UI；集成方根据 following / hourPx 渲染控件并调用操作。
 */
export function useDayFollowZoom({ day, scroller, doc: docOption, now, initialHourPx = DEFAULT_HOUR_PX }: DayFollowZoomOptions): DayFollowZoomApi {
	const readNow = useCallback((): Date => now ?? new Date(), [now]);
	const isToday = isSameDay(day, readNow());
	// 窗口级监听与计时器归属的文档 / 窗口。以 doc 为依赖：leaf 被搬运时调用方传入新的
	// ownerDocument，下游 effect 先解绑旧窗口再绑到新窗口，不会重复注册，也不会留在旧窗口。
	const doc = docOption ?? scroller?.ownerDocument ?? null;
	const win = doc?.defaultView ?? null;

	const [hourPx, setHourPxState] = useState(() => clampZoom(initialHourPx));
	const [following, setFollowing] = useState(isToday);

	// 以 ref 保存最新值，避免监听器闭包过期
	const scrollerRef = useRef<HTMLElement | null>(scroller);
	scrollerRef.current = scroller;
	const dayRef = useRef(day);
	dayRef.current = day;
	const nowRef = useRef(readNow);
	nowRef.current = readNow;
	const hourPxRef = useRef(hourPx);
	hourPxRef.current = hourPx;
	const followingRef = useRef(following);
	followingRef.current = following;

	/** 程序定位的目标 scrollTop；scroll 事件与之相差不超过容差即视为程序定位 */
	const expectedScrollRef = useRef<number | null>(null);

	/**
	 * 缩放锚点分钟（null = 无锚点，需从当前滚动位置反推）。
	 * 缩放当帧画布仍按旧 hourPx 排版，scrollHeight 还是旧值；此时写入的目标
	 * scrollTop 可能越过旧画布底部而被浏览器钳小，等画布重排变高后却停在被钳制的
	 * 位置上，锚点就漂移了。因此把定位推迟到 hourPx 提交后的 layout effect。
	 * 锚点在用户主动滚动（suspend）前一直保留，供连续缩放复用原始值。
	 */
	const zoomAnchorRef = useRef<number | null>(null);
	/** 是否有缩放已提交 hourPx 但尚未应用定位 */
	const zoomPendingRef = useRef(false);

	/** 此刻画布日是否仍为今天（每次调用重新评估，覆盖跨午夜 / 宿主休眠恢复） */
	const isTodayNow = useCallback((): boolean => isSameDay(dayRef.current, nowRef.current()), []);

	/** 写入滚动位置并登记为程序定位 */
	const scrollTo = useCallback((top: number): void => {
		const el = scrollerRef.current;
		if (!el) return;
		const target = Math.max(0, top);
		// 先登记再写：浏览器可能在赋值后同步派发 scroll
		expectedScrollRef.current = target;
		el.scrollTop = target;
		// 浏览器按 scrollHeight 钳制后实际值可能不同，以实际值为准
		expectedScrollRef.current = el.scrollTop;
	}, []);

	/** 跟随定位：把现在放到可视高度 35% 处 */
	const locateNow = useCallback((): void => {
		const el = scrollerRef.current;
		if (!el) return;
		scrollTo(followTop(minutesOfDay(nowRef.current()), hourPxRef.current, el.clientHeight));
	}, [scrollTo]);

	// ===== 今天：初始定位 + 定时跟随 =====
	useEffect(() => {
		if (!isToday || !following || !win) return;
		locateNow();
		// 计时器登记在视图当前所属的窗口上：卸载 / 搬运时在同一窗口清理
		const timer = win.setInterval(() => {
			// 跨过午夜：画布日已不是今天，停止跟随且保留浏览位置
			if (!isTodayNow()) {
				if (followingRef.current) setFollowing(false);
				return;
			}
			if (followingRef.current) locateNow();
		}, FOLLOW_INTERVAL_MS);
		return () => win.clearInterval(timer);
	}, [isToday, following, locateNow, isTodayNow, win]);

	// 容器稍后挂载：挂载时补一次定位
	const mountedRef = useRef(false);
	useEffect(() => {
		if (!scroller || mountedRef.current) return;
		mountedRef.current = true;
		if (isToday && followingRef.current) locateNow();
	}, [scroller, isToday, locateNow]);

	// ===== 主动输入 → 暂停跟随 =====
	useEffect(() => {
		const el = scroller;
		if (!el || !isToday || !win) return;

		const suspend = (): void => {
			// 用户主动滚动：缩放锚点已被消费，后续缩放从新的浏览位置重新反推
			zoomAnchorRef.current = null;
			if (followingRef.current) setFollowing(false);
		};
		const onScroll = (): void => {
			const expected = expectedScrollRef.current;
			if (expected !== null && Math.abs(el.scrollTop - expected) <= PROGRAMMATIC_SCROLL_TOLERANCE_PX) return;
			suspend();
		};
		const onWheel = (): void => suspend();
		const onTouchMove = (): void => suspend();
		const onKeyDown = (e: KeyboardEvent): void => {
			if (isScrollKey(e.key)) suspend();
		};
		const onResize = (): void => {
			if (followingRef.current) locateNow();
		};

		el.addEventListener('scroll', onScroll, { passive: true });
		el.addEventListener('wheel', onWheel, { passive: true });
		el.addEventListener('touchmove', onTouchMove, { passive: true });
		el.addEventListener('keydown', onKeyDown);
		win.addEventListener('resize', onResize);
		return () => {
			el.removeEventListener('scroll', onScroll);
			el.removeEventListener('wheel', onWheel);
			el.removeEventListener('touchmove', onTouchMove);
			el.removeEventListener('keydown', onKeyDown);
			win.removeEventListener('resize', onResize);
		};
	}, [scroller, isToday, locateNow, win]);

	// ===== 切换日期 =====
	// 切到今天：开始跟随并定位；切离今天：停止跟随但保留浏览位置（不写入滚动）。
	// 依赖刻意只列 isToday：此 effect 只应在「是否今天」翻转时执行一次；
	// locateNow 经 ref 读取最新值，不需要进入依赖。
	const locateNowRef = useRef(locateNow);
	locateNowRef.current = locateNow;
	useEffect(() => {
		if (isToday) {
			setFollowing(true);
			if (scrollerRef.current) locateNowRef.current();
		} else {
			setFollowing(false);
		}
	}, [isToday]);

	// ===== 宿主休眠恢复 / 窗口重新获得焦点 =====
	// 挂起期间 setInterval 可能被暂停或延迟，但「现在」已前进：唤醒时立即重新评估。
	// 仍在今天且在跟随 → 立即定位到现在；已跨过午夜 → 停止跟随。
	// 监听挂在视图当前所属的文档 / 窗口上，并随 doc 重新绑定（D4）。
	useEffect(() => {
		if (!scroller || !doc || !win) return;
		const onWake = (): void => {
			if (doc.hidden) return;
			if (!isTodayNow()) {
				if (followingRef.current) setFollowing(false);
				return;
			}
			if (followingRef.current) locateNow();
		};
		doc.addEventListener('visibilitychange', onWake);
		win.addEventListener('focus', onWake);
		return () => {
		doc.removeEventListener('visibilitychange', onWake);
		win.removeEventListener('focus', onWake);
		};
	}, [scroller, doc, win, isTodayNow, locateNow]);

	// ===== 跨窗口搬运：移入 / 移出分离窗口时立即归位 =====
	// 搬运会改变 leaf 的可用高度（真实宿主实测 385→347），视口变了「现在」就不在 35% 处；
	// 若只等下一个 30s 刻度，期间时间线显示的是偏离位置而跟随按钮仍显示「正在跟随」。
	// 依赖 doc：搬运后调用方传入新的 ownerDocument，这里补一次定位。
	// 尊重暂停跟随：用户正在浏览时搬运 / 还原窗口都不抢位置。
	useEffect(() => {
		if (!doc || !win) return;
		if (isTodayNow() && followingRef.current) locateNow();
	}, [doc, win, locateNow, isTodayNow]);

	// ===== 操作 =====
	const applyZoom = useCallback((next: number): void => {
		const el = scrollerRef.current;
		// 跟随中：锚点恒为「现在」。
		// 暂停中：若已有锚点（上次缩放保留的原始值）则沿用——上次定位可能已被画布底部
		// 钳制，此时从 scrollTop 反推会得到偏早的错误锚点，连续放大会步步漂移。
		// 只有用户真正滚动过（suspend 已清空锚点）才从当前位置重新反推。
		if (followingRef.current) {
			zoomAnchorRef.current = minutesOfDay(nowRef.current());
		} else if (zoomAnchorRef.current === null && el) {
			zoomAnchorRef.current = zoomAnchorMinute(el.scrollTop, el.clientHeight, hourPxRef.current);
		}
		zoomPendingRef.current = true;
		setHourPxState(next);
	}, []);

	// hourPx 已提交、画布按新缩放重排后，再把锚点放回可视高度 35% 处
	useLayoutEffect(() => {
		if (!zoomPendingRef.current) return;
		zoomPendingRef.current = false;
		const anchor = zoomAnchorRef.current;
		const el = scrollerRef.current;
		if (anchor === null || !el) return;
		scrollTo(zoomedTop(anchor, hourPx, el.clientHeight));
	}, [hourPx, scrollTo]);

	const zoomIn = useCallback((): void => { applyZoom(stepZoom(hourPxRef.current, 1)); }, [applyZoom]);
	const zoomOut = useCallback((): void => { applyZoom(stepZoom(hourPxRef.current, -1)); }, [applyZoom]);
	const setZoom = useCallback((value: number): void => { applyZoom(clampZoom(value)); }, [applyZoom]);

	const resume = useCallback((): void => {
		setFollowing(true);
		locateNow();
	}, [locateNow]);

	const jumpTo = useCallback((minute: number): void => {
		setFollowing(false);
		const el = scrollerRef.current;
		if (el) scrollTo(zoomedTop(minute, hourPxRef.current, el.clientHeight));
	}, [scrollTo]);

	return useMemo(() => ({ hourPx, following, zoomIn, zoomOut, resume, jumpTo, setZoom }),
		[hourPx, following, zoomIn, zoomOut, resume, jumpTo, setZoom]);
}
