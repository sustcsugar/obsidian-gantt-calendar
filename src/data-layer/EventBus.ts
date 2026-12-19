/**
 * EventBus - 事件总线
 *
 * 提供发布-订阅模式的事件系统，用于组件间的解耦通信。
 *
 * 特性：
 * - 错误隔离：单个处理器同步抛错或异步拒绝都不影响其他处理器，拒绝不会变成未处理拒绝
 * - 内存安全：一次性订阅在派发前释放，处理器失败、重入 emit 或卸载都不会导致重复回调
 * - 灵活订阅：支持持续订阅和一次性订阅
 */

import { EventHandler } from './types';
import { Logger } from '../utils/logger';

export class EventBus {
	private listeners: Map<string, Set<EventHandler>> = new Map();

	/**
	 * 订阅事件
	 * @param eventName - 事件名称
	 * @param handler - 事件处理器
	 */
	on(eventName: string, handler: EventHandler): void {
		if (!this.listeners.has(eventName)) {
			this.listeners.set(eventName, new Set());
		}
		this.listeners.get(eventName)!.add(handler);
	}

	/**
	 * 取消订阅
	 * @param eventName - 事件名称
	 * @param handler - 事件处理器
	 */
	off(eventName: string, handler: EventHandler): void {
		const handlers = this.listeners.get(eventName);
		if (handlers) {
			handlers.delete(handler);
		}
	}

	/**
	 * 发布事件
	 * @param eventName - 事件名称
	 * @param data - 事件数据
	 */
	emit(eventName: string, data?: unknown): void {
		const handlers = this.listeners.get(eventName);
		if (!handlers) return;
		// 按注册顺序逐个派发；处理器在派发中卸载自己或别人只影响之后的派发。
		handlers.forEach(handler => {
			try {
				const result = handler(data) as Promise<void> | undefined;
				// EventHandler 允许返回 Promise；直接 void 掉会让拒绝变成未处理拒绝。
				if (result && typeof result.then === 'function') {
					void result.catch(error => {
						Logger.error('EventBus', `Async error in ${eventName} handler:`, error);
					});
				}
			} catch (error) {
				Logger.error('EventBus', `Error in ${eventName} handler:`, error);
			}
		});
	}

	/**
	 * 一次性订阅
	 * @param eventName - 事件名称
	 * @param handler - 事件处理器（只触发一次后自动取消订阅）
	 */
	once(eventName: string, handler: EventHandler): void {
		const wrappedHandler: EventHandler = (data?: unknown) => {
			// 先释放再调用：处理器抛错、异步拒绝或在内部重入 emit 都不会让它再次触发。
			this.off(eventName, wrappedHandler);
			return handler(data);
		};
		this.on(eventName, wrappedHandler);
	}

	/**
	 * 清空所有事件监听器
	 */
	clear(): void {
		this.listeners.clear();
	}

	/**
	 * 获取指定事件的监听器数量
	 * @param eventName - 事件名称
	 * @returns 监听器数量
	 */
	listenerCount(eventName: string): number {
		return this.listeners.get(eventName)?.size || 0;
	}

	/**
	 * 获取所有事件名称
	 * @returns 事件名称数组
	 */
	eventNames(): string[] {
		return Array.from(this.listeners.keys());
	}
}
