/**
 * 统一日志工具类
 * 根据插件设置的开发者模式控制日志输出
 *
 * 使用方式：
 * - Logger.error(tag, ...args)  - 错误日志，始终输出
 * - Logger.warn(tag, ...args)   - 警告日志，始终输出
 * - Logger.stats(tag, ...args)  - 统计信息，始终输出
 * - Logger.debug(tag, ...args)  - 调试日志，仅开发者模式输出
 */
import type { IPluginContext } from '../types';

export class Logger {
	private static plugin: IPluginContext | null = null;
	private static LOG_PREFIX = '[GanttCalendar]';

	/**
	 * 初始化 Logger（由插件 main.ts 调用）
	 */
	static init(plugin: IPluginContext): void {
		this.plugin = plugin;
	}

	/**
	 * 检查是否启用调试日志。
	 * 调用方可在采集堆栈前调用，避免关闭开发者模式时产生额外开销。
	 */
	static isDebugMode(): boolean {
		return this.plugin?.settings?.enableDebugMode === true;
	}

	/**
	 * 提取当前调用栈中的调用方摘要（仅调试日志使用）。
	 * 跳过 captureCaller 自身及 skipFrames 个上层帧，返回最近两帧；
	 * 路径只保留末两段，便于在开发者控制台定位。
	 */
	static captureCaller(skipFrames = 0): string {
		const stack = new Error().stack;
		if (!stack) return 'unknown';

		const frames = stack
			.split('\n')
			.slice(1)
			.map(line => line.trim())
			.filter(line => line.startsWith('at '))
			.filter(line => !line.includes('captureCaller'))
			.slice(skipFrames, skipFrames + 2)
			.map(line => this.formatStackFrame(line));

		return frames.length > 0 ? frames.join(' <- ') : 'unknown';
	}

	private static formatStackFrame(line: string): string {
		const frame = line.startsWith('at ') ? line.slice(3).trim() : line;
		const open = frame.indexOf(' (');
		if (open === -1) return this.shortLocation(frame);
		const fn = frame.slice(0, open);
		let location = frame.slice(open + 2);
		if (location.endsWith(')')) location = location.slice(0, -1);
		return `${fn} (${this.shortLocation(location)})`;
	}

	private static shortLocation(location: string): string {
		const normalized = location.split('\\').join('/');
		const colColon = normalized.lastIndexOf(':');
		if (colColon <= 0) return normalized;
		const lineColon = normalized.lastIndexOf(':', colColon - 1);
		if (lineColon <= 0) return normalized;
		const segments = normalized.slice(0, lineColon).split('/');
		const shortPath = segments.slice(-2).join('/');
		return `${shortPath}${normalized.slice(lineColon)}`;
	}

	/**
	 * 错误日志（始终输出）
	 */
	static error(tag: string, ...args: unknown[]): void {
		console.error(`${this.LOG_PREFIX}[${tag}]`, ...args);
	}

	/**
	 * 警告日志（始终输出）
	 */
	static warn(tag: string, ...args: unknown[]): void {
		console.warn(`${this.LOG_PREFIX}[${tag}]`, ...args);
	}

	/**
	 * 统计信息（始终输出，格式简化）
	 * 用于显示文件数量、任务数量、性能统计等
	 */
	static stats(tag: string, ...args: unknown[]): void {
		console.debug(`${this.LOG_PREFIX}[${tag}]`, ...args);
	}

	/**
	 * 调试日志（仅开发者模式）
	 */
	static debug(tag: string, ...args: unknown[]): void {
		if (this.isDebugMode()) {
			console.debug(`${this.LOG_PREFIX}[${tag}]`, ...args);
		}
	}

	/**
	 * 信息日志（仅开发者模式）
	 * 与 debug 相同，但语义上用于更重要的信息
	 */
	static info(tag: string, ...args: unknown[]): void {
		if (this.isDebugMode()) {
			console.debug(`${this.LOG_PREFIX}[${tag}]`, ...args);
		}
	}
}
