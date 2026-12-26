import { getTodayInTimezone } from '../../dateUtils/timezone';

/** 选中日期相对今天的模式：过去回顾、今天执行、未来预览。 */
export type DayMode = 'review' | 'execution' | 'preview';

/**
 * R07-08：过去为回顾，今天为执行，未来为预览。
 *
 * 比较的是本地日历日（00:00），不是时间戳：过去和未来都不随浏览日期推导新的当前执行项，
 * 只有严格等于今天才返回 execution。`today` 可注入以便测试，默认取有效时区的今天。
 */
export function resolveDayMode(day: Date, today: Date = getTodayInTimezone()): DayMode {
	if (+day === +today) return 'execution';
	return day < today ? 'review' : 'preview';
}
