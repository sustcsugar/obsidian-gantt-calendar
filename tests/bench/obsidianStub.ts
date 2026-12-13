/**
 * obsidian 运行时桩：bench 在 node 下运行，只用到类型 + 少量纯函数。
 */
export class TFile {}
export class TFolder {}
export const Platform = { isMobile: false };
export const Notice = class {};
export const App = class {};
export function getLanguage(): string {
	return 'zh';
}
export function normalizePath(p: string): string {
	return p;
}
export function setIcon(): void {}
