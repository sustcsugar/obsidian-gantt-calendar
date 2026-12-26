/**
 * @jest-environment jsdom
 *
 * TSK-219 · R07-06 跟随与缩放（专属测试，不修改共享的日视图挂载测试）
 *
 * 公开接口：dayFollowZoom.ts 的纯函数 + useDayFollowZoom.ts 的 hook。
 * 用模拟时钟和可测滚动容器验证：默认 96 px/小时、约 35% 定位、
 * 主动滚动暂停、程序定位不误触暂停、恢复后重新定位、缩放保锚点、
 * 过去/未来不跳到现在。
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
	DEFAULT_HOUR_PX,
	ZOOM_MIN_PX,
	ZOOM_MAX_PX,
	ZOOM_STEP_PX,
	FOLLOW_RATIO,
	clampZoom,
	stepZoom,
	followTop,
	zoomAnchorMinute,
	zoomedTop,
	isSameDay,
	minutesOfDay,
} from '../dayFollowZoom';
import { useDayFollowZoom, type DayFollowZoomApi } from '../useDayFollowZoom';

// ===== 纯函数 =====

describe('dayFollowZoom 纯函数', () => {
	it('默认 96 px/小时，缩放范围 64–160、步长 16', () => {
		expect(DEFAULT_HOUR_PX).toBe(96);
		expect(ZOOM_MIN_PX).toBe(64);
		expect(ZOOM_MAX_PX).toBe(160);
		expect(ZOOM_STEP_PX).toBe(16);
		expect(FOLLOW_RATIO).toBeCloseTo(0.35);
	});

	it('clampZoom 把任意值钳到范围并落在步长网格上', () => {
		expect(clampZoom(10)).toBe(64);
		expect(clampZoom(999)).toBe(160);
		expect(clampZoom(100)).toBe(96);
		// 半格以下取整到最近的网格点（规格未规定方向，取最不意外的四舍五入）
		expect(clampZoom(103)).toBe(96);
		expect(clampZoom(104)).toBe(112);
		expect(clampZoom(96)).toBe(96);
	});

	it('stepZoom 在边界处不再变化', () => {
		expect(stepZoom(96, +1)).toBe(112);
		expect(stepZoom(96, -1)).toBe(80);
		expect(stepZoom(160, +1)).toBe(160);
		expect(stepZoom(64, -1)).toBe(64);
	});

	it('followTop 把现在定位到可视高度约 35%，边界处钳制', () => {
		// 14:24 = 864 分钟，96px/h → 1382.4px；视口 1000px → 1382.4 - 350 = 1032.4
		expect(followTop(864, 96, 1000)).toBeCloseTo(1032.4, 5);
		// 00:00：钳到 0（顶部边界）
		expect(followTop(0, 96, 1000)).toBe(0);
		// 06:00 = 360 分钟 → 576 - 350 = 226
		expect(followTop(360, 96, 1000)).toBeCloseTo(226, 5);
	});

	it('zoomAnchorMinute 反解 35% 处对应的分钟，与 followTop 互逆', () => {
		const top = followTop(864, 96, 1000);
		expect(zoomAnchorMinute(top, 1000, 96)).toBeCloseTo(864, 5);
		// 钳制导致的偏差是预期的：顶部钳到 0 后反解会小于真实分钟
		expect(zoomAnchorMinute(0, 1000, 96)).toBeCloseTo(218.75, 5);
	});

	it('zoomedTop 让同一锚点分钟在不同缩放下落在同一可视位置', () => {
		// 浏览位置：14:24 在视口 35% 处，96px/h
		const anchor = zoomAnchorMinute(1032.4, 1000, 96);
		for (const zoom of [64, 80, 112, 160]) {
			const top = zoomedTop(anchor, zoom, 1000);
			// 锚点在视口中的像素位置 = (top + 350) 对应的分钟 == anchor
			expect(zoomAnchorMinute(top, 1000, zoom)).toBeCloseTo(anchor, 5);
			// 且不出现负的滚动位置
			expect(top).toBeGreaterThanOrEqual(0);
		}
	});

	it('zoomedTop 在缩放后仍落在同一步长网格内的锚点分钟', () => {
		// 14:24 (864) → 放大到 112：864/60 × 112 − 350 = 1612.8 − 350 = 1262.8
		expect(zoomedTop(864, 112, 1000)).toBeCloseTo(1262.8, 5);
	});

	it('isSameDay 比较日历日而非时间戳；minutesOfDay 取本地时分', () => {
		expect(isSameDay(new Date(2026, 11, 25, 0, 0, 0), new Date(2026, 11, 25, 23, 59, 59))).toBe(true);
		expect(isSameDay(new Date(2026, 11, 25), new Date(2026, 11, 26))).toBe(false);
		expect(minutesOfDay(new Date(2026, 11, 25, 14, 24))).toBe(864);
	});
});

// ===== Hook =====

/** 可测滚动容器：jsdom 不做布局，clientHeight / scrollHeight 需手动赋值 */
function installScroller(height: number): HTMLElement {
	const el = document.createElement('div');
	Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => height });
	// jsdom 允许写 scrollTop 但不会按 scrollHeight 钳制，这里手动模拟浏览器钳制
	let top = 0;
	Object.defineProperty(el, 'scrollTop', {
		configurable: true,
		get: () => top,
		set: (v: number) => { top = Math.max(0, Math.min(v, 24 * 200)); },
	});
	document.body.appendChild(el);
	return el;
}

let api: DayFollowZoomApi | null = null;
let root: Root;
let host: HTMLDivElement;
/** 模拟时钟：通过 jest.setSystemTime 同时驱动 new Date() 与 Date.now() */
const BASE_TIME = new Date(2026, 11, 25, 14, 24);
const clock = { now: BASE_TIME };
function setClock(date: Date): void {
	clock.now = date;
	jest.setSystemTime(date);
}

/**
 * 测试装置：不注入 now，让 hook 走默认 new Date()，由 jest 模拟时钟直接驱动
 * （注入 now 的语义是「调用方在时钟变化时负责重新渲染」，与生产路径不同）。
 */
function Harness(props: { day: Date; scroller: HTMLElement | null; now?: Date; doc?: Document | null }) {
	api = useDayFollowZoom({ day: props.day, scroller: props.scroller, now: props.now, doc: props.doc });
	return null;
}

async function mount(day: Date, scroller: HTMLElement | null, doc?: Document | null) {
	await act(async () => {
		root.render(createElement(Harness, { day, scroller, doc }));
	});
	return api!;
}

beforeEach(() => {
	(window as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
	jest.useFakeTimers();
	setClock(BASE_TIME);
	host = document.body.createDiv ? document.body.createDiv() : document.createElement('div');
	if (!host.parentNode) document.body.appendChild(host);
	root = createRoot(host);
	api = null;
});

afterEach(async () => {
	await act(async () => root.unmount());
	host.remove();
	jest.useRealTimers();
});

describe('useDayFollowZoom · 今天默认跟随', () => {
	it('打开今天时以 96 px/小时把现在定位到约 35%，并处于跟随状态', async () => {
		const scroller = installScroller(1000);
		const a = await mount(new Date(2026, 11, 25), scroller);
		expect(a.hourPx).toBe(96);
		expect(a.following).toBe(true);
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 1000), 5);
	});

	it('时钟推进时跟随滚动，但用户主动滚动后暂停并保持浏览位置', async () => {
		const scroller = installScroller(1000);
		const a = await mount(new Date(2026, 11, 25), scroller);
		// 时钟推进 15 分钟 → 跟随
		setClock(new Date(2026, 11, 25, 14, 39));
		act(() => { jest.advanceTimersByTime(30_000); });
		expect(a.following).toBe(true);
		expect(scroller.scrollTop).toBeCloseTo(followTop(879, 96, 1000), 5);

		// 用户滚轮 → 暂停（浏览器随后把 scrollTop 改掉）
		act(() => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 })); });
		expect(api!.following).toBe(false);
		scroller.scrollTop = 500;
		act(() => { scroller.dispatchEvent(new Event('scroll')); });

		// 时钟继续推进，不再抢位置
		setClock(new Date(2026, 11, 25, 14, 54));
		act(() => { jest.advanceTimersByTime(30_000); });
		expect(api!.following).toBe(false);
		expect(scroller.scrollTop).toBe(500);
	});

	it('程序定位产生的 scroll 事件不视为主动行为', async () => {
		const scroller = installScroller(1000);
		const a = await mount(new Date(2026, 11, 25), scroller);
		expect(a.following).toBe(true);
		// 浏览器为响应程序定位而派发 scroll
		act(() => { scroller.dispatchEvent(new Event('scroll')); });
		expect(api!.following).toBe(true);
	});

	it('恢复后重新定位到现在并继续跟随', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		act(() => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 })); });
		expect(api!.following).toBe(false);
		scroller.scrollTop = 100;
		act(() => { scroller.dispatchEvent(new Event('scroll')); });
		expect(scroller.scrollTop).toBe(100);

		setClock(new Date(2026, 11, 25, 15, 10));
		act(() => { api!.resume(); });
		expect(api!.following).toBe(true);
		expect(scroller.scrollTop).toBeCloseTo(followTop(910, 96, 1000), 5);
	});

	it.each(['wheel', 'touchmove', 'keydown'])('%s 主动输入暂停跟随', async (kind) => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		if (kind === 'wheel') act(() => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 10 })); });
		if (kind === 'touchmove') act(() => { scroller.dispatchEvent(new Event('touchmove')); });
		if (kind === 'keydown') act(() => { scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' })); });
		expect(api!.following).toBe(false);
	});

	it('键盘：非滚动键不暂停；滚动键暂停', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		act(() => { scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' })); });
		expect(api!.following).toBe(true);
		act(() => { scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); });
		expect(api!.following).toBe(false);
	});

	it('缩放保住锚点：放大后原来在 35% 处的时间仍在 35% 处', async () => {
		const scroller = installScroller(1000);
		const a = await mount(new Date(2026, 11, 25), scroller);
		expect(a.hourPx).toBe(96);
		act(() => { api!.zoomIn(); });
		expect(api!.hourPx).toBe(112);
		// 跟随中：锚点是"现在"，缩放后仍把现在放在 35%
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 112, 1000), 5);
		act(() => { api!.zoomOut(); });
		act(() => { api!.zoomOut(); });
		expect(api!.hourPx).toBe(80);
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 80, 1000), 5);
	});

	it('暂停后缩放保持浏览锚点，不跳到现在', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		// 用户浏览到上午 9:00 附近：9:00 = 540 分钟 → 540*96/60 - 350 = 514
		scroller.scrollTop = 514;
		act(() => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -400 })); });
		expect(api!.following).toBe(false);
		const anchor = zoomAnchorMinute(514, 1000, 96);
		expect(anchor).toBeCloseTo(540, 5);
		act(() => { api!.zoomIn(); });
		expect(api!.hourPx).toBe(112);
		// 9:00 仍在 35% 处
		expect(zoomAnchorMinute(scroller.scrollTop, 1000, 112)).toBeCloseTo(540, 3);
		expect(api!.following).toBe(false);
	});

	it('缩放在边界处停住，不越界', async () => {
		const scroller = installScroller(1000);
		const a = await mount(new Date(2026, 11, 25), scroller);
		for (let i = 0; i < 10; i++) act(() => { api!.zoomIn(); });
		expect(api!.hourPx).toBe(160);
		for (let i = 0; i < 10; i++) act(() => { api!.zoomOut(); });
		expect(api!.hourPx).toBe(64);
		expect(a.hourPx).toBe(96); // 首次返回的快照不被改写
	});

	it('jumpTo 定位到指定分钟并暂停跟随', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		act(() => { api!.jumpTo(9 * 60); });
		expect(api!.following).toBe(false);
		// 9:00 在 35% 处
		expect(zoomAnchorMinute(scroller.scrollTop, 1000, 96)).toBeCloseTo(540, 5);
	});

	it('跨过午夜后画布日不再是今天：停止跟随且不再改动滚动位置（宿主挂起恢复场景）', async () => {
		const scroller = installScroller(1000);
		const a = await mount(new Date(2026, 11, 25), scroller);
		expect(a.following).toBe(true);
		const before = scroller.scrollTop;
		// 时钟越过午夜到次日，即使宿主没有触发重渲染，下一次跟随 tick 也必须识别出来
		setClock(new Date(2026, 11, 26, 0, 5));
		act(() => { jest.advanceTimersByTime(30_000); });
		expect(api!.following).toBe(false);
		expect(scroller.scrollTop).toBe(before);
		// 再过一段时间也不会再抢位置
		setClock(new Date(2026, 11, 26, 9, 0));
		act(() => { jest.advanceTimersByTime(120_000); });
		expect(api!.following).toBe(false);
		expect(scroller.scrollTop).toBe(before);
	});

	it('宿主从休眠恢复（visibilitychange / focus）时立即按当前时间重新定位', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		// 挂起期间时钟前进了 2 小时，但没有 tick 触发
		setClock(new Date(2026, 11, 25, 16, 24));
		act(() => { window.dispatchEvent(new Event('focus')); });
		expect(scroller.scrollTop).toBeCloseTo(followTop(984, 96, 1000), 5);
	});
});

describe('useDayFollowZoom · 缩放与画布重排的时序', () => {
	/**
	 * 真实浏览器把 scrollTop 钳制到 scrollHeight - clientHeight，而 scrollHeight
	 * 取决于画布高度，画布又按 React 已提交的 hourPx 排版——缩放当帧仍是旧高度。
	 *
	 * 装置如实模拟：scrollHeight 直接读画布元素的 style.height（即 React 已提交的
	 * DOM），因此它与 React 的提交自动同步，无需手动推动；React 提交后、
	 * useLayoutEffect 运行前，浏览器已同步重排，与真实顺序一致。
	 */
	function installLiveScroller(viewport: number): { el: HTMLElement; canvas: HTMLElement } {
		const el = document.createElement('div');
		const canvas = document.createElement('div');
		el.appendChild(canvas);
		let top = 0;
		const canvasHeight = () => {
			const h = parseInt(canvas.style.height || '', 10);
			return Number.isFinite(h) && h > 0 ? h : DEFAULT_HOUR_PX * 24;
		};
		const max = () => Math.max(0, canvasHeight() - viewport);
		Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => viewport });
		Object.defineProperty(el, 'scrollHeight', { configurable: true, get: canvasHeight });
		// 读取时惰性修正：画布变矮后浏览器同样会重新钳制已有的 scrollTop
		Object.defineProperty(el, 'scrollTop', {
			configurable: true,
			get: () => { top = Math.max(0, Math.min(top, max())); return top; },
			set: (v: number) => { top = Math.max(0, Math.min(v, max())); },
		});
		document.body.appendChild(el);
		return { el, canvas };
	}

	/** 画布高度跟随 hook 输出的 hourPx（模拟集成方把它传给 DayTimelineCanvas） */
	function LiveHarness(props: { day: Date; scroller: HTMLElement; canvas: HTMLElement }) {
		liveApi = useDayFollowZoom({ day: props.day, scroller: props.scroller });
		// 直接写已提交 DOM 的 style，使装置的 scrollHeight 与 React 提交同步
		props.canvas.style.height = `${liveApi.hourPx * 24}px`;
		return null;
	}
	let liveApi: DayFollowZoomApi | null = null;
	/** 始终取最新一次渲染返回的 api（state 是渲染快照，持有旧对象会读到过期值） */
	const live = (): DayFollowZoomApi => liveApi!;

	async function renderLive(scroller: HTMLElement, canvas: HTMLElement): Promise<void> {
		await act(async () => {
			root.render(createElement(LiveHarness, { day: new Date(2026, 11, 25), scroller, canvas }));
		});
	}

	/** 暂停跟随，并把浏览锚点放到指定分钟（位于视口 35% 处） */
	function parkAt(scroller: HTMLElement, minute: number, hourPx: number): void {
		act(() => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 10 })); });
		scroller.scrollTop = minute / 60 * hourPx - 350;
		act(() => { scroller.dispatchEvent(new Event('scroll')); });
	}

	it('放大多级后锚点不向前漂移：定位等画布重排后再应用，并沿用原始锚点（底部允许钳制）', async () => {
		const { el, canvas } = installLiveScroller(1000);
		await renderLive(el, canvas);
		// 停在 15:00（900）：96px/h 下距午夜 9h×96=864px > 650px，可以精确落在 35%。
		// 连续放大到 144 后距午夜只剩 6h×144=864px > 650px，仍可精确落位。
		// 若实现从已被上一级钳制/偏移的位置反推锚点，三级放大就会步步漂移。
		parkAt(el, 900, live().hourPx);
		expect(live().following).toBe(false);
		expect(zoomAnchorMinute(el.scrollTop, 1000, 96)).toBeCloseTo(900, 3);
		for (let i = 0; i < 3; i++) {
			act(() => { live().zoomIn(); });
			await renderLive(el, canvas);
		}
		expect(live().hourPx).toBe(144);
		expect(zoomAnchorMinute(el.scrollTop, 1000, 144)).toBeCloseTo(900, 3);
	});

	it('起始贴底时保留真实起始锚点；放大后空间足够则精确回到 35%，不会漂到更早', async () => {
		const { el, canvas } = installLiveScroller(1000);
		await renderLive(el, canvas);
		// 停在 20:00（1200）：96px/h 下 4h×96=384px < 650px，起始就贴底（钳到 1304，
		// 对应真实锚点 ≈ 1033.75，而不是 1200）。
		parkAt(el, 1200, live().hourPx);
		const startAnchor = zoomAnchorMinute(el.scrollTop, 1000, 96);
		expect(el.scrollTop).toBe(96 * 24 - 1000); // 1304
		expect(startAnchor).toBeCloseTo(1033.75, 3);
		// 放大三级到 144：锚点必须取真实起始值 1033.75，而非用户点想的 1200，
		// 也而非从某个中间钳制位置反推的更早值。
		for (let i = 0; i < 3; i++) {
			act(() => { live().zoomIn(); });
			await renderLive(el, canvas);
		}
		expect(live().hourPx).toBe(144);
		expect(zoomAnchorMinute(el.scrollTop, 1000, 144)).toBeCloseTo(startAnchor, 3);
	});

	it('缩小多级后锚点仍在 35%，且不被顶部钳制误伤', async () => {
		const { el, canvas } = installLiveScroller(1000);
		await renderLive(el, canvas);
		parkAt(el, 660, live().hourPx); // 11:00
		for (let i = 0; i < 2; i++) {
			act(() => { live().zoomOut(); });
			await renderLive(el, canvas);
		}
		expect(live().hourPx).toBe(64);
		expect(zoomAnchorMinute(el.scrollTop, 1000, 64)).toBeCloseTo(660, 3);
	});

	it('跟随时缩放：画布重排后按新缩放重新定位「现在」，底部边界允许钳制', async () => {
		const { el, canvas } = installLiveScroller(1000);
		await renderLive(el, canvas);
		expect(live().following).toBe(true);
		// 把时钟推到 23:30（1410），放大后的跟随位置远超画布可滚动范围
		setClock(new Date(2026, 11, 25, 23, 30));
		act(() => { live().zoomIn(); });
		await renderLive(el, canvas);
		expect(live().hourPx).toBe(112);
		// 1410 在 112px/h 下目标 scrollTop = 2284 > 画布 2688 - 视口 1000 = 1688 → 边界钳制到 1688
		// （R07-06：边界处允许钳制；关键是它取了新画布的 1688，而不是旧画布的 1304）
		expect(el.scrollTop).toBe(1688);
		expect(live().following).toBe(true);
	});
});

describe('useDayFollowZoom · 过去与未来', () => {
	it.each([[-1], [+1]])('浏览 %i 天不跟随、不自动滚到现在', async (delta) => {
		const scroller = installScroller(1000);
		const day = new Date(2026, 11, 25 + delta);
		const a = await mount(day, scroller);
		expect(a.following).toBe(false);
		expect(scroller.scrollTop).toBe(0);
		setClock(new Date(2026, 11, 25, 15, 30));
		act(() => { jest.advanceTimersByTime(60_000); });
		expect(api!.following).toBe(false);
		expect(scroller.scrollTop).toBe(0);
	});

	it('切到今天开始跟随；切离今天停止跟随且保留浏览位置', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 24), scroller);
		expect(api!.following).toBe(false);
		scroller.scrollTop = 300;
		const today = new Date(2026, 11, 25);
		await mount(today, scroller);
		expect(api!.following).toBe(true);
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 1000), 5);
		// 切到明天：不跳到现在，也不复位
		const before = scroller.scrollTop;
		await mount(new Date(2026, 11, 26), scroller);
		expect(api!.following).toBe(false);
		expect(scroller.scrollTop).toBe(before);
	});

	it('非今天的 resize 不重新定位', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 26), scroller);
		scroller.scrollTop = 222;
		act(() => { window.dispatchEvent(new Event('resize')); });
		expect(scroller.scrollTop).toBe(222);
	});
});

describe('useDayFollowZoom · 容器尺寸变化与清理', () => {
	it('跟随时视口变高仍把现在放在 35%', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 600 });
		act(() => { window.dispatchEvent(new Event('resize')); });
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 600), 5);
	});

	it('卸载后停止计时器，不再改动滚动位置', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		const before = scroller.scrollTop;
		await act(async () => root.unmount());
		setClock(new Date(2026, 11, 25, 16, 0));
		act(() => { jest.advanceTimersByTime(120_000); });
		expect(scroller.scrollTop).toBe(before);
		expect(jest.getTimerCount()).toBe(0);
	});

	it('scroller 尚未挂载（null）时不抛错，稍后挂载再定位', async () => {
		const scroller = installScroller(1000);
		let a = await mount(new Date(2026, 11, 25), null);
		expect(a.following).toBe(true);
		expect(scroller.scrollTop).toBe(0);
		a = await mount(new Date(2026, 11, 25), scroller);
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 1000), 5);
	});
});

describe('useDayFollowZoom · 分离窗口（popout，真实宿主缺陷 D4）', () => {
	// Obsidian 把 leaf 移入分离窗口时只搬运 DOM、不重建 React 树：scroller 引用不变，
	// 原实现里 resize / focus / visibilitychange 监听与 setInterval 都只在 effect 首次运行时
	// 从 ownerDocument 求值一次，搬运后全部滞留主窗口。
	// jsdom 造不出完整的第二窗口，这里用真实的新文档 + 可计数的窗口桩验证机制：
	// 监听必须随「视图当前所属文档」重新绑定，旧窗口上的必须解绑。

	/** 一个代表分离窗口的窗口桩：只记录监听注册与派发 */
	function popoutWindow(): { win: Window; handlers: Map<string, Set<EventListener>>; timers: number[] } {
		const handlers = new Map<string, Set<EventListener>>();
		const add = (type: string, fn: EventListener) => {
			if (!handlers.has(type)) handlers.set(type, new Set());
			handlers.get(type)!.add(fn);
		};
		const remove = (type: string, fn: EventListener) => { handlers.get(type)?.delete(fn); };
		const timers: number[] = [];
		const win = {
			addEventListener: add,
			removeEventListener: remove,
			setInterval: (fn: () => void, ms: number) => { timers.push(1); return 9000 + timers.length; },
			clearInterval: () => { timers.pop(); },
		} as unknown as Window;
		return { win, handlers, timers };
	}

	/** 把 scroller 搬到「另一文档」：ownerDocument 指向以 popoutWindow 为窗口的新文档 */
	function moveInto(scroller: HTMLElement, win: Window): Document {
		const doc = document.implementation.createHTMLDocument('popout');
		Object.defineProperty(doc, 'defaultView', { configurable: true, get: () => win });
		// jsdom 把 createHTMLDocument 的文档标为 hidden（visibilityState=prerender）；
		// 真实宿主里可见的分离窗口 hidden=false，这里按真实情形覆盖，否则 onWake 会短路
		Object.defineProperty(doc, 'hidden', { configurable: true, get: () => false });
		Object.defineProperty(scroller, 'ownerDocument', { configurable: true, get: () => doc });
		return doc;
	}

	const count = (h: Map<string, Set<EventListener>>, type: string) => h.get(type)?.size ?? 0;

	it('搬入分离窗口后：resize 在新窗口上生效，主窗口上的不再响应（D4 对照探针）', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 1000), 5);

		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		// 搬运使视口变矮（真实宿主 385→347），此刻位置已偏离新视口的 35%
		Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 600 });
		await mount(new Date(2026, 11, 25), scroller, doc);

		// 主窗口 resize：旧监听已解绑，不得再驱动分离窗口里的时间线
		scroller.scrollTop = 0;
		act(() => { window.dispatchEvent(new Event('resize')); });
		expect(scroller.scrollTop).toBe(0);

		// 分离窗口 resize：立即按新视口重新定位
		act(() => { for (const fn of pop.handlers.get('resize') ?? []) fn(new Event('resize')); });
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 600), 5);
	});

	it('搬入分离窗口的瞬间即重新定位，不等下一个 30s 刻度（Q1 瞬态）', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 600 });
		scroller.scrollTop = 0;

		await mount(new Date(2026, 11, 25), scroller, doc);

		// 搬运当帧即归位，无需任何窗口事件或刻度推进
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 600), 5);
	});

	it('移回主窗口后：主窗口的 resize / focus 重新生效，分离窗口上的监听已撤除', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		await mount(new Date(2026, 11, 25), scroller, doc);
		expect(count(pop.handlers, 'resize')).toBe(1);
		expect(count(pop.handlers, 'focus')).toBe(1);

		await mount(new Date(2026, 11, 25), scroller, document);
		expect(count(pop.handlers, 'resize')).toBe(0);
		expect(count(pop.handlers, 'focus')).toBe(0);
		expect(pop.timers.length).toBe(0);

		Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 400 });
		scroller.scrollTop = 0;
		act(() => { window.dispatchEvent(new Event('resize')); });
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 400), 5);
	});

	it('暂停跟随时搬运 / 分离窗口 resize 都不抢位置；恢复后才定位', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		// 真实用户输入（滚轮）暂停；裸 scroll 在程序定位位置上会被正确地视为程序定位
		act(() => { scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 })); });
		scroller.scrollTop = 300;
		act(() => { scroller.dispatchEvent(new Event('scroll')); });
		// 用模块级 api（每次渲染刷新），mount 返回的是首次渲染的快照
		expect(api!.following).toBe(false);
		const paused = scroller.scrollTop;
		expect(paused).toBe(300);

		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 600 });
		await mount(new Date(2026, 11, 25), scroller, doc);
		// 搬运当帧不定位（尊重暂停）
		expect(scroller.scrollTop).toBe(paused);
		expect(api!.following).toBe(false);

		act(() => {
			for (const fn of pop.handlers.get('resize') ?? []) fn(new Event('resize'));
			for (const fn of pop.handlers.get('focus') ?? []) fn(new Event('focus'));
			doc.dispatchEvent(new Event('visibilitychange'));
		});
		expect(scroller.scrollTop).toBe(paused);
		expect(api!.following).toBe(false);

		act(() => { api!.resume(); });
		expect(api!.following).toBe(true);
		expect(scroller.scrollTop).toBeCloseTo(followTop(864, 96, 600), 5);
	});

	it('分离窗口内的 focus / visibilitychange 按当前时间重新定位（休眠恢复，主窗口不响应）', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		await mount(new Date(2026, 11, 25), scroller, doc);

		// 挂起期间时钟前进；分离窗口里位置仍是旧的
		setClock(new Date(2026, 11, 25, 16, 0));
		scroller.scrollTop = 0;
		act(() => { window.dispatchEvent(new Event('focus')); });
		expect(scroller.scrollTop).toBe(0);

		act(() => { for (const fn of pop.handlers.get('focus') ?? []) fn(new Event('focus')); });
		expect(scroller.scrollTop).toBeCloseTo(followTop(960, 96, 1000), 5);

		scroller.scrollTop = 0;
		act(() => { doc.dispatchEvent(new Event('visibilitychange')); });
		expect(scroller.scrollTop).toBeCloseTo(followTop(960, 96, 1000), 5);
	});

	it('不重复注册：同一文档内多次重渲染后，每个窗口事件只有 1 个监听、只有 1 个计时器', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		await mount(new Date(2026, 11, 25), scroller, doc);
		await mount(new Date(2026, 11, 25), scroller, doc);
		await mount(new Date(2026, 11, 25), scroller, doc);

		expect(count(pop.handlers, 'resize')).toBe(1);
		expect(count(pop.handlers, 'focus')).toBe(1);
		expect(pop.timers.length).toBe(1);
	});

	it('在分离窗口内卸载：撤除新窗口上的全部监听与计时器', async () => {
		const scroller = installScroller(1000);
		await mount(new Date(2026, 11, 25), scroller);
		const pop = popoutWindow();
		const doc = moveInto(scroller, pop.win);
		await mount(new Date(2026, 11, 25), scroller, doc);
		expect(count(pop.handlers, 'resize')).toBe(1);
		expect(pop.timers.length).toBe(1);

		await act(async () => root.unmount());
		expect(count(pop.handlers, 'resize')).toBe(0);
		expect(count(pop.handlers, 'focus')).toBe(0);
		expect(pop.timers.length).toBe(0);
	});
});
