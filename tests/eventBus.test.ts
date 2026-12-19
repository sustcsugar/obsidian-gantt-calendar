/**
 * TSK-167 · EventBus 订阅隔离与一次性订阅释放
 *
 * 锁三条契约：
 * 1. 任一订阅者同步抛错或异步拒绝，都不影响同事件的其他订阅者，且不产生未处理拒绝；
 * 2. once 无论处理器成功、抛错还是异步拒绝，都只触发一次并在派发前释放；
 * 3. 订阅者在派发中卸载自己不影响其他订阅，卸载后不再收到后续事件。
 */

import { EventBus } from '../src/data-layer/EventBus';
import { Logger } from '../src/utils/logger';

function trackUnhandledRejections(): { seen: unknown[]; stop: () => void } {
	const seen: unknown[] = [];
	const listener = (reason: unknown) => { seen.push(reason); };
	process.on('unhandledRejection', listener);
	return { seen, stop: () => { process.off('unhandledRejection', listener); } };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('TSK-167 · EventBus 订阅隔离', () => {
	let bus: EventBus;
	let reported: unknown[][];

	beforeEach(() => {
		bus = new EventBus();
		reported = [];
		jest.spyOn(Logger, 'error').mockImplementation((...args: unknown[]) => { reported.push(args); });
	});

	afterEach(() => jest.restoreAllMocks());

	it('同步抛错：后续订阅照常收到，异常被记录而不是向外抛', () => {
		const order: string[] = [];
		bus.on('x', () => { order.push('a'); throw new Error('boom'); });
		bus.on('x', () => { order.push('b'); });
		expect(() => bus.emit('x', 1)).not.toThrow();
		expect(order).toEqual(['a', 'b']);
		expect(reported).toHaveLength(1);
		expect(String(reported[0][1])).toContain('x');
	});

	it('异步拒绝：其他订阅照常，不产生未处理拒绝', async () => {
		const rejections = trackUnhandledRejections();
		try {
			const order: string[] = [];
			bus.on('x', async () => { order.push('a'); throw new Error('async boom'); });
			bus.on('x', () => { order.push('b'); });
			bus.emit('x');
			await flush();
			expect(order).toEqual(['a', 'b']);
			expect(rejections.seen).toEqual([]);
			expect(reported).toHaveLength(1);
		} finally {
			rejections.stop();
		}
	});

	it('once 同步抛错后仍被释放：不重复回调，其他订阅每次都收到', () => {
		const order: string[] = [];
		bus.once('x', () => { order.push('once'); throw new Error('once boom'); });
		bus.on('x', () => { order.push('b'); });
		bus.emit('x');
		bus.emit('x');
		expect(order).toEqual(['once', 'b', 'b']);
		expect(bus.listenerCount('x')).toBe(1);
	});

	it('once 异步拒绝：只触发一次且无未处理拒绝', async () => {
		const rejections = trackUnhandledRejections();
		try {
			const calls: number[] = [];
			bus.once('x', async () => { calls.push(1); throw new Error('once async'); });
			bus.emit('x');
			bus.emit('x');
			await flush();
			expect(calls).toHaveLength(1);
			expect(rejections.seen).toEqual([]);
			expect(bus.listenerCount('x')).toBe(0);
		} finally {
			rejections.stop();
		}
	});

	it('once 处理器内同步重入 emit 同一事件：自身不再触发', () => {
		const calls: string[] = [];
		bus.once('x', () => { calls.push('once'); bus.emit('x'); });
		bus.on('x', () => { calls.push('b'); });
		bus.emit('x');
		expect(calls).toEqual(['once', 'b', 'b']);
	});

	it('派发中卸载自己：其他订阅本次与后续都照常，卸载者不再收到', () => {
		const order: string[] = [];
		const self = () => { order.push('self'); bus.off('x', self); };
		bus.on('x', self);
		bus.on('x', () => { order.push('b'); });
		bus.emit('x');
		bus.emit('x');
		expect(order).toEqual(['self', 'b', 'b']);
		expect(bus.listenerCount('x')).toBe(1);
	});
});
