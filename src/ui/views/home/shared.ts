import { i18n } from '../../../i18n/i18n';
import { bem, BLOCKS } from '../../../utils/bem';

export const home = (element?: string) => bem(BLOCKS.HOME, element);
export type Selection = 'period' | 'all' | 'unknown' | { date: string; tag?: string };
export type HomeKey = keyof typeof import('../../../i18n/locales/en.json')['home'];
export const label = (key: HomeKey, args?: Record<string, unknown>) => i18n.t(`home.${key}`, args);
